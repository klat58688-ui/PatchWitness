import test from 'node:test'
import assert from 'node:assert/strict'
import { createPatch } from 'diff'
import { createHash } from 'node:crypto'
import {
  parsePR,
  githubLink,
  devspotURL,
  launchLink,
  readLaunch,
  originalFromPatch,
  blobName,
  loadChange,
  loadVersions,
  signingKeys,
  cancelNetwork,
} from '../src/core/github'
import type { Source } from '../src/core/types'

const url = 'https://github.com/example-org/a.b/pull/14',
  pr = parsePR(url)
const head = '2'.repeat(40)
const opener = { login: 'example', id: 9 }
const project = 'https://devspot.app/projects/example'
const before = 'function f(x){\n  return x>10\n}\n'
const after = before.replace('>', '>=')
const patch = '@@ -1,3 +1,3 @@\n function f(x){\n-  return x>10\n+  return x>=10\n }'
const buf = Buffer.from(after)
const sha = createHash('sha1')
  .update('blob ' + buf.length + '\0')
  .update(buf)
  .digest('hex')
const file = { filename: 'src/f.ts', status: 'modified', sha, changes: 2, patch }
const blob = { encoding: 'base64', size: buf.length, content: buf.toString('base64'), sha }
const info = { number: 14, head: { sha: head }, user: { type: 'User', ...opener }, changed_files: 5 }
function simulate(t: import('node:test').TestContext, entries: unknown[]) {
  const calls: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(init.credentials, 'omit')
    assert.equal(init.referrerPolicy, 'no-referrer')
    assert.equal(init.redirect, 'error')
    assert.equal(init.cache, 'no-store')
    assert.ok(!new Headers(init.headers).has('authorization'))
    assert.ok(url.startsWith('https://api.github.com/'))
    calls.push(url.slice('https://api.github.com'.length))
    const obj = entries.shift()
    assert.ok(obj)
    return obj instanceof Response ? obj : Response.json(obj)
  })
  return calls
}

test('Only canonical public pull requests or full commits enter the API', () => {
  assert.equal(githubLink(parsePR(url + '/files?diff=split#L1')), url)
  assert.equal(parsePR('https://github.com/a/b/commit/' + head).kind, 'commit')
  for (const bad of [
    url.replace('github.com', 'other.example'),
    url.replace('github.com', 'github.com.example'),
    url.replace('github.com', 'github.com@other.example'),
    url.replace('/a.b/', '/../'),
    url.replace('https:', 'http:'),
    url + '/files/f',
    url.replace('14', '0'),
    url.replace('pull', 'commit'),
    url.replace('/14', '/-5'),
  ])
    assert.throws(() => parsePR(bad))
  assert.equal(devspotURL(project + '?ref=x'), project)
  assert.equal(devspotURL(''), undefined)
  assert.throws(() => devspotURL('https://devspot.app/projects/new'))
  assert.throws(() => devspotURL('https://devspot.app.example/projects/test'))
})

test('Invitations carry pinned public context without answers or opener details', () => {
  const src: Source = { type: 'github', pr, head, blob: sha, path: file.filename, opener, project }
  const link = launchLink('https://example.test/app/?remove=true#old', src, 'f')
  assert.ok(link.startsWith('https://example.test/app/#'))
  assert.doesNotMatch(link, /opener|login|remove=|answer|token/)
  assert.deepEqual(readLaunch(new URL(link).hash), {
    url,
    project,
    head,
    name: 'f',
    file: file.filename,
  })
  assert.equal(readLaunch('#work=bad'), null)
  assert.equal(readLaunch('x'.repeat(2250)), null)
})

test('Git object names match the Git file format', async () => {
  assert.equal(await blobName(new Uint8Array()), 'e69de29bb2d1d6434b8b29ae775ad8c2e48c5391')
  assert.equal(await blobName(buf), sha)
})

