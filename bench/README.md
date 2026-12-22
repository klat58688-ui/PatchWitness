# Evaluation and reproduction

[Try it in Evidence lab](https://klat58688-ui.github.io/PatchWitness/) · [Recorded counts](results.json) · [Per-task results](tasks.json) · [Follow-ups](followups.json) · [Same-pool comparison](contrast.json) · [Recent](field.json) and [earlier](field-earlier.json) repository audits

**What does the tool get wrong?** We measured old and new function outputs, change detection, prediction feedback and signing-key interoperability separately. No applicants took part. There is no ground truth about people in this study. These results cannot estimate a false-accusation rate, identify a proxy or establish fairness in employment.

The labeled examples are public development data. No organizer-provided test set is represented here. The app includes an import path so another evaluator can supply their own labeled cases without giving us the labels or the source.

## 1. Does the runner reproduce both outputs?

We started with all **164** tasks in the JavaScript split of [BigCode HumanEvalPack](https://github.com/bigcode-project/octopack/blob/e17a8f6470264286bc6a52eb8263582083bf3bf6/evaluation/create/humaneval-x/data/js/data/humanevalpack.jsonl). The [unmodified fixture](humanevalpack-js.jsonl) is pinned to OctoPack revision `e17a8f6470264286bc6a52eb8263582083bf3bf6` with SHA-256 `04c86c1fac5f33818d9187cba278ed1dfc66cc259372dd8342126aa580fb7569`.

- [oracle.ts](oracle.ts) parses the test source. It finds 1,141 calls by entry-point name, excludes 23 with computed arguments and collapses 7 repeated argument lists within tasks. This leaves 1,111 distinct task/input pairs in 161 tasks.
- The independent reference uses Node’s V8 engine on the original buggy and canonical declarations. Each call starts in a new context. A label requires two serializable reference outputs. Of 107 excluded inputs, 35 timed out, 40 raised exceptions, 28 produced non-JSON values and 4 required an external module. The app produced no two-sided comparison for those 107.
- **1,004 inputs in 150 tasks** had a label. A changed label means the two V8 outputs differ. This tests agreement with the published implementations. The canonical implementation and JavaScript numeric behavior may themselves have limitations.
- [run.ts](run.ts) isolates each named target, then invokes the same QuickJS runner as the app. The Node audit compares JSON results with `isDeepStrictEqual`. The app uses a separate bounded comparator. Array order and value types matter. Object key order does not.
- An exact match requires **both** old and new outputs to equal the reference. An unsupported output on either side counts as inconclusive. A decision is never inferred from a one-sided result.

| V8 label | Runner changed | Runner stable | Inconclusive | Total |
| --- | ---: | ---: | ---: | ---: |
| Changed | 565 | 0 | 1 | 566 |
| Stable | 0 | 437 | 1 | 438 |
| Total | 565 | 437 | 2 | 1,004 |

**Coverage and exact pairs** were each 1,002/1,004 (99.80%). False-change rate was 0/(0 + 437). Missed-change rate was 0/(0 + 565). Counting abstentions against change detection gives 565/566 (99.82%). Of all 1,111 distinct inputs, 1,002 had both a label and an exact pair. A zero observed error count does not imply zero risk. Inputs share functions and are correlated.

The two abstentions are retained in the benchmark. `JavaScript/114` supplies a number outside the safe integer range. In `JavaScript/131` the buggy implementation returns a value beyond that range. We kept the numeric restriction after observing both cases. The app lists one-based file row and test positions for inconclusive cases. The raw audit uses zero-based input indices within the original tasks.

## 2. Could a correct prediction receive a negative response?

For every labeled case we sent one exact answer and one deliberately wrong answer through the app’s feedback function. We used the correct change or preserve prompt for that reference label. Wrong answers repeat an old value on alternating eligible changed examples or perturb the answer by type. Stable examples use a single prediction for both sides, matching the interface.

| Scripted response | Decided | Feedback error | Inconclusive |
| --- | ---: | ---: | ---: |
| Correct reference | 1,002 | 0 asked to revise | 2 |
| Deliberately incorrect | 1,002 | 0 accepted | 2 |

These are functional checks, not estimates of human honesty. They exclude ambiguity, communication differences, collaboration, assistive technology, coaching and accommodation. A mistaken prediction prompts a discussion. A declined exercise or inconclusive comparison creates no score. The [team guide](../TEAM.md) describes a consented human pilot and explicit stop conditions.

## 3. Is the third question useful?

Two examples can fit many implementations. For each of the 104 tasks with correctly replayed changed and stable examples, we took the first eligible example of each kind in published order. The [pool generator](../src/core/values.ts) combines nearby values with a seeded shuffle. We reset the same pseudorandom sequence at 167 per task for reproducibility. The live interview uses browser randomness plus fixed boundary neighbors.

The [search](../src/core/alternatives.ts) tries at most eight distinct inputs and twelve small edits to the isolated after-version. An alternative must agree with the actual fix on **both** seeds and differ on another supported input. V8 checked the original output pair and, separately, the edited expression on all three cases. Across the 104 first suggestions, both outputs matched on 104. All 43 displayed alternatives were confirmed.

[contrast.ts](contrast.ts) evaluates the same candidate pool for three strategies. It enumerates the available edits in V8, including edits that the interactive search could skip. Success means a chosen input separates the fix from at least one seed-preserving edit. The 104 pools contained 693 usable inputs. Only 43 tasks had such an opportunity within this constrained search space.

| Strategy | Tasks with a separating input | Share of 104 |
| --- | ---: | ---: |
| Uniform draw from each task’s valid inputs | 14.079 expected | 13.54% |
| First usable input in pool order | 16 | 15.38% |
| PatchWitness search | 43 | 41.35% |

The uniform line is the sum of each task’s useful fraction, divided by 104 for the percentage. The other rows are observed counts. In 27 tasks the search found a contrast the first input missed. The reverse happened in 0. Twenty-two edit checks on seeds and one on a new input lacked supported results. These checks could not establish a contrast. See [counts](contrast-summary.json) and [per-input edit indices](contrast.json).

**Development disclosure.** We used this corpus while improving optional arguments, execution limits and follow-ups. An early run matched 995 pairs. A 48-run shortcut produced 41 contrasts. We removed it so all twelve edits can be considered within the browser time budget. The offline search removes the wall-clock cutoff to make enumeration repeatable. The app uses a 1.55 s search budget checked between calls, with a separate worker timeout. A smaller guest stack resolved a browser recursion failure on a generated negative input. [The browser test](../tests/followups.mjs) exercises the real UI on all 104 tasks, including the 61 without a recorded counterexample. A generated input can lie outside the problem domain. A participant can reject it. No human benefit or generalization beyond these tasks is claimed.

## 4. What happens on real projects?

We used two consecutive 120-commit windows on the first-parent history of [toss/es-toolkit](https://github.com/toss/es-toolkit). The recent window helped develop named import support. We repeated the procedure on the preceding window, then rechecked both after a dependency-depth correction. The windows can cover the same functions.

[The script](field.ts) keeps subjects matching `/^fix\b/i`, excludes the rounding demo and inspects modified production TypeScript files under `src/`. It looks for an adjacent `.spec.ts`, direct named imports and literal `expect(fn(...)).toBe / toEqual / toStrictEqual` assertions. It deduplicates within files. It reads pinned Git text locally and never executes a repository test suite. It tries supported helpers on both snapshots. A replay needs a matching isolated function and two supported outputs.

| Stage | Recent | Earlier |
| --- | ---: | ---: |
| Fix commits after exclusions | 67 | 61 |
| Commits with an isolated change | 33 | 37 |
| Commits with a direct literal assertion | 21 | 33 |
| Commits with an assertion linked to a changed function | 13 | 24 |
| Commits yielding any two-sided replay | 9 | 10 |
| Commits with any output change in those replays | 5 | 2 |
| Modified production TS files | 130 | 94 |
| Direct assertions found | 1,052 | 788 |
| Distinct usable literal assertions | 328 | 211 |
| Assertions linked to isolated pairs | 281 | 153 |
| Both versions replayed | 198 | 52 |
| New output agreed with upstream expectation | 198 | 52 |
| Changed / stable among replays | 33 / 165 | 4 / 48 |

The upstream assertions label **only the new output**. We have no independent old-output label in this audit. A shared implementation detail or an unobserved dependency could change the result in the complete application. The combined 19/128 commit yield covers the whole mechanical pipeline, including whether an appropriate test exists. It is not the chance that an arbitrary PR will work. This favors small, pure library functions.

## 5. What does a signature establish?

[Fixtures](signatures.json) contain detached OpenSSH signatures and public test keys. Twelve generated Ed25519 signers each signed two synthetic prompts, once using SHA-256 and once using SHA-512 as the SSHSIG message digest. The browser uses Web Crypto. No personal keys or live accounts were used in these checks.

| Test condition | Linked / attempted |
| --- | ---: |
| Matching key, matching unexpired prompt | 24 / 24 |
| Unrelated listed key | 0 / 24 |
| Different prompt | 0 / 24 |
| Expired prompt | 0 / 24 |
| No listed key | 0 / 24, all unresolved |

The negative checks reuse fixtures. A key may be shared or a prompt relayed. A valid response indicates possession of a listed key for that prompt. A negative or unavailable check is inconclusive about the person.

## Reproduce

Run from the project root with Node 24. Reference timing can vary across machines. Outputs go to `artifacts/`. An ordinary run leaves the checked-in evidence unchanged.

```sh
npm ci --ignore-scripts
npm run bench
npm run contrast
npm run build
npm run followups
```

See [browser setup](../tests/README.md) for `PW_BROWSER`. Compare `artifacts/measured.json` with [results.json](results.json) and inspect `artifacts/cases.jsonl` for all 1,111 observations. The offline V8 reference accepts only the pinned fixture. **Never use Node’s VM as a sandbox for untrusted code.** Browser imports go through the bounded worker and never run in V8 as host code.

For the repository audit, use a local Git clone with both windows available. Only the clone step needs network access.

```sh
git clone --no-checkout https://github.com/toss/es-toolkit.git ../pw-es-toolkit
npm run field -- ../pw-es-toolkit
npm run field -- ../pw-es-toolkit --earlier
```

The exact boundaries, commit IDs and file counts are in [field.json](field.json) and [field-earlier.json](field-earlier.json). Observed outputs for individual assertions stay under `artifacts/upstream*.json` on the machine doing the audit.

## Bring a labeled test set

Open **Evidence lab → Use your own JSONL**. Save the following single line as `example.jsonl` or use **Download the format**.

```json
{"fn":"fee","before":"function fee(x){return x>50?0:5}","after":"function fee(x){return x>=50?0:5}","tests":[{"args":[50],"before":5,"after":0},{"args":[49],"before":5,"after":5}]}
```

1. Use only reviewed examples you have permission to execute. Exclude any personal, secret or confidential data. Keep answer keys independent of the implementation under test.
2. Provide one named pair per line. `args` is always an array of arguments, even for one parameter. Each test supplies expected `before` and `after` values. Use the supported JSON subset. Limits are 5 MB, 200 rows, 100 tests per row and 1,500 tests total.
3. Load the file, approve local execution and run. The evaluation worker receives source and arguments. Expected labels stay outside the worker. The example should give 2/2 exact pairs, no false or missed changes and no abstentions.
4. For a negative control, change the first expected `after` from `0` to `5`. The first label is now stable. Expect 1/2 exact and 1/2 false changes. That result demonstrates why independent labels matter.
5. Download counts and exception row numbers if needed. The report excludes original filenames, inputs, source and outputs. Clear the file after review. Stopping early produces no partial accuracy claim. This format measures function behavior only.

