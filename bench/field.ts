/**
 * Scope check on consecutive changes in a public library. No author, timestamp,
 * or profile fields are collected. No repository test code is executed.
 * Pass the path to a local clone of toss/es-toolkit with this history.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { parse } from '@babel/parser'
import type { Node } from '@babel/types'
import { extract } from '../src/core/extract'
import { loadEngine, runPair } from '../src/core/replay'
import { validate } from '../src/core/values'
import type { Value, Pair, Modules } from '../src/core/types'
import { MAX_HELPERS } from '../src/core/paths'

const repo = process.argv[2]
if (!repo || repo.startsWith('-')) throw Error('Pass the path to a local clone of toss/es-toolkit.')
const git = (...args: string[]) =>
  execFileSync('git', ['-C', repo, '--no-pager', ...args], {
    encoding: 'utf8',
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
// Adjacent, non-overlapping first-parent windows of equal size. We used the
// recent window while extending helper support, then evaluated the earlier one.
const earlier = process.argv.includes('--earlier')
const boundary = '60fe20d333e6bd097640d7a03948e2d67f4c8ffd'
const end = earlier ? boundary : '1a29971831a80a789f0a63da1fab504e03140202'
const training = '3fa33c95a942b9837f8940487a4ce0055015b09b'
const base = earlier ? '46384b58689b26c7788791b292a553ca6e170f31' : boundary
const history = git('log', '--first-parent', '--format=%H%x09%s', base + '..' + end)
  .trimEnd()
  .split('\n')
if (history.length !== 120) throw Error('Fetch the full audit window.')
const fixes = history.filter((v) => /^fix\b/i.test(v.slice(41))).map((s) => s.slice(0, 40))
const commits = fixes.filter((x) => x !== training)
if (fixes.includes(training) === earlier) throw Error('Unexpected demonstration change membership.')

function value(n: Node): Value {
  if (n.type === 'StringLiteral' || n.type === 'NumericLiteral' || n.type === 'BooleanLiteral')
    return n.value
  if (n.type === 'NullLiteral') return null
  if (n.type === 'UnaryExpression' && n.operator === '-' && n.argument.type === 'NumericLiteral')
    return -n.argument.value
  if (n.type === 'ArrayExpression')
    return n.elements.map((v) => {
      if (!v) throw Error()
      return value(v)
    })
  if (n.type === 'ObjectExpression')
    return Object.fromEntries(
      n.properties.map((p) => {
        if (p.type !== 'ObjectProperty' || p.computed || p.shorthand) throw Error()
        return [p.key.type === 'Identifier' ? p.key.name : String(value(p.key)), value(p.value)]
      }),
    )
  throw Error('Requires execution')
}
function expectations(file: string, code: string) {
  const name = './' + file.split('/').pop()!.slice(0, -3)
  const parsed = parse(code, { sourceType: 'module', plugins: ['typescript'] })
  const names = new Map<string, string>()
  for (const n of parsed.program.body) {
    if (n.type !== 'ImportDeclaration' || n.source.value !== name) continue
    for (const item of n.specifiers) {
      if (item.type === 'ImportSpecifier' && item.imported.type === 'Identifier')
        names.set(item.local.name, item.imported.name)
    }
  }
  const seen = new Set<string>()
  const out: { fn: string; args: Value[]; expected: Value }[] = []
  let found = 0
  function walk(n: Node) {
    if (
      n.type === 'CallExpression' &&
      n.arguments.length === 1 &&
      n.callee.type === 'MemberExpression' &&
      !n.callee.computed &&
      n.callee.property.type === 'Identifier' &&
      ['toBe', 'toEqual', 'toStrictEqual'].includes(n.callee.property.name)
    ) {
      const call = n.callee.object
      if (
        call.type === 'CallExpression' &&
        call.callee.type === 'Identifier' &&
        call.callee.name === 'expect' &&
        call.arguments.length === 1
      ) {
        const target = call.arguments[0]
        if (target.type === 'CallExpression' && target.callee.type === 'Identifier') {
          const fn = names.get(target.callee.name)
          if (fn) {
            found++
            try {
              const args = target.arguments.map(value)
              const expected = value(n.arguments[0])
              validate(args)
              validate(expected)
              if (args.length > 0 && args.length <= 8) {
                const key = JSON.stringify([fn, args, expected])
                if (!seen.has(key)) out.push({ fn, args, expected })
                seen.add(key)
              }
            } catch {
              /* Keep only bounded literal JSON assertions. */
            }
          }
        }
      }
    }
    for (const [k, x] of Object.entries(n)) {
      if (k === 'loc' || k === 'extra' || k.endsWith('Comments')) continue
      for (const v of Array.isArray(x) ? x : [x]) if (v && typeof v === 'object' && v.type) walk(v)
    }
  }
  walk(parsed.program)
  return { out, found }
}

