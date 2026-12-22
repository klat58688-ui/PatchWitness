export type Value = string | number | boolean | null | Value[] | { [k: string]: Value }

export type Pair = {
  name: string
  params: string[]
  before: string
  after: string
  beforeJS: string
  afterJS: string
  start: number
  needs?: string[]
  helpers?: string[]
  truncated?: boolean
}
export type Versions = { before: string; after: string }
export type Modules = Record<string, Versions>

export type PR = {
  kind: 'pull' | 'commit'
  owner: string
  repo: string
  ref: string
}

export type GithubFile = {
  path: string
  sha: string
  patch: string
  changes: number
}

export type GithubSource = {
  pr: PR
  head: string
  /** GitHub PR opener. Commit author fields are deliberately excluded. */
  opener?: { login: string; id: number }
  files: GithubFile[]
  total: number
  changedPaths?: string[]
}

export type Source =
  | { type: 'sample'; id: string }
  | { type: 'local' }
  | {
      type: 'github'
      pr: PR
      head: string
      blob: string
      path: string
      opener?: { login: string; id: number }
      project?: string
    }

export type Work = {
  source: Source
  pair: Pair
  title: string
  filename: string
  summary: string
  demo?: { changed: Guess; stable: Guess; example: Value[]; hint: string }
}

export type Output =
  | { ok: true; value: Value }
  | { ok: false; reason: 'limit' | 'unsupported' | 'exception' | 'unavailable' }

export type Reading = { before: Output; after: Output }
export type Alternative = { original: string; replacement: string; value: Value; index: number }
export type Probe = { input: Value[]; reading: Reading; alternative?: Alternative }
export type Guess = { args: Value[]; before: Value; after: Value }
export type Purpose = 'changed' | 'stable' | 'followup'
export type Finding = {
  guess: Guess
  reading: Reading
  purpose: Purpose
  status: 'reproduced' | 'revisit' | 'inconclusive'
  detail: string
}

export type SuiteRow = { fn: string; before: string; after: string; tests: Guess[] }
export type BlindTask = Omit<SuiteRow, 'tests'> & { inputs: Value[][] }
export type GuestRequest =
  | { op: 'parse'; before: string; after: string; path: string; modules?: Modules }
  | { op: 'run'; pair: Pair; inputs: Value[][] }
  | { op: 'probe'; pair: Pair; seeds: [Value[], Value[]]; pool: Value[][] }
  | { op: 'suite'; tasks: BlindTask[] }

export type Evidence = {
  results: Finding[]
  assisted: boolean
  explanation: string
  acknowledged: boolean
}
