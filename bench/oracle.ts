/**
 * OFFLINE RESEARCH TOOL ONLY. V8 is an independent behavior reference for
 * this one audited, pinned publication. This path cannot accept uploaded code.
 * node:vm is not an isolation mechanism for arbitrary inputs.
 */
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { parse } from '@babel/parser'
import type { Node } from '@babel/types'
import { runInNewContext } from 'node:vm'
import type { Value } from '../src/core/types'
import type { Gold } from './metrics'
import { extract } from '../src/core/extract'
import { alternatives } from '../src/core/alternatives'

export const sha = '04c86c1fac5f33818d9187cba278ed1dfc66cc259372dd8342126aa580fb7569'
type Task = {
  task_id: string
  entry_point: string
  declaration: string
  buggy_solution: string
  canonical_solution: string
  test: string
}
function literal(node: Node): Value {
  if (node.type === 'NumericLiteral' || node.type === 'StringLiteral' || node.type === 'BooleanLiteral')
    return node.value
  if (node.type === 'NullLiteral') return null
  if (
    node.type === 'UnaryExpression' &&
    (node.operator === '-' || node.operator === '+') &&
    node.argument.type === 'NumericLiteral'
  )
    return node.operator === '-' ? -node.argument.value : node.argument.value
  if (node.type === 'ArrayExpression')
    return node.elements.map((v) => {
      if (!v) throw Error()
      return literal(v)
    })
  if (node.type === 'ObjectExpression')
    return Object.fromEntries(
      node.properties.map((p) => {
        if (p.type !== 'ObjectProperty' || p.computed) throw Error()
        return [p.key.type === 'Identifier' ? p.key.name : String(literal(p.key)), literal(p.value)]
      }),
    )
  throw Error('Computed input.')
}
function calls(d: Task) {
  const inputs = new Map<string, Value[]>()
  let seen = 0,
    computed = 0
  function walk(n: Node) {
    if (
      n.type === 'CallExpression' &&
      n.callee.type === 'Identifier' &&
      n.callee.name.toLowerCase() === d.entry_point.toLowerCase()
    ) {
      seen++
      try {
        const args = n.arguments.map((v) => literal(v))
        inputs.set(JSON.stringify(args), args)
      } catch {
        computed++
      }
    }
    for (const [k, field] of Object.entries(n)) {
      if (k === 'loc' || k === 'extra') continue
      for (const x of Array.isArray(field) ? field : [field])
        if (x && typeof x === 'object' && x.type) walk(x)
    }
  }
  walk(parse(d.test))
  return { seen, computed, inputs: [...inputs.values()] }
}

// No dynamic test expressions, network or npm modules. Run only the two reviewed
// functions in each distributed test item. Each invocation starts from scratch.
function observed(js: string, fn: string, input: Value[]): Value {
  if (
    /\b(?:require|import|process|globalThis|eval|Function|WebAssembly)\b/.test(js) ||
    !/^[a-zA-Z_]\w*$/.test(fn)
  )
    throw Error('external')
  const src = '"use strict";\n' + js + '\n;' + fn + '(...' + JSON.stringify(input) + ')'
  const out = runInNewContext(src, Object.create(null), {
    timeout: 80,
    contextCodeGeneration: { strings: false, wasm: false },
  })
  const serialize = JSON.stringify(out, (_, v) => {
    if (typeof v === 'number' && (!Number.isFinite(v) || Object.is(v, -0)))
      throw Error('non-JSON number')
    if (['function', 'undefined', 'symbol', 'bigint'].includes(typeof v)) throw Error('non-JSON')
    if (
      v &&
      typeof v === 'object' &&
      !Array.isArray(v) &&
      Object.prototype.toString.call(v) !== '[object Object]'
    )
      throw Error('non-plain')
    return v
  })
  return JSON.parse(serialize)
}

export function* referenceCases() {
  const raw = readFileSync(new URL('humanevalpack-js.jsonl', import.meta.url))
  if (createHash('sha256').update(raw).digest('hex') !== sha)
    throw Error('Fixture checksum mismatch. Stopped before reference execution.')
  const rows: Task[] = raw
    .toString('utf8')
    .trim()
    .split('\n')
    .map((x) => JSON.parse(x))
  if (rows.length !== 164) throw Error('Incomplete corpus.')
  for (const row of rows) {
    const id = row.task_id
    const before = row.declaration + row.buggy_solution
    const after = row.declaration + row.canonical_solution
    const entry =
      row.declaration
        .match(/\b(?:const|function|var|let)\s+([a-zA-Z_]\w*)/g)
        ?.map((s) => s.split(/\s+/)[1])
        .find((s) => s.toLowerCase() === row.entry_point.toLowerCase()) ?? row.entry_point
    let inputs: Value[][] = [],
      seen = 0,
      computed = 0,
      parseFailure = false
    try {
      ;({ inputs, seen, computed } = calls(row))
    } catch {
      parseFailure = true
    }
    const probes = inputs.map((input, i) => {
      let gold: Gold | null = null,
        excluded = ''
      try {
        gold = { before: observed(before, entry, input), after: observed(after, entry, input) }
      } catch (e) {
        const msg = (e as Error).message
        excluded = msg.includes('timed out')
          ? 'reference timeout'
          : msg === 'external'
            ? 'external module'
            : msg.startsWith('non-')
              ? 'non-JSON reference'
              : 'reference exception'
      }
      return { id: id + '/' + i, input, gold, excluded }
    })
    // The fresh-input audit can only evaluate a source derived here from the
    // checked-in fixture. The caller supplies data or a bounded edit index.
    const audit = (input: Value[], edit?: number): Gold => {
      if (edit === undefined)
        return { before: observed(before, entry, input), after: observed(after, entry, input) }
      const pair = extract(before, after, 'test.js').find((x) => x.name === entry)
      if (!pair) throw Error('Unavailable target')
      const chosen = alternatives(pair)[edit]
      if (!chosen) throw Error('Unknown edit')
      return { before: observed(after, entry, input), after: observed(chosen.js, entry, input) }
    }
    yield { id, entry, seen, computed, parseFailure, before, after, probes, audit }
  }
}
