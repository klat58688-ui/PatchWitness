import { useEffect, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  FileCode2,
  GitPullRequest,
  LockKeyhole,
  Play,
  Braces,
  Shield,
  Equal,
  Boxes,
  Ticket,
  Tags,
} from 'lucide-react'
import { Arrow, Kicker, ErrorLine, Spinner, messageOf } from './ui'
import { type Sample, samples, sampleWork } from './core/samples'
import { inspect, replay } from './core/client'
import type { Work, Reading } from './core/types'

export async function loadSample(sample: Sample) {
  const p = await inspect(sample.before, sample.after, sample.filename)
  return sampleWork(sample, p)
}

function ShippingPreview() {
  const [i, set] = useState(1)
  const [data, put] = useState<Reading[]>([])
  const [error, fail] = useState(false)
  useEffect(() => {
    let gone = false
    loadSample(samples[0])
      .then((w) => (gone ? [] : replay(w.pair, [[49], [50], [51]])))
      .then((d) => {
        if (!gone) put(d)
      })
      .catch(() => {
        if (!gone) fail(true)
      })
    return () => {
      gone = true
    }
  }, [])
  const r = data[i],
    ready = r?.before.ok && r?.after.ok
  return (
    <div className="art">
      <div className="blueprint" aria-hidden="true">
        <span className="notch nw">+</span>
        <span className="notch ne">+</span>
        <span className="notch sw">+</span>
        <span className="notch se">+</span>
      </div>
      <div className="under-paper" aria-hidden="true" />
      <div className="instrument">
        <div className="i-head">
          <span>
            <FileCode2 size={18} />
            shipping.ts
          </span>
          <span>
            <i className="live-dot" />
            Live example
          </span>
        </div>
        <div className="i-code">
          <div>
            <b aria-label="Removed">−</b>
            <code>
              return total <strong>&gt;</strong> 50 ? 0 : 5;
            </code>
          </div>
          <div>
            <b aria-label="Added">+</b>
            <code>
              return total <strong>&gt;=</strong> 50 ? 0 : 5;
            </code>
          </div>
        </div>
        <div className="pick-amount">
          <div>
            <span className="tiny">Order total</span>
            <small>Try another value</small>
          </div>
          <div className="amounts" role="group" aria-label="Example order total">
            {[49, 50, 51].map((v, n) => (
              <button key={v} onClick={() => set(n)} aria-pressed={i === n}>
                ${v}
              </button>
            ))}
          </div>
        </div>
        <div className="comparison" aria-live="polite">
          <div className="i-before">
            <span>
              <span className="square" />
              Before
            </span>
            <strong key={'b' + i}>{r?.before.ok ? '$' + r.before.value : '…'}</strong>
            <small>shipping fee</small>
          </div>
          <div className="transition-symbol">
            {i === 1 ? <ArrowRight size={21} /> : <Equal size={21} />}
          </div>
          <div className="i-after">
            <span>
              <span className="square" />
              After
            </span>
            <strong key={'a' + i}>{r?.after.ok ? '$' + r.after.value : '…'}</strong>
            <small>shipping fee</small>
          </div>
        </div>
        <div className="i-bottom">
          <span>
            {error
              ? 'Offline runner unavailable'
              : !ready
                ? 'Loading local runner…'
                : i === 1
                  ? 'The fee changes at $50.'
                  : 'The fee stays the same.'}
          </span>
          <span className="ticker" aria-hidden="true"></span>
        </div>
      </div>
      <div className="patch-seal" aria-hidden="true">
        <svg viewBox="0 0 110 110">
          <path
            d={
              Array.from({ length: 48 }, (_, k) => {
                const a = (k * Math.PI) / 24,
                  r = k % 2 === 0 ? 54 : 49
                return (k === 0 ? 'M' : 'L') + (55 + Math.sin(a) * r) + ',' + (55 - Math.cos(a) * r)
              }).join('') + 'Z'
            }
            fill="currentColor"
          />
          <path
            d="M55 15A40 40 0 1 1 54.9999 15Z"
            stroke="var(--ink)"
            strokeWidth="1"
            strokeDasharray="2.1 3.3"
            fill="none"
          />
          <path
            d="M35 56L49 70L76 41"
            stroke="var(--ink)"
            strokeWidth="8.5"
            strokeLinecap="square"
            fill="none"
          />
        </svg>
      </div>
    </div>
  )
}

