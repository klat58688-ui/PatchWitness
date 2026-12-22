import { useState } from 'react'
import { FlaskConical, Play } from 'lucide-react'
import summary from '../bench/contrast-summary.json'
import { inspect, findProbes, replay } from './core/client'
import { equal, probePool, json } from './core/values'
import type { Probe, Value } from './core/types'
import { bundled } from './Suite'
import { ErrorLine, messageOf, Spinner, Notice } from './ui'

type Example = { task: string; row: number; seeds: [number, number]; contrast: boolean }
declare const EXPERIMENTS: Example[]
const examples = EXPERIMENTS

function Bar({ caption, n, accent = false }: { caption: string; n: number; accent?: boolean }) {
  return (
    <div className={'method-row' + (accent ? ' ours' : '')}>
      <div>
        <span>{caption}</span>
        <strong>{n.toFixed(2)}%</strong>
      </div>
      <div aria-hidden="true" className="method-meter">
        <i style={{ width: n + '%' }} />
      </div>
    </div>
  )
}

export function Comparison({ blocked, onBusy }: { blocked: boolean; onBusy: (b: boolean) => void }) {
  const [picked, set] = useState(() =>
    Math.max(
      0,
      examples.findIndex((x) => x.contrast),
    ),
  )
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const [out, show] = useState<Probe>()
  const task = examples[picked]
  const source = bundled[task.row]
  const seeds = task.seeds.map((i) => source.tests[i])
  const call = (args: Value[]) => source.fn + '(' + args.map(json).join(', ') + ')'
  const alt = out?.alternative
  async function run() {
    if (busy || blocked) return
    wait(true)
    onBusy(true)
    show(undefined)
    fail('')
    try {
      const pair = (await inspect(source.before, source.after, 'test.js')).find(
        (p) => p.name === source.fn,
      )
      if (!pair) throw Error('This function could not be isolated.')
      const inputs: [Value[], Value[]] = [seeds[0].args, seeds[1].args]
      const read = await replay(pair, inputs)
      if (
        !read.every(
          ({ before, after }, i) =>
            before.ok &&
            after.ok &&
            equal(before.value, seeds[i].before) &&
            equal(after.value, seeds[i].after),
        )
      )
        throw Error('This device could not reproduce the two reference pairs. Try a different example.')
      // Rebuild the input candidates from the same seed as the offline evaluation.
      // No output labels or edit choices are sent to the local search worker.
      let state = 167
      const draw = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
      const [p] = await findProbes(pair, inputs, probePool(...inputs, draw))
      if (!p) throw Error('This device found no comparable input within the time limit.')
      show(p)
    } catch (e) {
      fail(messageOf(e))
    } finally {
      wait(false)
      onBusy(false)
    }
  }
  return (
    <>
      <h2 id="comparison-title" tabIndex={-1}>
        Does the choice of input matter?
      </h2>
      <p>
        In {summary.eligible} tasks we tested three ways to pick a follow-up from the same nearby inputs.
        A useful input here separates the fix from at least one edited version that passed both initial
        tests.
      </p>
      <section aria-label="Follow-ups that separate two fixes" className="methods">
        <div className="tiny">Share of tasks with a separating input</div>
        <Bar caption="Uniform draw · expected" n={summary.uniformExpectedPct} />
        <Bar caption={'First usable input · ' + summary.first + ' tasks'} n={summary.firstPct} />
        <Bar caption={'PatchWitness · ' + summary.selected + ' tasks'} n={summary.selectedPct} accent />
        <p>
          V8 checked {summary.candidates} possible inputs across the tasks. The random baseline averages
          each task’s fraction of useful inputs. We adjusted the search budget on these examples. A new
          sample or a slower device may give different results.
        </p>
        <div className="try-contrast">
          <h3>
            <FlaskConical aria-hidden="true" size={18} />
            Try a follow-up on this device
          </h3>
          <label htmlFor="contrast-case">Choose a published task</label>
          <select
            id="contrast-case"
            disabled={busy}
            value={picked}
            onChange={(e) => {
              set(Number(e.target.value))
              show(undefined)
              fail('')
            }}
          >
            {[true, false].map((value) => (
              <optgroup
                key={String(value)}
                label={value ? 'Recorded with a counterexample' : 'Recorded without a counterexample'}
              >
                {examples.map((item, i) =>
                  item.contrast === value ? (
                    <option key={item.task} value={i}>
                      {item.task} · {bundled[item.row].fn}
                    </option>
                  ) : null,
                )}
              </optgroup>
            ))}
          </select>
          <div className="comparison-seeds">
            {seeds.map((g, i) => (
              <div key={i}>
                <div className="tiny">{i ? 'Preserved' : 'Changed'} · V8</div>
                <code>{call(g.args)}</code>
                <code>
                  {json(g.before)} → {json(g.after)}
                </code>
              </div>
            ))}
          </div>
          <button className="btn primary" onClick={run} disabled={blocked || busy}>
            {busy ? <Spinner /> : <Play size={15} />}
            {busy ? 'Searching locally…' : 'Find a new input'}
          </button>
          <ErrorLine message={error} />
          {out && out.reading.after.ok && (
            <div role="status" className="comparison-output">
              <div className="tiny">New input · local replay</div>
              <code>{call(out.input)}</code>
              {alt ? (
                <>
                  <b>Both expressions passed the first two tests.</b>
                  <div className="expression">
                    <span>Fix</span>
                    <code>{alt.original}</code>
                    <code>{json(out.reading.after.value)}</code>
                  </div>
                  <div className="expression">
                    <span>Edit</span>
                    <code>{alt.replacement}</code>
                    <code>{json(alt.value)}</code>
                  </div>
                  <p>
                    Which result fits the intended behavior? Consider whether this input belongs in the
                    function’s domain.
                  </p>
                </>
              ) : (
                <>
                  <code>After → {json(out.reading.after.value)}</code>
                  <Notice>
                    No separating edit was found in this run. A bounded search can miss alternatives.
                  </Notice>
                </>
              )}
            </div>
          )}
        </div>
      </section>
    </>
  )
}
