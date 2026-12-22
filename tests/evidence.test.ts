import assert from 'node:assert/strict'
import test from 'node:test'
import { extract } from '../src/core/extract'
import { loadEngine, runPair } from '../src/core/replay'
import { parsePR } from '../src/core/github'
import { check } from '../src/core/values'
import { samples, sampleWork } from '../src/core/samples'
import type { Finding, Work, Pair, Value } from '../src/core/types'
import { packet, parsePacket, privateSummary, recheck } from '../src/core/receipt'
import { challengeFor, lifetime, verifyKey } from '../src/core/keyproof'
import { report } from '../bench/metrics'
import fixtures from '../bench/signatures.json'

const q = await loadEngine()
const s = samples[0]
const work = sampleWork(s, extract(s.before, s.after))
const remote: Work = {
  ...work,
  source: {
    type: 'github',
    pr: parsePR('https://github.com/example/example/pull/73'),
    path: 'lib/fee.ts',
    head: '1'.repeat(40),
    blob: '2'.repeat(40),
    opener: { login: 'test-only-public-login', id: 17731 },
    project: 'https://devspot.app/projects/optional-example',
  },
}
const findings: Finding[] = [
  check(s.changed, runPair(q, work.pair, s.changed.args), 'changed'),
  check(s.stable, runPair(q, work.pair, s.stable.args), 'stable'),
]
const runner = async (p: Pair, inputs: Value[][]) => inputs.map((x) => runPair(q, p, x))

test('A participant-approved minimal note omits source, revision, account and inputs by default', () => {
  const text = privateSummary(remote, findings, true, true, 'I worked on the boundary case.', true)
  assert.match(text, /Revisions were made/)
  assert.match(text, /Guided examples/)
  assert.match(text, /I worked on the boundary case/)
  assert.match(text, /No hiring recommendation/)
  assert.doesNotMatch(text, /https:|17731|test-only|threshold|shippingFee|49|50/)
  const regular = privateSummary(remote, findings, false, false, '')
  assert.doesNotMatch(regular, /key|[Ss]ignature|revision|context/i)
})

test('The replay packet can reproduce observations without importing a verdict or context', async () => {
  for (const w of [work, remote, { ...work, source: { type: 'local' } as const }]) {
    const raw = JSON.stringify(await packet(w, findings))
    assert.doesNotMatch(
      raw,
      /threshold|test-only|opener|17731|optional-example|signature|approved|reproduced|keyLinked|reading/,
    )
    assert.deepEqual(await recheck(parsePacket(raw), w, runner), findings)
  }
})
test('A changed prediction is evaluated again rather than trusted', async () => {
  const x = parsePacket(JSON.stringify(await packet(work, findings)))
  x.predictions[0].after = 7
  assert.deepEqual(
    (await recheck(x, work, runner)).map((y) => y.status),
    ['revisit', 'reproduced'],
  )
})
test('An altered source or fingerprint stops replay before code runs', async () => {
  const rec = await packet(work, findings)
  const stop = async () => {
    throw Error('Unexpected invocation')
  }
  await assert.rejects(recheck(rec, remote, stop), /source does not match/)
  await assert.rejects(
    recheck({ ...rec, fingerprint: '0'.repeat(64) }, work, stop),
    /function has changed/,
  )
  await assert.rejects(
    recheck(rec, { ...work, pair: { ...work.pair, after: 'modified' } }, stop),
    /function has changed/,
  )
})
test('Only the narrow replay format is accepted', async () => {
  const r = await packet(remote, findings)
  for (const patch of [
    { code: 'foo' },
    { schema: 'other' },
    { status: 'verified' },
    { fingerprint: 'wrong' },
    { fn: 'not valid' },
    { source: { kind: 'sample', id: 'missing' } },
    { source: { ...r.source, url: 'http://example.test' } },
    { source: { ...r.source, login: 'unrequested' } },
    { predictions: [] },
    { predictions: [s.stable, s.stable] },
    { predictions: [{ ...s.changed, score: 10 }] },
    { predictions: [{ ...s.changed, args: [] }] },
    { predictions: [{ ...s.changed, args: Array(9).fill(1) }] },
    { predictions: [{ ...s.changed, args: [{ prototype: 'x' }] }] },
  ]) {
    assert.throws(() => parsePacket(JSON.stringify({ ...r, ...patch })))
  }
  assert.throws(() => parsePacket('a'.repeat(90001)))
  assert.throws(() => parsePacket('incomplete'))
})

