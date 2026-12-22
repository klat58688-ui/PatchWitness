import type { SuiteRow, Guess, Value, Reading, BlindTask } from './types'
import { validate, equal } from './values'
import { report, type Observation } from './metrics'

export const exampleRow: SuiteRow = {
  fn: 'fee',
  before: 'function fee(x) {return x > 50 ? 0 : 5}',
  after: 'function fee(x) {return x >= 50 ? 0 : 5}',
  tests: [
    { args: [50], before: 5, after: 0 },
    { args: [49], before: 5, after: 5 },
  ],
}

function exact(x: unknown, fields: string[]) {
  return (
    x &&
    typeof x === 'object' &&
    !Array.isArray(x) &&
    Object.keys(x).length === fields.length &&
    fields.every((k) => Object.hasOwn(x, k))
  )
}
// Reference data can contain integer magnitudes the runner must decline.
// Accept the label as parsed JSON but never widen the guest's supported range.
function reference(v: Value, depth = 0, budget = { size: 0 }) {
  if (++budget.size > 1200 || depth > 12) throw Error()
  if (typeof v === 'number') {
    if (!Number.isFinite(v) || Object.is(v, -0)) throw Error()
  } else if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) {
      if (['__proto__', 'prototype', 'constructor'].includes(k) || k.length > 512) throw Error()
      reference(x, depth + 1, budget)
    }
  } else validate(v)
}
function parseTest(t: Guess) {
  if (
    !exact(t, ['args', 'before', 'after']) ||
    !Array.isArray(t.args) ||
    !t.args.length ||
    t.args.length > 8 ||
    JSON.stringify(t).length > 16384
  )
    throw Error()
  for (const v of [t.args, t.before, t.after]) reference(v)
}
export function parseSuite(raw: string): SuiteRow[] {
  if (raw.length > 5000000) throw Error('Use a JSONL file no larger than 5 MB.')
  const lines = raw.trim().split(/\r?\n/)
  if (!raw.trim() || lines.length > 200)
    throw Error('Include 1 to 200 rows, one function pair per line.')
  let count = 0
  const tasks = lines.map((s, i) => {
    try {
      const row: SuiteRow = JSON.parse(s)
      if (
        !exact(row, ['fn', 'before', 'after', 'tests']) ||
        typeof row.fn !== 'string' ||
        !/^[a-zA-Z_$][\w$]{0,79}$/.test(row.fn)
      )
        throw Error()
      for (const body of [row.before, row.after])
        if (typeof body !== 'string' || !body.trim() || body.length > 200000) throw Error()
      if (!Array.isArray(row.tests) || !row.tests.length || row.tests.length > 100) throw Error()
      row.tests.forEach(parseTest)
      count += row.tests.length
      return row
    } catch {
      throw Error('Check the fields and JSON values on line ' + (i + 1) + '.')
    }
  })
  if (count > 1500) throw Error('Use up to 1,500 input pairs in one run.')
  return tasks
}
export type SuiteReport = {
  rows: number
  failedBatches: number
  counts: ReturnType<typeof report>
  differences: { row: number; test: number; reason: string }[]
}

export async function measureSuite(
  rows: SuiteRow[],
  bundled: boolean,
  run: (data: BlindTask[]) => Promise<(Reading | null)[][]>,
  progress: (n: number) => void,
  signal: AbortSignal,
): Promise<SuiteReport> {
  const chunks = bundled ? 6 : 1
  const observations: Observation[] = []
  const differences: SuiteReport['differences'] = []
  let failedBatches = 0
  for (let cursor = 0; cursor < rows.length; cursor += chunks) {
    signal.throwIfAborted()
    const subset = rows.slice(cursor, cursor + chunks)
    // Expected results stay on the host side of this boundary.
    const blind = subset.map(({ fn, before, after, tests }) => ({
      fn,
      before,
      after,
      inputs: tests.map((t) => t.args),
    }))
    let seen: (Reading | null)[][] = []
    try {
      seen = await run(blind)
    } catch {
      failedBatches++
    }
    signal.throwIfAborted()
    subset.forEach(({ tests }, i) =>
      tests.forEach(({ before, after }, j) => {
        const row = cursor + i + 1,
          test = j + 1
        const result = seen[i]?.[j] ?? null
        observations.push({ id: row + '/' + test, gold: { before, after }, result })
        const reason = !seen.length
          ? 'worker unavailable'
          : !result
            ? 'function unavailable'
            : !result.before.ok
              ? result.before.reason
              : !result.after.ok
                ? result.after.reason
                : !equal(before, result.before.value) || !equal(after, result.after.value)
                  ? 'different output'
                  : ''
        if (reason) differences.push({ row, test, reason })
      }),
    )
    progress(observations.length)
    if (failedBatches >= 3)
      throw Error('Three batches were unavailable. Stopped without reporting a partial accuracy rate.')
  }
  return { rows: rows.length, failedBatches, counts: report(observations), differences }
}
