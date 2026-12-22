import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync } from 'node:fs'

const text = (path) => readFileSync(path, 'utf8').replace(/\r\n?/g, '\n')
const pkg = JSON.parse(text('package.json'))
const repo = process.env.PW_REPO ?? (pkg.repository?.url || '')
const site = process.env.PW_SITE ?? (pkg.homepage || '')
if (repo && !/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(repo))
  throw Error('Invalid repository URL')
if (site && !/^https:\/\/[a-zA-Z0-9_.-]+(?:\/[\w.-]+)*\/?$/.test(site)) throw Error('Invalid site URL')
const depNames = [
  ...Object.keys(pkg.dependencies),
  'scheduler',
  '@jitl/quickjs-ffi-types',
  '@babel/types',
  '@babel/helper-string-parser',
  '@babel/helper-validator-identifier',
]
const notices = [
  'Practice example #2248 is from toss/es-toolkit. The original code is included under the MIT license. It is used to demonstrate a rounding fix, without evaluating its contributors.',
  text('licenses/es-toolkit-LICENSE.txt'),
  text('licenses/es-toolkit-NOTICE.txt'),
  'HumanEvalPack (BigCode, OctoPack) extends HumanEval-X and OpenAI HumanEval. The benchmark fixture is included with the source. See the benchmark documentation for the evaluation procedure.',
  text('bench/OCTOPACK-LICENSE.txt'),
  text('bench/HUMANEVAL-LICENSE.txt'),
  text('bench/APACHE-2.0.txt'),
  ...depNames.map((m) => m + '\n' + text('node_modules/' + m + '/LICENSE')),
].join('\n\n––––––––––––––––\n\n')
const base = {
  bundle: true,
  minify: true,
  write: false,
  legalComments: 'none',
  target: 'es2022',
  charset: 'utf8',
  platform: 'browser',
  format: 'iife',
  define: { 'process.env.NODE_ENV': '"production"' },
}
const worker = (await build({ ...base, entryPoints: ['src/core/worker.ts'] })).outputFiles[0].text
const tasks = JSON.parse(text('bench/tasks.json')).filter((x) => x.changed + x.stable > 0)
const labels = text('bench/comparable.jsonl')
const comparable = labels
  .trim()
  .split('\n')
  .map((x) => JSON.parse(x))
if (tasks.length !== comparable.length || tasks.some((x, i) => x.name !== comparable[i].fn))
  throw Error('Benchmark rows out of sync. Regenerate the recorded artifacts together.')
const experiments = JSON.parse(text('bench/followups.json')).map((x) => {
  const row = tasks.findIndex((t) => t.id === x.task)
  const tests = comparable[row].tests
  const seeds = x.seeds.map((input) =>
    tests.findIndex((t) => JSON.stringify(input) === JSON.stringify(t.args)),
  )
  if (seeds.length !== 2 || seeds.includes(-1)) throw Error('Missing seed for ' + x.task)
  return { task: x.task, row, seeds, contrast: x.contrast === 'confirmed' }
})
const main = await build({
  ...base,
  entryPoints: ['src/App.tsx'],
  jsx: 'automatic',
  define: {
    ...base.define,
    EMBEDDED_WORKER: JSON.stringify(worker),
    SOURCE_REPO: JSON.stringify(repo),
    PUBLIC_SITE: JSON.stringify(site),
    LICENSES: JSON.stringify(notices),
    REFERENCE_CASES: JSON.stringify(labels),
    EXPERIMENTS: JSON.stringify(experiments),
  },
})
const js = main.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/\r\n?/g, '\n')
const hash = createHash('sha256').update(js).digest('base64')
const font = (family, path, weight) => {
  const src = readFileSync('node_modules/' + path + '.woff2').toString('base64')
  return (
    '@font-face{font-family:"' +
    family +
    '";font-style:normal;font-weight:' +
    weight +
    ';font-display:swap;src:url(data:font/woff2;base64,' +
    src +
    ') format("woff2")}'
  )
}
const css = [
  font('DM Sans', '@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal', '100 1000'),
  font(
    'Space Grotesk',
    '@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal',
    '300 700',
  ),
  font('Plex Mono', '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal', '400 700'),
  text('src/app.css'),
  text('src/session.css'),
  text('src/review.css'),
  text('src/small.css'),
].join('\n')
const icon =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" rx="10" fill="#3154ef"/><path d="M6 10h10q5 0 5 5v18M33 10h-6m4 1v7q0 7-7 7H9" stroke="white" stroke-width="5.8" fill="none"/><circle cx="9" cy="25" r="4.5" fill="#ffdd57"/></svg>'
// Keep source, predictions and live results out of automatic page translation.
// Some translators replace text nodes that React still needs for the next step.
const html = `<!doctype html>
<html lang="en" translate="no" class="notranslate"><head><meta charset="utf-8">
<meta name="google" content="notranslate">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="#f9f9f5">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${hash}' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; font-src data:; img-src data:; connect-src https://api.github.com; worker-src blob:; base-uri 'none'; form-action 'none'; object-src 'none'">
<title>PatchWitness · Show your work with two tests</title>
<meta name="description" content="Turn a public pull request or two functions into a private, replayable interview. Test one change, protect one behavior and discuss a fresh input.">
<meta property="og:title" content="PatchWitness · Show your work with two tests">
<meta property="og:description" content="A live code interview with local replay, voluntary signing-key evidence and no candidate score.">
${site ? '<meta property="og:image" content="' + site.replace(/\/?$/, '/') + 'cover.png">' : ''}
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(icon)}"><style>${css}</style>
</head><body translate="no" class="notranslate"><div id="root" translate="no" class="notranslate"></div><noscript>Enable JavaScript to run the local work sample.</noscript><script>${js}</script></body></html>`
mkdirSync('dist', { recursive: true })
writeFileSync('dist/index.html', html)
writeFileSync('dist/.nojekyll', '')
for (const file of ['cover.png', 'demo.mp4', 'demo.vtt', 'watch.html', 'replay.json']) {
  if (existsSync(file)) copyFileSync(file, 'dist/' + file)
}
console.log('Built a standalone page (' + (Buffer.byteLength(html) / 1048576).toFixed(2) + ' MiB).')
