import test from 'node:test'
import assert from 'node:assert/strict'
import { extract, FILE_CAP } from '../src/core/extract'
import { loadEngine, runOne, runPair } from '../src/core/replay'
import { alternatives, planProbes } from '../src/core/alternatives'
import { samples, sampleWork, localExample } from '../src/core/samples'
import { validate, parseValue, check, equal, probePool, neighbors } from '../src/core/values'
import type { Output, Value } from '../src/core/types'

const q = await loadEngine()
const pair = (before: string, after: string) => extract(before, after)[0]
const ok = (value: Value): Output => ({ ok: true, value })
const single = (body: string) => runOne(q, 'function score(x){' + body + '}', 'score', [2])
const expr = (s: string) => single('return ' + s)
const source = (n = 0) => 'export function score(x: number) {return x+' + n + '}'
const shipping = pair(samples[0].before, samples[0].after)

for (const s of samples)
  test('Bundled ' + s.id + ' reproduces two distinct cases in isolation', () => {
    const w = sampleWork(s, extract(s.before, s.after, s.filename))
    for (const role of ['changed', 'stable'] as const) {
      const g = s[role]
      const result = runPair(q, w.pair, g.args)
      assert.deepEqual(result, { before: ok(g.before), after: ok(g.after) })
      assert.equal(check(g, result, role).status, 'reproduced')
      assert.equal(check({ ...g, after: null }, result, role).status, 'revisit')
    }
  })

test('Simple type erasure, optional parameters, generic arrows, casts and named exports', () => {
  const p = pair(
    'export const f = <T>(a:T, b?: number): T => a as T',
    'export const f = <T>(a:T, b?: number): T => (b ?? a)! as T',
  )
  assert.deepEqual(runPair(q, p, ['abc', 0]), { before: ok('abc'), after: ok(0) })
  assert.deepEqual(runPair(q, p, ['abc']), { before: ok('abc'), after: ok('abc') })
  assert.deepEqual(p.params, ['a', 'b'])
  assert.match(p.before, /b\?: number/)
  assert.doesNotMatch(p.beforeJS, /number/)
})

test('Same-file helpers can be composed without evaluating the whole module', () => {
  const raw = 'throw Error("Do not load the rest");\nconst twice=(x:number)=>x*2;\n'
  const p = pair(raw + source(), raw + 'export function score(x:number){return twice(x)}')
  assert.deepEqual(runPair(q, p, [3]), { before: ok(3), after: ok(6) })
  assert.match(p.after, /twice/)
  assert.doesNotMatch(p.after, /throw/)
})

test('Reject missing pairs, unchanged runtime syntax, unsupported editing and excessive files', () => {
  const x = source(1)
  for (const y of [
    x,
    '',
    source().replace('score', 'other'),
    x.replace('number', 'any'),
    source().replace('x: number', 'x, y'),
    'async function score(x){return x+2}',
    'function* score(x){yield x}',
    'function score(x){return fetch(x)}',
    'function score(x){return this.n}',
    'x'.repeat(FILE_CAP + 1),
    'function score(x){',
  ]) {
    assert.throws(() => extract(x, y))
  }
  assert.throws(() => extract('function z(){return 0}', 'function z(){return 1}'))
  assert.throws(() => extract(x, 'function score(x){return "' + 'x'.repeat(12001) + '"}'))
})

test('Argument arity, defaults and data quoting are preserved', () => {
  const p = pair('function f(x,y=2){return [x,y]}', 'function f(x, y=3){return [x,y]}')
  const arg = 'A "quote", \\ path, newline\n; unexpected(); //'
  assert.deepEqual(runPair(q, p, [arg]), { before: ok([arg, 2]), after: ok([arg, 3]) })
  assert.deepEqual(runPair(q, p, [null, false]).after, ok([null, false]))
  for (const args of [[], [2, 3, 4]]) assert.equal(runPair(q, p, args).after.ok, false)
  assert.deepEqual(runPair(q, pair(localExample.before, localExample.after), [7, 3]), {
    before: ok(2),
    after: ok(3),
  })
})

test('Runtime rejects non-JSON output without silent conversions', () => {
  for (const text of [
    'NaN',
    '1/0',
    '-0',
    'undefined',
    '1n',
    '[1,,3]',
    '[undefined]',
    '{missing:undefined}',
    'new Map()',
    '/regexp/',
    '[1,NaN]',
    '2**53',
    '({get x(){return 1}})',
    '({[Symbol()]:2})',
    'Object.defineProperty({},"value",{value:4})',
    'Object.create(null)',
    '"x".repeat(4097)',
  ]) {
    assert.equal(expr(text).ok, false, text)
  }
  assert.deepEqual(expr('({ok:[true,null,"A",0,0.125]})'), ok({ ok: [true, null, 'A', 0, 0.125] }))
})

