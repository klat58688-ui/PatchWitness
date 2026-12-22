import { useState, useEffect, useRef } from 'react'
import {
  GitFork,
  ArrowRight,
  Check,
  BookOpen,
  Play,
  RotateCcw,
  LockKeyhole,
  CircleCheck,
  Lightbulb,
  MessageCircleMore,
  Dices,
  SquarePen,
} from 'lucide-react'
import {
  CodeDiff,
  SourceTag,
  Spinner,
  Kicker,
  Notice,
  ErrorLine,
  Arrow,
  ValueBox,
  ExplainJSON,
  up,
  messageOf,
} from './ui'
import { check, describeArgs, equal, json, parseValue, probePool } from './core/values'
import type { Finding, Guess, Probe, Value, Work, Purpose } from './core/types'
import { replay, findProbes } from './core/client'
import { SAMPLE_REV } from './core/github'
import { Review } from './Review'

const phases = ['Expose the bug', 'Protect a case', 'Fresh input', 'Review']
const labels: Purpose[] = ['changed', 'stable', 'followup']
function Contrast({ probe }: { probe: Probe }) {
  const alt = probe.alternative,
    output = probe.reading.after
  if (!alt || !output.ok) return null
  return (
    <div className="detour">
      <h3>
        <GitFork size={17} />A third version passed both tests
      </h3>
      <p>We changed one operator or method locally. The new input separates the two fixes.</p>
      <div className="alt-row">
        <span className="tiny">Expression</span>
        <span className="tiny">Result</span>
        <code>{alt.original}</code>
        <code>{json(output.value)}</code>
        <code>{alt.replacement}</code>
        <code>{json(alt.value)}</code>
      </div>
      <p>
        <strong>Discuss</strong> &nbsp;Which behavior did you intend, and why?
      </p>
    </div>
  )
}
export function Interview({
  work,
  talk,
  end,
  privacy,
}: {
  work: Work
  talk: () => void
  end: () => void
  privacy: () => void
}) {
  const [results, save] = useState<Finding[]>([])
  const [done, finish] = useState(false)
  const [probes, queue] = useState<Probe[]>([])
  const [idx, setIdx] = useState(0)
  const [raw, rawInput] = useState('')
  const [old, setOld] = useState('')
  const [now, setNow] = useState('')
  const [seen, assist] = useState(false)
  const [corrected, markCorrection] = useState(false)
  const [busy, wait] = useState(false)
  const [status, result] = useState<Finding>()
  const [error, fail] = useState('')
  const [hint, showHint] = useState(false)
  const [skipReason, explain] = useState('')
  const step = done ? 3 : results.length
  const kind = labels[step]
  const p = work.pair
  const many = p.params.length > 1
  const probe = probes[idx]
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    if (done || (!step && !status)) return
    const id = requestAnimationFrame(() => {
      const box = panel.current
      if (!box) return
      box.querySelector('h2')?.focus({ preventScroll: true })
      const { top, bottom } = box.getBoundingClientRect()
      if (top < 0 || bottom > innerHeight - 12)
        box.scrollIntoView({ block: 'start', behavior: 'instant' })
    })
    return () => cancelAnimationFrame(id)
  }, [step, done, status])
  function clear() {
    rawInput('')
    setOld('')
    setNow('')
    result(undefined)
    fail('')
    showHint(false)
  }
  function fill() {
    if (!work.demo) return
    let d: Guess
    if (kind === 'followup') {
      if (!probe?.reading.before.ok || !probe?.reading.after.ok) return
      d = { args: probe.input, before: probe.reading.before.value, after: probe.reading.after.value }
    } else d = work.demo[kind]
    assist(true)
    showHint(false)
    fail('')
    rawInput(json(many ? d.args : d.args[0]))
    setOld(json(d.before))
    setNow(json(d.after))
  }
  function details() {
    if (!hint) assist(true)
    showHint(!hint)
  }
  function argsNow(): Value[] {
    if (kind === 'followup') return probe.input
    const v = parseValue(raw)
    if (many && (!Array.isArray(v) || !v.length || v.length > p.params.length))
      throw Error('Enter an array of up to ' + p.params.length + ' arguments, for example [1, 2].')
    return many ? (v as Value[]) : [v]
  }
  async function run() {
    wait(true)
    fail('')
    try {
      const args = argsNow()
      if (results.some((r) => equal(r.guess.args, args)))
        throw Error('Choose a different input from the first test.')
      const before = parseValue(old)
      const after = kind === 'stable' ? before : parseValue(now)
      const [reading] = await replay(p, [args])
      if (kind === 'followup' && JSON.stringify(reading) !== JSON.stringify(probe.reading))
        throw Error(
          'The fresh input did not replay consistently. Discuss it together or choose another input.',
        )
      result(check({ args, before, after }, reading, kind))
    } catch (e) {
      fail(messageOf(e))
    } finally {
      wait(false)
    }
  }
  async function next() {
    if (!status) return
    const all = [...results, status]
    if (step === 1) {
      wait(true)
      try {
        const pool = probePool(all[0].guess.args, all[1].guess.args, () => {
          const n = new Uint32Array(1)
          crypto.getRandomValues(n)
          return n[0] / 4294967296
        })
        const eligible = pool.length
          ? await findProbes(p, [all[0].guess.args, all[1].guess.args], pool)
          : []
        queue(eligible)
        if (!eligible.length) {
          explain('No comparable nearby input was available. Discuss a new requirement together.')
          finish(true)
        }
      } catch {
        explain('The local runner could not offer a fresh input. Continue with a conversation.')
        finish(true)
      } finally {
        wait(false)
      }
    }
    if (step === 2) finish(true)
    save(all)
    clear()
    if (step === 2) up()
  }
  function stopEarly() {
    if (status) save([...results, status])
    explain(
      'Use the interview prompts to discuss any remaining cases. A different prediction is a reason to ask a question.',
    )
    finish(true)
    up()
  }
  const source = work.source
  const rev =
    source.type === 'github'
      ? source.head
      : source.type === 'sample' && source.id === 'round'
        ? SAMPLE_REV
        : undefined
  const changed = kind === 'changed',
    stable = kind === 'stable'
  const detailsText = changed
    ? 'Find an input that gives two different results. Predict both before running the code.'
    : stable
      ? 'Choose a different input that should give the same result in both versions.'
      : 'Here is a nearby input drawn from your tests. What happens in each version?'
  return (
    <main className="shell page interview">
      <div className="progress-row">
        <ol aria-label="Interview progress">
          {phases.map((phase, i) => (
            <li
              key={phase}
              className={i === step ? 'current' : i < results.length ? 'complete' : ''}
              aria-current={i === step ? 'step' : undefined}
            >
              <span>{i < results.length ? <Check size={14} /> : i + 1}</span>
              <b>{phase}</b>
            </li>
          ))}
        </ol>
        <button className="text-btn secondary-privacy" onClick={privacy}>
          <LockKeyhole size={15} />
          Local session
        </button>
      </div>
      {done ? (
        <Review
          work={work}
          results={results}
          assisted={seen}
          corrected={corrected}
          reason={skipReason}
          end={end}
          talk={talk}
        />
      ) : (
        <>
          <div className="work-heading">
            <div>
              <SourceTag work={work} />
              <h1 tabIndex={-1} id="main-heading">
                {work.title}
              </h1>
              <p className="intro">{work.summary}</p>
            </div>
          </div>
          <div className="interview-grid">
            <div className="source-side">
              <CodeDiff pair={p} file={work.filename} rev={rev} />
              <div className="aside-tip">
                <Lightbulb size={18} />
                <p>
                  {work.demo
                    ? 'Use “Fill example” for a guided run. You can also enter your own predictions.'
                    : 'You can answer aloud while your interviewer types. Use a different input or switch to a discussion at any time.'}
                </p>
              </div>
              {results.length > 0 && (
                <div className="history">
                  {results.map((f, i) => (
                    <div className="hist-row" key={i}>
                      <Check size={15} />
                      <span>{phases[i]}</span>
                      <code>{describeArgs(p, f.guess.args)}</code>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <section className="card prediction" aria-live="polite" ref={panel}>
              <div className="prediction-top">
                <Kicker>{step === 2 ? 'Live follow-up' : 'Test 0' + (step + 1) + ' / 02'}</Kicker>
                {work.demo && !status && (
                  <button className="link" type="button" disabled={busy} onClick={fill}>
                    <BookOpen size={15} />
                    Fill example
                  </button>
                )}
              </div>
              <h2 tabIndex={-1}>{phases[step]}</h2>
              {!status ? (
                <>
                  <p className="prediction-about">{detailsText}</p>
                  {work.demo && !probe && (
                    <>
                      <button className="hint-btn" type="button" aria-expanded={hint} onClick={details}>
                        <Lightbulb size={15} />
                        {hint ? 'Hide hint' : 'Need a hint?'}
                      </button>
                      {hint && <Notice>{work.demo.hint}</Notice>}
                    </>
                  )}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      if (!busy) run()
                    }}
                    autoComplete="off"
                  >
                    <div className="entry">
                      {probe ? (
                        <div className="probe">
                          <div className="label-row">
                            <span className="tiny">New input</span>
                            {probes.length > 1 && (
                              <button
                                type="button"
                                disabled={busy}
                                className="link"
                                onClick={() => {
                                  clear()
                                  setIdx((idx + 1) % probes.length)
                                }}
                              >
                                <Dices size={15} />
                                Another input
                              </button>
                            )}
                          </div>
                          <code>{describeArgs(p, probe.input)}</code>
                          {probe.alternative && (
                            <p className="help">
                              A different fix also passed your two tests. Run this case to see where the
                              fixes disagree.
                            </p>
                          )}
                        </div>
                      ) : (
                        <>
                          <label htmlFor="args">
                            {many ? 'Arguments' : 'Input'}{' '}
                            <code>
                              {p.name}({p.params.join(', ')})
                            </code>
                          </label>
                          <input
                            id="args"
                            className="value-input"
                            value={raw}
                            disabled={busy}
                            spellCheck="false"
                            onChange={(e) => rawInput(e.target.value)}
                            placeholder={
                              work.demo
                                ? 'e.g. ' + json(many ? work.demo.example : work.demo.example[0])
                                : many
                                  ? '[' + p.params.join(', ') + ']'
                                  : 'Enter a JSON value'
                            }
                            maxLength={4096}
                          />
                        </>
                      )}
                    </div>
                    <div className={stable ? 'single-prediction' : 'pair-inputs'}>
                      <div>
                        <label htmlFor="old" className="with-dot">
                          <i className={'dot ' + (stable ? 'dual-dot' : 'minus-dot')} />
                          {stable ? 'Expected in both versions' : 'Before'}
                        </label>
                        <input
                          className="value-input"
                          id="old"
                          value={old}
                          disabled={busy}
                          spellCheck="false"
                          onChange={(e) => setOld(e.target.value)}
                          placeholder="Output"
                          maxLength={4096}
                        />
                      </div>
                      {!stable && (
                        <div>
                          <label htmlFor="new" className="with-dot">
                            <i className="dot plus-dot" />
                            After
                          </label>
                          <input
                            className="value-input"
                            id="new"
                            value={now}
                            disabled={busy}
                            spellCheck="false"
                            onChange={(e) => setNow(e.target.value)}
                            placeholder="Output"
                            maxLength={4096}
                          />
                        </div>
                      )}
                    </div>
                    <ExplainJSON many={many} />
                    <ErrorLine message={error} />
                    <button className="btn primary full run-btn" disabled={busy} type="submit">
                      {busy ? <Spinner /> : <Play size={15} fill="currentColor" />}Run both versions
                    </button>
                  </form>
                  {(probe || stable) && (
                    <button className="text-btn center-btn" disabled={busy} onClick={stopEarly}>
                      {stable ? 'No preserved case? Discuss it' : 'Discuss this one instead'}{' '}
                      <ArrowRight size={14} />
                    </button>
                  )}
                </>
              ) : (
                <>
                  <div
                    className={'finding ' + (status.status === 'reproduced' ? 'ok' : 'retry')}
                    role="status"
                  >
                    <div className="find-title">
                      {status.status === 'reproduced' ? (
                        <CircleCheck size={19} />
                      ) : (
                        <MessageCircleMore size={19} />
                      )}
                      <b>
                        {status.status === 'reproduced'
                          ? 'Prediction reproduced'
                          : status.status === 'inconclusive'
                            ? 'No comparison available'
                            : 'Let’s revisit this case'}
                      </b>
                    </div>
                    <p>{status.detail}</p>
                  </div>
                  <code className="func-call">{describeArgs(p, status.guess.args)}</code>
                  <div className="out-columns">
                    {(['before', 'after'] as const).map((k) => (
                      <div key={k}>
                        <span className="tiny">{k}</span>
                        <ValueBox v={status.reading[k]} />
                        <span>
                          Predicted <code>{json(status.guess[k])}</code>
                        </span>
                      </div>
                    ))}
                  </div>
                  {probe?.alternative && <Contrast probe={probe} />}
                  {status.status === 'reproduced' ? (
                    <button className="btn primary full" disabled={busy} onClick={next}>
                      {busy ? (
                        <>
                          <Spinner />
                          Finding a new input…
                        </>
                      ) : (
                        <>
                          {['Protect a case', 'Try a fresh input', 'Review evidence'][step]} <Arrow />
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      className="btn primary full"
                      onClick={() => {
                        result(undefined)
                        fail('')
                        markCorrection(true)
                      }}
                    >
                      <SquarePen size={17} />
                      Revise prediction
                    </button>
                  )}
                  {status.status === 'reproduced' ? (
                    <button
                      className="text-btn center-btn"
                      disabled={busy}
                      onClick={() => {
                        result(undefined)
                        fail('')
                        markCorrection(true)
                      }}
                    >
                      <RotateCcw size={14} />
                      Try another prediction
                    </button>
                  ) : (
                    <button className="text-btn center-btn" onClick={stopEarly}>
                      Discuss it in review <ArrowRight size={15} />
                    </button>
                  )}
                </>
              )}
            </section>
          </div>
          <div className="under-session">
            <span>There is no timer or candidate score.</span>
            <button onClick={talk} className="link">
              <MessageCircleMore size={16} />
              Switch to a conversation
            </button>
          </div>
        </>
      )}
    </main>
  )
}
