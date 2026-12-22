import { parse } from '@babel/parser'
import type { Node } from '@babel/types'
import type { QuickJSWASMModule } from 'quickjs-emscripten-core'
import type { Pair, Probe, Value } from './types'
import { runOne, runPair } from './replay'
import { equal } from './values'

export type Edit = { js: string; original: string; replacement: string }
const comparisons: Record<string, string[]> = {
  '>=': ['===', '>', '!=='],
  '<=': ['===', '<', '!=='],
  '>': ['>=', '!==', '<'],
  '<': ['<=', '!==', '>'],
  '===': ['>=', '<=', '!=='],
  '!==': ['>', '<', '==='],
  '==': ['===', '>=', '<='],
  '!=': ['!==', '>', '<'],
  '+': ['-'],
  '-': ['+'],
  '*': ['/'],
  '/': ['*'],
  '%': ['/'],
  '&&': ['||'],
  '||': ['&&'],
}
const rounding: Record<string, string[]> = {
  round: ['floor', 'ceil', 'trunc'],
  floor: ['round', 'ceil', 'trunc'],
  ceil: ['round', 'floor', 'trunc'],
  min: ['max'],
  max: ['min'],
  trunc: ['round', 'floor', 'ceil'],
}

/**
 * Produce small, readable counterfactuals in the isolated, type-erased after
 * function. Change only a parsed token. No model call, file write or global eval.
 */
export function alternatives(pair: Pair): Edit[] {
  const js = pair.afterJS
  const tree = parse(js, { sourceType: 'script', strictMode: true })
  const choices: (Edit & { priority: number })[] = []
  function edit(n: Node, i: number, j: number, repl: string) {
    const begin = n.start!,
      end = n.end!
    if (begin > i || end < j || end - begin > 90 || i < 0 || i >= j) return
    const original = js.slice(begin, end)
    if (/[\n\r]/.test(original) || original.includes('/*') || original.includes('//')) return
    const replacement = js.slice(begin, i) + repl + js.slice(j, end)
    if (original === replacement) return
    choices.push({
      original,
      replacement,
      js: js.slice(0, i) + repl + js.slice(j),
      priority: Number(pair.beforeJS.includes(original)),
    })
  }
  function visit(n: Node) {
    if (choices.length >= 48) return
    if (n.type === 'BinaryExpression' || n.type === 'LogicalExpression') {
      const start = n.left.end!,
        middle = js.slice(start, n.right.start!)
      const i = start + middle.indexOf(n.operator)
      // Comments and parenthesized operands may contain other operator text.
      if (middle.trim() === n.operator)
        for (const op of comparisons[n.operator] ?? []) edit(n, i, i + n.operator.length, op)
    }
    if (
      n.type === 'CallExpression' &&
      n.callee.type === 'MemberExpression' &&
      !n.callee.computed &&
      n.callee.object.type === 'Identifier' &&
      n.callee.object.name === 'Math' &&
      n.callee.property.type === 'Identifier'
    ) {
      const p = n.callee.property
      if (Object.hasOwn(rounding, p.name))
        for (const op of rounding[p.name]) edit(n, p.start!, p.end!, op)
    }
    for (const [key, field] of Object.entries(n)) {
      if (key === 'loc' || key === 'extra' || key.endsWith('Comments')) continue
      if (['ForStatement', 'WhileStatement', 'DoWhileStatement'].includes(n.type) && key !== 'body')
        continue
      for (const x of Array.isArray(field) ? field : [field])
        if (x && typeof x === 'object' && typeof x.type === 'string') visit(x)
    }
  }
  visit(tree.program)
  return choices.sort((a, b) => a.priority - b.priority).slice(0, 12)
}

/**
 * Search for a modified after-version that agrees with both original tests but
 * returns a different supported value on a third input. A witness always has
 * three actual replays. A lack of witnesses says nothing about test quality.
 */
export function planProbes(
  q: QuickJSWASMModule,
  pair: Pair,
  seeds: [Value[], Value[]],
  pool: Value[][],
  limitMs = 1550,
): Probe[] {
  const until = performance.now() + limitMs
  const valid: Probe[] = []
  const hits: Probe[] = []
  // Up to 12 edits × (2 seed runs + 8 nearby inputs). The old 48-run
  // shortcut favored early edits even when plenty of wall time remained.
  try {
    for (const input of pool.slice(0, 8)) {
      if (seeds.some((s) => equal(s, input)) || valid.some((p) => equal(p.input, input))) continue
      const reading = runPair(q, pair, input)
      if (reading.before.ok && reading.after.ok) valid.push({ input, reading })
      if (performance.now() > until) return valid
    }
    if (!valid.length) return valid
    const expected = seeds.map((x) => runOne(q, pair.afterJS, pair.name, x))
    if (expected.some((x) => !x.ok)) return valid
    for (const [index, option] of alternatives(pair).entries()) {
      if (performance.now() > until) break
      const fits = seeds.every((x, i) => {
        if (performance.now() > until) return false
        const baseline = expected[i]
        const candidate = runOne(q, option.js, pair.name, x)
        return candidate.ok && baseline.ok && equal(baseline.value, candidate.value)
      })
      if (!fits) continue
      for (const item of valid) {
        if (item.alternative || !item.reading.after.ok) continue
        if (performance.now() > until) break
        const response = runOne(q, option.js, pair.name, item.input)
        if (!response.ok || equal(response.value, item.reading.after.value)) continue
        item.alternative = {
          original: option.original,
          replacement: option.replacement,
          value: response.value,
          index,
        }
        hits.push(item)
        break
      }
      if (hits.length === 2) break
    }
  } catch {
    /* A regular fresh input is still useful. */
  }
  return [...hits, ...valid.filter((x) => !x.alternative)]
}
