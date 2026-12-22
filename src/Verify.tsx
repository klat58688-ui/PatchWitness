import { useState } from 'react'
import { ArrowLeft, FileJson2, LockKeyhole, RotateCcw, ExternalLink, ArrowRight } from 'lucide-react'
import {
  Agree,
  Kicker,
  Notice,
  ErrorLine,
  Spinner,
  RecordRow,
  SourceTag,
  messageOf,
  outLink,
  up,
  CodeDiff,
} from './ui'
import { parsePacket, recheck, type Packet } from './core/receipt'
import { inspect, replay } from './core/client'
import { parsePR, loadChange, loadVersions, readHelpers } from './core/github'
import type { Finding, Work, Pair, Modules } from './core/types'
import { samples } from './core/samples'
import { loadSample } from './Home'
import { GithubSample, LocalSample } from './Setup'

export function Verify({ back }: { back: () => void }) {
  const [x, set] = useState<Packet>()
  const [before, old] = useState(''),
    [after, now] = useState('')
  const [out, results] = useState<{ work: Work; findings: Finding[] }>()
  const [ok, agree] = useState(false)
  const [error, fail] = useState('')
  const [busy, wait] = useState(false)
  function clear() {
    set(undefined)
    old('')
    now('')
    agree(false)
    fail('')
    results(undefined)
  }
  async function load(file: File) {
    clear()
    wait(true)
    try {
      if (file.size > 100_000) throw Error('Choose a replay JSON file under 100 KB.')
      set(parsePacket(await file.text()))
    } catch (e) {
      fail(messageOf(e))
    } finally {
      wait(false)
    }
  }
  async function compare() {
    if (!x || !ok || busy) return
    wait(true)
    fail('')
    try {
      const s = x.source
      const choose = (pairs: Pair[]) => {
        const p = pairs.find((v) => v.name === x.fn)
        if (!p) throw Error('This function was not found. Check the source versions.')
        return p
      }
      let work: Work
      if (s.kind === 'github') {
        const c = await loadChange(parsePR(s.url))
        const f = c.files.find((t) => t.sha === s.blob && t.path === s.path)
        if (!f || c.head !== s.head)
          throw Error('The source revision has changed. Confirm the original work with the candidate.')
        const v = await loadVersions(c, f)
        let pair = choose(await inspect(v.before, v.after, f.path))
        let modules: Modules = {}
        const allowed = s.helpers ?? []
        for (let level = 0; level < 2; level++) {
          const paths = (pair.needs ?? []).filter(
            (x) => allowed.includes(x) && !Object.hasOwn(modules, x),
          )
          if (!paths.length) break
          modules = { ...modules, ...(await readHelpers(c, paths)) }
          pair = choose(await inspect(v.before, v.after, f.path, modules))
        }
        work = GithubSample(c, f, pair)
      } else if (s.kind === 'local') work = LocalSample(choose(await inspect(before, after)))
      else work = await loadSample(samples.find((a) => a.id === s.id)!)
      results({ work, findings: await recheck(x, work, replay) })
      up()
    } catch (e) {
      fail(messageOf(e))
    } finally {
      wait(false)
    }
  }
  return (
    <main className="shell page setup verify">
      <button className="back-link" onClick={back}>
        <ArrowLeft size={16} />
        Home
      </button>
      <Kicker>Second review</Kicker>
      <h1 id="main-heading" tabIndex={-1}>
        {out ? 'Independent replay' : 'Check a replay file'}
      </h1>
      <p className="intro">
        Recompute predictions from the source. Files cannot transfer a key check or a hiring decision.
      </p>
      {out ? (
        <div className="review-grid">
          <section className="card replay-list">
            <SourceTag work={out.work} />
            <h2>{out.work.title}</h2>
            {out.findings.map((f, i) => (
              <RecordRow f={f} pair={out.work.pair} key={i} />
            ))}
            <Notice>
              This recomputes the supplied predictions. The file could have been edited or made by
              anyone. Confirm the change and its author separately.
            </Notice>
            <div className="btn-row">
              <button className="btn primary" onClick={back}>
                Erase and finish
              </button>
              <button className="btn secondary" onClick={clear}>
                <RotateCcw size={15} />
                Check another
              </button>
            </div>
          </section>
          <CodeDiff pair={out.work.pair} file={out.work.filename} />
        </div>
      ) : (
        <div className="setup-grid">
          <section className="card setup-body">
            {!x ? (
              <label className="file-zone" htmlFor="file">
                <span className="mini-icon">
                  <FileJson2 size={25} />
                </span>
                <h2>Open a PatchWitness replay</h2>
                <span>Choose the JSON file exported at the end of an interview.</span>
                <input
                  type="file"
                  id="file"
                  accept=".json,application/json"
                  disabled={busy}
                  onChange={(e) => {
                    const f = e.currentTarget.files?.[0]
                    e.currentTarget.value = ''
                    if (f) load(f)
                  }}
                />
              </label>
            ) : (
              <>
                <div className="label-row">
                  <h2>{x.fn}</h2>
                  <button className="link" onClick={clear} disabled={busy}>
                    Clear
                  </button>
                </div>
                <p>
                  {x.predictions.length} recorded prediction{x.predictions.length === 1 ? '' : 's'} ·{' '}
                  {x.source.kind === 'sample'
                    ? 'Bundled sample'
                    : x.source.kind === 'local'
                      ? 'Local source'
                      : 'Public GitHub'}
                </p>
                {x.source.kind === 'github' && (
                  <p>
                    <a className="link" {...outLink(x.source.url)}>
                      {x.source.url} <ExternalLink size={15} />
                    </a>
                    <br />
                    <code>
                      {x.source.path} · {x.source.head.slice(0, 9)}
                    </code>
                  </p>
                )}
                {x.source.kind === 'github' && !!x.source.helpers?.length && (
                  <p>
                    Additional public files to read from GitHub
                    <br />
                    <code>{x.source.helpers.join(', ')}</code>
                  </p>
                )}
                {x.source.kind === 'local' && (
                  <>
                    <p className="muted">
                      The original code is excluded from this file. Paste the two functions again on this
                      device.
                    </p>
                    <label htmlFor="before">Before</label>
                    <textarea
                      id="before"
                      className="source-input"
                      autoComplete="off"
                      spellCheck="false"
                      value={before}
                      onChange={(e) => {
                        old(e.target.value)
                        agree(false)
                      }}
                      disabled={busy}
                      maxLength={200000}
                    />
                    <label htmlFor="after">After</label>
                    <textarea
                      id="after"
                      className="source-input"
                      autoComplete="off"
                      spellCheck="false"
                      value={after}
                      onChange={(e) => {
                        now(e.target.value)
                        agree(false)
                      }}
                      disabled={busy}
                      maxLength={200000}
                    />
                  </>
                )}
                <details className="json-file">
                  <summary>Inspect the predictions</summary>
                  <pre className="note">{JSON.stringify(x.predictions, null, 2)}</pre>
                </details>
                <Agree
                  checked={ok}
                  change={(v) => {
                    if (!busy) agree(v)
                  }}
                >
                  I have permission to review these inputs
                  {x.source.kind === 'github'
                    ? ' and read this revision from the GitHub API, which receives my network metadata.'
                    : ' on this device.'}
                </Agree>
                <button className="btn primary full" onClick={compare} disabled={busy || !ok}>
                  {busy ? <Spinner /> : <ArrowRight size={16} />}Recompute locally
                </button>
              </>
            )}
            <ErrorLine message={error} />
          </section>
          <aside className="sidebar">
            <div className="side-block">
              <div className="mini-icon">
                <LockKeyhole size={21} />
              </div>
              <h3>What can a file tell you?</h3>
              <p>
                The file carries predictions, a source reference and a fingerprint. This browser checks
                the selected function and runs each test again.
              </p>
              <p>
                No code, stored outcome, candidate name, private note or signature is accepted as an
                extra field. Inputs themselves may contain sensitive data. Get consent before sharing.
              </p>
            </div>
          </aside>
        </div>
      )}
    </main>
  )
}
