import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseSuite, measureSuite, exampleRow } from '../src/core/suite'
import { loadEngine, runPair } from '../src/core/replay'
import { extract } from '../src/core/extract'
import results from '../bench/results.json'

test('The browser fixture contains every labeled case from the audit', () => {
  const suite = parseSuite(readFileSync('bench/comparable.jsonl', 'utf8'))
  assert.equal(suite.length, results.tasksWithReference)
  assert.equal(
    suite.reduce((n, x) => n + x.tests.length, 0),
    results.inputs.changed + results.inputs.stable,
  )
})

test('Dataset ingestion admits only explicitly scoped arguments and labels', () => {
  for (const entry of [
    { ...exampleRow, name: 'applicant' },
    { ...exampleRow, tests: [] },
    { ...exampleRow, tests: [{ args: [], before: 1, after: 1 }] },
    { ...exampleRow, tests: [{ ...exampleRow.tests[0], decision: true }] },
    { ...exampleRow, tests: Array(101).fill(exampleRow.tests[0]) },
    { ...exampleRow, fn: 'unexpected name' },
  ])
    assert.throws(() => parseSuite(JSON.stringify(entry)))
  assert.throws(() => parseSuite('{}\nmalformed\n'))
  assert.throws(() => parseSuite(Array(201).fill(JSON.stringify(exampleRow)).join('\n')))
  assert.throws(() => parseSuite('x'.repeat(5000001)))
})
test('Expected answers are withheld from the sandbox, and the exported report contains no samples', async () => {
  const q = await loadEngine()
  const tasks = parseSuite(JSON.stringify(exampleRow))
  let seen = 0
  const x = await measureSuite(
    tasks,
    false,
    async (batch) => {
      assert.deepEqual(Object.keys(batch[0]).sort(), ['after', 'before', 'fn', 'inputs'])
      return batch.map((r) => r.inputs.map((a) => runPair(q, extract(r.before, r.after)[0], a)))
    },
    (n) => {
      seen = n
    },
    new AbortController().signal,
  )
  assert.equal(seen, 2)
  assert.equal(x.counts.exact, 2)
  assert.equal(x.counts.hit, 1)
  assert.equal(x.counts.trueStable, 1)
  assert.doesNotMatch(JSON.stringify(x), /fee|args|function|50|49/)
})
test('An unavailable task contributes abstentions, with no hidden success', async () => {
  const x = await measureSuite(
    [exampleRow],
    false,
    async () => [[null, null]],
    () => {},
    new AbortController().signal,
  )
  assert.equal(x.counts.total, 2)
  assert.equal(x.counts.decided, 0)
  assert.equal(x.counts.accuracyPct, null)
  assert.equal(x.differences.length, 2)
})
test('Cancelling a dataset run cannot publish partial measurements', async () => {
  const c = new AbortController()
  await assert.rejects(
    measureSuite(
      [exampleRow],
      false,
      async () => {
        c.abort()
        return [[null, null]]
      },
      () => assert.fail(),
      c.signal,
    ),
    /abort/i,
  )
})
