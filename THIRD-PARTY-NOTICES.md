# Third-party notices

FrenchPace's own code and media are © 2026 urbanvcode, under the [PolyForm Noncommercial License 1.0.0](LICENSE).

FrenchPace also uses work made by other people. **We do not own any of it.** Each part keeps its own licence and terms, listed below, and those apply to you as well as to us. Where a part has a stricter licence than ours, the stricter one wins for that part.

FrenchPace has no partnership with, and is not endorsed by, any company or project named here.

## Bring your own: services you connect yourself

FrenchPace includes no accounts, API keys or credits for any service. Each person connects their own, and that service's terms, usage policies and prices apply between them and the provider. Keys stay on your computer, in the app's local settings or `.env.local`.

| Service | Used for | Terms |
| :--- | :--- | :--- |
| OpenAI: ChatGPT account through the Codex command-line tool (recommended, on the Luna model), or an API key | Generating and checking activities, the tutor | [OpenAI terms](https://openai.com/policies/) |
| Anthropic: Claude account through Claude Code, or an API key | The same, as an alternative | [Anthropic terms](https://www.anthropic.com/legal) |
| Google Gemini: API key or Gemini command-line tool | The same, as an alternative | [Google AI terms](https://ai.google.dev/gemini-api/terms) |
| OpenRouter: API key | The same, as an alternative | [OpenRouter terms](https://openrouter.ai/terms) |
| ElevenLabs: **your own personal API key** (optional) | Premium voices and sound in Audio Lab. Every generation spends your own ElevenLabs credits | [ElevenLabs terms](https://elevenlabs.io/terms-of-use) |
| Microsoft Edge read-aloud voices, through [`edge-tts`](https://github.com/rany2/edge-tts) | The default listening voices (Denise, Henri) | See below |

**Microsoft Edge voices.** The voices belong to Microsoft. `edge-tts` is an unofficial, independent tool, not made or supported by Microsoft. Its repository carries a GPL-3.0 licence text. FrenchPace runs it as a separate program; the Windows installer and portable zip carry an unmodified copy beside the app (see below), and a source checkout installs it with pip. Your own computer connects to Microsoft's online read-aloud service, for your own study, under Microsoft's terms. If Microsoft changes or limits that service, these voices may stop working. The local voices below are the alternative.

## Local voice and speech models

FrenchPace does **not** include, train or redistribute any of these models. The setup scripts download them from their publishers onto your computer when you choose to install them, and by doing so you accept each one's licence. We do not own these models or the voices they produce, and their individual licences and model cards apply.

| Model | Used for | Licence (as published) | Source |
| :--- | :--- | :--- | :--- |
| Kokoro-82M (voice `ff_siwis`) | Local French speech | Apache-2.0 weights. Its training data includes CC BY sets, such as SIWIS (CC BY 4.0) | [hexgrad/Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) |
| Piper, voice `fr_FR-siwis-medium` | Local French speech | Engine: MIT ([rhasspy/piper](https://github.com/rhasspy/piper), archived). Its successor, [piper1-gpl](https://github.com/OHF-Voice/piper1-gpl), is GPL-3.0. Voice: trained on the SIWIS dataset, CC BY 4.0 | [rhasspy/piper-voices](https://huggingface.co/rhasspy/piper-voices/blob/main/fr/fr_FR/siwis/medium/MODEL_CARD) |
| Chatterbox (Resemble AI) | Local expressive speech | MIT. The publisher calls it retired research, and its audio carries an inaudible watermark | [resemble-ai/chatterbox](https://github.com/resemble-ai/chatterbox) |
| Bark small (Suno) | Local speech experiments | MIT. The model card says it is meant for research purposes | [suno/bark-small](https://huggingface.co/suno/bark-small) |
| Qwen3-TTS 0.6B and 1.7B (Base, CustomVoice, VoiceDesign) | Local speech and designed voices | Apache-2.0 | [Qwen on Hugging Face](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice) |
| Whisper (`openai/whisper-base`, `turbo`) | Speech recognition for imported audio and speaking practice | MIT | [openai/whisper](https://github.com/openai/whisper) |

**Your own voice references.** Some engines can imitate a voice from a short reference recording. FrenchPace ships no such recording. Use only your own voice, or one you have the right to use.

## Tools you install yourself

These are not bundled with FrenchPace; you install them and their licences apply:

- [ffmpeg](https://ffmpeg.org/legal.html) (LGPL or GPL, depending on the build)
- [yt-dlp](https://github.com/yt-dlp/yt-dlp) (Unlicense)
- [Python](https://docs.python.org/3/license.html) (PSF licence)
- [PyTorch](https://github.com/pytorch/pytorch/blob/main/LICENSE) (BSD-style)
- the Codex, Claude Code and Gemini command-line tools, under their makers' terms

## Shipped with the Windows installer and portable zip

So that FrenchPace runs without installing anything else, the Windows packages carry these programs, unmodified, in `runtime/`. Each stays under its own licence; FrenchPace's licence does not cover them.

| Program | Licence | Source |
|---|---|---|
| Node.js (runs the app) | MIT, with the licences of its bundled parts in `runtime/node/LICENSE` | [nodejs.org](https://nodejs.org) |
| Python, embeddable package (runs the voice scripts) | Python Software Foundation License, in `runtime/python/LICENSE.txt` | [python.org](https://www.python.org) |
| `edge-tts` (Edge read-aloud voices) | GPL-3.0 | [github.com/rany2/edge-tts](https://github.com/rany2/edge-tts), [PyPI](https://pypi.org/project/edge-tts/) |
| `edge-tts`'s own Python packages (such as `aiohttp`, `certifi`, `tabulate`) | Their own licences (Apache-2.0, MIT, MPL-2.0 and others), each in its `*.dist-info` folder under `runtime/python/Lib/site-packages` | [PyPI](https://pypi.org) |

`edge-tts` is a separate program that FrenchPace starts; it is not part of FrenchPace's code. Its GPL-3.0 terms apply to it, including your right to its source, which is at the links above for the exact version listed in its `dist-info` folder.

## Data included in FrenchPace

These files are **not** under FrenchPace's licence. They keep their own:

- **`src/lib/frequency-words.json`** is derived from [linguafolks, The 5,000 most common French words](https://www.linguafolks.com/articles/most-common-words/fr/5000) (CC BY-SA 4.0), with grammatical categories from [Lexique 3.83](https://lexique.org/) (CC BY-SA 4.0). This file stays under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), including its share-alike terms, and `scripts/import-french-frequency.py` rebuilds it. `data/FREQUENCY-SOURCE.md` has the details.
- **Lefff** ([`node-lefff`](https://www.npmjs.com/package/node-lefff), LGPL-3.0-or-later; the Lefff lexicon itself is under LGPL-LR) supplies French word forms. It is used as a separate, unmodified library.
- **Inter** font, through [`@fontsource-variable/inter`](https://fontsource.org/fonts/inter): SIL Open Font License 1.1.

## Media made with AI services

- **Ambience loops** (`public/audio/ambience`): made with ElevenLabs sound effects, under the ElevenLabs terms that applied when they were made.
- **Interface sounds** (`public/audio/sfx`, 17 short effects): made with ElevenLabs sound effects on a paid plan, under the ElevenLabs terms that applied when they were made.
- **The tour film's music and spoken lines** (`docs/media`): made with ElevenLabs, under the same terms.
- **Badge pictures** (`public/badges`, `public/design-samples/badges`): made with an AI image model through Higgsfield, under its terms.
- **Everything else is original to FrenchPace:** the logo and brand files, the Lottie animations in `public/animations`, and the Actualités faciles journal sounds, which were composed procedurally by `scripts/compose-news-theme.mjs`.

## News articles

Actualités faciles links to articles on their publishers' websites. **The articles belong to their publishers.** FrenchPace opens and simplifies them on your own computer for personal study, keeps the source link and date, and never includes publishers' text in this repository. Respect each publisher's terms.

## Exams

TCF and TCF Canada are trademarks of France Éducation international. TEF and TEF Canada are trademarks of the Chambre de commerce et d'industrie de Paris Île-de-France. FrenchPace is independent and unofficial. It is not affiliated with or endorsed by either organisation, and its practice tests and level estimates are not official results.

## npm packages

The packages that ship with the app, with their licences. `node scripts/generate-third-party-notices.mjs` rebuilds this list from `package-lock.json`, and `--check` fails a release when it is out of date or a licence needs review. Each package's full licence text is in its folder under `node_modules`.

<!-- packages:start -->

265 packages ship with the app. Licences: MIT (171), Apache-2.0 (36), BSD-3-Clause (15), BSD-2-Clause (13), LGPL-3.0-or-later (11), ISC (11), Apache-2.0 AND LGPL-3.0-or-later (3), OFL-1.1 (1), Apache-2.0 AND LGPL-3.0-or-later AND MIT (1), CC-BY-4.0 (1), Unlicense (1), 0BSD (1).

| Package | Version | Licence |
| :--- | :--- | :--- |
| `@anthropic-ai/sdk` | 0.127.0 | MIT |
| `@babel/runtime` | 7.29.7 | MIT |
| `@elevenlabs/elevenlabs-js` | 2.74.0 | MIT |
| `@emnapi/runtime` | 1.11.3 | MIT |
| `@fontsource-variable/inter` | 5.3.0 | OFL-1.1 |
| `@google/genai` | 2.23.0 | Apache-2.0 |
| `@hono/node-server` | 2.1.6 | MIT |
| `@img/colour` | 1.1.0 | MIT |
| `@img/sharp-darwin-arm64` | 0.35.5 | Apache-2.0 |
| `@img/sharp-darwin-x64` | 0.35.5 | Apache-2.0 |
| `@img/sharp-freebsd-wasm32` | 0.35.5 | Apache-2.0 |
| `@img/sharp-libvips-darwin-arm64` | 1.3.4 | LGPL-3.0-or-later |
| `@img/sharp-libvips-darwin-x64` | 1.3.4 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linux-arm` | 1.3.4 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linux-arm64` | 1.3.4 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linux-ppc64` | 1.3.4 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linux-riscv64` | 1.3.4 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linux-s390x` | 1.3.4 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linux-x64` | 1.3.4 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linuxmusl-arm64` | 1.3.4 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linuxmusl-x64` | 1.3.4 | LGPL-3.0-or-later |
| `@img/sharp-linux-arm` | 0.35.5 | Apache-2.0 |
| `@img/sharp-linux-arm64` | 0.35.5 | Apache-2.0 |
| `@img/sharp-linux-ppc64` | 0.35.5 | Apache-2.0 |
| `@img/sharp-linux-riscv64` | 0.35.5 | Apache-2.0 |
| `@img/sharp-linux-s390x` | 0.35.5 | Apache-2.0 |
| `@img/sharp-linux-x64` | 0.35.5 | Apache-2.0 |
| `@img/sharp-linuxmusl-arm64` | 0.35.5 | Apache-2.0 |
| `@img/sharp-linuxmusl-x64` | 0.35.5 | Apache-2.0 |
| `@img/sharp-wasm32` | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later AND MIT |
| `@img/sharp-webcontainers-wasm32` | 0.35.5 | Apache-2.0 |
| `@img/sharp-win32-arm64` | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later |
| `@img/sharp-win32-ia32` | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later |
| `@img/sharp-win32-x64` | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later |
| `@modelcontextprotocol/sdk` | 1.32.2 | MIT |
| `@next/env` | 16.4.6 | MIT |
| `@next/swc-darwin-arm64` | 16.4.6 | MIT |
| `@next/swc-darwin-x64` | 16.4.6 | MIT |
| `@next/swc-linux-arm64-gnu` | 16.4.6 | MIT |
| `@next/swc-linux-arm64-musl` | 16.4.6 | MIT |
| `@next/swc-linux-x64-gnu` | 16.4.6 | MIT |
| `@next/swc-linux-x64-musl` | 16.4.6 | MIT |
| `@next/swc-win32-arm64-msvc` | 16.4.6 | MIT |
| `@next/swc-win32-x64-msvc` | 16.4.6 | MIT |
| `@playwright/test` | 1.63.0 | Apache-2.0 |
| `@prisma/client` | 6.19.3 | Apache-2.0 |
| `@prisma/config` | 6.19.3 | Apache-2.0 |
| `@prisma/debug` | 6.19.3 | Apache-2.0 |
| `@prisma/engines` | 6.19.3 | Apache-2.0 |
| `@prisma/engines-version` | 7.1.1-3.c2990dca591cba766e3b7ef5d9e8a84796e47ab7 | Apache-2.0 |
| `@prisma/fetch-engine` | 6.19.3 | Apache-2.0 |
| `@prisma/get-platform` | 6.19.3 | Apache-2.0 |
| `@protobufjs/aspromise` | 1.1.2 | BSD-3-Clause |
| `@protobufjs/base64` | 1.1.2 | BSD-3-Clause |
| `@protobufjs/codegen` | 2.0.5 | BSD-3-Clause |
| `@protobufjs/eventemitter` | 1.1.1 | BSD-3-Clause |
| `@protobufjs/fetch` | 1.1.1 | BSD-3-Clause |
| `@protobufjs/float` | 1.0.2 | BSD-3-Clause |
| `@protobufjs/path` | 1.1.2 | BSD-3-Clause |
| `@protobufjs/pool` | 1.1.0 | BSD-3-Clause |
| `@protobufjs/utf8` | 1.1.2 | BSD-3-Clause |
| `@stablelib/base64` | 1.0.1 | MIT |
| `@standard-schema/spec` | 1.1.0 | MIT |
| `@swc/helpers` | 0.5.23 | Apache-2.0 |
| `@types/node` | 24.13.6 | MIT |
| `@types/retry` | 0.12.0 | MIT |
| `accepts` | 2.0.0 | MIT |
| `agent-base` | 7.1.4 | MIT |
| `ajv` | 8.20.0 | MIT |
| `ajv-formats` | 3.0.1 | MIT |
| `base64-js` | 1.5.1 | MIT |
| `baseline-browser-mapping` | 2.11.25 | Apache-2.0 |
| `bignumber.js` | 9.3.1 | MIT |
| `body-parser` | 2.4.0 | MIT |
| `boolbase` | 1.0.0 | ISC |
| `buffer-equal-constant-time` | 1.0.1 | BSD-3-Clause |
| `bytes` | 3.1.2 | MIT |
| `c12` | 3.1.0 | MIT |
| `call-bind-apply-helpers` | 1.0.2 | MIT |
| `call-bound` | 1.0.4 | MIT |
| `caniuse-lite` | 1.0.30001810 | CC-BY-4.0 |
| `cheerio` | 1.2.0 | MIT |
| `cheerio-select` | 2.1.0 | BSD-2-Clause |
| `chokidar` | 4.0.3 | MIT |
| `citty` | 0.1.6 | MIT |
| `citty` | 0.2.2 | MIT |
| `client-only` | 0.0.1 | MIT |
| `command-exists` | 1.2.9 | MIT |
| `confbox` | 0.2.4 | MIT |
| `confbox` | 0.3.1 | MIT |
| `consola` | 3.4.2 | MIT |
| `content-disposition` | 1.1.0 | MIT |
| `content-type` | 1.0.5 | MIT |
| `content-type` | 2.1.0 | MIT |
| `cookie` | 0.7.2 | MIT |
| `cookie-signature` | 1.2.2 | MIT |
| `cors` | 2.8.6 | MIT |
| `cross-spawn` | 7.1.2 | MIT |
| `css-select` | 5.2.2 | BSD-2-Clause |
| `css-what` | 8.1.0 | BSD-2-Clause |
| `data-uri-to-buffer` | 4.0.1 | MIT |
| `debug` | 4.4.3 | MIT |
| `deepmerge-ts` | 8.0.2 | BSD-3-Clause |
| `defu` | 6.1.7 | MIT |
| `depd` | 2.0.0 | MIT |
| `destr` | 2.0.5 | MIT |
| `detect-libc` | 2.1.2 | Apache-2.0 |
| `dom-serializer` | 2.0.0 | MIT |
| `domelementtype` | 2.3.0 | BSD-2-Clause |
| `domhandler` | 5.0.3 | BSD-2-Clause |
| `domutils` | 3.2.2 | BSD-2-Clause |
| `dotenv` | 16.6.1 | BSD-2-Clause |
| `dunder-proto` | 1.0.1 | MIT |
| `ecdsa-sig-formatter` | 1.0.11 | Apache-2.0 |
| `ee-first` | 1.1.1 | MIT |
| `effect` | 3.22.6 | MIT |
| `empathic` | 2.0.0 | MIT |
| `encodeurl` | 2.0.0 | MIT |
| `encoding-sniffer` | 0.2.1 | MIT |
| `entities` | 4.5.0 | BSD-2-Clause |
| `entities` | 6.0.1 | BSD-2-Clause |
| `entities` | 7.0.1 | BSD-2-Clause |
| `es-define-property` | 1.0.1 | MIT |
| `es-errors` | 1.3.0 | MIT |
| `es-object-atoms` | 1.1.2 | MIT |
| `escape-html` | 1.0.3 | MIT |
| `etag` | 1.8.1 | MIT |
| `eventsource` | 3.0.7 | MIT |
| `eventsource-parser` | 3.1.1 | MIT |
| `express` | 5.2.1 | MIT |
| `express-rate-limit` | 8.7.0 | MIT |
| `exsolve` | 1.1.1 | MIT |
| `extend` | 3.0.2 | MIT |
| `fast-check` | 3.23.2 | MIT |
| `fast-deep-equal` | 3.1.3 | MIT |
| `fast-sha256` | 1.3.0 | Unlicense |
| `fast-uri` | 3.1.9 | BSD-3-Clause |
| `fetch-blob` | 3.2.0 | MIT |
| `finalhandler` | 2.1.1 | MIT |
| `formdata-polyfill` | 4.0.10 | MIT |
| `forwarded` | 0.2.0 | MIT |
| `fresh` | 2.0.0 | MIT |
| `function-bind` | 1.1.2 | MIT |
| `gaxios` | 7.3.1 | Apache-2.0 |
| `gcp-metadata` | 8.1.2 | Apache-2.0 |
| `get-intrinsic` | 1.3.0 | MIT |
| `get-proto` | 1.0.1 | MIT |
| `giget` | 2.0.0 | MIT |
| `google-auth-library` | 10.9.1 | Apache-2.0 |
| `google-logging-utils` | 1.1.3 | Apache-2.0 |
| `gopd` | 1.2.0 | MIT |
| `has-symbols` | 1.1.0 | MIT |
| `hasown` | 2.0.4 | MIT |
| `hono` | 4.13.23 | MIT |
| `htmlparser2` | 10.1.0 | MIT |
| `http-errors` | 2.0.1 | MIT |
| `https-proxy-agent` | 7.0.6 | MIT |
| `iconv-lite` | 0.6.3 | MIT |
| `iconv-lite` | 0.7.3 | MIT |
| `inherits` | 2.0.4 | ISC |
| `ip-address` | 10.7.4 | MIT |
| `ipaddr.js` | 1.9.1 | MIT |
| `is-promise` | 4.0.0 | MIT |
| `isexe` | 2.0.0 | ISC |
| `jiti` | 2.7.0 | MIT |
| `jose` | 6.2.12 | MIT |
| `json-bigint` | 1.0.0 | MIT |
| `json-schema-to-ts` | 3.1.1 | MIT |
| `json-schema-traverse` | 1.0.0 | MIT |
| `json-schema-typed` | 8.0.2 | BSD-2-Clause |
| `jwa` | 2.0.1 | MIT |
| `jws` | 4.0.1 | MIT |
| `long` | 5.3.2 | Apache-2.0 |
| `lottie-web` | 5.13.0 | MIT |
| `lucide-react` | 1.47.0 | ISC |
| `math-intrinsics` | 1.1.0 | MIT |
| `media-typer` | 1.1.1 | MIT |
| `merge-descriptors` | 2.0.0 | MIT |
| `mime-db` | 1.54.0 | MIT |
| `mime-types` | 3.0.2 | MIT |
| `ms` | 2.1.3 | MIT |
| `nanoid` | 3.3.19 | MIT |
| `negotiator` | 1.1.0 | MIT |
| `next` | 16.4.6 | MIT |
| `node-domexception` | 1.0.0 | MIT |
| `node-fetch` | 2.7.0 | MIT |
| `node-fetch` | 3.3.2 | MIT |
| `node-fetch-native` | 1.6.7 | MIT |
| `node-lefff` | 0.3.1 | LGPL-3.0-or-later |
| `nth-check` | 2.1.1 | BSD-2-Clause |
| `nypm` | 0.6.10 | MIT |
| `object-assign` | 4.1.1 | MIT |
| `object-inspect` | 1.13.4 | MIT |
| `ohash` | 2.0.12 | MIT |
| `on-finished` | 2.4.1 | MIT |
| `once` | 1.4.0 | ISC |
| `openai` | 7.20.0 | Apache-2.0 |
| `p-retry` | 4.6.2 | MIT |
| `parse5` | 7.3.0 | MIT |
| `parse5-htmlparser2-tree-adapter` | 7.1.0 | MIT |
| `parse5-parser-stream` | 7.1.2 | MIT |
| `parseurl` | 1.3.3 | MIT |
| `path-key` | 3.1.1 | MIT |
| `path-to-regexp` | 8.4.2 | MIT |
| `pathe` | 2.0.3 | MIT |
| `perfect-debounce` | 1.0.0 | MIT |
| `picocolors` | 1.1.1 | ISC |
| `pkce-challenge` | 5.0.1 | MIT |
| `pkg-types` | 2.3.3 | MIT |
| `playwright` | 1.63.0 | Apache-2.0 |
| `playwright-core` | 1.63.0 | Apache-2.0 |
| `postcss` | 8.5.23 | MIT |
| `prisma` | 6.19.3 | Apache-2.0 |
| `protobufjs` | 7.6.6 | BSD-3-Clause |
| `proxy-addr` | 2.0.8 | MIT |
| `pure-rand` | 6.1.0 | MIT |
| `qs` | 6.16.1 | BSD-3-Clause |
| `range-parser` | 1.3.0 | MIT |
| `raw-body` | 3.0.2 | MIT |
| `rc9` | 2.1.2 | MIT |
| `react` | 19.3.0 | MIT |
| `react-dom` | 19.3.0 | MIT |
| `readdirp` | 4.1.2 | MIT |
| `require-from-string` | 2.0.2 | MIT |
| `retry` | 0.13.1 | MIT |
| `router` | 2.2.0 | MIT |
| `safe-buffer` | 5.2.1 | MIT |
| `safer-buffer` | 2.1.2 | MIT |
| `scheduler` | 0.28.0 | MIT |
| `semver` | 7.8.6 | ISC |
| `send` | 1.2.1 | MIT |
| `serve-static` | 2.2.1 | MIT |
| `setprototypeof` | 1.2.0 | ISC |
| `sharp` | 0.35.5 | Apache-2.0 |
| `shebang-command` | 2.0.0 | MIT |
| `shebang-regex` | 3.0.0 | MIT |
| `side-channel` | 1.1.1 | MIT |
| `side-channel-list` | 1.0.1 | MIT |
| `side-channel-map` | 1.0.1 | MIT |
| `side-channel-weakmap` | 1.0.2 | MIT |
| `source-map-js` | 1.2.2 | BSD-3-Clause |
| `standardwebhooks` | 1.1.1 | MIT |
| `statuses` | 2.0.2 | MIT |
| `styled-jsx` | 5.1.6 | MIT |
| `tinyexec` | 1.3.1 | MIT |
| `toidentifier` | 1.0.1 | MIT |
| `tr46` | 0.0.3 | MIT |
| `ts-algebra` | 2.0.0 | MIT |
| `tslib` | 2.8.1 | 0BSD |
| `type-is` | 2.1.0 | MIT |
| `typescript` | 5.9.3 | Apache-2.0 |
| `undici` | 7.30.1 | MIT |
| `undici-types` | 7.18.2 | MIT |
| `unpipe` | 1.0.0 | MIT |
| `vary` | 1.1.2 | MIT |
| `web-streams-polyfill` | 3.3.3 | MIT |
| `webidl-conversions` | 3.0.1 | BSD-2-Clause |
| `whatwg-encoding` | 3.1.1 | MIT |
| `whatwg-mimetype` | 4.0.0 | MIT |
| `whatwg-url` | 5.0.0 | MIT |
| `which` | 2.0.2 | ISC |
| `wrappy` | 1.0.2 | ISC |
| `ws` | 8.23.2 | MIT |
| `zod` | 4.6.7 | MIT |
| `zod-to-json-schema` | 3.25.2 | ISC |

<!-- packages:end -->
