import { applyPatch, parsePatch, reversePatch } from 'diff'
import type { PR, GithubFile, GithubSource, Source, Modules, Versions } from './types'
import { safeModulePath, MAX_HELPERS } from './paths'

export const EXAMPLE_PR = 'https://github.com/toss/es-toolkit/pull/2248'
export const SAMPLE_REV = '3fa33c95a942b9837f8940487a4ce0055015b09b'
const sha = /^[a-f0-9]{40}$/i
const user = /^[\w-]{1,39}$/
const repo = /^[\w.-]{1,100}$/
const github = 'https://api.github.com'
const active = new Set<AbortController>()
let generation = 0

export function parsePR(text: string): PR {
  const u =
    /^https:\/\/github\.com\/([\w-]+)\/([\w.-]+)\/(pull|commit)\/([a-fA-F0-9]+)(?:\/(?:files)?)?(?:[?#][^\s]*)?$/i.exec(
      text.trim(),
    )
  if (
    !u ||
    !user.test(u[1]) ||
    !repo.test(u[2]) ||
    /^\.+$/.test(u[2]) ||
    (u[3].toLowerCase() === 'pull' ? !/^[1-9]\d{0,9}$/.test(u[4]) : !sha.test(u[4]))
  )
    throw Error('Use a public github.com pull request or a commit URL with its full 40-character ID.')
  return { owner: u[1], repo: u[2], kind: u[3].toLowerCase() as PR['kind'], ref: u[4].toLowerCase() }
}
export const githubLink = (p: PR) => 'https://github.com/' + [p.owner, p.repo, p.kind, p.ref].join('/')
export const repoRoot = (p: PR) => 'https://github.com/' + p.owner + '/' + p.repo
export function devspotURL(input: string): string | undefined {
  if (!input.trim()) return
  const m = /^https:\/\/(?:[\w-]+\.)?devspot\.app\/projects\/([\w-]{1,110})\/?(?:[?#].*)?$/i.exec(
    input.trim(),
  )
  if (!m || ['new', 'edit'].includes(m[1].toLowerCase()))
    throw Error('Use a public DevSpot project URL, such as https://devspot.app/projects/1234.')
  return 'https://devspot.app/projects/' + m[1]
}

export function launchLink(site: string, src: Extract<Source, { type: 'github' }>, name: string) {
  const q = new URLSearchParams({ work: githubLink(src.pr), head: src.head, fn: name, file: src.path })
  if (src.project) q.set('project', src.project)
  return site.split(/[?#]/)[0] + '#' + q.toString()
}

export function readLaunch(hash: string) {
  if (hash.length > 2200) return null
  const q = new URLSearchParams(hash.replace(/^#/, ''))
  try {
    const p = parsePR(q.get('work') || ''),
      head = q.get('head') || '',
      file = q.get('file') || '',
      name = q.get('fn') || ''
    if (!sha.test(head) || !file || file.length > 400 || !/^[\w$]{1,80}$/.test(name)) return null
    return { url: githubLink(p), project: devspotURL(q.get('project') || ''), head, file, name }
  } catch {
    return null
  }
}

function pathFor(p: PR) {
  // Re-validate even a parsed ref so other callers cannot select arbitrary endpoints.
  const t = parsePR(githubLink(p))
  if (p.owner !== t.owner || p.repo !== t.repo || p.kind !== t.kind || p.ref !== t.ref)
    throw Error('Use a canonical GitHub change.')
  return '/repos/' + t.owner + '/' + t.repo
}

export function cancelNetwork() {
  generation++
  for (const c of active) c.abort()
}
function stillActive(run: number) {
  if (run !== generation) throw Error('This session has ended.')
}

async function api(path: string, max = 2_000_000) {
  const ctl = new AbortController()
  active.add(ctl)
  const timer = setTimeout(() => ctl.abort(), 14_000)
  try {
    const res = await fetch(github + path, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      cache: 'no-store',
      signal: ctl.signal,
      headers: { Accept: 'application/vnd.github+json' },
    })
    if (res.status === 403 || res.status === 429)
      throw Error('GitHub has limited public requests. Use the offline example or paste two functions.')
    if (!res.ok)
      throw Error('GitHub could not return this public item. Check the URL or choose a local example.')
    const reader = res.body?.getReader()
    if (!reader) throw Error('GitHub response unavailable.')
    let bytes = 0,
      text = ''
    const d = new TextDecoder()
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      if ((bytes += value.length) > max) {
        await reader.cancel()
        throw Error('This change is too large. Paste just the relevant functions.')
      }
      text += d.decode(value, { stream: true })
    }
    return JSON.parse(text + d.decode())
  } catch (e) {
    if (e instanceof TypeError || e instanceof DOMException || e instanceof SyntaxError)
      throw Error(
        'Could not reach GitHub. Check your connection, paste a local pair, or try a bundled example.',
      )
    throw e
  } finally {
    clearTimeout(timer)
    active.delete(ctl)
  }
}

function metadata(p: PR, data: any) {
  const head = p.kind === 'pull' ? data?.head?.sha : data?.sha
  if (
    typeof head !== 'string' ||
    !sha.test(head) ||
    (p.kind === 'commit' && head !== p.ref) ||
    (p.kind === 'pull' && String(data.number) !== p.ref)
  )
    throw Error('GitHub could not pin this revision.')
  const opener =
    p.kind === 'pull' &&
    data.user?.type === 'User' &&
    user.test(data.user.login) &&
    Number.isSafeInteger(data.user.id)
      ? { login: String(data.user.login), id: Number(data.user.id) }
      : undefined
  return { head, opener }
}

export async function loadChange(pr: PR): Promise<GithubSource> {
  const run = generation
  const path = pathFor(pr) + (pr.kind === 'pull' ? '/pulls/' : '/commits/') + pr.ref
  const info = await api(path)
  stillActive(run)
  const { head, opener } = metadata(pr, info)
  const list = pr.kind === 'pull' ? await api(path + '/files?per_page=100') : info.files
  if (!Array.isArray(list)) throw Error('No file list is available for this revision.')
  const files: GithubFile[] = []
  for (const file of list) {
    if (
      file.status !== 'modified' ||
      typeof file.filename !== 'string' ||
      file.filename.length > 400 ||
      !/\.[cm]?[jt]sx?$/i.test(file.filename) ||
      /\.d\.ts$/i.test(file.filename) ||
      typeof file.patch !== 'string' ||
      !file.patch.startsWith('@@ ') ||
      file.patch.length > 160_000 ||
      typeof file.sha !== 'string' ||
      !sha.test(file.sha) ||
      !Number.isSafeInteger(file.changes) ||
      file.changes <= 0
    )
      continue
    files.push({ path: file.filename, sha: file.sha, patch: file.patch, changes: file.changes })
  }
  const likelyTest = (f: GithubFile) =>
    /\.test\.|\.spec\.|__tests__|\/tests?\/|(?:^|\/)test\./.test(f.path) ? 1 : 0
  files.sort((a, b) => likelyTest(a) - likelyTest(b) || a.changes - b.changes)
  if (!files.length)
    throw Error(
      'No modified JavaScript or TypeScript file with a usable diff here. Try a smaller change, paste two functions, or switch to a conversation.',
    )
  const complete = pr.kind === 'pull' ? list.length === info.changed_files : list.length < 30
  const changedPaths = complete
    ? list.flatMap((f) => [f.filename, f.previous_filename].filter((x) => typeof x === 'string'))
    : undefined
  return { pr, head, opener, files, total: info.changed_files ?? list.length, changedPaths }
}

export function originalFromPatch(after: string, patch: string, changes: number) {
  const diffs = parsePatch(patch)
  if (diffs.length !== 1 || !diffs[0].hunks.length) throw Error('The diff is incomplete.')
  const lines = after.split('\n')
  let found = 0
  for (const h of diffs[0].hunks) {
    let index = h.newStart - 1,
      oldN = 0,
      newN = 0
    for (const line of h.lines) {
      if (line[0] === '\\') continue
      if (line[0] === '+' || line[0] === '-') found++
      if (line[0] !== '+') oldN++
      if (line[0] !== '-') {
        newN++
        if (line.slice(1).replace(/\r$/, '') !== lines[index++]?.replace(/\r$/, ''))
          throw Error('The patch context does not match the selected file.')
      }
    }
    if (newN !== h.newLines || oldN !== h.oldLines) throw Error('The diff is truncated.')
  }
  if (found !== changes) throw Error('The diff does not cover every changed line.')
  const before = applyPatch(after, reversePatch(diffs[0]), { fuzzFactor: 0 })
  if (before === false || applyPatch(before, diffs[0], { fuzzFactor: 0 }) !== after)
    throw Error('Could not reproduce the complete GitHub change. Try a smaller file.')
  return before
}

/** Recompute Git's blob object name for compatibility with the GitHub REST API. */
export async function blobName(bytes: Uint8Array) {
  const header = new TextEncoder().encode('blob ' + bytes.length + '\0')
  const payload = new Uint8Array(header.length + bytes.length)
  payload.set(header)
  payload.set(bytes, header.length)
  const hash = await crypto.subtle.digest('SHA-1', payload)
  return Array.from(new Uint8Array(hash), (x) => x.toString(16).padStart(2, '0')).join('')
}

export async function loadVersions(change: GithubSource, file: GithubFile) {
  const run = generation
  if (!change.files.includes(file) || !sha.test(file.sha)) throw Error('Choose a file from this change.')
  const root = pathFor(change.pr)
  const blob = await api(root + '/git/blobs/' + file.sha, 440_000)
  if (
    blob.sha !== file.sha ||
    blob.encoding !== 'base64' ||
    blob.size > 200_000 ||
    typeof blob.content !== 'string'
  )
    throw Error('Choose a text file up to 200 KB or paste its functions.')
  const body = Uint8Array.from(atob(blob.content), (c) => c.charCodeAt(0))
  if (body.byteLength !== blob.size) throw Error('GitHub sent an incomplete file.')
  if (!globalThis.crypto?.subtle || (await blobName(body)) !== file.sha)
    throw Error('Could not confirm the exact file revision. Use a local example or try again.')
  const after = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(body)
  const before = originalFromPatch(after, file.patch, file.changes)
  stillActive(run)
  if (change.pr.kind === 'pull') {
    const latest = metadata(change.pr, await api(root + '/pulls/' + change.pr.ref))
    if (latest.head !== change.head || latest.opener?.id !== change.opener?.id)
      throw Error('The pull request changed during import. Reload it before continuing.')
  }
  return { before, after }
}

export function canReadHelpers(change: GithubSource, paths: string[]) {
  const changed = change.changedPaths
  return (
    !!changed &&
    paths.length > 0 &&
    paths.length <= MAX_HELPERS &&
    paths.every(
      (path) =>
        safeModulePath(path) && (!changed.includes(path) || change.files.some((f) => f.path === path)),
    )
  )
}

/** Resolve only the literal paths presented to the interviewer. Unchanged files
 * use one pinned version after confirming the change list is complete. Modified
 * files go through the same patch round trip as the main file. */
export async function readHelpers(change: GithubSource, paths: string[]): Promise<Modules> {
  if (!canReadHelpers(change, paths) || !sha.test(change.head))
    throw Error('Choose a smaller change or paste local helpers.')
  const run = generation
  const result: Modules = {}
  for (const path of paths) {
    stillActive(run)
    const edited = change.files.find((x) => x.path === path)
    let pair: Versions
    if (edited) pair = await loadVersions(change, edited)
    else {
      const obj = await api(
        pathFor(change.pr) +
          '/contents/' +
          path.split('/').map(encodeURIComponent).join('/') +
          '?ref=' +
          change.head,
        440_000,
      )
      if (
        obj.type !== 'file' ||
        obj.path !== path ||
        typeof obj.sha !== 'string' ||
        !sha.test(obj.sha) ||
        obj.encoding !== 'base64' ||
        obj.size > 200000 ||
        typeof obj.content !== 'string' ||
        obj.target
      )
        throw Error('A helper is unavailable. Continue with a local example.')
      const bytes = Uint8Array.from(atob(obj.content), (c) => c.charCodeAt(0))
      if (bytes.length !== obj.size || (await blobName(bytes)) !== obj.sha)
        throw Error('Could not confirm a helper file.')
      const content = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
      pair = { before: content, after: content }
    }
    result[path] = pair
  }
  stillActive(run)
  return result
}

/** Explicit second consent only. Signing keys are distinct from Git commit bylines. */
export async function signingKeys(opener: { login: string; id: number }) {
  const run = generation
  if (!user.test(opener.login) || !Number.isSafeInteger(opener.id))
    throw Error('The opener account could not be resolved.')
  const path = '/users/' + opener.login
  const keys = await api(path + '/ssh_signing_keys?per_page=100', 160_000)
  stillActive(run)
  const account = await api(path, 100_000)
  if (account.id !== opener.id || account.login !== opener.login || !Array.isArray(keys))
    throw Error('The account changed. Refresh the public pull request.')
  return keys
    .filter((k) => typeof k.key === 'string' && k.key.startsWith('ssh-ed25519 '))
    .map((k) => String(k.key).split(' ').slice(0, 2).join(' '))
}
