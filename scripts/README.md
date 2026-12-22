# Build notes

Use Node.js 24. Install from the lockfile with `npm ci --ignore-scripts`. Run scripts from the repository root.

- `npm run build` runs [build.mjs](build.mjs). It bundles the worker separately, embeds it in the UI, adds local fonts and notices, and calculates the hash for the inline script policy. It also checks the mapping from benchmark rows to follow-up examples. Output is in `dist/`.
- `npm start` serves the application and media on [127.0.0.1:4173](http://127.0.0.1:4173/) with [serve.mjs](serve.mjs). Set `PORT` to change the local port. The server handles media byte ranges and only serves a small list of distribution files.
- `npm run brand` uses a local Chromium executable and [brand.mjs](brand.mjs) to render the icon, submission banner and cover from the actual app. It writes `artifacts/logo.png`, `artifacts/banner.png` and the root `cover.png`. Rebuild afterward to update the distribution.
- [make-signature-fixtures.mjs](make-signature-fixtures.mjs) is for deliberately regenerating the synthetic OpenSSH interoperability dataset. It creates disposable signers, replaces `bench/signatures.json` with public fixtures and removes the temporary directory. The ordinary build and tests never need that regeneration step.

The deployed root `index.html` is copied from `dist/index.html`. The browser can open it without a server. The video, transcript page, captions, sample replay and cover use separate files. Deploy the distribution to a static HTTPS host to keep the optional browser APIs available. For a fork, set `PW_SITE` to an HTTPS URL with a trailing slash and `PW_REPO` to the source repository before building. The video and its companion page describe the original entry.

See [tests](../tests/README.md) for browser setup and [evaluation](../bench/README.md) for the offline reference procedure.

