/** End-to-end checks of the actual standalone file, with all remote traffic blocked.
 * The only network fixtures are synthetic REST replies supplied by this script. */
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PW_BROWSER || undefined,
})
const site = pathToFileURL('dist/index.html').href
const axe = readFileSync('node_modules/axe-core/axe.min.js', 'utf8')
const report = {
  chromium: browser.version(),
  layouts: [],
  accessibility: [],
  unexpectedRequests: [],
  errors: [],
  checks: [],
}
const button = (p, name) => p.getByRole('button', { name, exact: true })
const click = (p, name) => button(p, name).click()
const text = (p, name) => p.getByText(name, { exact: true }).first().waitFor()
const input = (p, id, value) => p.locator('#' + id).fill(value)
const consent = (p) => p.getByRole('checkbox').check()
const end = async (p) => {
  await click(p, 'End & erase')
  await click(p.locator('dialog'), 'End & erase')
  await text(p, 'The fee changes at $50.')
}
const openNav = async (p) => {
  if (await button(p, 'Open navigation').isVisible()) await click(p, 'Open navigation')
}
function log(name) {
  console.log('OK', name)
  report.checks.push(name)
}
async function save(p, name) {
  const downloaded = p.waitForEvent('download')
  await click(p, name)
  const file = await downloaded
  const data = readFileSync(await file.path())
  await file.delete()
  return data
}
async function pageAt(width = 1366, height = 890, api, hash = '') {
  const p = await browser.newPage({
    viewport: { width, height },
    locale: 'en-US',
    reducedMotion: 'reduce',
  })
  p.setDefaultTimeout(9000)
  p.on('pageerror', (e) => report.errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') report.errors.push(m.text().slice(0, 140))
  })
  await p.route(/^https?:/, async (r) => {
    if (api && new URL(r.request().url()).origin === 'https://api.github.com') return api(r)
    report.unexpectedRequests.push(r.request().url())
    return r.abort()
  })
  await p.goto(site + hash)
  if (!hash) await text(p, 'The fee changes at $50.')
  await p.evaluate(() => document.fonts.ready)
  return p
}

async function audit(p, label) {
  if (!(await p.evaluate(() => Boolean(window.axe)))) await p.evaluate(axe)
  const problems = await p.evaluate(async () => {
    const res = await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    })
    return res.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => ({ target: n.target, message: n.failureSummary })),
    }))
  })
  report.accessibility.push({ label, problems })
  if (problems.length) console.warn(label, JSON.stringify(problems).slice(0, 500))
}

async function layout(p, name) {
  const width = await p.evaluate(() => document.documentElement.clientWidth)
  const overflow = await p.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  report.layouts.push({ width, name, overflow })
  assert.ok(overflow <= 1, name + ' at ' + width + ' overflows by ' + overflow)
}