test('Only complete round-tripping patches are accepted, including multiple hunks', () => {
  assert.equal(originalFromPatch(after, patch, 2), before)
  assert.throws(() => originalFromPatch(after, patch, 3))
  assert.throws(() => originalFromPatch(after, patch.replace('>=10', '>=50'), 2))
  assert.throws(() => originalFromPatch(after, patch.slice(0, -3), 2))
  const a = Array.from({ length: 35 }, (_, i) => 'line ' + i).join('\n') + '\n'
  const b = a.replace('line 3\n', 'x\ny\n').replace('line 32', 'end')
  const diff = createPatch('test.js', a, b)
  assert.equal(originalFromPatch(b, diff.slice(diff.indexOf('@@')), 5), a)
})

test('Read metadata, filter modified source files, check blob and re-read PR number and head', async (t) => {
  const calls = simulate(t, [
    info,
    [
      { ...file, status: 'added' },
      { ...file, filename: 'doc.md' },
      { ...file, filename: 'types.d.ts' },
      { ...file, filename: 'src/f.test.ts' },
      file,
    ],
    blob,
    info,
  ])
  const change = await loadChange(pr)
  assert.deepEqual(change.opener, opener)
  assert.deepEqual(
    change.files.map((f) => f.path),
    ['src/f.ts', 'src/f.test.ts'],
  )
  assert.deepEqual(await loadVersions(change, change.files[0]), { before, after })
  const path = '/repos/example-org/a.b'
  assert.deepEqual(calls, [
    path + '/pulls/14',
    path + '/pulls/14/files?per_page=100',
    path + '/git/blobs/' + sha,
    path + '/pulls/14',
  ])
})

test('A changed revision during import cannot be associated with the original invitation', async (t) => {
  simulate(t, [info, [file], blob, { ...info, head: { sha: '3'.repeat(40) } }])
  const c = await loadChange(pr)
  await assert.rejects(loadVersions(c, c.files[0]), /changed during import/)
})
test('A blob with the right length but different bytes is refused', async (t) => {
  simulate(t, [
    info,
    [file],
    { ...blob, content: Buffer.from(after.replace('10', '11')).toString('base64') },
  ])
  const c = await loadChange(pr)
  await assert.rejects(loadVersions(c, c.files[0]), /exact file revision/)
})

test('Commit bylines cannot serve as PR opener evidence', async (t) => {
  simulate(t, [{ ...info, sha: head, author: opener, files: [file] }, blob])
  const c = await loadChange(parsePR('https://github.com/example-org/a.b/commit/' + head))
  assert.equal(c.opener, undefined)
  assert.deepEqual(await loadVersions(c, c.files[0]), { before, after })
})

test('Unsupported files and API rate limits provide a local path', async (t) => {
  simulate(t, [info, [], new Response('Busy', { status: 429 })])
  await assert.rejects(loadChange(pr), /paste two functions/)
  await assert.rejects(loadChange(pr), /offline example/)
})
test('Account identity must match at signing-key lookup', async (t) => {
  const ks = [{ key: 'ssh-ed25519 test comment' }, { key: 'ssh-rsa unrelated' }]
  const calls = simulate(t, [ks, opener, ks, { ...opener, id: 789 }])
  assert.deepEqual(await signingKeys(opener), ['ssh-ed25519 test'])
  await assert.rejects(signingKeys(opener), /account changed/)
  assert.deepEqual(calls.slice(0, 2), ['/users/example/ssh_signing_keys?per_page=100', '/users/example'])
})
test('Cancelling an imported change aborts pending network work', async (t) => {
  t.mock.method(
    globalThis,
    'fetch',
    (_url: string, init: RequestInit) =>
      new Promise((_, reject) => {
        init.signal?.addEventListener('abort', () => reject(new DOMException('Abort', 'AbortError')))
      }),
  )
  const request = loadChange(pr)
  cancelNetwork()
  await assert.rejects(request, /GitHub/)
})
