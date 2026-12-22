# PatchWitness

**A pull request is easy to copy. What happens at $51?**

[Try the live app](https://klat58688-ui.github.io/PatchWitness/) · [Watch the 1:58 demo](https://klat58688-ui.github.io/PatchWitness/watch.html) · [Replay the example](https://klat58688-ui.github.io/PatchWitness/replay.json) · [See the evaluation](bench/README.md)

[![PatchWitness. Show your work with two tests. A candidate explains the change and a teammate can replay it.](cover.png)](https://klat58688-ui.github.io/PatchWitness/watch.html)

PatchWitness turns a candidate’s own change into a short, live work sample. The candidate picks two inputs and predicts what each version does. The interviewer can type for them. The browser runs the code and looks for a different fix that would pass both tests. A third input can reveal what the first two missed.

Consider a shop that promised free shipping on orders of **$50 or more**. The original check used `>`. Both proposed fixes get the first two examples right.

| Order | Original `> 50` | Fix A `>= 50` | Fix B `=== 50` |
| --- | ---: | ---: | ---: |
| $50 exposes the bug | $5 | $0 | $0 |
| $49 protects existing behavior | $5 | $5 | $5 |
| **$51 separates the fixes** | **$0** | **$0** | **$5** |

The next question is *Which behavior did the customer expect, and what did you change to make that happen?* The person can correct an assumption, explain who helped or choose a design discussion. A wrong prediction carries no fraud label.

## Try it in a minute

1. Open the [app](https://klat58688-ui.github.io/PatchWitness/) and choose **Try a sample**. No account or installation is required.
2. Use **Fill example** and **Run both versions**. Choose **Protect a case** and repeat. Then choose **Try a fresh input** and run the third example. Compare the two expressions at $51.
3. Choose **Review evidence**. Try editing the optional context after granting permission. The export locks again. **End & erase** clears this tab’s session.
4. For a second opinion, download the [sample replay](https://klat58688-ui.github.io/PatchWitness/replay.json). Open **Replay file** in another tab, inspect the predictions, give permission and **Recompute locally**. The file contains no code, notes, key check or saved verdict. A file can be edited. Replay establishes reproducibility only.

**Try to disagree.** In the first sample predict a $5 fee both before and after at $50. Inspect the discrepancy, revise the answer or choose a discussion. The review distinguishes revised work from a first prediction. The interview has no countdown.

## Use a real change

With the participants’ permission, choose **Use my code** and paste a public GitHub pull request or a full commit URL. You can rehearse with [es-toolkit #2248](https://github.com/toss/es-toolkit/pull/2248), a real decimal rounding fix. **Try a real PR** fills its URL. Inspect `src/math/round.ts`, select `round` and start. For two parameters, enter a JSON argument array.

| Test | Arguments | Prediction before | Prediction after |
| --- | --- | ---: | ---: |
| Changed | `[1.005, 2]` | `1` | `1.01` |
| Preserved | `[1.004, 2]` | `1` | `1` |

The **A missing cent** practice card includes a pinned copy of the merged fix for offline use. No contributor is evaluated. The optional **Create a DevSpot work sample link** feature lets a candidate attach a public revision, file and function to their project. Opening a link still requires permission before GitHub is contacted. The link contains no answers.

**Offline route.** Open the standalone `index.html` from an extracted repository or build `dist/index.html`. Choose **Paste two functions** → **Fill a pagination example**. After consent, preview the changes. Try `[11, 5]` with results `2` and `3`, then `[10, 5]` with `2` in both. Practice examples, pasted code, the evidence lab and sample replay all work offline. Use a current browser with WebAssembly, Web Workers and Web Crypto.

**Different work or access needs.** **Talk it through instead** offers three prompts without saving a result. Use equivalent questions for private repositories, pair work, other languages and accommodation requests. Accept answers by voice, text or diagram. See the [five-person interview guide](TEAM.md).

## What the evidence supports

- **Understanding.** A reproducible prediction is evidence about specific code on specific inputs. A teammate, coach or AI-assisted participant could also explain a change.
- **Key possession.** For an eligible public PR, the interviewer may ask for a voluntary signature on a fresh, inspectable prompt. An existing Ed25519 signing key must be listed for the PR opener when the prompt is prepared. Skip this step freely. A shared, borrowed or forwarded key can sign. Missing keys have no negative meaning.
- **Limits.** Neither observation establishes personal identity, exclusive authorship, intent or job suitability. No automatic pass, fail, ranking, trust score or hiring recommendation is produced.

## Repeat the evaluation

Open **Evidence lab**. **Run 8 checks** exercises real rounding examples and synthetic signing cases. **Run 1,004 inputs** compares the browser with recorded V8 reference outputs. **Compare follow-up strategies** lets you pick any of 104 eligible tasks and repeat the search. **Use your own JSONL** accepts a [labeled local test set](bench/README.md#bring-a-labeled-test-set).

| Development measurement | Observed result |
| --- | ---: |
| Both outputs matched V8 across labeled HumanEvalPack JS inputs | 1,002 / 1,004 |
| False changes among decided stable cases | 0 / 437 |
| Missed changes among decided changed cases | 0 / 565 |
| Inconclusive labeled cases | 2 / 1,004 |
| Tasks where the chosen follow-up exposed a competing fix | 43 / 104 |
| Same tasks using the first usable input | 16 / 104 |
| Valid synthetic OpenSSH signatures linked | 24 / 24 |
| Wrong key, different session or expired cases linked | 0 / 72 |

Coverage matters. In two windows of es-toolkit history, 19 of 128 selected fixes yielded replays from direct literal assertions. Of 539 usable literal assertions, 250 ran on both versions and their new outputs agreed with the upstream expectations. Many changes need framework state, callbacks or more context.

**Applicant error rates, subgroup effects and official contest accuracy are unknown.** These tests measure code behavior, scripted predictions and signature interoperability. The public examples were used during development. The [method, exclusions, control conditions and per-task results](bench/README.md) are included.

## Run from source

Use Node.js 24 and npm. No token, database, build service or paid API is required.

```sh
npm ci --ignore-scripts
npm run verify
npm start
```

Open [localhost](http://127.0.0.1:4173/). The server binds to loopback only. `npm run verify` checks TypeScript, runs the unit tests, computes the offline benchmark and builds `dist/`. For a quick build use `npm run build` after installation. The distributed root page is a prebuilt copy. For extended checks see [tests](tests/README.md) and [build notes](scripts/README.md).

The app supports small, synchronous JS/TS functions with a shared name and arity, JSON data, selected same-file declarations and optional relative named imports. It isolates declarations and does not build a repository. Unsupported results, missing code and resource limits are reasons to discuss the change. See [implementation and limits](src/core/README.md).

## Hack the Halls

Built during [Hack the Halls](https://hackthehalls.devspot.app/) for **Prove the Candidate Is Real · Proof of work**. This was a new project. OpenAI Codex provided substantial assistance across design, code, testing, analysis, writing and demo production. The demo uses synthetic narration and contains no applicant footage.

[Privacy and consent](PRIVACY.md) · [Team guide](TEAM.md) · [Credits and prior work](CREDITS.md) · [Source map](src/README.md) · [English captions](demo.vtt)