async function runMain() {
  const p = await pageAt()
  await audit(p, 'landing')
  await click(p, '$49')
  await text(p, 'The fee stays the same.')
  await click(p, '$50')
  await text(p, 'The fee changes at $50.')
  await click(p, 'How it works')
  await p.locator('dialog').waitFor()
  await audit(p, 'guide')
  await p.keyboard.press('Escape')
  await p.locator('dialog').waitFor({ state: 'detached' })
  await click(p, 'Try a sample')
  await p.locator('#args').waitFor()
  await audit(p, 'predictions')
  await click(p, 'Run both versions')
  await p.getByRole('alert').waitFor()
  await input(p, 'args', '50')
  await input(p, 'old', '0')
  await input(p, 'new', '0')
  await click(p, 'Run both versions')
  await text(p, 'Let’s revisit this case')
  await audit(p, 'revision')
  await click(p, 'Revise prediction')
  await input(p, 'old', '5')
  await click(p, 'Run both versions')
  await click(p, 'Protect a case')
  await input(p, 'args', '50')
  await input(p, 'old', '5')
  await click(p, 'Run both versions')
  await text(p, 'Choose a different input from the first test.')
  await input(p, 'args', '49')
  await click(p, 'Run both versions')
  await click(p, 'Try a fresh input')
  await text(p, 'shippingFee(51)')
  await input(p, 'old', '0')
  await input(p, 'new', '0')
  await click(p, 'Run both versions')
  await text(p, 'total === threshold')
  await audit(p, 'alternate fix')
  await click(p, 'Review evidence')
  await text(p, 'Review the evidence')
  await audit(p, 'review')
  assert.equal(await button(p, 'Save note').isEnabled(), false)
  await consent(p)
  await input(p, 'notes', 'I paired on this test.')
  assert.equal(await button(p, 'Save note').isEnabled(), false)
  await consent(p)
  const note = (await save(p, 'Save note')).toString()
  assert.match(note, /Revisions were made/)
  assert.match(note, /I paired on this test/)
  assert.doesNotMatch(note, /shippingFee|threshold|https:/)
  await click(p, 'Replay file')
  assert.equal(await button(p, 'Save replay').isEnabled(), false)
  await consent(p)
  const replay = await save(p, 'Save replay')
  assert.doesNotMatch(replay.toString(), /I paired|threshold|reproduced|reading|signature/)
  assert.equal(JSON.parse(replay).predictions.length, 3)
  await end(p)
  assert.equal(await p.locator('body').getByText('I paired on this test.').count(), 0)
  assert.deepEqual(await p.evaluate(() => [localStorage.length, sessionStorage.length]), [0, 0])
  await p.close()
  log('Local edits, fair correction, counterexample, consent reset, exports and erasure')

  const second = await pageAt()
  await click(second, 'Replay file')
  await audit(second, 'file chooser')
  const file = { name: 'replay.json', mimeType: 'application/json', buffer: replay }
  await second
    .locator('#file')
    .setInputFiles({
      ...file,
      buffer: Buffer.from(JSON.stringify({ ...JSON.parse(replay), status: 'verified' })),
    })
  await second.getByRole('alert').waitFor()
  await second.locator('#file').setInputFiles(file)
  await text(second, 'shippingFee')
  assert.equal(await button(second, 'Recompute locally').isEnabled(), false)
  await consent(second)
  await click(second, 'Recompute locally')
  await text(second, 'Independent replay')
  assert.equal(await second.locator('.matched').count(), 3)
  await audit(second, 'second reviewer')
  await click(second, 'Erase and finish')
  await click(second, 'Evidence lab')
  await click(second, 'Run 8 checks')
  await text(second, '8 / 8 as expected')
  await click(second, 'Run 1,004 inputs')
  await click(second, 'Stop run')
  await text(second, 'Stopped. No partial result was reported.')
  await click(second, 'Run 1,004 inputs')
  await second.locator('.suite-results').waitFor({ timeout: 90000 })
  await text(second, '1,002 / 1,004')
  await click(second, 'Compare follow-up strategies')
  await click(second, 'Find a new input')
  await text(second, 'Both expressions passed the first two tests.')
  await audit(second, 'counterexample from same-pool comparison')
  const noEdit = await second
    .locator('#contrast-case optgroup')
    .last()
    .locator('option')
    .first()
    .getAttribute('value')
  await second.locator('#contrast-case').selectOption(noEdit)
  await click(second, 'Find a new input')
  await second.getByText(/No separating edit was found/).waitFor()
  await audit(second, 'evidence lab')
  const measured = JSON.parse(await save(second, 'Save counts & exception rows'))
  assert.equal(measured.counts.miss + measured.counts.falseChange, 0)
  assert.equal(measured.differences.length, 2)
  await second.locator('.suite-info summary').click()
  const fixture = await save(second, 'Download the format')
  await second
    .locator('#dataset-file')
    .setInputFiles({ name: 'two.jsonl', mimeType: 'text/plain', buffer: fixture })
  await text(second, 'Test a local dataset')
  assert.equal(await button(second, 'Run 2 inputs').isEnabled(), false)
  await consent(second)
  await click(second, 'Run 2 inputs')
  await text(second, '2 / 2')
  await click(second, 'Clear file and use bundled data')
  await second.close()
  log(
    'Independent browser context, altered packet, eight self-checks, all 1,004 reference pairs and custom JSONL',
  )
}
async function localAndLayout() {
  for (const width of [320, 360, 390, 540, 740, 768, 874, 900, 1024, 1280, 1440, 1920]) {
    const p = await pageAt(width, 830)
    await layout(p, 'landing')
    await click(p, 'Use my code')
    await layout(p, 'setup')
    if (width === 390) await audit(p, 'mobile GitHub consent')
    await click(p, 'Paste code')
    await click(p, 'Fill a pagination example')
    assert.equal(await button(p, 'Preview changes').isEnabled(), false)
    await consent(p)
    await click(p, 'Preview changes')
    await p.locator('.code-panel').waitFor()
    await layout(p, 'paste')
    await click(p, 'Start interview')
    await layout(p, 'interview')
    if (width === 390) {
      await input(p, 'args', '[5,2]')
      await input(p, 'old', '2')
      await input(p, 'new', '3')
      await click(p, 'Run both versions')
      await click(p, 'Protect a case')
      await click(p, 'No preserved case? Discuss it')
      await text(p, 'A conversation to continue')
      await audit(p, 'mobile partial review')
      await layout(p, 'partial review')
    }
    await end(p)
    await p.getByRole('button', { name: /A missing cent/ }).click()
    await p.locator('.code-area').waitFor()
    await layout(p, 'bundled PR')
    assert.ok(await p.locator('.code-area').evaluate((e) => e.scrollWidth - e.clientWidth <= 1))
    for (const action of ['Protect a case', 'Try a fresh input', 'Review evidence']) {
      await click(p, 'Fill example')
      await click(p, 'Run both versions')
      await click(p, action)
    }
    await p.locator('.review').waitFor()
    await layout(p, 'review')
    await end(p)
    await openNav(p)
    await click(p, 'Evidence lab')
    await layout(p, 'lab')
    await p.close()
  }
  log('12 viewport widths, pasted code, bundled pull request, guided replay and local review')
}

