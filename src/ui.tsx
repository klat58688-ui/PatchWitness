import { useEffect, useRef, useState, type ReactNode, type FormEvent } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  FileCode2,
  GitPullRequest,
  Info,
  KeyRound,
  LockKeyhole,
  MessageCircleMore,
  ShieldCheck,
  X,
  LoaderCircle,
  RotateCcw,
} from 'lucide-react'
import { diffLines } from 'diff'
import type { Work, Finding, Output, Pair } from './core/types'
import { json, describeArgs } from './core/values'
import { EXAMPLE_PR, githubLink } from './core/github'

declare const SOURCE_REPO: string
declare const PUBLIC_SITE: string
export const REPO = SOURCE_REPO
export const HOME = PUBLIC_SITE
export const CONTENT_LINK = 'https://hackthehalls.devspot.app/challenges'

export function Logo() {
  return (
    <span className="brand">
      <svg aria-hidden="true" width="39" height="38" viewBox="0 0 40 40" fill="none">
        <path d="M3 6.5h12.5a9 9 0 0 1 9 9V35H16V16a1 1 0 0 0-1-1H3z" fill="currentColor" />
        <path
          d="M37 6.5H25v8.6h3.4V18a4.6 4.6 0 0 1-4.6 4.6H10v8.5h13.9A13.1 13.1 0 0 0 37 18z"
          fill="#3154ef"
        />
        <circle cx="7.3" cy="26.8" r="5.7" fill="#3154ef" stroke="var(--paper)" strokeWidth="2.6" />
      </svg>
      PatchWitness
    </span>
  )
}
export function Arrow({ back = false }: { back?: boolean }) {
  return back ? <ArrowLeft size={18} /> : <ArrowRight size={18} />
}
export function Spinner() {
  return <LoaderCircle className="spin" size={18} aria-label="Working" />
}
export function Kicker({ children }: { children: ReactNode }) {
  return <div className="kicker">{children}</div>
}
export function Notice({ children, warn = false }: { children: ReactNode; warn?: boolean }) {
  return (
    <div className={'notice' + (warn ? ' warn' : '')} role={warn ? 'alert' : 'note'}>
      <Info size={17} />
      <div>{children}</div>
    </div>
  )
}
export function outLink(url: string) {
  return { href: url, rel: 'noreferrer noopener', target: '_blank' }
}
export function download(filename: string, contents: string, type = 'text/plain;charset=utf-8') {
  const href = URL.createObjectURL(new Blob([contents], { type }))
  const a = document.createElement('a')
  a.href = href
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(href), 1500)
}
export function CopyButton({
  text,
  label = 'Copy',
  disabled = false,
  kind = 'secondary',
}: {
  text: string
  label?: string
  disabled?: boolean
  kind?: string
}) {
  const [state, set] = useState<'ready' | 'ok' | 'failed'>('ready')
  const area = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    set('ready')
  }, [text, disabled])
  useEffect(() => {
    if (state === 'ok') {
      const timer = setTimeout(() => set('ready'), 2400)
      return () => clearTimeout(timer)
    }
  }, [state])
  return (
    <>
      <button
        className={'btn ' + kind}
        disabled={disabled}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text)
            set('ok')
          } catch {
            set('failed')
          }
        }}
        type="button"
      >
        {state === 'ok' ? (
          <>
            <Check size={16} />
            Copied
          </>
        ) : (
          <>
            <Copy size={16} />
            {label}
          </>
        )}
      </button>
      {state === 'failed' && !disabled && (
        <div className="manual-copy">
          <label>
            Copy manually
            <textarea ref={area} readOnly value={text} onFocus={(e) => e.currentTarget.select()} />
          </label>
        </div>
      )}
    </>
  )
}

