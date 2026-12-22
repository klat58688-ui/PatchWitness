import { useState } from 'react'
import {
  GitPullRequest,
  CodeXml,
  ShieldCheck,
  ChevronRight,
  Link2,
  Braces,
  ArrowLeft,
  FileCode2,
  MessageCircleMore,
  ExternalLink,
} from 'lucide-react'
import {
  Arrow,
  Kicker,
  Agree,
  Notice,
  ErrorLine,
  CodeDiff,
  messageOf,
  outLink,
  CopyButton,
  HOME,
  Spinner,
  up,
} from './ui'
import {
  parsePR,
  devspotURL,
  loadChange,
  loadVersions,
  EXAMPLE_PR,
  readLaunch,
  githubLink,
  launchLink,
  canReadHelpers,
  readHelpers,
} from './core/github'
import { inspect } from './core/client'
import type { GithubSource, GithubFile, Work, Pair, Source, Modules, Versions } from './core/types'
import { localExample } from './core/samples'
import { MAX_HELPERS } from './core/paths'

export function GithubSample(
  change: GithubSource,
  file: GithubFile,
  pair: Pair,
  project?: string,
): Work {
  const source: Source = {
    type: 'github',
    pr: change.pr,
    head: change.head,
    blob: file.sha,
    path: file.path,
    opener: change.opener,
    project,
  }
  const title =
    change.pr.owner +
    '/' +
    change.pr.repo +
    (change.pr.kind === 'pull' ? ' #' + change.pr.ref : ' · ' + change.head.slice(0, 7))
  const known =
    change.pr.owner === 'toss' &&
    change.pr.repo === 'es-toolkit' &&
    change.pr.ref === '2248' &&
    pair.name === 'round'
  return {
    source,
    title,
    filename: file.path,
    pair,
    summary: known
      ? 'This change fixes a decimal rounding error. Try the amount 1.005 with precision 2, then a value just below it.'
      : 'Describe the problem this change was meant to solve and your part in it. Choose two inputs you can discuss.',
  }
}
export function LocalSample(pair: Pair): Work {
  return {
    source: { type: 'local' },
    title: pair.name,
    filename: 'local/' + pair.name + '.ts',
    pair,
    summary:
      'Explain the change, the behavior it should preserve and your part in the work. These functions stay on this device.',
  }
}
type SetupProps = {
  initial: 'github' | 'local'
  start: (w: Work) => void
  back: () => void
  talk: () => void
  privacy: () => void
  launch: ReturnType<typeof readLaunch>
}
export function Setup({ initial, start, back, talk, privacy, launch }: SetupProps) {
  const [mode, changeMode] = useState(initial)
  const [url, link] = useState(launch?.url || '')
  const [project, setProject] = useState(launch?.project || '')
  const [agreed, agree] = useState(false)
  const [before, setBefore] = useState(''),
    [after, setAfter] = useState('')
  const [scope, limit] = useState(launch)
  const [error, fail] = useState(''),
    [pending, setPending] = useState('')
  const [change, put] = useState<GithubSource>()
  const [file, choose] = useState<GithubFile>()
  const [choices, setChoices] = useState<Pair[]>([])
  const [base, keepBase] = useState<Versions>()
  const [mods, keepModules] = useState<Modules>({})
  const [consent, allowHelpers] = useState(false)
  const [at, pick] = useState(0)
  const pair = choices[at]
  const github = mode === 'github'
  function resetPairs() {
    setChoices([])
    pick(0)
    choose(undefined)
    fail('')
    keepModules({})
    keepBase(undefined)
    allowHelpers(false)
  }
  function reset() {
    resetPairs()
    put(undefined)
    agree(false)
    limit(null)
  }
  function switchTo(m: 'github' | 'local') {
    if (!pending && mode !== m) {
      reset()
      changeMode(m)
    }
  }
  async function preview(f?: GithubFile) {
    fail('')
    if (!agreed || pending) return
    setPending(
      f ? 'Reading the pinned version…' : github ? 'Reading public changes…' : 'Isolating functions…',
    )
    try {
      if (github && !f) {
        devspotURL(project)
        const pr = parsePR(url)
        const c = await loadChange(pr)
        if (scope && (c.head !== scope.head || !c.files.some((t) => t.path === scope.file)))
          throw Error(
            'This invitation refers to a different revision. Confirm the change with the candidate before starting over.',
          )
        put(c)
      } else {
        let pairs: Pair[]
        if (github && f && change) {
          const v = await loadVersions(change, f)
          keepBase(v)
          pairs = await inspect(v.before, v.after, f.path)
          if (scope) pairs = pairs.filter((p) => p.name === scope.name)
          if (!pairs.length)
            throw Error('The invited function is missing. Confirm the selected change together.')
          choose(f)
        } else {
          pairs = await inspect(before, after)
        }
        setChoices(pairs)
        pick(0)
      }
      up()
    } catch (e) {
      fail(messageOf(e))
    } finally {
      setPending('')
    }
  }
  const work = pair
    ? change && file
      ? GithubSample(change, file, pair, devspotURL(project))
      : LocalSample(pair)
    : null
  const requested = (pair?.needs ?? []).filter((x) => !Object.hasOwn(mods, x))
  const canAdd =
    !!change &&
    canReadHelpers(change, requested) &&
    requested.length + Object.keys(mods).length <= MAX_HELPERS
  async function add() {
    if (!canAdd || !base || !change || !file || !consent || pending) return
    fail('')
    setPending('Reading approved imports…')
    try {
      const all = { ...mods, ...(await readHelpers(change, requested)) }
      const updated = await inspect(base.before, base.after, file.path, all)
      const next = updated.find((x) => x.name === pair.name)
      if (!next)
        throw Error(
          'These helpers are too complex to isolate. Paste a smaller pair or start a discussion.',
        )
      keepModules(all)
      setChoices(choices.map((x) => updated.find((y) => y.name === x.name) ?? x))
    } catch (e) {
      fail(messageOf(e))
    } finally {
      setPending('')
      allowHelpers(false)
    }
  }
  const site = location.protocol === 'https:' ? location.href.split(/[?#]/)[0] : HOME
  return (
    <main className="shell page setup">
      <button
        className="back-link"
        onClick={() => {
          if (pair) {
            resetPairs()
            up()
          } else if (change) {
            reset()
            up()
          } else back()
        }}
        disabled={!!pending}
      >
        <ArrowLeft size={16} />
        {pair ? 'Change selection' : change ? 'Choose a new change' : 'Home'}
      </button>
      <Kicker>Prepare the interview</Kicker>
      <h1 id="main-heading" tabIndex={-1}>
        {pair ? 'Review this function' : change ? 'Choose a changed file' : 'Bring your own change'}
      </h1>
      <p className="intro">
        {pair
          ? 'Check that both versions make sense in isolation. The runner does not load the rest of the project.'
          : change
            ? 'Select a small function you worked on. Only the selected file is loaded for replay.'
            : 'Choose a change you can share. A small function with a clear return value works best.'}
      </p>
      <div className="setup-grid">
        <div className="card setup-body">
          {!change && !pair && (
            <>
              <div className="tabs" role="group" aria-label="Source">
                <button onClick={() => switchTo('github')} aria-pressed={github} disabled={!!pending}>
                  <GitPullRequest size={18} />
                  Public GitHub
                </button>
                <button onClick={() => switchTo('local')} aria-pressed={!github} disabled={!!pending}>
                  <CodeXml size={18} />
                  Paste code
                </button>
              </div>
              {github ? (
                <>
                  {scope && (
                    <Notice>
                      This DevSpot work sample links to a public change. Check the repository with the
                      candidate before opening it. The association is self-reported.
                    </Notice>
                  )}
                  <div className="label-row">
                    <label htmlFor="url">Pull request or commit URL</label>
                    <button
                      className="link"
                      disabled={!!pending}
                      onClick={() => {
                        reset()
                        link(EXAMPLE_PR)
                        setProject('')
                      }}
                    >
                      Try a real PR
                    </button>
                  </div>
                  <input
                    id="url"
                    type="url"
                    value={url}
                    onChange={(e) => {
                      link(e.target.value)
                      reset()
                    }}
                    placeholder="https://github.com/owner/repository/pull/42"
                    maxLength={500}
                    disabled={!!pending}
                    autoComplete="off"
                    spellCheck="false"
                  />
                  <p className="help">
                    Use a public pull request or a full commit URL. A PR can support an optional
                    signing-key check.
                  </p>
                  <label htmlFor="devspot">
                    DevSpot project URL <span className="optional">Optional</span>
                  </label>
                  <input
                    id="devspot"
                    type="url"
                    value={project}
                    onChange={(e) => {
                      setProject(e.target.value)
                      reset()
                    }}
                    placeholder="https://devspot.app/projects/…"
                    maxLength={300}
                    disabled={!!pending}
                    autoComplete="off"
                    spellCheck="false"
                  />
                  <p className="help">
                    Create a work sample link to put on your DevSpot project. The team should check that
                    the project links to this repository.
                  </p>
                </>
              ) : (
                <>
                  <div className="label-row">
                    <label htmlFor="before">Before</label>
                    <button
                      className="link"
                      disabled={!!pending}
                      onClick={() => {
                        setBefore(localExample.before)
                        setAfter(localExample.after)
                        reset()
                      }}
                    >
                      Fill a pagination example
                    </button>
                  </div>
                  <textarea
                    className="source-input"
                    id="before"
                    placeholder="function pages(items, size) { … }"
                    spellCheck="false"
                    autoComplete="off"
                    disabled={!!pending}
                    value={before}
                    onChange={(e) => {
                      setBefore(e.target.value)
                      reset()
                    }}
                    maxLength={200000}
                  />
                  <label htmlFor="after">After</label>
                  <textarea
                    className="source-input"
                    id="after"
                    placeholder="function pages(items, size) { … }"
                    spellCheck="false"
                    autoComplete="off"
                    disabled={!!pending}
                    value={after}
                    onChange={(e) => {
                      setAfter(e.target.value)
                      reset()
                    }}
                    maxLength={200000}
                  />
                  <p className="help">
                    Paste only code you are allowed to use. Remove secrets and personal information
                    first.
                  </p>
                </>
              )}
              <Agree
                checked={agreed}
                change={(a) => {
                  if (!pending) agree(a)
                }}
              >
                I have permission to use this code. Everyone taking part agrees to{' '}
                {github
                  ? 'read the public change from GitHub and replay it here. GitHub receives the request and network metadata.'
                  : 'replay these functions on this device.'}
              </Agree>
              <button
                className="btn primary full"
                disabled={
                  !agreed || !!pending || (github ? !url.trim() : !before.trim() || !after.trim())
                }
                onClick={() => preview()}
              >
                {pending ? (
                  <>
                    <Spinner />
                    {pending}
                  </>
                ) : (
                  <>
                    {github ? 'Find changed files' : 'Preview changes'}
                    <Arrow />
                  </>
                )}
              </button>
            </>
          )}
          {change && !pair && (
            <>
              <div className="label-row">
                <a className="link" {...outLink(githubLink(change.pr))}>
                  {change.pr.owner}/{change.pr.repo} <ExternalLink size={14} />
                </a>
                <code>{change.head.slice(0, 9)}</code>
              </div>
              <p className="help">
                Showing modified JS and TS files with complete patch text available for inspection,
                ordered by size. We read the first {change.pr.kind === 'pull' ? 100 : 30} file entries at
                most.
              </p>
              <div className="file-list">
                {change.files
                  .filter((f) => !scope || f.path === scope.file)
                  .map((f) => (
                    <button
                      className="file-row"
                      key={f.path}
                      onClick={() => preview(f)}
                      disabled={!!pending}
                    >
                      <FileCode2 size={18} />
                      <code>{f.path}</code>
                      <small>{f.changes} lines</small>
                      <ChevronRight size={17} />
                    </button>
                  ))}
              </div>
              {!!pending && (
                <div className="status" role="status">
                  <Spinner />
                  {pending}
                </div>
              )}
            </>
          )}
          {work && (
            <>
              <label htmlFor="func">Function to discuss</label>
              <select
                id="func"
                value={at}
                disabled={!!pending}
                onChange={(e) => {
                  pick(Number(e.target.value))
                  allowHelpers(false)
                  fail('')
                }}
              >
                {choices.map((p, i) => (
                  <option key={p.name} value={i}>
                    {p.name}({p.params.join(', ')})
                  </option>
                ))}
              </select>
              <CodeDiff pair={pair} file={work.filename} rev={change?.head} />
              {!!pair.helpers?.length && (
                <p className="help">
                  Included public helpers from {pair.helpers.join(', ')}. Review them below the main
                  code.
                </p>
              )}
              {canAdd && (
                <div className="helper-prompt">
                  <b>Include local imports?</b>
                  <p className="help">
                    This function references additional files. Without them, some inputs may have no
                    comparable result.
                  </p>
                  {requested.map((path) => (
                    <code key={path}>{path}</code>
                  ))}
                  <Agree
                    checked={consent}
                    change={(v) => {
                      if (!pending) allowHelpers(v)
                    }}
                  >
                    Everyone agrees to read these paths at the same GitHub revision. GitHub receives
                    requests for these files.
                  </Agree>
                  <button className="btn secondary full" disabled={!!pending || !consent} onClick={add}>
                    {pending ? (
                      <>
                        <Spinner />
                        {pending}
                      </>
                    ) : (
                      'Include approved helpers'
                    )}
                  </button>
                </div>
              )}
              {(pair.truncated || (!!pair.needs?.length && !canAdd)) && (
                <Notice>
                  Some helpers are outside the supported file set. Paths that need them may have no
                  comparison. Paste a small self-contained version if needed.
                </Notice>
              )}
              <p className="help">
                Both versions run as standalone functions in a local QuickJS worker. A dependency, unsafe
                value or runtime limit can make the result inconclusive.
              </p>
              <button className="btn primary full" disabled={!!pending} onClick={() => start(work)}>
                Start interview <Arrow />
              </button>
              {site && work.source.type === 'github' && (
                <details className="starter">
                  <summary>
                    <Link2 size={16} />
                    Create a DevSpot work sample link
                  </summary>
                  <p>
                    Paste this link into your DevSpot project description. It preselects the public
                    repository, revision, file and function. The visitor still chooses whether to contact
                    GitHub. It contains no answers or assessment.
                  </p>
                  <textarea
                    aria-label="DevSpot work sample link"
                    readOnly
                    rows={3}
                    value={launchLink(site, work.source, pair.name)}
                  />
                  <CopyButton text={launchLink(site, work.source, pair.name)} label="Copy sample link" />
                </details>
              )}
            </>
          )}
          <ErrorLine message={error} />
          {error && github && (
            <button className="link" onClick={() => switchTo('local')}>
              Try pasting code <Arrow />
            </button>
          )}
        </div>
        <aside className="sidebar">
          <div className="side-block">
            <div className="mini-icon">
              <Braces size={21} />
            </div>
            <h3>Choose a small change</h3>
            <p>
              Use a synchronous, named JavaScript or TypeScript function. Keep its name and number of
              arguments the same across versions. Use simple JSON inputs and outputs.
            </p>
            <p>
              Small named imports from relative JS or TS paths are optional on GitHub. Databases, side
              effects, UI components and full builds are outside this runner.
            </p>
          </div>
          <div className="side-block">
            <div className="mini-icon">
              <ShieldCheck size={21} />
            </div>
            <h3>Keep it voluntary</h3>
            <p>
              No recording or account login. The candidate can pause, correct the record or opt for a
              conversation.
            </p>
            <button className="link" onClick={privacy}>
              See data handling <Arrow />
            </button>
          </div>
          <button className="btn secondary" onClick={talk}>
            <MessageCircleMore size={16} />
            Talk it through instead
          </button>
        </aside>
      </div>
    </main>
  )
}
