# Privacy, consent and failure modes

**A candidate can stop, correct the record or choose a design conversation at any time.** Ask before using the tool, accessing GitHub, sharing any record or checking a public key. A checkbox records a choice in the current interface. It cannot establish free consent on its own.

## What leaves the browser?

| Action | Data and destination | Choice |
| --- | --- | --- |
| Load the hosted page or watch the video | The static host receives a normal web request, including network metadata. Video playback may send range requests. | For a disconnected exercise, open the local `index.html`. |
| Practice, paste functions, run a local dataset or check a sample | The app uses tab memory, temporary object URLs and disposable Web Workers. It sends no session data to an app backend. | Use only approved examples, ideally synthetic. A local session needs no login. |
| Read a GitHub change | GitHub receives the repository and change or revision, file requests and normal network metadata. API replies can include public profile and change metadata. | The interface requests permission before the first fetch. It omits credentials, tokens and the HTTP referrer. |
| Add supporting files | GitHub receives the approved relative paths or changed-blob IDs at the selected revision. | Inspect and approve each group. Skip them if unsure. |
| Open an invitation | The URL fragment includes a public GitHub link, revision, path, function and optional DevSpot project link. Browser history, extensions and anyone with the link may see it. | Opening the link preselects context. It does not automatically request GitHub data. |
| Check a signing key | GitHub receives requests for the PR opener’s public SSH signing keys and account. The signature and prompt are verified locally. A detached signature contains a public key. | Separate permission. An interviewer must arrange any file exchange outside the app. |
| Open an external link | The linked service receives a normal request and may associate it with a signed-in account. | Links to GitHub and DevSpot open only on user action. |
| Save, copy or forward a record | Downloads, the clipboard and any destination selected by the user can retain a copy. | Inspect the preview, agree on recipients and deletion, then approve the chosen export. |

The app does not use analytics, tracking pixels, service workers, persistent browser storage, audio capture, camera access, biometric processing, keystroke timing or a remote AI service. The app includes its runtime, fonts and reference labels. A browser extension, translation service, shared screen, crash log, operating system, corporate proxy or meeting recorder can still expose information. Use an approved environment and avoid confidential inputs.

## Choose the smallest useful record

**Default to no export.** The optional note contains broad test observations, any assisted or revised status, the candidate-approved context and a key confirmation only if established. Typed context is free text. Keep it free of names, personal data and proprietary details. Editing the context, changing format or adding a key confirmation resets approval.

The [sample replay](replay.json) shows the exact file format. A replay has a source reference, function name, SHA-256 fingerprint of the isolated sample, and one to three input and prediction pairs. Public replays also contain a public change URL, pinned revision, file paths, blob ID and any included helper paths. These may identify contributors. Inputs can be sensitive. A fingerprint can be linkable or recognizable and is not encryption. Code text, contact details, comments, signatures, key-verification state, interview notes and prior test outcomes have no dedicated fields. Anyone can edit the file.

A second reviewer must confirm permission and independently get the original code. The app checks the referenced revision and recomputes the fingerprint before replay. A mismatch asks for clarification. It proves nothing about who created or edited the file. An optional dataset export contains aggregate counts and row positions with exception reasons, without raw cases or labels.

## Optional signing-key check

Available only for a public PR with a supported user account. It is unsuitable as an access requirement or as proof of identity. For a no-account rehearsal, use **Evidence lab → Run 8 checks**, or run the synthetic browser test. No one needs a personal key for the demo.

1. The interviewer and candidate inspect the GitHub change and agree to the check. The interviewer prepares a fresh prompt on their own device, with the current tab open. The app reads up to 100 listed public signing keys and rechecks the account ID. The key list is a snapshot.
2. The interviewer shares the exact short prompt through an agreed private channel. It includes a random session value, issue and expiry times, the PR, opener ID, selected file, revision and digests of the work and predictions. Inspect the file and verify the scope together. Decline an unfamiliar request.
3. If participating, the candidate uses an **existing** Ed25519 signing key on their own device. The app shows an OpenSSH example. Adapt only the local path to the existing key. Keep private key material, passphrases and credentials off the shared screen and out of the tool. Return only the detached `.sig` file.
4. The interviewer selects that small file. Web Crypto verifies the signature locally with the `patchwitness-v1` namespace, the exact prompt, key list and a 20-minute window on the interviewer’s clock. Renewal replaces the previous prompt. No server maintains a global replay ledger. A relayed challenge, shared key, compromised client, changed key list or inaccurate clock limits what can be inferred.
5. Remove the prompt and signature from devices and the exchange channel. An absent or unconfirmed response is unresolved. Continue the conversation without penalty.

## End and erase

Agree on a deletion date **before** exporting. Name the person responsible for deleting each copy. Use **End & erase** in the interview, **Erase and finish** after replay, or **Finish & erase** in the discussion. The app drops the in-memory session, cancels jobs and requests and attempts to remove the invitation fragment from the current address. On a back-forward cache restore it resets the session. This is a logical reset, not secure RAM erasure.

Remove files, clipboard history, call recordings, third-party messages and copies held by recipients separately. A tab cannot recall a forwarded link or delete host logs. Do not publish an interview replay without explicit permission from everyone involved.

## Risks to legitimate candidates

An import can fail because of rate limiting, browser support, API changes, module state, unrepresented runtime behavior, invalid input domains or time and memory limits. A successful isolated replay can still differ from a complete program. Review the displayed code and assumptions together. Use another input or the design route if needed.

Do not equate a mismatch, unfamiliar syntax, assisted work, lack of public repositories or signing keys, disability, accent, time taken, preference for privacy or a declined exercise with dishonesty. Never automate rejection or make this the only evidence. See [the team procedure and pilot stop conditions](TEAM.md).

