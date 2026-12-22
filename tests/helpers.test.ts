import test from 'node:test'
import assert from 'node:assert/strict'
import { extract } from '../src/core/extract'
import { canReadHelpers, readHelpers, blobName, parsePR } from '../src/core/github'
import { resolveImport, safeModulePath } from '../src/core/paths'
import { loadEngine, runPair } from '../src/core/replay'
import { packet, parsePacket, recheck } from '../src/core/receipt'
import { check } from '../src/core/values'
import type { GithubSource, Work, Modules } from '../src/core/types'

const q = await loadEngine()
const main = 'src/math/fee.ts'
const file = 'src/math/price.ts'
const sub = 'src/shared/value.ts'
const before = `import {price as compute} from './price.ts'
const step=5
export function fee(total:number){return total>50?0:compute(step)}`
const after = before.replace('>50', '>=50')
const price = `import {level} from '../shared/value.ts'
const step=3
export const price=(x:number)=>level(x+step)
console.log("No top-level execution")`
const unit = `const fee = new Map<number,number>([[8,5]])
export function level(x:number){return fee.get(x) ?? 0}`
const fixed = (s: string) => ({ before: s, after: s })
const modules: Modules = { [file]: fixed(price), [sub]: fixed(unit) }
const select = (m: Modules = {}) => extract(before, after, main, m)[0]
const change: GithubSource = {
  pr: parsePR('https://github.com/example/shop/pull/8'),
  head: 'a'.repeat(40),
  files: [],
  total: 1,
  changedPaths: [main],
}
const success = (value: number | string) => ({ ok: true, value })

test('Literal relative paths stay in this repository and cannot select arbitrary files', () => {
  assert.equal(resolveImport(main, './price.ts'), file)
  assert.equal(resolveImport(main, '../shared/value.ts'), sub)
  for (const x of [
    '../../../escape.js',
    '../shared/a.d.ts',
    'http://example.test/index.js',
    '../other?x.ts',
    './fee.ts',
    'node:fs',
    './a.js#secret',
    './a.tsx',
    './dir/../../..//x.ts',
    './%2e%2e/a.ts',
    '/x.js',
    './.env.ts',
  ])
    assert.equal(resolveImport(main, x), undefined, x)
  assert.ok(!safeModulePath('../b.ts'))
  assert.ok(!safeModulePath('src/helper' + '.'.repeat(350) + '.ts'))
})

test('Two rounds of named helpers preserve aliases, distinct lexical scopes and typed literal data', () => {
  assert.deepEqual(select().needs, [file])
  const round1 = select({ [file]: fixed(price) })
  assert.deepEqual(round1.helpers, [file])
  assert.deepEqual(round1.needs, [sub])
  const pair = select(modules)
  assert.equal(pair.needs, undefined)
  assert.deepEqual(pair.helpers, [file, sub].sort())
  assert.doesNotMatch(pair.beforeJS, /console|top-level execution|import |Map</)
  assert.deepEqual(runPair(q, pair, [50]), { before: success(5), after: success(0) })
  assert.deepEqual(runPair(q, pair, [49]), { before: success(5), after: success(5) })
})

test('A deeper import is never requested. Independent branches still work', () => {
  const dep = `import {other} from './deep.ts'
  export function level(x:number){return x===8?5:other(x)}`
  const pair = select({ ...modules, [sub]: fixed(dep) })
  assert.equal(pair.truncated, true)
  assert.equal(pair.needs, undefined)
  assert.deepEqual(runPair(q, pair, [50]), { before: success(5), after: success(0) })
  const cycle = select({ ...modules, [sub]: fixed(dep.replace('./deep.ts', '../math/fee.ts')) })
  assert.equal(cycle.truncated, true)
  assert.equal(cycle.needs, undefined)
  const needed = select({ ...modules, [sub]: fixed(dep.replace('x===8', 'x===7')) })
  assert.equal(runPair(q, needed, [50]).before.ok, false)
})

