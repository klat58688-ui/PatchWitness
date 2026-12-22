import type { Source, Value, Guess, Work, Finding, Pair, Reading } from './types'
import { parsePR, githubLink } from './github'
import { workHash } from './keyproof'
import { validate, check, equal } from './values'
import { samples } from './samples'
import { safeModulePath, MAX_HELPERS } from './paths'

type ReplayRef =
  | { kind: 'sample'; id: string }
  | { kind: 'github'; url: string; head: string; blob: string; path: string; helpers?: string[] }
  | { kind: 'local' }
export type Packet = {
  schema: 'patchwitness/1'
  source: ReplayRef
  fn: string
  fingerprint: string
  predictions: Guess[]
}
function publicRef(src: Source, helpers?: string[]): ReplayRef {
  if (src.type === 'github')
    return {
      kind: 'github',
      url: githubLink(src.pr),
      head: src.head,
      blob: src.blob,
      path: src.path,
      ...(helpers?.length ? { helpers } : {}),
    }
  if (src.type === 'sample') return { kind: 'sample', id: src.id }
  return { kind: 'local' }
}

export async function packet(work: Work, results: Finding[]): Promise<Packet> {
  return {
    schema: 'patchwitness/1',
    source: publicRef(work.source, work.pair.helpers),
    fn: work.pair.name,
    fingerprint: await workHash(work),
    predictions: results.map((x) => x.guess),
  }
}

function fields(x: object, names: string[]) {
  if (
    !x ||
    typeof x !== 'object' ||
    Array.isArray(x) ||
    Object.keys(x).length !== names.length ||
    names.some((k) => !Object.hasOwn(x, k))
  )
    throw Error('Unrecognized data in the replay file.')
}

/** Reject embedded code, saved outcomes, old identity assertions and extra fields. */
export function parsePacket(raw: string): Packet {
  if (raw.length > 90_000) throw Error('Choose a smaller PatchWitness replay.')
  let x
  try {
    x = JSON.parse(raw)
  } catch {
    throw Error('Choose a valid replay JSON file.')
  }
  fields(x, ['schema', 'source', 'fn', 'fingerprint', 'predictions'])
  if (
    x.schema !== 'patchwitness/1' ||
    typeof x.fn !== 'string' ||
    !/^[A-Za-z_$][\w$]{0,79}$/.test(x.fn) ||
    typeof x.fingerprint !== 'string' ||
    !/^[a-f0-9]{64}$/.test(x.fingerprint)
  )
    throw Error('This replay version is unsupported.')
  const s = x.source
  if (s?.kind === 'sample') {
    fields(s, ['kind', 'id'])
    if (!samples.some((y) => y.id === s.id)) throw Error('Unknown sample.')
  } else if (s?.kind === 'github') {
    fields(s, ['kind', 'url', 'head', 'blob', 'path', ...('helpers' in s ? ['helpers'] : [])])
    if (
      'helpers' in s &&
      (!Array.isArray(s.helpers) ||
        !s.helpers.length ||
        s.helpers.length > MAX_HELPERS ||
        new Set(s.helpers).size !== s.helpers.length ||
        s.helpers.some((k: unknown) => typeof k !== 'string' || !safeModulePath(k) || k === s.path))
    )
      throw Error('Unsupported helper paths.')
    if (
      typeof s.url !== 'string' ||
      githubLink(parsePR(s.url)) !== s.url ||
      typeof s.path !== 'string' ||
      !s.path.length ||
      s.path.length > 400 ||
      typeof s.head !== 'string' ||
      typeof s.blob !== 'string' ||
      !/^[0-9a-f]{40}$/.test(s.head) ||
      !/^[0-9a-f]{40}$/.test(s.blob)
    )
      throw Error('Unrecognized public revision.')
  } else if (s?.kind === 'local') fields(s, ['kind'])
  else throw Error('Unknown source.')
  if (!Array.isArray(x.predictions) || x.predictions.length < 1 || x.predictions.length > 3)
    throw Error('Expected one to three predictions.')
  for (const p of x.predictions) {
    fields(p, ['args', 'before', 'after'])
    if (!Array.isArray(p.args) || !p.args.length || p.args.length > 8) throw Error('Invalid input list.')
    validate(p.args)
    validate(p.before)
    validate(p.after)
  }
  for (let i = 1; i < x.predictions.length; i++)
    if (x.predictions.slice(0, i).some((p: Guess) => equal(p.args, x.predictions[i].args)))
      throw Error('Use distinct test inputs.')
  return x as Packet
}

export async function recheck(
  x: Packet,
  work: Work,
  runner: (p: Pair, inputs: Value[][]) => Promise<Reading[]>,
) {
  if (!equal(x.source, publicRef(work.source, work.pair.helpers)))
    throw Error('The source does not match this replay. Confirm the exact change together.')
  if (x.fn !== work.pair.name || (await workHash(work)) !== x.fingerprint)
    throw Error('The function has changed. Reopen the exact source or start a new work sample.')
  const observed = await runner(
    work.pair,
    x.predictions.map((p) => p.args),
  )
  return x.predictions.map((g, i) =>
    check(g, observed[i], i === 0 ? 'changed' : i === 1 ? 'stable' : 'followup'),
  )
}

export function privateSummary(
  work: Work,
  results: Finding[],
  assisted: boolean,
  keyLinked: boolean,
  discussion: string,
  corrected = false,
) {
  const context =
    work.source.type === 'github'
      ? 'Public GitHub change'
      : work.source.type === 'local'
        ? 'Locally supplied functions'
        : 'Practice example'
  const label = ['Changed case', 'Preserved case', 'Fresh input']
  return [
    'PatchWitness | Interview note',
    context + (assisted ? ' · Guided examples used' : ''),
    corrected ? 'Revisions were made after a replay. Only the final examples are summarized.' : '',
    ...results.map(
      (f, i) =>
        label[i] +
        ' — ' +
        (f.status === 'reproduced'
          ? 'predictions reproduced'
          : f.status === 'inconclusive'
            ? 'no machine comparison'
            : 'reviewed together'),
    ),
    results.length < 3 ? 'Alternative route — discuss the remaining cases together.' : '',
    keyLinked
      ? 'An Ed25519 signing key listed for the PR opener signed a fresh prompt in this session.'
      : '',
    discussion.trim() ? 'Context approved by the candidate\n' + discussion.trim() : '',
    'Scope — these observations show behavior on specific inputs. Identity, sole authorship and intent remain unverified.',
    'Ask about collaborators and tools. Resolve any differences with the candidate. No hiring recommendation.',
  ]
    .filter(Boolean)
    .join('\n')
}
