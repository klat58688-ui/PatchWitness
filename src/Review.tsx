import { useEffect, useState } from 'react'
import {
  Check,
  ChevronDown,
  Download,
  KeyRound,
  ShieldCheck,
  FileJson2,
  FileText,
  MessageCircleMore,
  Trash2,
} from 'lucide-react'
import {
  Agree,
  CopyButton,
  ErrorLine,
  Kicker,
  Notice,
  RecordRow,
  SourceTag,
  Spinner,
  download,
  messageOf,
} from './ui'
import type { Finding, Work } from './core/types'
import { privateSummary, packet, parsePacket } from './core/receipt'
import { challengeFor, type Challenge, verifyKey, NAMESPACE } from './core/keyproof'
import { signingKeys } from './core/github'

function KeyCheck({
  work,
  results,
  linked,
  onLinked,
}: {
  work: Work
  results: Finding[]
  linked: boolean
  onLinked: () => void
}) {
  const s = work.source
  const [ok, agree] = useState(false)
  const [busy, wait] = useState(false)
  const [message, setMessage] = useState('')
  const [prompt, setPrompt] = useState<Challenge>()
  const [keys, store] = useState<string[]>([])
  if (s.type !== 'github' || !s.opener || s.pr.kind !== 'pull') return null
  const account = s.opener
  async function issue() {
    if (!ok || busy) return
    wait(true)
    setMessage('')
    setPrompt(undefined)
    store([])
    try {
      const pub = await signingKeys(account)
      if (!pub.length) {
        setMessage('No supported public signing key was found. Continue without this optional step.')
        return
      }
      const fresh = await challengeFor(work, results)
      store(pub)
      setPrompt(fresh)
    } catch (e) {
      setMessage(messageOf(e))
    } finally {
      wait(false)
    }
  }
  async function verify(file: File) {
    if (!ok || !prompt || busy) return
    if (file.size > 4096 || !/\.sig$/i.test(file.name)) {
      setMessage('Select the detached .sig file only. Never provide a private key.')
      return
    }
    wait(true)
    setMessage('')
    try {
      const verdict = await verifyKey(prompt, await file.text(), keys)
      if (verdict === 'linked' && Date.now() < prompt.expires) {
        setPrompt(undefined)
        store([])
        onLinked()
      } else if (verdict === 'expired' || Date.now() >= prompt.expires)
        setMessage('The prompt expired. Create a fresh prompt or skip this step.')
      else if (verdict === 'unavailable')
        setMessage('This browser cannot verify the signature. Continue without the key check.')
      else
        setMessage(
          'The signature could not be confirmed against this prompt and key list. Check the chosen file together or skip this step.',
        )
    } catch {
      setMessage('Could not read that file. You may skip this step.')
    } finally {
      wait(false)
    }
  }
  if (linked)
    return (
      <div className="linked">
        <ShieldCheck size={20} />
        <div>
          <b>Signing key confirmed</b>
          <p>
            One public Ed25519 signing key listed for @{account.login}, the PR opener, signed this
            session prompt. This establishes possession of a key only. Keys can be shared and work can be
            collaborative.
          </p>
        </div>
      </div>
    )
  return (
    <details className="advanced">
      <summary>
        <KeyRound size={17} />
        Check a signing key <span className="optional">Optional</span>
        <ChevronDown size={16} />
      </summary>
      <p>
        This interviewer-led check links a fresh prompt to a key listed for the PR opener,{' '}
        <strong>@{account.login}</strong>. Skip it freely, especially for pair work, team accounts or
        missing keys.
      </p>
      <Agree
        checked={ok}
        change={(v) => {
          if (!busy) {
            agree(v)
            setPrompt(undefined)
            store([])
            setMessage('')
          }
        }}
      >
        The candidate agrees to read the opener’s public signing keys and account ID from GitHub, and
        understands that a detached signature reveals a public key.
      </Agree>
      {!prompt && (
        <button className="btn secondary" onClick={issue} disabled={!ok || busy}>
          {busy ? <Spinner /> : <KeyRound size={16} />}Prepare one-time prompt
        </button>
      )}
      {prompt && (
        <>
          <p>
            <b>Interviewer</b> &nbsp;Keep this tab open. Send the file to the candidate using your agreed
            private channel. The prompt expires in 20 minutes. You can renew it without penalty.
          </p>
          <details>
            <summary>Inspect the exact prompt</summary>
            <pre className="note">{prompt.text}</pre>
          </details>
          <div className="btn-row">
            <button className="btn secondary" onClick={() => download('patchwitness.txt', prompt.text)}>
              <Download size={15} />
              Save prompt
            </button>
            <button className="link" disabled={busy} onClick={issue}>
              Renew prompt
            </button>
          </div>
          <p>
            <b>Candidate</b> &nbsp;Inspect the file. If you agree, sign it locally with an{' '}
            <em>existing</em> GitHub Ed25519 signing key. Use your own signing-key path. Never share your
            key, passphrase or account credentials.
          </p>
          <pre className="note command">
            ssh-keygen -Y sign -f ~/.ssh/id_ed25519 -n {NAMESPACE} patchwitness.txt
          </pre>
          <p>
            Return only <code>patchwitness.txt.sig</code> to the interviewer. Delete temporary files when
            finished.
          </p>
          <label htmlFor="signature">Interviewer’s local signature check</label>
          <input
            type="file"
            id="signature"
            accept=".sig"
            disabled={busy}
            onChange={(e) => {
              const f = e.currentTarget.files?.[0]
              e.currentTarget.value = ''
              if (f) verify(f)
            }}
          />
        </>
      )}
      {message && <Notice>{message}</Notice>}
    </details>
  )
}

