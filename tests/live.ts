/** Optional read-only check. The two public projects are test code only. */
import assert from 'node:assert/strict'
import { EXAMPLE_PR, loadChange, loadVersions, readHelpers, parsePR } from '../src/core/github'
import { extract } from '../src/core/extract'
import { loadEngine, runPair } from '../src/core/replay'
import type { Modules, Value } from '../src/core/types'

const q = await loadEngine()
async function probe(
  url: string,
  path: string,
  name: string,
  tests: [Value[], Value, Value][],
  allowed: string[],
) {
  const change = await loadChange(parsePR(url))
  const f = change.files.find((x) => x.path === path)
  assert.ok(f)
  const v = await loadVersions(change, f)
  let helpers: Modules = {}
  const target = () => extract(v.before, v.after, path, helpers).find((x) => x.name === name)!
  for (let i = 0; i < 2; i++) {
    const required = target().needs ?? []
    if (!required.length) break
    assert.ok(
      required.every((x) => allowed.includes(x)),
      'The public file requests a different set of dependencies.',
    )
    helpers = { ...helpers, ...(await readHelpers(change, required)) }
  }
  const p = target()
  assert.ok(p)
  assert.deepEqual(p.helpers ?? [], [...allowed].sort())
  for (const [args, before, after] of tests) {
    assert.deepEqual(runPair(q, p, args), {
      before: { ok: true, value: before },
      after: { ok: true, value: after },
    })
  }
  console.log(
    JSON.stringify({
      url,
      path,
      head: change.head,
      blob: f.sha,
      helpers: p.helpers ?? [],
      testedPairs: tests.length,
    }),
  )
}

await probe(
  EXAMPLE_PR,
  'src/math/round.ts',
  'round',
  [
    [[1.005, 2], 1, 1.01],
    [[1.004, 2], 1, 1],
  ],
  [],
)
await probe(
  'https://github.com/toss/es-toolkit/commit/b26a445dedaf0a307d83fa691c8ddfe9e3b4ddc9',
  'src/compat/math/add.ts',
  'add',
  [
    [[null, '1'], '1', 'null1'],
    [[6, 4], 10, 10],
  ],
  ['src/compat/util/toNumber.ts', 'src/compat/util/toString.ts', 'src/compat/predicate/isSymbol.ts'],
)