export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    const body = document.body,
      previous = body.style.overflow
    body.style.overflow = 'hidden'
    return () => {
      d.close()
      body.style.overflow = previous
    }
  }, [])
  return (
    <dialog
      className={wide ? 'wide' : ''}
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialog-inner">
        <div className="modalbar">
          <h2>{title}</h2>
          <button className="icon-button" aria-label="Close" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Agree({
  checked,
  change,
  children,
}: {
  checked: boolean
  change: (a: boolean) => void
  children: ReactNode
}) {
  return (
    <label className={'agree' + (checked ? ' active' : '')}>
      <input type="checkbox" checked={checked} onChange={(e) => change(e.target.checked)} />
      <span>{children}</span>
    </label>
  )
}
export function Privacy({ close }: { close: () => void }) {
  return (
    <Modal title="What leaves this device?" close={close}>
      <div className="story-list">
        <div>
          <LockKeyhole />
          <div>
            <b>Examples and pasted code stay here.</b>
            <p>
              The runner uses temporary memory. No camera, microphone, keystroke logs, third-party
              analytics or background sync. Opening a hosted page can leave normal web server logs.
            </p>
          </div>
        </div>
        <div>
          <GitPullRequest />
          <div>
            <b>Public GitHub reads are optional.</b>
            <p>
              After consent your browser asks api.github.com for the public change and selected file.
              Approve any listed helper paths separately. GitHub receives request paths and network
              metadata, including your IP. An optional key check reads the opener’s public signing keys
              and account ID. No GitHub token is used.
            </p>
          </div>
        </div>
        <div>
          <KeyRound />
          <div>
            <b>Keep private keys on your own machine.</b>
            <p>
              Only share a detached signature for a prompt you inspected. Key possession cannot establish
              personal identity or sole authorship.
            </p>
          </div>
        </div>
        <div>
          <ShieldCheck />
          <div>
            <b>Share only the record you approve.</b>
            <p>
              Review exports together. Erasing clears the app's session, but cannot recall downloads,
              clipboard contents, call recordings, link history or copies held by others. Set a deletion
              date with the team.
            </p>
          </div>
        </div>
        <div>
          <MessageCircleMore />
          <div>
            <b>Participation is voluntary.</b>
            <p>
              Pause, correct a result, use assistive tools, or walk through a design decision instead. No
              automatic hiring recommendation or score is produced.
            </p>
          </div>
        </div>
      </div>
      <button className="btn primary full" onClick={close}>
        Got it <Check size={17} />
      </button>
    </Modal>
  )
}
export function Guide({ close }: { close: () => void }) {
  return (
    <Modal title="Run a fair work sample" close={close}>
      <p className="intro">
        Use one shared screen. The interviewer runs the code and the candidate directs the tests, aloud
        or in writing.
      </p>
      <ol className="guide-list">
        <li>
          <b>Ask permission first.</b> Offer an equivalent design conversation, extra time and assistive
          tools. Agree on who will see the record and when to delete it.
        </li>
        <li>
          <b>Let the candidate choose one change.</b> Ask which part was theirs, how they worked with
          others and what tools helped them.
        </li>
        <li>
          <b>Ask for two predictions.</b> Show a case the patch fixes and one it protects. Replay both
          versions, then discuss a new input. Let the candidate correct a misunderstanding.
        </li>
        <li>
          <b>Keep evidence in context.</b> A correct test shows understanding. If relevant, the candidate
          can separately confirm a public signing key. A missing key or a different result says nothing
          about dishonesty.
        </li>
        <li>
          <b>Review together.</b> Share a minimal note only after approval, then erase the session. A
          second reviewer can rerun the inputs.
        </li>
      </ol>
      <button className="btn primary full" onClick={close}>
        Back to PatchWitness <Arrow />
      </button>
    </Modal>
  )
}
export function Conversation({ close, erase }: { close: () => void; erase: () => void }) {
  return (
    <Modal title="Talk through the change" close={close}>
      <p className="intro">
        Use this route for private work, unsupported code, accessibility needs or personal preference.
        Show only what you have permission to discuss.
      </p>
      <div className="prompt-box">
        <Kicker>Three prompts for the interviewer</Kicker>
        <ol>
          <li>What went wrong for a user, and which part of the fix did you work on?</li>
          <li>What example shows the fix? What should still work exactly as before?</li>
          <li>What change in the requirements would make you revisit this design?</li>
        </ol>
      </div>
      <p className="muted">
        Accept spoken, typed or diagrammed answers. Give the candidate time to correct the record. This
        route creates no score or saved outcome.
      </p>
      <div className="btn-row">
        <button className="btn secondary" onClick={close}>
          <Arrow back />
          Return
        </button>
        <button className="btn primary" onClick={erase}>
          Finish &amp; erase
        </button>
      </div>
    </Modal>
  )
}
export function SourceTag({ work }: { work: Work }) {
  const s = work.source
  if (s.type === 'github')
    return (
      <div className="tagline">
        <a className="link" {...outLink(githubLink(s.pr))}>
          <GitPullRequest size={15} />
          {s.pr.owner}/{s.pr.repo} {s.pr.kind === 'pull' ? '#' + s.pr.ref : s.head.slice(0, 7)}
          <ExternalLink size={13} />
        </a>
        {s.project && (
          <a className="link" {...outLink(s.project)}>
            DevSpot project <ExternalLink size={13} />
          </a>
        )}
      </div>
    )
  if (s.type === 'sample' && s.id === 'round')
    return (
      <a className="link" {...outLink(EXAMPLE_PR)}>
        es-toolkit #2248 · bundled <ExternalLink size={13} />
      </a>
    )
  return (
    <span className="quiet-tag">
      {s.type === 'local' ? 'Pasted code · on device' : 'Practice · synthetic change'}
    </span>
  )
}

const splitTokens =
  /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\/\/.*|\b(?:true|false|return|function|var|let|else|if|const|number|string|boolean|new|throw|class|null|typeof|undefined)\b|\b\d+(?:\.\d+)?\b|>=|<=|=>|===|!==|==|>|<)/g
