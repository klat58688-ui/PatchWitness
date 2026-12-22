# Application map

[App.tsx](App.tsx) owns navigation and the temporary work sample. The browser creates the UI with React. All user-provided code enters the [worker layer](core/README.md) as text. The client never loads the repository as an application.

| File | Responsibility |
| --- | --- |
| [Home.tsx](Home.tsx) | Try the shipping rule or select a practice change. |
| [Setup.tsx](Setup.tsx) | Consent, GitHub or pasted code, revision checks, helper approval and optional DevSpot invitation. |
| [Interview.tsx](Interview.tsx) | Changed and preserved cases, predictions, corrections, follow-up search and discussion. |
| [Review.tsx](Review.tsx) | Optional key possession check, shared preview and export approval. |
| [Verify.tsx](Verify.tsx) | Inspect a data-only replay, reacquire the source and recompute results. |
| [Lab.tsx](Lab.tsx) | Show measured denominators, limitations and local checks. |
| [Comparison.tsx](Comparison.tsx) | Repeat the follow-up search for any eligible benchmark task. |
| [Suite.tsx](Suite.tsx) | Evaluate built-in or locally supplied labeled code examples. |
| [ui.tsx](ui.tsx) | Shared code diff, accessibility helpers, dialogs and privacy text. |

The [rounding example](round.json) contains public MIT-licensed source. Other practice examples are fictional. The [build](../scripts/build.mjs) embeds the worker, fonts, runtime, reference cases and license notices into one static HTML file.

See [privacy](../PRIVACY.md), [evaluation](../bench/README.md) and [tests](../tests/README.md).

