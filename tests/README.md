# Testing the entry

## Without developer tools

Open the [live application](https://klat58688-ui.github.io/PatchWitness/) or the standalone `index.html` in an extracted copy. No login is required.

| Exercise | Expected observation |
| --- | --- |
| Try a sample → Fill example → Run both versions | At $50, shipping drops from $5 to $0. |
| Protect a case with $49, then request a fresh input | At $49 both fees are $5. At $51 the intended fix gives $0 and a competing fix charges $5. |
| Enter an incorrect prediction and revise it | The page offers an explanation, a correction and a route to discussion. There is no negative candidate label. |
| Paste two functions → Fill a pagination example | Preview stays disabled until consent. `[11,5]` gives two pages before and three after. `[10,5]` gives two in both. |
| Edit a previously approved note | Sharing requires approval again. |
| Open [replay.json](../replay.json) with Replay file in a new session | Three examples can be recomputed. No identity assertion is imported. |
| Evidence lab → Run 8 checks | On a supported browser, four rounding cases and four synthetic signature conditions give the expected results. |
| Evidence lab → Run 1,004 inputs | Reference device recorded 1,002 exact matches and 2 inconclusive. A stopped run publishes no partial rate. |
| Compare follow-up strategies → Find a new input | The first listed example compares two expressions locally. Other tasks may offer a fresh input with no alternative. |
| End & erase | The home screen replaces the session. Copies previously saved by the user remain outside the application. |

## From source

Run from the repository root. Node.js 24 and npm were used for the recorded checks. OpenSSH with `ssh-keygen -Y sign` is needed for the synthetic browser end-to-end signing exercise. No existing key, account or token is needed.

```sh
npm ci --ignore-scripts
npm run verify
npm run contrast
```

**Browser checks.** Set `PW_BROWSER` to the path of an installed Chromium, Google Chrome or Edge executable. The media test needs a build that decodes H.264 and AAC. `PW_VIDEO_BROWSER` can be set separately. Alternatively, install a matching browser for Playwright Core with `npx playwright-core install chromium`. The package lock pins the test harness.

```sh
npm run web
npm run followups
npm run video
```

| Check | Scope | Recorded evidence |
| --- | --- | --- |
| `npm test` | 49 tests across replay, extraction, paths, permissions, fixtures, prediction feedback, cancellation and evidence validation | 49 passed in the release check |
| [web.mjs](web.mjs) | Standalone application, synthetic GitHub API and a real ephemeral OpenSSH signature. All unmocked remote traffic is blocked. | [85 layout checks across 12 widths, 15 automated accessibility scans](browser-results.json) |
| [followups.mjs](followups.mjs) | Drive the real interface for every eligible published task, compare displayed calls, expressions and values with recorded runs. | [104 of 104 matched, including 43 contrasts](followup-results.json) |
| [watch.mjs](watch.mjs) | Local server, media range requests, 1080p video metadata, English transcript, timed captions, chapters, app link and layouts. | [37 captions, 16 seeks, 7 widths, 2 automated accessibility scans](video-results.json) |

The browser reports contain observations from the build machine. They are not a certification. Layout checks inspect horizontal overflow. axe-core checks selected WCAG A/AA rules, not every possible barrier. The follow-up timing includes UI interaction, browser scheduling and local execution. It never measures a participant. Time limits, API availability and devices may change results.

**Optional network check.** `npm run live` makes unauthenticated GET requests to GitHub for two specific public changes and a limited list of helper files. Only run this when those requests are permitted. It expects [rounding PR #2248](https://github.com/toss/es-toolkit/pull/2248) to give 1 → 1.01 at `[1.005,2]` and 1 → 1 at `[1.004,2]`. The [add change](https://github.com/toss/es-toolkit/commit/b26a445dedaf0a307d83fa691c8ddfe9e3b4ddc9) gives `"1"` → `"null1"` at `[null,"1"]` and 10 → 10 at `[6,4]` with three approved helpers. A network outage occurred on one run. A retry succeeded on both changes. No live signing keys are requested by this test.

For exact denominators, omitted cases, repeatable reference runs and the local JSONL format, see the [evaluation protocol](../bench/README.md).

