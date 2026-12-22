/** Reuse the app's actual typography, mark and computed shipping example. */
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { mkdirSync } from 'node:fs'
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PW_BROWSER || undefined,
})
const page = await browser.newPage({
  viewport: { width: 1600, height: 900 },
  locale: 'en-US',
  reducedMotion: 'reduce',
})
mkdirSync('artifacts', { recursive: true })
await page.goto(pathToFileURL('dist/index.html').href)
await page.getByText('The fee changes at $50.', { exact: true }).waitFor()
const art = await page.locator('.art').evaluate((el) => el.outerHTML)
const mark = await page.locator('.brand svg').evaluate((el) => el.outerHTML)
const brand = await page.locator('.brand').evaluate((el) => el.outerHTML)
const title = await page.locator('.pitch h1').evaluate((el) => el.outerHTML)
async function render(path, width, height, markup, styles, transparent = false) {
  await page.setViewportSize({ width, height })
  await page.evaluate(
    ({ markup, styles }) => {
      document.body.innerHTML =
        '<style>body{min-height:0;width:100vw;height:100vh;overflow:hidden;position:relative;margin:0}' +
        styles +
        '</style>' +
        markup
    },
    { markup, styles },
  )
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path, omitBackground: transparent, animations: 'disabled' })
}

await render(
  'artifacts/logo.png',
  400,
  400,
  '<div class="app-icon">' + mark + '</div>',
  `
  :root,body{background:transparent}
  .app-icon{display:grid;place-items:center;position:absolute;inset:0;background:#294def;border-radius:94px;color:white;--paper:#294def}
  .app-icon svg{width:332px;height:332px}
  .app-icon path+path{fill:#ffdb53}
  .app-icon circle{fill:#ffdb53}
`,
  true,
)

const lane = `<g fill="none" stroke-linecap="round" stroke-linejoin="round">
  <path d="M-80 148 H128 Q164 148 192 176 L263 247 Q282 266 304 266 H372" stroke="#ffffff" stroke-width="14"/>
  <path d="M-80 370 H174 Q209 370 237 342 L298 281 Q313 266 347 266 H380" stroke="#68F2D0" stroke-width="14"/>
  <path d="M-80 504 H245 Q280 504 307 477 L382 402 Q401 383 434 383 H492" stroke="#6F89FF" stroke-width="12"/>
  <path d="M92 -25 V15 Q92 55 121 84 L270 233" stroke="#6F89FF" stroke-width="9"/>
  <circle cx="121" cy="370" r="20" fill="#142764" stroke="#68f2d0" stroke-width="9"/>
  <circle cx="338" cy="266" r="30" fill="#ffdb53" stroke="#2848ce" stroke-width="12"/>
  <circle cx="175" cy="163" r="17" fill="#2848ce" stroke="#fff" stroke-width="8"/>
  <circle cx="425" cy="383" r="18" fill="#142764" stroke="#6F89FF" stroke-width="8"/>
</g>`
await render(
  'artifacts/banner.png',
  1920,
  600,
  `<svg class="tracks" viewBox="0 0 1920 600">${lane}<g transform="translate(1920 600) rotate(180)">${lane}</g></svg>
<div class="slogan">Show your work <span>with two tests.<svg viewBox="0 0 462 23"><path d="M6 14 Q172 0 456 14" fill="none" stroke="#ffdd4d" stroke-linecap="round" stroke-width="9"/></svg></span></div>`,
  `
  body{display:grid;place-items:center;background:radial-gradient(circle at 2px 2px,#aabeff38 2px,transparent 2.6px) 0 0 / 32px 32px,linear-gradient(116deg,#12246b -8%,#2446d7 37%,#284fec 62%,#10215b 110%)}
  .tracks{position:absolute;width:100%;inset:0}
  .slogan{margin-top:-18px;position:relative;letter-spacing:-.066em;color:#fff;font:700 79px/1.1 var(--heading);letter-spacing:-.062em;text-shadow:0 4px 0 #14246130}
  .slogan span{position:relative;color:#ffdf6c}
  .slogan span svg{position:absolute;left:0;bottom:-15px;width:100%}
`,
)
await render(
  'cover.png',
  1600,
  900,
  `
  <div class="top">${brand}<span class="badge">HACK THE HALLS &nbsp; / &nbsp; PROOF OF WORK</span></div>
  <div class="stage"><div class="pitch"><div class="kicker"><span class="dash"></span>Live technical interviews</div>
  ${title}<p>A candidate explains the change.<br>A teammate can replay it.</p></div><div class="live-art">${art}</div></div>
  <div class="bottom"><span class="chip"><i></i>Runs locally</span><span>No sign-in</span><span>No camera</span><span>No candidate score</span></div>`,
  `
  body{padding:0 85px;display:grid;grid-template-rows:142px 1fr 120px}
  .top,.bottom,.stage{display:flex;align-items:center}
  .top{justify-content:space-between;border-bottom:2px solid var(--line)}
  .brand{font-size:41px;gap:13px}
  .brand svg{width:62px;height:62px}
  .badge,.bottom{font:500 19px/1.2 var(--mono);color:#3e5271;letter-spacing:.035em}
  .kicker{font-size:18px;gap:15px}
  .dash{width:48px}
  .pitch h1{font-size:92px;line-height:1.035;margin-top:38px}
  .pitch p{font-size:32px;line-height:1.38;max-width:650px;margin:54px 0 0}
  .stage{justify-content:space-between}
  .live-art{width:590px;transform:scale(1.19);transform-origin:right center;margin-right:2px}
  .bottom{border-top:2px solid var(--line);gap:54px}
  .chip{display:inline-flex;align-items:center;gap:13px;color:#0b7054}
  .chip i{display:block;width:13px;height:13px;background:#10ae85;border-radius:100%}
`,
)
await browser.close()
