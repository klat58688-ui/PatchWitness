import { writeFileSync, mkdirSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { referenceCases, sha } from './oracle'
import { report, type Observation } from './metrics'
import { extract } from '../src/core/extract'
import { loadEngine, runPair } from '../src/core/replay'
import { lifetime, verifyKey } from '../src/core/keyproof'
import { check, probePool } from '../src/core/values'
import { planProbes } from '../src/core/alternatives'
import fixtures from './signatures.json'
import type { Pair, Value } from '../src/core/types'

function wrongPrediction(x: Value): Value {
  if (typeof x === 'boolean') return !x
  if (typeof x === 'string') return x.length ? x.slice(0, -1) : 'x'
  if (typeof x === 'number') return Math.abs(x) > Number.MAX_SAFE_INTEGER ? 0 : x > 0 ? x - 1 : x + 1
  if (Array.isArray(x)) return x.length ? x.slice(1) : [0]
  if (x === null) return 0
  return Object.keys(x).length ? {} : { missing: true }
}

const engine = await loadEngine()
const items: Observation[] = []
const taskRows = []
const probes = []
const omitted: Record<string, number> = {}
const responses = { correct: 0, incorrect: 0, falseRevision: 0, falseAcceptance: 0, inconclusiveEach: 0 }
const fresh = {
  eligible: 0,
  offered: 0,
  exact: 0,
  noReference: 0,
  different: 0,
  contrasts: 0,
  validated: 0,
  unconfirmed: 0,
  disagreements: 0,
}
const followups: unknown[] = []
const labeled = []
let unlabeledDecisions = 0
for (const task of referenceCases()) {
  let p: Pair | undefined
  let changedSeed: Value[] | undefined, stableSeed: Value[] | undefined
  try {
    p = extract(task.before, task.after, 'test.js').find((x) => x.name === task.entry)
  } catch {
    /* counted below */
  }
  const rows: Observation[] = []
  for (const { id, input, gold, excluded } of task.probes) {
    const result = p ? runPair(engine, p, input) : null
    const row = { id, gold, result }
    items.push(row)
    rows.push(row)
    probes.push({ id, input, gold, result, excluded })
    if (!gold) {
      if (result?.before.ok && result.after.ok) unlabeledDecisions++
      omitted[excluded] = (omitted[excluded] ?? 0) + 1
      continue
    }
    responses.correct++
    responses.incorrect++
    if (!result) {
      responses.inconclusiveEach++
      continue
    }
    const purpose = isDeepStrictEqual(gold.before, gold.after) ? 'stable' : 'changed'
    const good = check({ args: input, ...gold }, result, purpose)
    if (good.status === 'reproduced') {
      if (purpose === 'changed') changedSeed ??= input
      else stableSeed ??= input
    }
    // The stable-case UI uses a single prediction for both versions.
    // An incorrect changed-case answer repeats the old value on every other
    // labeled example, or supplies a perturbed after-value otherwise.
    const after =
      purpose === 'changed' && rows.length % 2 === 0 ? gold.before : wrongPrediction(gold.after)
    if (isDeepStrictEqual(after, gold.after)) throw Error('Control generation failed.')
    const wrong = check(
      { args: input, before: purpose === 'stable' ? after : gold.before, after },
      result,
      purpose,
    )
    if (good.status === 'inconclusive') responses.inconclusiveEach++
    if (good.status === 'revisit') responses.falseRevision++
    if (wrong.status === 'reproduced') responses.falseAcceptance++
  }
  const m = report(rows)
  const tests = task.probes.flatMap((x) => (x.gold ? [{ args: x.input, ...x.gold }] : []))
  if (tests.length) labeled.push({ fn: task.entry, before: task.before, after: task.after, tests })
  if (p && changedSeed && stableSeed) {
    fresh.eligible++
    const seeds: [Value[], Value[]] = [changedSeed, stableSeed]
    // The first two eligible published inputs, in test order. A reset seed
    // makes the random part of the probe pool reproducible per task.
    let state = 167
    const draw = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
    const pool = probePool(...seeds, draw)
    const [probe] = planProbes(engine, p, seeds, pool, Infinity)
    const entry = { task: task.id, seeds, probe: probe ?? null, check: 'unavailable', contrast: 'none' }
    if (probe) {
      fresh.offered++
      const { input, reading, alternative } = probe
      try {
        const label = task.audit(input)
        if (
          reading.before.ok &&
          reading.after.ok &&
          isDeepStrictEqual(label, { before: reading.before.value, after: reading.after.value })
        ) {
          fresh.exact++
          entry.check = 'exact'
        } else {
          fresh.different++
          entry.check = 'different'
        }
      } catch {
        fresh.noReference++
        entry.check = 'no reference'
      }
      if (alternative) {
        fresh.contrasts++
        try {
          const outcomes = [...seeds, input].map((x) => task.audit(x, alternative.index))
          const supported = outcomes.every((r, i) =>
            i < 2
              ? isDeepStrictEqual(r.before, r.after)
              : !isDeepStrictEqual(r.before, r.after) &&
                isDeepStrictEqual(r.after, alternative.value) &&
                reading.after.ok &&
                isDeepStrictEqual(r.before, reading.after.value),
          )
          if (supported) {
            fresh.validated++
            entry.contrast = 'confirmed'
          } else {
            fresh.disagreements++
            entry.contrast = 'different'
          }
        } catch {
          fresh.unconfirmed++
          entry.contrast = 'no reference'
        }
      }
    }
    followups.push(entry)
  }
  taskRows.push({
    id: task.id,
    name: task.entry,
    extracted: !!p,
    parseFailure: task.parseFailure,
    calls: task.seen,
    computed: task.computed,
    ...m,
  })
}
const keys = {
  signers: new Set(fixtures.map((x) => x.publicKey)).size,
  valid: 0,
  accepted: 0,
  unrelated: 0,
  otherSession: 0,
  expired: 0,
  missing: 0,
  unrelatedLinked: 0,
  otherSessionLinked: 0,
  expiredLinked: 0,
  missingUnresolved: 0,
}
for (const [i, x] of fixtures.entries()) {
  const c = { issued: 10000, expires: 10000 + lifetime, text: x.text }
  const valid = await verifyKey(c, x.signature, [x.publicKey], 11000)
  keys.valid++
  keys.unrelated++
  keys.otherSession++
  keys.expired++
  keys.missing++
  if (valid === 'linked') keys.accepted++
  if (
    (await verifyKey(c, x.signature, [fixtures[(i + 2) % fixtures.length].publicKey], 11000)) ===
    'linked'
  )
    keys.unrelatedLinked++
  if (
    (await verifyKey({ ...c, text: fixtures[i ^ 1].text }, x.signature, [x.publicKey], 11000)) ===
    'linked'
  )
    keys.otherSessionLinked++
  if ((await verifyKey(c, x.signature, [x.publicKey], c.expires)) === 'linked') keys.expiredLinked++
  if ((await verifyKey(c, x.signature, [], 11000)) === 'unavailable') keys.missingUnresolved++
}

const summary = {
  dataset: 'BigCode HumanEvalPack / JavaScript',
  sha256: sha,
  tasks: taskRows.length,
  calls: taskRows.reduce((a, x) => a + x.calls, 0),
  computed: taskRows.reduce((a, x) => a + x.computed, 0),
  testParseFailures: taskRows.filter((x) => x.parseFailure).length,
  extracted: taskRows.filter((x) => x.extracted).length,
  tasksWithLiteralInput: taskRows.filter((x) => x.total).length,
  tasksWithReference: taskRows.filter((x) => x.changed + x.stable > 0).length,
  tasksWithDecision: taskRows.filter((x) => x.decided).length,
  tasksWithBothReferenceLabels: taskRows.filter((x) => x.changed && x.stable).length,
  tasksWithBothCorrect: taskRows.filter((x) => x.hit && x.trueStable).length,
  tasksWithChange: taskRows.filter((x) => x.changed).length,
  tasksDetected: taskRows.filter((x) => x.hit).length,
  inputs: report(items),
  omitted,
  unlabeledDecisions,
  responses,
  keys,
  fresh,
}
console.log(JSON.stringify(summary, null, 2))
mkdirSync('artifacts', { recursive: true })
const output = (path: string, val: unknown) => writeFileSync(path, JSON.stringify(val, null, 2) + '\n')
output('artifacts/measured.json', summary)
output('artifacts/tasks.json', taskRows)
output('artifacts/followups.json', followups)
const lines = labeled.map((x) => JSON.stringify(x)).join('\n') + '\n'
writeFileSync('artifacts/comparable.jsonl', lines)
writeFileSync('artifacts/cases.jsonl', probes.map((x) => JSON.stringify(x)).join('\n') + '\n')
if (process.argv.includes('--record')) {
  output('bench/results.json', summary)
  output('bench/tasks.json', taskRows)
  output('bench/followups.json', followups)
  writeFileSync('bench/comparable.jsonl', lines)
}
