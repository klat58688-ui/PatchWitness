/**
 * OpenSSH SSHSIG v1 framing (openssh-portable/PROTOCOL.sshsig).
 * All signature verification and digests use the platform's Web Crypto API.
 * This module never receives a private key.
 */
import type { Finding, Work } from './types'
import { githubLink } from './github'

const enc = new TextEncoder()
const dec = new TextDecoder('utf-8', { fatal: true })
type Bytes = Uint8Array<ArrayBuffer>
export const NAMESPACE = 'patchwitness-v1'
export const lifetime = 20 * 60 * 1000

export async function digest(text: string) {
  const bytes = await crypto.subtle.digest('SHA-256', enc.encode(text))
  return Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, '0')).join('')
}
export function workHash(work: Work) {
  const p = work.pair
  return digest(JSON.stringify([p.name, p.before, p.after]))
}
export type Challenge = {
  text: string
  issued: number
  expires: number
}
export async function challengeFor(
  work: Work,
  results: Finding[],
  now = Date.now(),
): Promise<Challenge> {
  const src = work.source
  if (
    src.type !== 'github' ||
    src.pr.kind !== 'pull' ||
    !src.opener ||
    !/^[a-f0-9]{40}$/.test(src.head) ||
    !/^[a-f0-9]{40}$/.test(src.blob)
  )
    throw Error('A public pull request with an opener is required.')
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(24)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('')
  const sample = await workHash(work)
  const answers = await digest(
    JSON.stringify(results.map((x) => [x.purpose, x.guess.args, x.guess.before, x.guess.after])),
  )
  const expires = now + lifetime
  const text = [
    'PatchWitness / voluntary proof of key possession',
    'This one-time statement links a live work sample to a public signing key.',
    'It grants no authorization and makes no claim of sole authorship.',
    'Pull request: ' + githubLink(src.pr),
    'Opener account ID: ' + src.opener.id,
    'Head: ' + src.head,
    'File path (JSON): ' + JSON.stringify(src.path),
    'File revision: ' + src.blob,
    'Function: ' + work.pair.name,
    'Work sample SHA-256: ' + sample,
    'Predictions SHA-256: ' + answers,
    'Session: ' + nonce,
    'Issued UTC: ' + new Date(now).toISOString(),
    'Expires UTC: ' + new Date(expires).toISOString(),
    '',
  ].join('\n')
  return { text, issued: now, expires }
}

function join(...blocks: Bytes[]): Bytes {
  const all = new Uint8Array(blocks.reduce((n, b) => n + b.length, 0))
  let at = 0
  for (const b of blocks) {
    all.set(b, at)
    at += b.length
  }
  return all
}
function field(b: Bytes) {
  const n = new Uint8Array(4)
  new DataView(n.buffer).setUint32(0, b.length)
  return join(n, b)
}
function reader(bytes: Bytes) {
  let at = 0
  const take = (n: number) => {
    if (n < 0 || at + n > bytes.length) throw Error('Invalid signature length.')
    at += n
    return bytes.slice(at - n, at)
  }
  const integer = () => new DataView(take(4).buffer).getUint32(0)
  const value = () => take(integer())
  const string = () => dec.decode(value())
  const done = () => {
    if (at !== bytes.length) throw Error('Unexpected trailing data.')
  }
  return { take, integer, value, string, done }
}
function parseSignature(armor: string) {
  if (armor.length > 4096) throw Error('Use a detached SSH signature.')
  const match =
    /^-----BEGIN SSH SIGNATURE-----\r?\n([A-Za-z0-9+/=\r\n]+)\r?\n-----END SSH SIGNATURE-----$/.exec(
      armor.trim(),
    )
  if (!match) throw Error('Use the detached SSH signature only.')
  const buffer = Uint8Array.from(atob(match[1]), (c) => c.charCodeAt(0))
  const r = reader(buffer)
  if (dec.decode(r.take(6)) !== 'SSHSIG' || r.integer() !== 1) throw Error('Use SSHSIG version 1.')
  const publicBlob = r.value()
  const pk = reader(publicBlob)
  if (pk.string() !== 'ssh-ed25519') throw Error('Use an Ed25519 signing key.')
  const publicKey = pk.value()
  pk.done()
  const namespace = r.value(),
    reserved = r.value(),
    algorithm = r.value()
  if (dec.decode(namespace) !== NAMESPACE || reserved.length !== 0)
    throw Error('Different signature purpose.')
  const alg = dec.decode(algorithm)
  if (alg !== 'sha256' && alg !== 'sha512') throw Error('Unsupported digest.')
  const sig = reader(r.value())
  r.done()
  if (sig.string() !== 'ssh-ed25519') throw Error('Unsupported signature type.')
  const signature = sig.value()
  sig.done()
  if (publicKey.length !== 32 || signature.length !== 64) throw Error('Unexpected length.')
  return {
    publicKey,
    signature,
    alg,
    namespace,
    reserved,
    algorithm,
    publicLine: 'ssh-ed25519 ' + btoa(String.fromCharCode(...publicBlob)),
  }
}

export type Binding = 'linked' | 'expired' | 'unavailable' | 'different-key' | 'unconfirmed'
export async function verifyKey(
  challenge: Challenge,
  armor: string,
  keys: readonly string[],
  now = Date.now(),
): Promise<Binding> {
  if (
    !Number.isSafeInteger(now) ||
    now < challenge.issued ||
    now >= challenge.expires ||
    challenge.expires - challenge.issued !== lifetime
  )
    return 'expired'
  if (!keys.length || !globalThis.crypto?.subtle) return 'unavailable'
  let s: ReturnType<typeof parseSignature>
  try {
    s = parseSignature(armor)
  } catch {
    return 'unconfirmed'
  }
  if (!keys.some((key) => key.trim().split(/\s+/).slice(0, 2).join(' ') === s.publicLine))
    return 'different-key'
  try {
    const messageDigest = await crypto.subtle.digest(
      s.alg === 'sha512' ? 'SHA-512' : 'SHA-256',
      enc.encode(challenge.text),
    )
    const signedData = join(
      enc.encode('SSHSIG'),
      field(s.namespace),
      field(s.reserved),
      field(s.algorithm),
      field(new Uint8Array(messageDigest)),
    )
    const key = await crypto.subtle.importKey('raw', s.publicKey, { name: 'Ed25519' }, false, ['verify'])
    return (await crypto.subtle.verify({ name: 'Ed25519' }, key, s.signature, signedData))
      ? 'linked'
      : 'unconfirmed'
  } catch {
    return 'unavailable'
  }
}
