/** Compare the actual UI, including the browser's search deadline, with every
 * recorded follow-up. No application globals or evaluation shortcuts are used. */
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const json = (s) => JSON.parse(readFileSync(s, 'utf8'))
const expected = json('bench/followups.json')
const names = new Map(json('bench/tasks.json').map((t) => [t.id, t.name]))
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PW_BROWSER || undefined,
})
const errors = []
const data = []
mkdirSync('artifacts', { recursive: true })
try {
  const p = await browser.newPage({
    viewport: { width: 1210, height: 900 },
    locale: 'en-US',
    reducedMotion: 'reduce',
  })
  p.setDefaultTimeout(12500)
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route(/^https?:/, (r) => {
    errors.push(r.request().url())
    return r.abort()
  })
  const click = (name) => p.getByRole('button', { name, exact: true }).click()
  await p.goto(pathToFileURL('dist/index.html').href)
  await click('Evidence lab')
  await click('Compare follow-up strategies')
  assert.equal(await p.locator('#contrast-case option').count(), expected.length)
  for (const [i, task] of expected.entries()) {
    const input = task.probe?.input
    const alt = task.probe?.alternative
    const output = task.probe?.reading.after
    const call = names.get(task.task) + '(' + input.map((x) => JSON.stringify(x)).join(', ') + ')'
    await p.locator('#contrast-case').selectOption(String(i))
    const start = performance.now()
    await click('Find a new input')
    const box = p.locator('.comparison-output')
    await box.or(p.locator('.methods [role=alert]')).waitFor()
    const elapsed = Math.round(performance.now() - start)
    const exp = alt
      ? [call, alt.original, JSON.stringify(output.value), alt.replacement, JSON.stringify(alt.value)]
      : [call, 'After → ' + JSON.stringify(output.value)]
    const seen = await box.locator('code').allTextContents()
    const match = JSON.stringify(seen) === JSON.stringify(exp)
    if (!match)
      console.log(
        task.task,
        'Unexpected result',
        seen.slice(0, 2),
        await p.locator('.methods [role=alert]').allTextContents(),
      )
    if (i % 20 === 0) console.log('Checked', i + 1, 'of', expected.length)
    data.push({ task: task.task, ms: elapsed, match, contrast: seen.length > 2 })
    if (task.task === 'JavaScript/18' || task.task === 'JavaScript/137') {
      await p
        .locator('.methods')
        .screenshot({ path: 'artifacts/comparison-' + task.task.split('/')[1] + '.png' })
    }
  }
  const times = data.map((x) => x.ms).sort((a, b) => a - b)
  const summary = {
    chromium: browser.version(),
    tasks: data.length,
    matching: data.filter((d) => d.match).length,
    contrasts: data.filter((d) => d.contrast).length,
    medianMs: times[Math.floor(times.length / 2)],
    p95Ms: times[Math.ceil(times.length * 0.95) - 1],
    maxMs: times.at(-1),
    errors,
  }
  console.log(summary)
  writeFileSync('artifacts/followups-browser.json', JSON.stringify({ summary, data }, null, 2) + '\n')
  assert.deepEqual(errors, [])
  assert.equal(
    summary.matching,
    expected.length,
    'Inspect artifacts/followups-browser.json for drift or device limits.',
  )
} finally {
  await browser.close()
}