type Props = {
  start: (w: Work) => void
  setup: (kind: 'local' | 'github') => void
  lab: () => void
  guide: () => void
}
export function Home({ start, setup, lab, guide }: Props) {
  const [busy, setBusy] = useState(''),
    [error, setError] = useState('')
  async function choose(sample: Sample) {
    if (busy) return
    setBusy(sample.id)
    setError('')
    try {
      start(await loadSample(sample))
    } catch (e) {
      setError(messageOf(e))
      setBusy('')
    }
  }
  return (
    <main className="home shell">
      <section className="hero">
        <div className="pitch">
          <Kicker>
            <span className="dash" />
            Proof of work for hiring
          </Kicker>
          <h1 tabIndex={-1} id="main-heading">
            Show your work
            <br />
            <span>
              with two tests.
              <svg viewBox="0 0 458 17" preserveAspectRatio="none" aria-hidden="true">
                <path
                  d="M5 13 Q171 -2 451 9"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="6.4"
                  strokeLinecap="round"
                />
              </svg>
            </span>
          </h1>
          <p>
            Turn a pull request into a live interview. Predict what your fix changes and what it leaves
            alone, then run both versions together.
          </p>
          <div className="hero-actions">
            <button className="btn primary large" disabled={!!busy} onClick={() => choose(samples[0])}>
              {busy === 'shipping' ? <Spinner /> : <Play size={16} fill="currentColor" />}Try a sample
            </button>
            <button className="btn secondary large" onClick={() => setup('github')}>
              <GitPullRequest size={18} />
              Use my code
            </button>
          </div>
          <div className="local-line">
            <LockKeyhole size={15} />
            Local replay<span>·</span>No sign-in<span>·</span>No camera
          </div>
          <ErrorLine message={error} />
        </div>
        <ShippingPreview />
      </section>
      <section className="examples" aria-label="More examples">
        <div className="section-line">
          <div>
            <h2>Explore a different fix</h2>
            <p>Each example runs in your browser.</p>
          </div>
          <button className="link" onClick={guide}>
            Interview guide <ArrowRight size={16} />
          </button>
        </div>
        <div className="example-grid">
          {samples.slice(1).map((s, i) => {
            const Icon = [Boxes, Ticket, Tags][i]
            return (
              <button
                className={'example-card color' + i}
                key={s.id}
                disabled={!!busy}
                onClick={() => choose(s)}
              >
                <div className="sample-picture">
                  <Icon size={24} />
                </div>
                <div>
                  <span className="tiny">
                    {i === 0
                      ? 'Real PR · es-toolkit #2248'
                      : i === 1
                        ? 'JavaScript · Two inputs'
                        : 'TypeScript · Arrays'}
                  </span>
                  <h3>{s.title}</h3>
                </div>
                <div className="sample-go">
                  {busy === s.id ? <Spinner /> : <ArrowUpRight size={19} />}
                </div>
              </button>
            )
          })}
        </div>
      </section>
      <section className="why">
        <div className="why-title">
          <Kicker>
            <Shield size={16} />
            Candidate safeguards
          </Kicker>
          <h2>What does a replay tell you?</h2>
        </div>
        <div>
          <p>
            It shows whether a prediction matches the code on a particular input. A teammate, a pair
            programmer or someone using AI can all explain a change. Ask about their contribution
            directly.
          </p>
          <div className="btn-row">
            <button className="link" onClick={lab}>
              See measured error rates <Arrow />
            </button>
            <button className="link" onClick={() => setup('local')}>
              Paste two functions <Braces size={16} />
            </button>
          </div>
        </div>
      </section>
    </main>
  )
}
