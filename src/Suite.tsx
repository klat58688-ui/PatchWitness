import { useState, useRef, useEffect } from 'react'
import { ChevronDown, Download, Play, Square, RefreshCw } from 'lucide-react'
import { cancelJobs, runSuiteChunk } from './core/client'
import { parseSuite, measureSuite, exampleRow, type SuiteReport } from './core/suite'
import type { SuiteRow } from './core/types'
import { download, ErrorLine, messageOf, Agree } from './ui'
declare const REFERENCE_CASES: string
export const bundled = parseSuite(REFERENCE_CASES)
const size = (tasks: SuiteRow[]) => tasks.reduce((s, t) => s + t.tests.length, 0)
const n = (x: number) => x.toLocaleString('en-US')
function Ratio({ a, b }: { a: number; b: number }) {
  return <strong>{b ? n(a) + ' / ' + n(b) : 'No cases'}</strong>
}
export function Suite({ blocked, onBusy }: { blocked: boolean; onBusy: (running: boolean) => void }) {
  const [owned, select] = useState<SuiteRow[]>()
  const [report, show] = useState<SuiteReport>()
  const [msg, fail] = useState('')
  const [checked, agree] = useState(false)
  const [running, update] = useState(false)
  const [loading, setLoading] = useState(false)
  const [done, progress] = useState(0)
  const controller = useRef<AbortController | null>(null)
  const rows = owned ?? bundled
  const total = size(rows)
  const m = report?.counts
  useEffect(
    () => () => {
      controller.current?.abort()
    },
    [],
  )
  function reset() {
    fail('')
    select(undefined)
    show(undefined)
    progress(0)
    agree(false)
  }
  async function load(f: File) {
    if (running || loading || blocked) return
    reset()
    if (f.size > 5000000) {
      fail('Choose a JSONL file up to 5 MB.')
      return
    }
    setLoading(true)
    try {
      select(parseSuite(await f.text()))
    } catch (e) {
      fail(messageOf(e))
    } finally {
      setLoading(false)
    }
  }
  async function run() {
    if (loading || running || blocked || (owned && !checked)) return
    const c = new AbortController()
    controller.current = c
    fail('')
    show(undefined)
    progress(0)
    update(true)
    onBusy(true)
    try {
      const data = await measureSuite(rows, !owned, runSuiteChunk, progress, c.signal)
      if (!c.signal.aborted) show(data)
    } catch (e) {
      if (!c.signal.aborted) fail(messageOf(e))
    } finally {
      controller.current = null
      update(false)
      onBusy(false)
    }
  }
  function stop() {
    controller.current?.abort()
    cancelJobs()
    progress(0)
    fail('Stopped. No partial result was reported.')
  }
  return (
    <section className="suite" aria-labelledby="suite-title">
      <h2 id="suite-title">{owned ? 'Test a local dataset' : 'Repeat the benchmark'}</h2>
      <p>
        {owned
          ? 'This file supplies its own expected values.'
          : 'Compare the runner on this device with the bundled V8 outputs. The reference labels were computed offline.'}{' '}
        {n(rows.length)} function pairs · {n(total)} inputs.
      </p>
      {owned && (
        <Agree
          checked={checked}
          change={(v) => {
            if (!running) agree(v)
          }}
        >
          I have permission to run these examples locally. They contain no personal data or secrets.
        </Agree>
      )}
      {running ? (
        <>
          <div className="progress-label" role="status">
            Replaying {n(done)} / {n(total)}
          </div>
          <progress aria-label="Inputs evaluated" value={done} max={total} />
          <button className="btn secondary full" onClick={stop}>
            <Square size={14} />
            Stop run
          </button>
        </>
      ) : (
        <button
          className="btn secondary full"
          disabled={loading || blocked || (!!owned && !checked)}
          onClick={run}
        >
          {report ? <RefreshCw size={15} /> : <Play size={15} />}
          {loading ? 'Reading file…' : 'Run ' + n(total) + ' inputs'}
        </button>
      )}
      <ErrorLine message={msg} />
      {m && report && (
        <div className="suite-results" role="status">
          <h3>Measured on this device</h3>
          <div>
            Exact pairs
            <Ratio a={m.exact} b={m.total} />
          </div>
          <div>
            False changes
            <Ratio a={m.falseChange} b={m.falseChange + m.trueStable} />
          </div>
          <div>
            Missed changes
            <Ratio a={m.miss} b={m.miss + m.hit} />
          </div>
          <div>
            Inconclusive<strong>{n(m.total - m.decided)}</strong>
          </div>
          <p className="help">Error rates use decided cases. Exact pairs count all labeled inputs.</p>
          <button
            className="link"
            onClick={() =>
              download(
                'patchwitness-measurement.json',
                JSON.stringify(
                  {
                    source: owned ? 'user-supplied' : 'HumanEvalPack JS · bundled V8 outputs',
                    ...report,
                  },
                  null,
                  2,
                ),
                'application/json',
              )
            }
          >
            <Download size={15} />
            Save counts &amp; exception rows
          </button>
          <p className="help">The report excludes code, filenames, inputs and outputs.</p>
        </div>
      )}
      {!running && (
        <details className="suite-info" open={owned ? true : undefined}>
          <summary>
            Use your own JSONL <ChevronDown size={15} />
          </summary>
          {owned ? (
            <button className="link" onClick={reset}>
              Clear file and use bundled data
            </button>
          ) : (
            <>
              <p className="help">
                One named JS or TS function pair and labeled tests per line. Use at most 5 MB, 200 rows
                and 1,500 inputs. Only use examples you have reviewed and have permission to run.
              </p>
              <button
                className="link"
                onClick={() =>
                  download('example.jsonl', JSON.stringify(exampleRow) + '\n', 'application/x-ndjson')
                }
              >
                <Download size={15} />
                Download the format
              </button>
              <label htmlFor="dataset-file">Load dataset locally</label>
              <input
                id="dataset-file"
                type="file"
                accept=".jsonl,.ndjson"
                disabled={loading || blocked}
                onChange={(e) => {
                  const f = e.currentTarget.files?.[0]
                  e.currentTarget.value = ''
                  if (f) load(f)
                }}
              />
            </>
          )}
        </details>
      )}
    </section>
  )
}