type Props = {
  work: Work
  results: Finding[]
  reason: string
  assisted: boolean
  corrected: boolean
  end: () => void
  talk: () => void
}
export function Review({ work, results, assisted, corrected, reason, end, talk }: Props) {
  const [ctx, context] = useState('')
  const [approval, approve] = useState(false)
  const [linked, confirmKey] = useState(false)
  const [tab, select] = useState<'note' | 'file'>('note')
  const [record, save] = useState('')
  const [error, fail] = useState('')
  const [saved, tell] = useState('')
  const body = privateSummary(work, results, assisted, linked, ctx, corrected)
  useEffect(() => {
    let cancel = false
    packet(work, results)
      .then((x) => {
        const raw = JSON.stringify(x, null, 2)
        parsePacket(raw)
        if (!cancel) save(raw)
      })
      .catch(() => {
        if (!cancel) fail('Replay export is unavailable for this input. You can still share the note.')
      })
    return () => {
      cancel = true
    }
  }, [work, results])
  function reset() {
    approve(false)
    tell('')
  }
  const note = tab === 'note'
  const ready = approval && (note || !!record)
  const all = results.length === 3 && results.every((v) => v.status === 'reproduced')
  return (
    <section className="review">
      <SourceTag work={work} />
      <h1 id="main-heading" tabIndex={-1}>
        Review the evidence
      </h1>
      <p className="intro">
        Check this record together. Add context, correct a detail or end without saving.
      </p>
      <div className="review-grid">
        <div>
          <section className="card replay-list">
            <div className="review-heading">
              <div className="mini-icon">
                {all ? <Check size={22} /> : <MessageCircleMore size={22} />}
              </div>
              <div>
                <h2>{all ? 'Both tests and the follow-up replayed' : 'A conversation to continue'}</h2>
                <p>
                  {work.pair.name} · {work.filename}
                </p>
              </div>
            </div>
            {results.map((f, i) => (
              <RecordRow f={f} pair={work.pair} key={i} />
            ))}
            {reason && <Notice>{reason}</Notice>}
            {(assisted || corrected) && (
              <p className="help">
                {assisted ? 'Guided examples or hints were used. ' : ''}
                {corrected
                  ? 'The candidate revised a prediction. Only the final examples appear here.'
                  : ''}
              </p>
            )}
            <div className="boundary">
              <ShieldCheck size={20} />
              <p>
                These examples show how this function behaved. They cannot establish personal identity,
                intent or sole authorship.
              </p>
            </div>
            <KeyCheck
              work={work}
              results={results}
              linked={linked}
              onLinked={() => {
                reset()
                confirmKey(true)
              }}
            />
          </section>
          <section className="follow-up">
            <Kicker>Ask the candidate</Kicker>
            <h3>What part was yours, and what would you change next?</h3>
            <p>
              Invite context about collaboration, AI tools or constraints. Allow time to clarify,
              verbally or in writing.
            </p>
            <button className="link" onClick={talk}>
              <MessageCircleMore size={16} />
              More conversation prompts
            </button>
          </section>
        </div>
        <section className="card export-card">
          <div className="review-heading">
            <div>
              <Kicker>Optional handoff</Kicker>
              <h2>Choose what to share</h2>
            </div>
          </div>
          <div className="tabs" role="group" aria-label="Export format">
            <button
              aria-pressed={note}
              onClick={() => {
                select('note')
                reset()
              }}
            >
              <FileText size={16} />
              Team note
            </button>
            <button
              aria-pressed={!note}
              onClick={() => {
                select('file')
                reset()
              }}
            >
              <FileJson2 size={16} />
              Replay file
            </button>
          </div>
          {note ? (
            <>
              <label htmlFor="notes">
                Candidate context <span className="optional">Optional</span>
              </label>
              <textarea
                autoComplete="off"
                spellCheck="false"
                id="notes"
                placeholder="Add a correction or explain how the work was shared."
                value={ctx}
                onChange={(e) => {
                  context(e.target.value)
                  reset()
                }}
                maxLength={700}
                rows={3}
              />
              <p className="help">
                Leave out names, personal details and private code. This note is for a human reviewer.
              </p>
              <div className="tiny">Exact preview</div>
              <pre className="note">{body}</pre>
            </>
          ) : (
            <>
              <Notice>
                This file includes test inputs, predictions, the function name and a fingerprint. A
                public change also includes its URL, file paths and revision. It excludes code, notes,
                key proofs and verdicts.
              </Notice>
              <p className="help">
                Use “Replay file” on the home screen to check the inputs independently. Pasted functions
                must be provided again. A file cannot prove who created it.
              </p>
              <ErrorLine message={error} />
              {record && (
                <details className="json-file">
                  <summary>Inspect exact JSON</summary>
                  <pre className="note">{record}</pre>
                </details>
              )}
            </>
          )}
          <Agree
            checked={approval}
            change={(v) => {
              approve(v)
              tell('')
            }}
          >
            We have reviewed this {note ? 'note' : 'file'} together and agree to share it with the hiring
            team. We have agreed when to delete it.
          </Agree>
          <div className="btn-row">
            <button
              className="btn primary"
              disabled={!ready}
              onClick={() => {
                if (!ready) return
                download(
                  note ? 'patchwitness-note.txt' : 'patchwitness-replay.json',
                  note ? body : record,
                  note ? undefined : 'application/json',
                )
                tell('Download requested. Keep the file only for the agreed period.')
              }}
            >
              <Download size={16} />
              {note ? 'Save note' : 'Save replay'}
            </button>
            {note && <CopyButton text={body} label="Copy note" disabled={!ready} />}
          </div>
          {saved && (
            <p role="status" className="help">
              {saved}
            </p>
          )}
          <hr />
          <button className="text-btn" onClick={end}>
            <Trash2 size={16} />
            Erase session
          </button>
          <p className="help">Clears this tab. Copies you exported yourself remain with you.</p>
        </section>
      </div>
    </section>
  )
}
