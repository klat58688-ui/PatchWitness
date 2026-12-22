import type { Value, Reading } from './types'
import { equal } from './values'

export type Gold = { before: Value; after: Value }
export type Observation = { id: string; gold: Gold | null; result: Reading | null }
export function metrics(rows: Observation[], same: typeof equal = equal) {
  const m = {
    total: rows.length,
    noReference: 0,
    changed: 0,
    stable: 0,
    hit: 0,
    miss: 0,
    falseChange: 0,
    trueStable: 0,
    abstainChanged: 0,
    abstainStable: 0,
    exact: 0,
    decided: 0,
  }
  for (const { gold, result } of rows) {
    if (!gold) {
      m.noReference++
      continue
    }
    const change = !same(gold.before, gold.after)
    if (change) m.changed++
    else m.stable++
    if (!result?.before.ok || !result.after.ok) {
      if (change) m.abstainChanged++
      else m.abstainStable++
      continue
    }
    m.decided++
    if (same(gold.before, result.before.value) && same(gold.after, result.after.value)) m.exact++
    const observed = !same(result.before.value, result.after.value)
    if (change) {
      if (observed) m.hit++
      else m.miss++
    } else {
      if (observed) m.falseChange++
      else m.trueStable++
    }
  }
  return m
}

export const rate = (n: number, d: number) => (d === 0 ? null : Math.round((n * 10000) / d) / 100)
export function report(rows: Observation[], same: typeof equal = equal) {
  const m = metrics(rows, same)
  return {
    ...m,
    coveragePct: rate(m.decided, m.changed + m.stable),
    accuracyPct: rate(m.hit + m.trueStable, m.decided),
    detectionIncludingAbstentionsPct: rate(m.hit, m.changed),
    agreementIncludingAbstentionsPct: rate(m.hit + m.trueStable, m.changed + m.stable),
    exactPct: rate(m.exact, m.decided),
    falseChangePct: rate(m.falseChange, m.trueStable + m.falseChange),
    missedChangePct: rate(m.miss, m.hit + m.miss),
  }
}