export function Highlight({ line }: { line: string }) {
  return (
    <>
      {line.split(splitTokens).map((tok, i) =>
        i % 2 ? (
          <span
            key={i}
            className={
              tok.startsWith('//')
                ? 'comment'
                : /^["']/.test(tok)
                  ? 'literal'
                  : /^\d/.test(tok)
                    ? 'num'
                    : /^[a-z]/.test(tok)
                      ? 'kw'
                      : 'op'
            }
          >
            {tok}
          </span>
        ) : (
          tok
        ),
      )}
    </>
  )
}
export function CodeDiff({ pair, file, rev }: { pair: Pair; file: string; rev?: string }) {
  const [view, setView] = useState<'Diff' | 'Before' | 'After'>('Diff')
  const items: { sign: string; line: string; n: number }[] = []
  const changes =
    view === 'Diff'
      ? diffLines(pair.before + '\n', pair.after + '\n', { maxEditLength: 1400, timeout: 140 })
      : undefined
  let a = 1,
    b = 1
  if (changes)
    for (const part of changes) {
      for (const line of part.value.replace(/\n$/, '').split('\n')) {
        items.push({ sign: part.removed ? '-' : part.added ? '+' : ' ', line, n: part.removed ? a : b })
        if (!part.removed) b++
        if (!part.added) a++
      }
    }
  else {
    const raw = view === 'Before' ? pair.before : pair.after
    raw.split('\n').forEach((line, i) => items.push({ line, n: i + 1, sign: ' ' }))
  }
  return (
    <div className="code-panel">
      <div className="code-head">
        <span>
          <FileCode2 size={16} />
          <span className="path" title={file}>
            {file}
          </span>
        </span>
        <div className="switches" role="group" aria-label="Version">
          {(['Diff', 'Before', 'After'] as const).map((v) => (
            <button key={v} type="button" aria-pressed={v === view} onClick={() => setView(v)}>
              {v}
            </button>
          ))}
        </div>
      </div>
      {view === 'Diff' && !changes && (
        <Notice>Large change. Showing the after version. Switch versions to compare.</Notice>
      )}
      <div className="code-area" tabIndex={0} role="region" aria-label={view + ' source code'}>
        {items.map(({ line, n, sign }, i) => (
          <div key={i} className={'cline ' + (sign === '-' ? 'minus' : sign === '+' ? 'plus' : '')}>
            <span className="ln" aria-hidden>
              {n}
            </span>
            <span className="sign" aria-hidden>
              {sign}
            </span>
            <code>
              {sign !== ' ' && <span className="sr">{sign === '+' ? 'Added' : 'Removed'}</span>}
              <Highlight line={line} />
              {!line && ' '}
            </code>
          </div>
        ))}
      </div>
      <div className="code-foot">
        <span>{rev ? 'Revision ' + rev.slice(0, 9) : 'Isolated function'}</span>
        <span>
          <i className="dot minus-dot" />
          Before
          <i className="dot plus-dot" />
          After
        </span>
      </div>
    </div>
  )
}
export function ValueBox({ v }: { v: Output }) {
  return v.ok ? (
    <code className="value">{json(v.value)}</code>
  ) : (
    <span>{v.reason === 'limit' ? 'Limit reached' : 'No comparable output'}</span>
  )
}
export function RecordRow({ f, pair }: { f: Finding; pair: Pair }) {
  const titles = { changed: 'Expose the bug', stable: 'Protect a case', followup: 'Fresh input' }
  return (
    <div className="record">
      <div className="rec-title">
        <b>{titles[f.purpose]}</b>
        {f.status === 'reproduced' ? (
          <span className="matched">
            <Check size={15} />
            Reproduced
          </span>
        ) : (
          <span className="neutral">Discuss together</span>
        )}
      </div>
      <code className="rec-args">{describeArgs(pair, f.guess.args)}</code>
      <div className="observed">
        <span>
          Before <ValueBox v={f.reading.before} />
        </span>
        <ArrowRight size={15} />
        <span>
          After <ValueBox v={f.reading.after} />
        </span>
      </div>
      {f.status !== 'reproduced' && <p className="muted">{f.detail}</p>}
    </div>
  )
}
export function ExplainJSON({ many = false }: { many?: boolean }) {
  return (
    <details className="info-detail">
      <summary>
        <Info size={14} />
        Input format
        <ChevronDown size={14} />
      </summary>
      <p>
        Use JSON values such as <code>50</code>, <code>true</code>, <code>"text"</code>,{' '}
        <code>[1,2]</code> or <code>{'{"id":1}'}</code>.{' '}
        {many
          ? 'Wrap all arguments in an array, for example [5, 2]. Omit only trailing arguments.'
          : 'Enter a single value.'}{' '}
        Use finite, safe numbers. Comparisons are exact.
      </p>
    </details>
  )
}
export function ErrorLine({ message }: { message: string }) {
  return message ? <Notice warn>{message}</Notice> : null
}
export const messageOf = (e: unknown) =>
  e instanceof Error ? e.message : 'Something was unavailable. Try again.'
export function up() {
  window.scrollTo({ top: 0, behavior: 'instant' })
  requestAnimationFrame(() =>
    document.querySelector<HTMLElement>('#main-heading')?.focus({ preventScroll: true }),
  )
}
export function prevent(e: FormEvent) {
  e.preventDefault()
}
export function Erase({ onClick }: { onClick: () => void }) {
  return (
    <button className="text-btn" onClick={onClick}>
      <RotateCcw size={15} />
      End &amp; erase
    </button>
  )
}