const engine = await loadEngine()
type Entry = {
  commit: string
  path: string
  spec: boolean
  extracted: number
  direct: number
  literal: number
  paired: number
  decided: number
  agreed: number
  different: number
  changed: number
  stable: number
}
const records: Entry[] = []
const audits = []
const filesCache = new Map<string, string>()
function read(path: string) {
  if (!filesCache.has(path)) filesCache.set(path, git('show', path))
  return filesCache.get(path)!
}
const assembly = { withConstants: 0, withHelpers: 0 }
function resolve(
  before: string,
  after: string,
  path: string,
  commit: string,
  parent: string,
  initial: Pair,
) {
  const modules: Modules = {}
  let pair = initial
  for (let depth = 0; depth < 2; depth++) {
    const needs = pair.needs ?? []
    if (!needs.length || needs.length + Object.keys(modules).length > MAX_HELPERS) break
    try {
      for (const file of needs) {
        const prior = read(parent + ':' + file),
          next = read(commit + ':' + file)
        if (Buffer.byteLength(prior) > 200000 || Buffer.byteLength(next) > 200000) throw Error()
        modules[file] = { before: prior, after: next }
      }
      const nextPair = extract(before, after, path, modules).find((p) => p.name === initial.name)
      if (!nextPair) break
      pair = nextPair
    } catch {
      break
    }
  }
  return pair
}
for (const commit of commits) {
  const parent = git('rev-parse', commit + '^1').trim()
  const files = git(
    'diff',
    '--no-ext-diff',
    '--no-textconv',
    '--name-only',
    '--diff-filter=M',
    parent,
    commit,
    '--',
    'src/',
  )
    .split('\n')
    .filter((f) => /^src\/[\w./-]+\.ts$/.test(f) && !/\.(test|spec|d)\.ts$/.test(f))
  for (const path of files) {
    const record = {
      commit,
      path,
      spec: false,
      extracted: 0,
      direct: 0,
      literal: 0,
      paired: 0,
      decided: 0,
      agreed: 0,
      different: 0,
      changed: 0,
      stable: 0,
    }
    records.push(record)
    const before = read(parent + ':' + path),
      after = read(commit + ':' + path)
    const pairs = (() => {
      try {
        return extract(before, after, path)
      } catch {
        return []
      }
    })()
    const expanded = new Map<string, Pair>()
    record.extracted = pairs.length
    let spec = ''
    try {
      spec = git('show', commit + ':' + path.slice(0, -3) + '.spec.ts')
    } catch {
      continue
    }
    record.spec = true
    const { out, found } = expectations(path, spec)
    record.direct = found
    record.literal = out.length
    for (const { fn, args, expected } of out) {
      const initial = pairs.find((p) => p.name === fn)
      if (!initial) continue
      if (!expanded.has(fn)) expanded.set(fn, resolve(before, after, path, commit, parent, initial))
      const target = expanded.get(fn)!
      record.paired++
      const r = runPair(engine, target, args)
      if (!r.before.ok || !r.after.ok) continue
      if (target.helpers?.length) assembly.withHelpers++
      else assembly.withConstants++
      record.decided++
      const equal = isDeepStrictEqual(r.after.value, expected)
      if (equal) record.agreed++
      else record.different++
      if (!isDeepStrictEqual(r.before.value, r.after.value)) record.changed++
      else record.stable++
      audits.push({
        commit,
        path,
        fn,
        args,
        expected,
        equal,
        before: r.before.value,
        after: r.after.value,
      })
    }
  }
}
const sum = (
  k: 'direct' | 'literal' | 'paired' | 'decided' | 'agreed' | 'different' | 'changed' | 'stable',
) => records.reduce((n, r) => n + r[k], 0)
const count = (k: 'extracted' | 'literal' | 'paired' | 'decided' | 'changed') =>
  records.filter((r) => r[k] > 0).length
const unique = (k: 'extracted' | 'literal' | 'paired' | 'decided' | 'changed' | null) =>
  new Set(records.filter((r) => !k || r[k] > 0).map((r) => r.commit)).size
const metrics = {
  end,
  base,
  excludedDemo: earlier ? null : training,
  window: history.length,
  fixes: fixes.length,
  changes: commits.length,
  commitsWithModifiedTypeScript: unique(null),
  commitsWithExtraction: unique('extracted'),
  commitsWithLiteralTest: unique('literal'),
  commitsWithPairedTest: unique('paired'),
  commitsWithReplay: unique('decided'),
  commitsWithChangedResult: unique('changed'),
  files: records.length,
  adjacentSpec: records.filter((r) => r.spec).length,
  extractedFiles: count('extracted'),
  filesWithLiteralTest: count('literal'),
  pairedFiles: count('paired'),
  replayedFiles: count('decided'),
  direct: sum('direct'),
  literal: sum('literal'),
  paired: sum('paired'),
  decided: sum('decided'),
  agreed: sum('agreed'),
  different: sum('different'),
  changed: sum('changed'),
  stable: sum('stable'),
  assembly,
}
console.log(metrics)
mkdirSync('artifacts', { recursive: true })
const data = JSON.stringify({ metrics, commits, records }, null, 2) + '\n'
const suffix = earlier ? '-earlier' : ''
writeFileSync('artifacts/field' + suffix + '.json', data)
writeFileSync('artifacts/upstream' + suffix + '.json', JSON.stringify(audits, null, 2) + '\n')
if (process.argv.includes('--record')) writeFileSync('bench/field' + suffix + '.json', data)
