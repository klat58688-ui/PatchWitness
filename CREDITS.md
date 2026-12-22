# Credits, prior work and scope

PatchWitness is an independent entry for [Hack the Halls](https://hackthehalls.devspot.app/), in the **Proof of work** area of the recruiting challenge. No affiliation with the authors of the practice changes, GitHub, DevSpot, OpenAI or the dataset maintainers is implied.

## What existed before the event

There was no pre-existing PatchWitness application in this project. The event brief, third-party libraries, development tools, public repository changes, benchmarks, fonts and speech model listed below already existed. Public changes are examples of program behavior. Their authors were neither interviewed nor assessed.

## Work during the event

The entrant set the competition objective, requested an English submission and directed publication. **OpenAI Codex provided substantial generative and implementation assistance.** This included proposing the concept and name, designing and implementing the application, writing tests and documentation, integrating dependencies, preparing and running evaluations, debugging, producing visual assets and the narrated demo, and preparing submission materials. The project does not claim unaided human coding.

The new work includes the in-browser work sample, two-version extraction and replay, adaptive follow-up search, public revision import, optional signing-key flow, minimal replay format, consent and correction paths, English interface, evidence lab, controlled comparisons, interview guide and presentation materials. The repository contains development measurements. No applicant trial or validated hiring outcome is claimed.

## Code, datasets and examples

- [React and React DOM](https://github.com/facebook/react), [Babel parser](https://github.com/babel/babel), [jsdiff](https://github.com/kpdecker/jsdiff) and [Lucide](https://github.com/lucide-icons/lucide) provide UI, parsing, patch handling and icons.
- [QuickJS](https://bellard.org/quickjs/) runs through [quickjs-emscripten](https://github.com/justjake/quickjs-emscripten) and the JITL single-file Wasm variant. The runtime and original engine license text ship in the standalone app.
- [GitHub REST](https://docs.github.com/en/rest) supplies optional public change, contents and signing-key data. [OpenSSH’s SSHSIG specification](https://github.com/openssh/openssh-portable/blob/master/PROTOCOL.sshsig), local OpenSSH tooling and the browser’s Web Crypto API support the optional possession check. The app does not require a platform token.
- [es-toolkit #2248](https://github.com/toss/es-toolkit/pull/2248), © Viva Republica, Inc. The bundled example uses [the merged revision](https://github.com/toss/es-toolkit/commit/3fa33c95a942b9837f8940487a4ce0055015b09b) and [its parent](https://github.com/toss/es-toolkit/commit/c6e9b7c5f44d6584a15b693169772e709b123bfa). Its selected function is isolated and annotated in the UI. The live PR and merge commit have different identifiers. The audit reads two historical windows of this library. [MIT license](licenses/es-toolkit-LICENSE.txt) · [Upstream notice](licenses/es-toolkit-NOTICE.txt).
- [BigCode HumanEvalPack](https://huggingface.co/datasets/bigcode/humanevalpack) from [OctoPack](https://github.com/bigcode-project/octopack) extends [HumanEval-X](https://huggingface.co/datasets/THUDM/humaneval-x) and [OpenAI HumanEval](https://github.com/openai/human-eval). [Original JS fixture](bench/humanevalpack-js.jsonl) · [OctoPack MIT](bench/OCTOPACK-LICENSE.txt) · [HumanEval MIT](bench/HUMANEVAL-LICENSE.txt) · [Apache 2.0](bench/APACHE-2.0.txt). Derived benchmark files contain isolated declarations, extracted arguments, newly computed labels, generated alternatives and aggregate results. The [method](bench/README.md) identifies the exact revision and changes.
- The checkout, ticket, tagging, pagination and test-account scenarios are synthetic. All disposable test signers are generated for this project. Only public keys, detached test signatures and synthetic prompt text are retained in the fixtures.

## Media and tools

- The wordmark, graphic treatment and illustrations were constructed for this project using SVG, CSS and the actual interface. [Fontsource](https://fontsource.org/) distributes DM Sans, Space Grotesk and IBM Plex Mono. Their license texts are embedded with the app. The standalone watch page uses system type.
- The demo was edited from staged captures of this implementation. Camera motion, pointer cues, captions, the opening puzzle and closing card were authored for the walkthrough. The PR example reads public code. The key scene uses synthetic GitHub responses and a real, disposable local OpenSSH signature. No real interview, applicant video, face, voice recording or background music was used.
- English narration is synthetic, generated locally with the `af_heart` voice of [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) via [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx). No entrant voice is implied. The model weights are not distributed with the entry. Interface taps and chimes were synthesized for this demo.
- Development and evaluation used Node.js, npm, TypeScript, tsx, esbuild, Prettier, Git, Chromium, Playwright, axe-core and OpenSSH. Demo production also used Python, NumPy, SciPy, SoundFile, FontTools, ONNX Runtime, `@napi-rs/canvas` and FFmpeg. No external runtime model is required by the application.

Exact application and test dependency versions are in [package-lock.json](package-lock.json). Use **Credits & licenses** in the app footer for bundled notices, also available after disconnecting. Third-party materials remain subject to their respective terms.

