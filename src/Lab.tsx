import { useState } from 'react'
import { FlaskConical, ArrowLeft, Check, ArrowUpRight, Play, ExternalLink } from 'lucide-react'
import { Arrow, Kicker, ErrorLine, Spinner, REPO, messageOf, outLink } from './ui'
import summary from '../bench/results.json'
import field from '../bench/field.json'
import earlier from '../bench/field-earlier.json'
import fixtures from '../bench/signatures.json'
import { verifyKey, lifetime } from './core/keyproof'
import { EXAMPLE_PR } from './core/github'
import { replay } from './core/client'
import { samples } from './core/samples'
import { loadSample } from './Home'
import { Suite } from './Suite'
import { Comparison } from './Comparison'

const r = summary.inputs,
  k = summary.keys
const upstream = field.metrics
const n = (x: number) => x.toLocaleString('en-US')
export function Lab({ back, verify }: { back: () => void; verify: () => void }) {
  const [testing, busy] = useState(false),
    [error, fail] = useState('')
  const [batch, setBatch] = useState(false)
  const [exploring, setExploring] = useState(false)
  const [checks, update] = useState<{ title: string; ok: boolean; detail: string }[]>([])
  async function run() {
    busy(true)
    fail('')
    update([])
    try {
      const w = await loadSample(samples[1])
      const inputs = [
        [1.005, 2],
        [1.004, 2],
        [5.015, 2],
        [1250, -2],
      ]
      const expected = [
        [1, 1.01],
        [1, 1],
        [5.01, 5.02],
        [1300, 1300],
      ]
      const readings = await replay(w.pair, inputs)
      const list = readings.map(({ before, after }, i) => ({
        title: 'round(' + inputs[i].join(', ') + ')',
        ok: before.ok && after.ok && before.value === expected[i][0] && after.value === expected[i][1],
        detail:
          before.ok && after.ok ? String(before.value) + ' → ' + String(after.value) : 'No comparison',
      }))
      const sample = fixtures[0]
      const prompt = { text: sample.text, issued: 100, expires: 100 + lifetime }
      const check = async (title: string, body: string, pub: string, now: number, expected: string) => {
        const v = await verifyKey({ ...prompt, text: body }, sample.signature, [pub], now)
        list.push({ title, ok: v === expected, detail: v.replace('-', ' ') })
      }
      await check('Matching test signature', sample.text, sample.publicKey, 200, 'linked')
      await check('Different public key', sample.text, fixtures[2].publicKey, 200, 'different-key')
      await check('Different session', fixtures[1].text, sample.publicKey, 200, 'unconfirmed')
      await check('Expired prompt', sample.text, sample.publicKey, prompt.expires, 'expired')
      update(list)
    } catch (e) {
      fail(messageOf(e))
    } finally {
      busy(false)
    }
  }
  return (
    <main className="shell page lab">
      <button className="back-link" onClick={back}>
        <ArrowLeft size={16} />
        Home
      </button>
      <Kicker>
        <FlaskConical size={16} />
        Evidence lab
      </Kicker>
      <h1 id="main-heading" tabIndex={-1}>
        What did we measure?
      </h1>
      <p className="intro">
        We compared this runner with Node’s V8 engine on published code changes. The unit is one function
        input. These numbers cannot estimate how often a person is impersonated.
      </p>
      <div className="metrics">
        <div>
          <span className="tiny">Exact output pairs</span>
          <strong>
            {n(r.exact)} <i>/ {n(r.changed + r.stable)}</i>
          </strong>
          <p>
            Both outputs agreed with V8. {r.changed + r.stable - r.decided} comparisons were
            inconclusive.
          </p>
        </div>
        <div>
          <span className="tiny">False changes</span>
          <strong>
            {r.falseChange} <i>/ {r.trueStable + r.falseChange}</i>
          </strong>
          <p>Decided inputs where V8 showed the same result in both versions.</p>
        </div>
        <div>
          <span className="tiny">Missed changes</span>
          <strong>
            {r.miss} <i>/ {r.hit + r.miss}</i>
          </strong>
          <p>Decided inputs where V8 showed a difference between versions.</p>
        </div>
      </div>
      <div className="lab-grid">
        <div className="lab-text">
          <h2>
            From {summary.tasks} tasks to {n(r.decided)} comparisons
          </h2>
          <p>
            We used the complete JavaScript split of{' '}
            <a className="link" {...outLink('https://github.com/bigcode-project/octopack')}>
              BigCode HumanEvalPack <ExternalLink size={13} />
            </a>
            . We found {n(summary.calls)} calls, set aside {summary.computed} with computed arguments and
            removed {summary.calls - summary.computed - r.total} duplicates within tasks.
          </p>
          <p>
            Of {n(r.total)} distinct inputs, {r.noReference} lacked two comparable reference outputs.{' '}
            {summary.omitted['reference timeout']} timed out, {summary.omitted['reference exception']}{' '}
            raised exceptions, {summary.omitted['non-JSON reference']} produced non-JSON values and{' '}
            {summary.omitted['external module']} required an external module. Those inputs have no
            accuracy label.
          </p>
          <div className="table-wrap">
            <table>
              <caption>QuickJS replay against V8 reference labels</caption>
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Changed</th>
                  <th>Stable</th>
                  <th>Inconclusive</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th>Changed</th>
                  <td>{r.hit}</td>
                  <td>{r.miss}</td>
                  <td>{r.abstainChanged}</td>
                </tr>
                <tr>
                  <th>Stable</th>
                  <td>{r.falseChange}</td>
                  <td>{r.trueStable}</td>
                  <td>{r.abstainStable}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            On inputs with a reference label, coverage was {r.coveragePct}%. Two inputs involved numbers
            outside the safe integer range. Of the {summary.tasks} tasks, {summary.tasksWithDecision} had
            at least one decision and {summary.tasksWithBothCorrect} demonstrated both behaviors on
            published inputs. Inputs within a task are correlated.
          </p>
          <h2>Can a third input teach us anything?</h2>
          <p>
            We took the first correctly replayed change and control in each of {summary.fresh.eligible}{' '}
            eligible tasks. Using a fixed random seed, the runner proposed {summary.fresh.offered} new
            inputs. V8 agreed on both outputs for {summary.fresh.exact}. In {summary.fresh.contrasts}{' '}
            tasks it also found an alternative expression that passed both tests but differed on the new
            input. A separate V8 replay confirmed {summary.fresh.validated} of those contrasts.
          </p>
          <p>
            A fresh input may be outside the intended domain. Reject it freely, explain the constraint or
            choose another. The application never rates how quickly someone replies.
          </p>
          <h2>How often does real code fit?</h2>
          <p>
            We also audited {upstream.changes} fix commits in{' '}
            <a {...outLink('https://github.com/toss/es-toolkit')} className="link">
              es-toolkit
            </a>
            , excluding the demo. We isolated changes in {upstream.commitsWithExtraction} commits. Only{' '}
            {upstream.commitsWithReplay} had an adjacent test with a direct, supported literal assertion
            that replayed on both versions. The study used local Git snapshots and optional helpers.
          </p>
          <p>
            Of {upstream.literal} distinct literal assertions, {upstream.decided} ran on both sides. The
            new outputs matched {upstream.agreed} expected values. The other{' '}
            {upstream.literal - upstream.decided} assertions produced no comparison. We refined
            dependency handling on this set. Complex imports, callbacks and application state limit
            coverage.
          </p>
          <h2>What about false flags?</h2>
          <p>
            For each labeled input we tested an exact prediction and a scripted wrong one. The runner
            asked for revision on {summary.responses.falseRevision} of {n(r.decided)} decided correct
            predictions and accepted {summary.responses.falseAcceptance} of {n(r.decided)} decided
            incorrect predictions. Each group had {summary.responses.inconclusiveEach} inconclusive
            results.
          </p>
          <p>
            We used these public examples during development. False flags for real candidates, effects of
            coaching and disparities across groups remain unmeasured. A collaborator can understand
            another person’s change.
          </p>
          <h2>Signing-key checks</h2>
          <p>
            Across {k.signers} synthetic Ed25519 key pairs, {k.accepted} of {k.valid} valid OpenSSH
            signatures linked. Of {k.unrelated + k.otherSession + k.expired} wrong-key, other-session or
            expired cases, {k.unrelatedLinked + k.otherSessionLinked + k.expiredLinked} linked. All{' '}
            {k.missingUnresolved} missing-key cases were left unresolved. A shared or borrowed key can
            still sign.
          </p>
          <Comparison blocked={testing || batch} onBusy={setExploring} />
          <h2>Does the same method work on other fixes?</h2>
          <p>
            We repeated the audit on the preceding {earlier.metrics.window} commits from the same
            library. The two windows do not overlap. Of {earlier.metrics.changes} fixes,{' '}
            {earlier.metrics.commitsWithReplay} yielded replays. Both versions ran for{' '}
            {earlier.metrics.decided} of {earlier.metrics.literal} literal assertions. The new outputs
            matched {earlier.metrics.agreed} upstream expectations. Only {earlier.metrics.changed} of the
            replays showed a changed result.
          </p>
          <p>
            Upstream tests label the new output only. The two windows can exercise the same functions, so
            they tell us about coverage in one library. For other projects, try a local dataset.
          </p>
          <h2>Reproduce the full run</h2>
          <p>
            In the source directory, use Node 24 with the locked packages and run the following commands.
            The benchmark reads a pinned local fixture. These are project measurements, with no official
            contest dataset or score implied.
          </p>
          <pre className="note command">
            {'npm ci --ignore-scripts\nnpm run bench\nnpm run contrast'}
          </pre>
          {REPO && (
            <a className="link" {...outLink(REPO + '/tree/main/bench')}>
              See inputs and results <ArrowUpRight size={15} />
            </a>
          )}
        </div>
        <aside className="lab-side card">
          <Kicker>Local self-test</Kicker>
          <h2>Check this device</h2>
          <p>
            Replay four cases from{' '}
            <a {...outLink(EXAMPLE_PR)} className="link">
              es-toolkit #2248
            </a>{' '}
            and four synthetic signature checks. Everything is bundled.
          </p>
          <button className="btn primary full" disabled={testing || batch || exploring} onClick={run}>
            {testing ? <Spinner /> : <Play size={15} fill="currentColor" />}
            {testing ? 'Checking…' : checks.length ? 'Run again' : 'Run 8 checks'}
          </button>
          <ErrorLine message={error} />
          {checks.length > 0 && (
            <section className="check-results" aria-live="polite">
              <h3>
                {checks.filter((c) => c.ok).length} / {checks.length} as expected
              </h3>
              {checks.map((x) => (
                <div key={x.title}>
                  <span>{x.title}</span>
                  <span className={x.ok ? 'correct' : ''}>
                    {x.ok && <Check size={14} />}
                    {x.detail}
                  </span>
                </div>
              ))}
              {checks.some((c) => !c.ok) && (
                <p className="help">
                  Some browsers lack Ed25519 support. Unavailable checks have no effect on a work sample.
                </p>
              )}
            </section>
          )}
          <hr />
          <Suite blocked={testing || exploring} onBusy={setBatch} />
          <hr />
          <button
            className="link"
            onClick={() => {
              document.getElementById('comparison-title')?.focus({ preventScroll: true })
              document.getElementById('comparison-title')?.scrollIntoView({ block: 'start' })
            }}
          >
            Compare follow-up strategies <Arrow />
          </button>
          <hr />
          <button className="link" onClick={verify}>
            Recheck a saved interview <Arrow />
          </button>
        </aside>
      </div>
    </main>
  )
}
