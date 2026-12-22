/**
 * Same-pool comparison of three ways to choose one follow-up. Keep the two
 * seeds, proposed input pool, capped edit list and evidence criteria fixed.
 * The evaluator uses V8 to enumerate all combinations independently, including
 * those that the interactive search may have skipped for budget reasons.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { isDeepStrictEqual as same } from 'node:util'
import { referenceCases, sha } from './oracle'
import { extract } from '../src/core/extract'
import { loadEngine, runPair } from '../src/core/replay'
import { probePool, validate } from '../src/core/values'
import { alternatives, planProbes } from '../src/core/alternatives'
import type { Pair, Value } from '../src/core/types'

const engine = await loadEngine()
const rows = []
let seedUnavailable = 0,
  referenceUnavailable = 0,
  mutantUnavailable = 0
for (const task of referenceCases()) {
  let pair: Pair | undefined
  try {
    pair = extract(task.before, task.after, 'test.js').find((p) => p.name === task.entry)
  } catch {
    continue
  }
  if (!pair) continue
  const seeds: [Value[] | null, Value[] | null] = [null, null]
  for (const { input, gold } of task.probes) {
    if (!gold) continue
    const pos = same(gold.before, gold.after) ? 1 : 0
    if (seeds[pos]) continue
    const r = runPair(engine, pair, input)
    if (
      r.before.ok &&
      r.after.ok &&
      same(r.before.value, gold.before) &&
      same(r.after.value, gold.after)
    )
      seeds[pos] = input
    if (seeds[0] && seeds[1]) break
  }
  if (!seeds[0] || !seeds[1]) continue
  const chosen: [Value[], Value[]] = [seeds[0], seeds[1]]
  let state = 167
  const pool = probePool(
    ...chosen,
    () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296,
  )
  const planned = planProbes(engine, pair, chosen, pool, Infinity)
  const edits = alternatives(pair)
  const fitting = edits.flatMap((_, edit) => {
    try {
      const works = chosen.every((seed) => {
        const { before, after } = task.audit(seed, edit)
        validate(after)
        return same(before, after)
      })
      return works ? [edit] : []
    } catch {
      seedUnavailable++
      return []
    }
  })
  const valid = pool.filter((input) => planned.some((p) => same(input, p.input)))
  const candidates = valid.map((input) => {
    const probe = planned.find((p) => same(p.input, input))!
    const displayed = probe.alternative?.index
    const { before, after } = probe.reading
    const separates: number[] = []
    let usable = false
    try {
      const gold = task.audit(input)
      usable = before.ok && after.ok && same(gold.before, before.value) && same(gold.after, after.value)
      if (usable)
        for (const idx of fitting) {
          try {
            const result = task.audit(input, idx)
            validate(result.after)
            if (same(result.before, gold.after) && !same(result.before, result.after))
              separates.push(idx)
          } catch {
            mutantUnavailable++
          }
        }
    } catch {
      /* no V8 reference for this new input */
    }
    if (!usable) referenceUnavailable++
    return { input, usable, separates, displayed: displayed ?? null }
  })
  const index = candidates.findIndex((x) => planned.length && same(x.input, planned[0].input))
  const shown = candidates[index]
  const count = candidates.filter((x) => x.separates.length).length
  const selected = !!shown?.separates.length
  const witnessed = !!shown && shown.displayed !== null && shown.separates.includes(shown.displayed)
  const first = !!candidates[0]?.separates.length
  const uniform = candidates.length ? count / candidates.length : 0
  rows.push({
    task: task.id,
    seeds,
    edits: edits.length,
    fitting,
    candidates,
    index,
    selected,
    witnessed,
    first,
    uniform,
  })
}
const n = rows.length
const selected = rows.filter((r) => r.selected).length
const first = rows.filter((r) => r.first).length
const uniform = rows.reduce((s, r) => s + r.uniform, 0)
const pct = (v: number) => Math.round((10000 * v) / n) / 100
const summary = {
  sha256: sha,
  eligible: n,
  candidates: rows.reduce((s, r) => s + r.candidates.length, 0),
  tasksWithOpportunity: rows.filter((r) => r.uniform > 0).length,
  witnessed: rows.filter((r) => r.witnessed).length,
  first,
  firstPct: pct(first),
  uniformExpected: Number(uniform.toFixed(3)),
  uniformExpectedPct: pct(uniform),
  selected,
  selectedPct: pct(selected),
  selectedOnly: rows.filter((r) => r.selected && !r.first).length,
  firstOnly: rows.filter((r) => !r.selected && r.first).length,
  seedUnavailable,
  referenceUnavailable,
  mutantUnavailable,
}
console.log(summary)
const data = JSON.stringify({ summary, rows }, null, 2) + '\n'
mkdirSync('artifacts', { recursive: true })
writeFileSync('artifacts/contrast.json', data)
if (process.argv.includes('--record')) {
  writeFileSync('bench/contrast.json', data)
  writeFileSync('bench/contrast-summary.json', JSON.stringify(summary, null, 2) + '\n')
}