test('Missing module variables never resolve to validator internals', () => {
  for (const name of [
    'budget',
    'valid',
    'args',
    'result',
    'keys',
    'array',
    'plain',
    'fn',
    'str',
    'ds',
    'raw',
  ]) {
    assert.equal(expr(name).ok, false, name)
  }
  for (const name of [
    'fetch',
    'document',
    'location',
    'WebAssembly',
    'Date',
    'Math.random',
    'Promise',
    'process',
    'localStorage',
  ]) {
    assert.deepEqual(expr('typeof ' + name), ok('undefined'))
  }
})

test('Each invocation starts from a clean runtime and leaves inputs unchanged', () => {
  const item = { n: 4 }
  const code = 'function f(x){x.n+=1; Array.prototype.example=10;return x}'
  assert.deepEqual(runOne(q, code, 'f', [item]), ok({ n: 5 }))
  assert.equal(item.n, 4)
  assert.deepEqual(expr('typeof [].example'), ok('undefined'))
})

test('Interrupting runaway code leaves the next invocation available', () => {
  assert.deepEqual(single('while(true){}'), { ok: false, reason: 'limit' })
  assert.equal(single('throw Error("private input")').ok, false)
  assert.deepEqual(expr('x+1'), ok(3))
})

test('A recursive branch outside its domain cannot invalidate later calls', () => {
  const fib = 'function fib(n){if(n==0)return 0;if(n==1)return 1;return fib(n-1)+fib(n-2)}'
  const engine = q
  assert.equal(runOne(engine, fib, 'fib', [-1]).ok, false)
  assert.deepEqual(runOne(engine, fib, 'fib', [11]), ok(89))
})

test('Typed comparison distinguishes structural mismatches and handles reordered maps', () => {
  assert.equal(equal({ a: 1, b: false }, { b: false, a: 1 }), true)
  for (const [a, b] of [
    [0, false],
    [[], {}],
    [
      [1, 2],
      [2, 1],
    ],
    ['', null],
    [{ x: 1 }, { y: 1 }],
    ['0', 0],
  ] as [Value, Value][])
    assert.equal(equal(a, b), false)
  for (const text of [
    'undefined',
    '',
    '3,4',
    'unquoted',
    '{"__proto__":0}',
    '{"constructor":1}',
    '{"prototype":false}',
    '-0',
    '1e999',
    '9007199254740992',
  ])
    assert.throws(() => parseValue(text))
  assert.throws(() => validate(Array(901).fill(1)))
  assert.throws(() => parseValue('['.repeat(14) + '1' + ']'.repeat(14)))
  for (const x of [false, null, 0, 42, [], [true], { n: 0 }])
    assert.deepEqual(parseValue(JSON.stringify(x)), x)
})

test('A differing goal asks for another example. Missing observations remain inconclusive', () => {
  const g = { args: [49], before: 5, after: 5 }
  const r = runPair(q, shipping, g.args)
  assert.equal(check(g, r, 'changed').status, 'revisit')
  assert.equal(check(g, r, 'stable').status, 'reproduced')
  assert.equal(check(g, r, 'followup').status, 'reproduced')
  assert.equal(check(samples[0].changed, runPair(q, shipping, [50]), 'stable').status, 'revisit')
  assert.equal(
    check(g, { ...r, before: { ok: false, reason: 'limit' } }, 'changed').status,
    'inconclusive',
  )
})

test('Fresh inputs differ from both seeds. No synthetic substitute for a saturated domain', () => {
  assert.deepEqual(probePool([true], [false]), [])
  assert.deepEqual(neighbors([null]), [])
  const a: Value[] = [' Text ', [1, 2], { x: false, n: 0 }]
  const b: Value[] = ['text', [], {}]
  const pool = probePool(a, b, () => 0.5)
  assert.ok(pool.length && pool.length <= 8)
  assert.equal(pool.filter((v) => equal(v, a) || equal(v, b)).length, 0)
  assert.equal(new Set(pool.map((x) => JSON.stringify(x))).size, pool.length)
})

test('The alternative must pass both seeds and disagree on a fresh, independently replayable input', () => {
  const seeds: [Value[], Value[]] = [[50], [49]]
  const pool = probePool(...seeds, () => 0.7)
  const plans = planProbes(q, shipping, seeds, pool, Infinity)
  const [first] = plans
  assert.deepEqual(first.input, [51])
  assert.deepEqual(first.alternative, {
    original: 'total >= threshold',
    replacement: 'total === threshold',
    value: 5,
    index: 0,
  })
  for (const { input, alternative: alt, reading } of plans) {
    if (!alt) continue
    const edit = alternatives(shipping).find((m) => m.replacement === alt.replacement)!
    for (const seed of seeds)
      assert.deepEqual(runOne(q, edit.js, shipping.name, seed), runPair(q, shipping, seed).after)
    assert.deepEqual(runOne(q, edit.js, shipping.name, input), ok(alt.value))
    assert.notDeepEqual(ok(alt.value), reading.after)
  }
  assert.deepEqual(planProbes(q, shipping, seeds, [...seeds]), [])
})
