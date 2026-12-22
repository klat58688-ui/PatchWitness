# From a change to a follow-up

## Choose a small function

[github.ts](github.ts) accepts canonical public GitHub pull request and full commit URLs. The client uses read-only requests to `api.github.com` without cookies or a token. For PRs it reads the first 100 file entries at most. For commits it inspects the initial embedded file list. It supports modified JS/TS-family files with a patch. It verifies the selected blob’s Git object name for compatibility, checks context and changed-line counts, reverses the diff and requires an exact forward round trip. The PR head and opener ID are checked again. A commit byline does not qualify for a signing-key check.

[extract.ts](extract.ts) parses both sides with Babel, retains compatible changed synchronous functions and removes supported type-only syntax. The result must parse again as JavaScript. The isolated code can include functions from the same file and selected literal constants, including literal arrays, records, regular expressions, maps and sets. The implementation never starts the repository’s build or executes arbitrary top-level statements.

For eligible GitHub changes, [paths.ts](paths.ts) accepts named imports from explicit relative JS/TS file paths. The application shows the resolved paths before requesting them. It supports up to two layers and six files when the changed-file list is complete. Changed helpers require the same patch checks. Other supported helpers are fetched at the pinned head. Each included module gets a lexical scope. An omitted edge may still allow an independent branch to run.

**Practical boundaries.** Up to eight declared parameters, at least one supplied argument, no async or generator functions, a 200,000-character source limit per side, a 200,000-byte GitHub file limit, up to 24 visited declarations per side and 12,000 characters of extracted source per side. Trailing arguments may be omitted. Only a subset of TypeScript is supported. Global state, complex imports, class methods, package resolution, side effects, decorators, UI frameworks and repositories requiring builds are poor fits. Static dependency discovery is conservative and incomplete. Always inspect the displayed slice.

## Replay in isolation

[client.ts](client.ts) creates a disposable worker for each request and ends it after the result or a 4.5-second deadline. [worker.ts](worker.ts) delegates supported code to [replay.ts](replay.ts). Each invocation uses a fresh QuickJS runtime and context in WebAssembly. There is no application-provided guest bridge to networking, storage, the DOM, credentials or a module loader. Clocks and randomness are restricted. The guest has an 8 MiB memory limit, a 96 KiB stack limit and interrupt checks against 240 ms or 850 callbacks. These are resource controls, not a formal security proof. Run only permissioned, reviewed examples on an updated browser.

[values.ts](values.ts) accepts bounded JSON. Values are compared structurally without coercion. It distinguishes `0`, `false`, `null` and `""`. Negative zero, nonfinite or oversized numbers, undefined results, sparse arrays, executable properties and unsupported values yield no valid comparison. A guest exception or limit must never be interpreted as an incorrect human answer.

## Generate a useful question

After a changed input and a preserved input, the worker gets up to eight distinct nearby input lists. It tries a few boundary values plus a shuffle. The two original inputs are always excluded. [alternatives.ts](alternatives.ts) proposes at most twelve small parsed operator or math-method edits. It checks the edited function on the two seeds before trying a fresh input. The interactive search checks a 1.55-second time budget between executions and stops at two separating examples. If it finds none, a regular nearby example or discussion can still be useful.

The comparison is local to the displayed function. The edited version may be unrealistic. The third input may violate a domain constraint. Ask whether it is meaningful before drawing conclusions. See the [controlled comparison](../../bench/README.md#3-is-the-third-question-useful).

## Separate evidence types

[receipt.ts](receipt.ts) validates a strict replay schema with one to three distinct predictions. It rejects unexpected fields and rechecks the exact source reference and sample fingerprint. A public replay may identify the change. A local replay requires independent re-entry of the functions. The file cannot transfer a key check.

[keyproof.ts](keyproof.ts) frames a purpose-specific, time-limited SSHSIG prompt and verifies detached Ed25519 signatures using Web Crypto. It contains no signing capability. See the [consent procedure](../../PRIVACY.md#optional-signing-key-check).

[suite.ts](suite.ts) validates labeled datasets. The benchmark worker receives only the source, target name and argument lists. The host compares outputs using [metrics.ts](metrics.ts). Inconclusive and unlabeled cases remain visible in denominators.