test('Fresh prompts bind public source and answers without exposing the literal responses', async () => {
  const a = await challengeFor(remote, findings, 1000),
    b = await challengeFor(remote, findings, 1000)
  assert.notEqual(a.text, b.text)
  assert.equal(a.expires - a.issued, lifetime)
  assert.match(a.text, /Opener account ID: 17731/)
  assert.match(a.text, /Function: shippingFee/)
  assert.match(a.text, /File path \(JSON\): "lib\/fee.ts"/)
  assert.doesNotMatch(a.text, /threshold|test-only-public-login|optional-example|shippingFee\(50\)/)
  const c = await challengeFor(remote, [findings[0]], 1000)
  assert.notEqual(
    a.text.match(/Predictions SHA-256: .*/)?.[0],
    c.text.match(/Predictions SHA-256: .*/)?.[0],
  )
  await assert.rejects(challengeFor(work, findings))
})

test('Standard OpenSSH fixtures verify through the platform and cannot transfer between sessions', async () => {
  assert.equal(fixtures.length, 24)
  for (const [i, x] of fixtures.entries()) {
    const prompt = { text: x.text, issued: 1000, expires: 1000 + lifetime }
    const keys = [x.publicKey]
    assert.equal(await verifyKey(prompt, x.signature, keys, 1001), 'linked')
    assert.equal(await verifyKey(prompt, x.signature, [], 1001), 'unavailable')
    assert.equal(
      await verifyKey(prompt, x.signature, [fixtures[(i + 2) % fixtures.length].publicKey], 1001),
      'different-key',
    )
    assert.equal(
      await verifyKey({ ...prompt, text: fixtures[i ^ 1].text }, x.signature, keys, 1001),
      'unconfirmed',
    )
    assert.equal(await verifyKey(prompt, x.signature, keys, prompt.expires), 'expired')
    assert.equal(await verifyKey(prompt, x.signature, keys, prompt.issued - 1), 'expired')
  }
  const x = fixtures[0],
    p = { text: x.text, issued: 700, expires: 700 + lifetime }
  for (const bad of ['not a signature', x.signature.slice(0, -10), 'x'.repeat(4097)])
    assert.equal(await verifyKey(p, bad, [x.publicKey], 705), 'unconfirmed')
})

test('Benchmark denominators keep unavailable labels and abstentions visible', () => {
  const stable = { before: 2, after: 2 },
    changed = { before: 2, after: 3 }
  const m = report([
    { id: '0', gold: null, result: null },
    { id: '1', gold: changed, result: null },
    { id: '2', gold: stable, result: { before: { ok: true, value: 2 }, after: { ok: true, value: 4 } } },
    {
      id: '3',
      gold: changed,
      result: { before: { ok: true, value: 2 }, after: { ok: true, value: 2 } },
    },
    {
      id: '4',
      gold: changed,
      result: { before: { ok: true, value: 2 }, after: { ok: true, value: 3 } },
    },
  ])
  assert.equal(m.noReference, 1)
  assert.equal(m.abstainChanged, 1)
  assert.equal(m.decided, 3)
  assert.equal(m.coveragePct, 75)
  assert.equal(m.missedChangePct, 50)
  assert.equal(m.falseChangePct, 100)
  assert.equal(m.agreementIncludingAbstentionsPct, 25)
  assert.equal(report([]).accuracyPct, null)
})
