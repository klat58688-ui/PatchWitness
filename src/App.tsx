import { useState, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { ShieldCheck, X, Menu, ArrowUpRight, Trash2, CircleHelp, CirclePlay } from 'lucide-react'
import { Home } from './Home'
import { Setup } from './Setup'
import { Interview } from './Interview'
import { Verify } from './Verify'
import { Lab } from './Lab'
import {
  Conversation,
  Guide,
  Privacy,
  Modal,
  Logo,
  Erase,
  outLink,
  REPO,
  CONTENT_LINK,
  HOME,
  up,
} from './ui'
import { readLaunch, cancelNetwork } from './core/github'
import { cancelJobs } from './core/client'
import type { Work } from './core/types'

type Page = 'home' | 'setup' | 'interview' | 'verify' | 'lab'
type Dialog = 'guide' | 'privacy' | 'conversation' | 'erase' | 'notices' | null
declare const LICENSES: string

function App() {
  const [launch, setLaunch] = useState(() => readLaunch(location.hash))
  const [page, show] = useState<Page>(launch ? 'setup' : 'home')
  const [popup, setPopup] = useState<Dialog>(null)
  const [mode, setMode] = useState<'local' | 'github'>('github')
  const [work, setWork] = useState<Work>()
  const [banner, say] = useState('')
  const [menu, openMenu] = useState(false)
  const close = () => setPopup(null)
  const guide = () => setPopup('guide')
  const privacy = () => setPopup('privacy')
  const talk = () => setPopup('conversation')
  const end = () => setPopup('erase')
  const session = page === 'interview'
  const exit = (next: Page = 'home') => {
    cancelNetwork()
    cancelJobs()
    if (location.hash) {
      try {
        history.replaceState(null, '', location.href.split('#')[0])
      } catch {
        location.replace('#')
      }
    }
    setLaunch(null)
    close()
    openMenu(false)
    show(next)
    setWork(undefined)
    say('')
    up()
  }
  const erase = () => {
    exit()
    say('Session erased. Exported files and clipboard copies stay with you.')
  }
  useEffect(() => {
    const restore = (e: PageTransitionEvent) => {
      if (e.persisted) erase()
    }
    window.addEventListener('pageshow', restore)
    return () => window.removeEventListener('pageshow', restore)
  }, [])
  useEffect(() => {
    if (!banner) return
    const t = setTimeout(() => say(''), 4500)
    return () => clearTimeout(t)
  }, [banner])
  useEffect(() => {
    document.title = {
      home: 'PatchWitness · Show your work with two tests',
      setup: 'Choose a change · PatchWitness',
      verify: 'Independent replay · PatchWitness',
      interview: 'Private interview · PatchWitness',
      lab: 'Evidence lab · PatchWitness',
    }[page]
  }, [page])
  const start = (w: Work) => {
    setWork(w)
    show('interview')
    openMenu(false)
    say('')
    up()
  }
  const setup = (m: 'github' | 'local') => {
    setMode(m)
    exit('setup')
  }
  const lab = () => exit('lab')
  const verify = () => exit('verify')
  const home = () => exit()
  return (
    <>
      <header className="topbar">
        <div className="shell header-inner">
          <button className="brand-btn" onClick={session ? end : home} aria-label="PatchWitness home">
            <Logo />
          </button>
          {session ? (
            <div className="nav-session">
              <button className="text-btn" onClick={guide}>
                <CircleHelp size={16} />
                Guide
              </button>
              <Erase onClick={end} />
            </div>
          ) : (
            <>
              <nav aria-label="Main" className={menu ? 'open' : ''}>
                <button
                  onClick={() => {
                    openMenu(false)
                    guide()
                  }}
                >
                  How it works
                </button>
                {HOME && (
                  <a
                    className="watch-demo"
                    {...outLink(location.protocol === 'file:' ? HOME + 'watch.html' : './watch.html')}
                  >
                    <CirclePlay size={16} />
                    Watch demo
                  </a>
                )}
                <button aria-current={page === 'lab' ? 'page' : undefined} onClick={lab}>
                  Evidence lab
                </button>
                <button aria-current={page === 'verify' ? 'page' : undefined} onClick={verify}>
                  Replay file
                </button>
                <button
                  className="nav-privacy"
                  onClick={() => {
                    openMenu(false)
                    privacy()
                  }}
                >
                  <ShieldCheck size={17} />
                  Privacy
                </button>
                {REPO && (
                  <a className="nav-repo" {...outLink(REPO)}>
                    GitHub <ArrowUpRight size={15} />
                  </a>
                )}
              </nav>
              <button
                aria-label={menu ? 'Close navigation' : 'Open navigation'}
                aria-expanded={menu}
                className="hamburger icon-button"
                onClick={() => openMenu(!menu)}
              >
                {menu ? <X /> : <Menu />}
              </button>
            </>
          )}
        </div>
      </header>
      {banner && (
        <div className="toast" role="status">
          <ShieldCheck size={18} />
          {banner}
          <button className="icon-button" aria-label="Dismiss" onClick={() => say('')}>
            <X size={17} />
          </button>
        </div>
      )}
      {page === 'home' && <Home {...{ start, setup, lab, guide }} />}
      {page === 'setup' && <Setup initial={mode} back={home} {...{ start, talk, privacy, launch }} />}
      {page === 'interview' && work && <Interview {...{ work, end, talk, privacy }} />}
      {page === 'verify' && <Verify back={home} />}
      {page === 'lab' && <Lab back={home} verify={verify} />}
      <footer className="shell foot">
        <div>
          PatchWitness <span>·</span>{' '}
          <a {...outLink(CONTENT_LINK)}>
            Hack the Halls by DevSpot <ArrowUpRight size={13} />
          </a>
        </div>
        <div>
          <button onClick={() => setPopup('notices')}>Credits &amp; licenses</button>
          <button onClick={privacy}>Privacy</button>
        </div>
      </footer>
      {popup === 'guide' && <Guide close={close} />}
      {popup === 'privacy' && <Privacy close={close} />}
      {popup === 'conversation' && <Conversation close={close} erase={erase} />}
      {popup === 'erase' && (
        <Modal title="End this session?" close={close}>
          <p className="intro">
            Clear the functions, predictions, context and key check from this tab. This cannot recall
            files or clipboard copies you already shared.
          </p>
          <div className="btn-row">
            <button className="btn secondary" onClick={close}>
              Keep working
            </button>
            <button className="btn danger" onClick={erase}>
              <Trash2 size={16} />
              End &amp; erase
            </button>
          </div>
        </Modal>
      )}
      {popup === 'notices' && (
        <Modal title="Credits & licenses" close={close} wide>
          <p>
            PatchWitness is an independent Hack the Halls entry built with OpenAI Codex. It has no
            affiliation with GitHub or the authors of the example changes. Bundled practice code and
            benchmark data are credited below.
          </p>
          <pre className="note licenses">{LICENSES}</pre>
        </Modal>
      )}
    </>
  )
}
// A browser extension can replace live DOM nodes. Keep the recovery view
// independent of React and never include code, interview details or errors.
const mount = document.getElementById('root')!
function recover() {
  cancelNetwork()
  cancelJobs()
  document.title = 'Restart the work sample · PatchWitness'
  const panel = document.createElement('main')
  panel.className = 'shell'
  panel.style.cssText = 'max-width:38rem;margin:12vh auto;line-height:1.6'
  const label = document.createElement('strong')
  label.textContent = 'PatchWitness'
  const heading = document.createElement('h1')
  heading.textContent = 'This session stopped'
  heading.tabIndex = -1
  const message = document.createElement('p')
  message.textContent =
    'The page could not continue. If a translator or extension changed the page, try the original English version. You can also talk through the change together.'
  const restart = document.createElement('button')
  restart.className = 'btn primary'
  restart.style.marginTop = '1.5rem'
  restart.textContent = 'Start a new session'
  restart.onclick = () => {
    if (location.hash) {
      try {
        history.replaceState(null, '', location.href.split('#')[0])
      } catch {
        location.replace('#')
      }
    }
    location.reload()
  }
  panel.append(label, heading, message, restart)
  mount.replaceChildren(panel)
  heading.focus()
}
createRoot(mount, { onUncaughtError: recover }).render(<App />)