test('Only declared named exports are included and each side uses its own helper', () => {
  const m = { ...modules, [sub]: { before: unit, after: unit.replace('8,5', '8,3') } }
  assert.deepEqual(runPair(q, select(m), [49]), { before: success(5), after: success(3) })
  assert.throws(() => select({ ...modules, [sub]: fixed(unit.replace('export ', '')) }))
  assert.throws(() => select({ ...modules, [sub]: fixed('export function notLevel(x){return x}') }))
})

test('Regular expressions and constant records work without invoking initializers', () => {
  const x =
    'const re=/^(ab)+$/i; const rates={base:5}; function price(s){return re.test(s)?rates.base:9}'
  const p = extract(x, x.replace('base:5', 'base:3'))[0]
  assert.deepEqual(runPair(q, p, ['ABab']), { before: success(5), after: success(3) })
  const add = `const rates = {base:3}; rates.base=9; function price(s){return rates.base+s}`
  const partial = extract(add, add.replace('+s', '+s+1'))[0]
  assert.doesNotMatch(partial.beforeJS, /rates.base=9|const rates/)
  assert.equal(runPair(q, partial, [2]).before.ok, false)
})

test('Incomplete, removed, renamed, excessive and unsafe helper sets do not access the network', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async () => {
    throw Error('Unexpected request')
  })
  assert.ok(canReadHelpers(change, [file]))
  for (const [c, paths] of [
    [{ ...change, changedPaths: undefined }, [file]],
    [{ ...change, changedPaths: [main, file] }, [file]],
    [change, []],
    [change, ['../escape.js']],
    [change, Array.from({ length: 7 }, (_, i) => i + '.ts')],
  ] as [GithubSource, string[]][]) {
    assert.equal(canReadHelpers(c, paths), false)
    await assert.rejects(readHelpers(c, paths), /smaller change/)
  }
  assert.equal(mock.mock.callCount(), 0)
})

test('Only confirmed content from a pinned commit can be used as an unchanged helper', async (t) => {
  const bytes = Buffer.from(price)
  const data = {
    path: file,
    type: 'file',
    sha: await blobName(bytes),
    encoding: 'base64',
    size: bytes.length,
    content: bytes.toString('base64'),
  }
  const responses = [
    data,
    { ...data, path: sub },
    { ...data, target: 'other.ts' },
    { ...data, sha: 'e'.repeat(40) },
  ]
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    assert.equal(
      url,
      'https://api.github.com/repos/example/shop/contents/' + file + '?ref=' + change.head,
    )
    assert.equal(options.credentials, 'omit')
    return Response.json(responses.shift())
  })
  assert.deepEqual(await readHelpers(change, [file]), { [file]: fixed(price) })
  for (let i = 0; i < 3; i++) await assert.rejects(readHelpers(change, [file]))
})

test('A replay binds the included files and their extracted source, never an identity assertion', async () => {
  const pair = select(modules)
  const work: Work = {
    source: {
      type: 'github',
      pr: change.pr,
      head: change.head,
      blob: 'b'.repeat(40),
      path: main,
      opener: { id: 123, login: 'fictional' },
    },
    pair,
    title: 'Demo',
    filename: main,
    summary: '',
  }
  const guess = { args: [50], before: 5, after: 0 }
  const r = check(guess, runPair(q, pair, guess.args), 'changed')
  const x = await packet(work, [r])
  const raw = JSON.stringify(x)
  assert.doesNotMatch(raw, /fictional|opener|level\(|const |reproduced/)
  const parsed = parsePacket(raw)
  const out = await recheck(parsed, work, async (p, args) => args.map((a) => runPair(q, p, a)))
  assert.deepEqual(out, [r])
  const changed = select({ ...modules, [sub]: fixed(unit.replace('8,5', '8,7')) })
  await assert.rejects(
    recheck(parsed, { ...work, pair: changed }, async () => []),
    /changed/,
  )
  await assert.rejects(
    recheck(parsed, { ...work, pair: select() }, async () => []),
    /source/,
  )
  for (const helpers of [
    [sub, sub],
    [main],
    ['../a.ts'],
    [],
    [0],
    Array.from({ length: 7 }, (_, i) => i + '.js'),
  ]) {
    assert.throws(() => parsePacket(JSON.stringify({ ...x, source: { ...x.source, helpers } })))
  }
})
