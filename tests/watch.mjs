/** Run against our own local web server in a headless browser with H.264 and AAC. */
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

mkdirSync('artifacts', { recursive: true })
const server = spawn(process.execPath, ['scripts/serve.mjs'], {
  env: { ...process.env, PORT: '0' },
  windowsHide: true,
})
const trace = { video: {}, layouts: [], chapterChecks: [], accessibility: [], errors: [] }
let browser
try {
  const [line] = await once(server.stdout, 'data', { signal: AbortSignal.timeout(5000) })
  const base = line.toString().trim().split(' ').pop()
  assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/)
  const file = readFileSync('dist/demo.mp4')
  const res = await fetch(base + '/demo.mp4', { headers: { Range: 'bytes=1024-2047' } })
  assert.equal(res.status, 206)
  assert.equal(res.headers.get('content-range'), 'bytes 1024-2047/' + file.length)
  assert.deepEqual(Buffer.from(await res.arrayBuffer()), file.subarray(1024, 2048))
  const captions = readFileSync('dist/demo.vtt', 'utf8')
    .trim()
    .split(/\r?\n\r?\n/)
    .slice(1)
    .map((c) => c.split('\n').slice(1).join(' ').trim())
  const axe = readFileSync('node_modules/axe-core/axe.min.js', 'utf8')
  browser = await chromium.launch({
    executablePath: process.env.PW_VIDEO_BROWSER || process.env.PW_BROWSER,
    headless: true,
  })
  trace.chromium = browser.version()
  const page = await browser.newPage({ viewport: { width: 1366, height: 840 } })
  page.setDefaultTimeout(6000)
  page.on('pageerror', (e) => trace.errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') trace.errors.push(m.text().slice(0, 150))
  })
  page.on('request', (r) => {
    if (r.url().startsWith('http') && new URL(r.url()).origin !== base)
      trace.errors.push('Unexpected request')
  })
  await page.goto(base + '/watch.html')
  const v = page.locator('video')
  const codecs = await v.evaluate((el) => el.canPlayType('video/mp4; codecs="avc1.640028, mp4a.40.2"'))
  assert.ok(codecs, 'Use a Chromium build with H.264 and AAC support for PW_VIDEO_BROWSER.')
  await page.waitForFunction(() => document.querySelector('video').readyState >= 1)
  const meta = await v.evaluate((el) => ({
    width: el.videoWidth,
    height: el.videoHeight,
    duration: el.duration,
  }))
  assert.equal(meta.width, 1920)
  assert.equal(meta.height, 1080)
  assert.ok(Math.abs(meta.duration - 118.067) < 0.1)
  trace.video = {
    ...meta,
    sha256: createHash('sha256').update(file).digest('hex'),
    bytes: file.length,
    captions: captions.length,
  }
  await v.evaluate((el) => {
    el.muted = true
    el.textTracks[0].mode = 'hidden'
  })
  await page.waitForFunction(() => document.querySelector('video').textTracks[0].cues?.length > 0)
  assert.equal(await v.evaluate((el) => el.textTracks[0].cues.length), captions.length)
  const transcript = await page.locator('#transcript').textContent()
  for (const text of captions) assert.ok(transcript.includes(text))
  await page.evaluate(axe)
  for (const width of [1366, 1024, 980, 768, 540, 390, 320]) {
    await page.setViewportSize({ width, height: 860 })
    const box = await v.boundingBox()
    assert.ok(box.x >= 0 && box.width + box.x <= width)
    assert.ok(Math.abs(box.width / box.height - 16 / 9) < 0.04)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    trace.layouts.push(width)
    if ([1366, 390].includes(width)) {
      await page.screenshot({ path: 'artifacts/watch-' + width + '.png', fullPage: true })
      const issues = await page.evaluate(async () => {
        const r = await window.axe.run(document, {
          runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
        })
        return r.violations.map((x) => [x.id, x.nodes.map((n) => n.target)])
      })
      trace.accessibility.push({ width, issues })
      assert.deepEqual(issues, [])
    }
  }
  await page.getByRole('button', { name: 'Play demo' }).click()
  await page.waitForFunction(() => document.querySelector('video').currentTime > 0.05)
  assert.equal(await v.evaluate((el) => el.controls), true)
  await v.evaluate((el) => el.pause())
  const chapters = page.locator('.chapter')
  assert.equal(await chapters.count(), 8)
  for (const width of [390, 1366]) {
    await page.setViewportSize({ width, height: 850 })
    for (const i of [0, 5, 7, 2, 6, 1, 4, 3]) {
      const button = chapters.nth(i)
      const t = Number(await button.getAttribute('data-seek'))
      await button.click()
      await page.waitForFunction((x) => {
        const el = document.querySelector('video')
        return (
          !el.paused &&
          !el.seeking &&
          el.currentTime > x &&
          el.currentTime < x + 2 &&
          document.querySelector('.chapter[aria-current="true"]')?.dataset.seek === x.toFixed(2)
        )
      }, t)
      await v.evaluate((el) => el.pause())
      trace.chapterChecks.push({ width, t })
    }
  }
  await page.getByText('Read the full transcript').click()
  assert.equal(await page.locator('#transcript p').count(), 8)
  await page.getByText('Try the app').click()
  await page.getByText('The fee changes at $50.', { exact: true }).waitFor()
  assert.deepEqual(trace.errors, [])
  console.log(
    'OK Video metadata, byte ranges, ' +
      captions.length +
      ' cues, full transcript, 7 layouts, 2 accessibility scans, 16 seeks and app link',
  )
} finally {
  server.kill()
  if (browser) await browser.close()
  writeFileSync('artifacts/video.json', JSON.stringify(trace, null, 2) + '\n')
}