async function syntheticSigning() {
  // This synthetic key is used only inside this test. No account is accessed.
  const scratch = mkdtempSync('artifacts/isolated-test-')
  const key = join(scratch, 'signer')
  const prompt = join(scratch, 'prompt.txt')
  const ssh = (args) => execFileSync('ssh-keygen', args, { windowsHide: true })
  try {
    ssh(['-q', '-t', 'ed25519', '-N', '', '-C', 'fixture', '-f', key])
    const pub = readFileSync(key + '.pub', 'utf8').trim()
    const opened = { type: 'User', id: 90001, login: 'example-synthetic' }
    const url = 'https://github.com/synthetic/checkout/pull/8'
    const path = '/repos/synthetic/checkout'
    const line = "import {cost} from './shipping.ts'"
    const content = line + '\nfunction fee(x) {return x >= 50 ? 0 : cost()}\n'
    const helper = 'export function cost(){return 5}\n'
    const helperSha = createHash('sha1')
      .update('blob ' + helper.length + '\0' + helper)
      .digest('hex')
    const sha = createHash('sha1')
      .update('blob ' + content.length + '\0' + content)
      .digest('hex')
    const head = '7'.repeat(40)
    const change = {
      filename: 'src/fee.ts',
      status: 'modified',
      sha,
      changes: 2,
      patch:
        '@@ -1,2 +1,2 @@\n ' +
        line +
        '\n-function fee(x) {return x > 50 ? 0 : cost()}\n+' +
        content.trim().split('\n')[1],
    }
    const routes = {
      [path + '/pulls/8']: { number: 8, head: { sha: head }, user: opened, changed_files: 1 },
      [path + '/pulls/8/files?per_page=100']: [change],
      [path + '/git/blobs/' + sha]: {
        sha,
        content: Buffer.from(content).toString('base64'),
        encoding: 'base64',
        size: content.length,
      },
      [path + '/contents/src/shipping.ts?ref=' + head]: {
        path: 'src/shipping.ts',
        type: 'file',
        sha: helperSha,
        content: Buffer.from(helper).toString('base64'),
        encoding: 'base64',
        size: helper.length,
      },
      ['/users/' + opened.login + '/ssh_signing_keys?per_page=100']: [{ key: pub }],
      ['/users/' + opened.login]: opened,
    }
    const hits = []
    const mock = async (r) => {
      const u = new URL(r.request().url())
      const k = u.pathname + u.search
      hits.push(k)
      assert.equal(r.request().method(), 'GET')
      assert.ok(routes[k])
      assert.ok(!r.request().headers().authorization && !r.request().headers().cookie)
      await r.fulfill({ json: routes[k], headers: { 'access-control-allow-origin': '*' } })
    }
    const p = await pageAt(
      1280,
      840,
      mock,
      '#' + new URLSearchParams({ work: url, head, file: change.filename, fn: 'fee' }),
    )
    await text(p, 'Bring your own change')
    assert.equal(hits.length, 0)
    assert.equal(await button(p, 'Find changed files').isEnabled(), false)
    await consent(p)
    await click(p, 'Find changed files')
    await p.locator('.file-row').click()
    await text(p, 'Include local imports?')
    assert.equal(hits.length, 4)
    assert.equal(await button(p, 'Include approved helpers').isEnabled(), false)
    await audit(p, 'additional file consent')
    await p.locator('.helper-prompt input[type=checkbox]').check()
    await click(p, 'Include approved helpers')
    await p.getByText(/Included public helpers from/).waitFor()
    await p.locator('.starter summary').click()
    assert.equal(
      new URLSearchParams(new URL(await p.locator('.starter textarea').inputValue()).hash.slice(1)).get(
        'work',
      ),
      url,
    )
    await click(p, 'Start interview')
    assert.equal(hits.length, 5)
    await input(p, 'args', '50')
    await input(p, 'old', '5')
    await input(p, 'new', '0')
    await click(p, 'Run both versions')
    await click(p, 'Protect a case')
    await input(p, 'args', '49')
    await input(p, 'old', '5')
    await click(p, 'Run both versions')
    await click(p, 'Try a fresh input')
    await text(p, 'fee(51)')
    await input(p, 'old', '0')
    await input(p, 'new', '0')
    await click(p, 'Run both versions')
    await click(p, 'Review evidence')
    await p.locator('details.advanced > summary').click()
    assert.equal(hits.length, 5)
    assert.equal(await button(p, 'Prepare one-time prompt').isEnabled(), false)
    await p.locator('.advanced input[type=checkbox]').check()
    await click(p, 'Prepare one-time prompt')
    const first = await save(p, 'Save prompt')
    writeFileSync(prompt, first)
    assert.equal(hits.length, 7)
    ssh(['-q', '-Y', 'sign', '-n', 'patchwitness-v1', '-f', key, prompt])
    const sig = readFileSync(prompt + '.sig')
    await click(p, 'Renew prompt')
    const next = await save(p, 'Save prompt')
    assert.notDeepEqual(first, next)
    const data = { name: 'answer.sig', mimeType: 'text/plain', buffer: sig }
    await p.locator('#signature').setInputFiles(data)
    await p.getByText(/could not be confirmed against this prompt/).waitFor()
    writeFileSync(prompt + '2', next)
    ssh(['-q', '-Y', 'sign', '-n', 'patchwitness-v1', '-f', key, prompt + '2'])
    await p.locator('#signature').setInputFiles({ ...data, buffer: readFileSync(prompt + '2.sig') })
    await text(p, 'Signing key confirmed')
    await audit(p, 'voluntary key result')
    await click(p, 'Replay file')
    await consent(p)
    const response = (await save(p, 'Save replay')).toString()
    assert.doesNotMatch(
      response,
      /synthetic\-only|example-synthetic|90001|SSHSIG|linked|signer|ssh-ed25519/,
    )
    await end(p)
    assert.equal(new URL(p.url()).hash, '')
    await p.close()
    const n = hits.length
    const reviewer = await pageAt(1188, 860, mock)
    await click(reviewer, 'Replay file')
    await reviewer
      .locator('#file')
      .setInputFiles({
        name: 'sample.json',
        mimeType: 'application/json',
        buffer: Buffer.from(response),
      })
    await text(reviewer, 'src/shipping.ts')
    assert.equal(hits.length, n)
    await consent(reviewer)
    await click(reviewer, 'Recompute locally')
    await text(reviewer, 'Independent replay')
    assert.equal(await reviewer.getByText('Reproduced', { exact: true }).count(), 3)
    assert.deepEqual(hits.slice(n), hits.slice(0, 5))
    await audit(reviewer, 'independent PR and helper replay')
    await reviewer.close()
    log(
      'Synthetic PR with opt-in helper, renewable prompt, OpenSSH, independent replay without key requests',
    )
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
}

mkdirSync('artifacts', { recursive: true })
try {
  await runMain()
  await syntheticSigning()
  await localAndLayout()
  assert.deepEqual(report.unexpectedRequests, [])
  assert.deepEqual(report.errors, [])
  assert.ok(
    report.accessibility.every((x) => x.problems.length === 0),
    'See accessibility findings in artifacts/browser.json',
  )
  log(
    report.layouts.length +
      ' layout checks and ' +
      report.accessibility.length +
      ' automated accessibility scans',
  )
} finally {
  writeFileSync('artifacts/browser.json', JSON.stringify(report, null, 2) + '\n')
  await browser.close()
}
