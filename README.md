# FrenchPrep

A local French learning workspace for **A1–C2**, with TCF Canada and TEF Canada practice. Built with Next.js App Router, TypeScript, Tailwind, Prisma, and SQLite. Every learner chooses a practice level; the sample lesson starts at B1 with B2 stretch questions.

## Run locally

Requires Node.js 22.12+ (tested on Node 24), npm, and a modern browser.

```sh
npm install
npx prisma db push
npm run db:seed
npm run dev
```

On Windows, double-click `Start FrenchPrep.cmd`. It installs missing packages, prepares SQLite, starts the app, and opens http://127.0.0.1:3000. Close its terminal or press Ctrl+C to stop. For production: `npm run build`, then `npm start`.

## Choose how to use AI

| Connection | API key? | How it works |
|---|---|---|
| Manual web account | No | Copy the generated prompt to ChatGPT/Gemini/Claude, paste JSON back. Works with available free or paid web accounts. |
| Google account via Gemini CLI | No | Install the official CLI, sign in with Google, and select it in FrenchPrep. CLI quotas and eligibility apply. |
| ChatGPT account via Codex CLI | No | Install the official CLI, run `codex login`, and select it. Uses eligible Codex account access, not the ChatGPT website model. |
| MCP desktop client | No FrenchPrep key | Your connected AI reads prompts and writes validated analysis through FrenchPrep tools. The client supplies its own model and account. |
| Gemini API | Yes | Eligible models have a limited free tier. |
| Claude / OpenAI / OpenRouter API | Yes | Your API account, models, pricing and limits apply. |

Copy `.env.example` to `.env.local` to configure API keys and model IDs. Restart after changes. Keys never go to browser JavaScript. No automatic paid-provider fallback. Free API quotas and model availability can change. Web subscriptions do not themselves supply API credits.

For local account adapters:

```sh
npm install -g @google/gemini-cli
gemini
# Choose Sign in with Google, then exit once signed in.

npm install -g @openai/codex
codex login
```

Use current official versions. Restart FrenchPrep after installation. If autodetection fails, set `GEMINI_CLI_PATH` or `CODEX_CLI_PATH` to an absolute official `.js` entrypoint or native executable, not a `.cmd`, `.bat`, or `.ps1` wrapper. On typical Windows npm installations the entrypoints are under `%APPDATA%/npm/node_modules/@google/gemini-cli/dist/index.js` and `@openai/codex/bin/codex.js`.

The adapters send prompts over standard input without a shell. They run in a temporary directory, disable tool use / use read-only execution, suppress account-bearing logs, and remove API keys from the child environment. Credentials stay managed by the official CLI. Installed status does not guarantee authentication or quota. One local request runs at a time, with a three-minute timeout. Live authenticated provider calls need your own configured account and are not covered by the offline test suite.

## MCP: use your desktop AI account

For Codex on Windows, double-click `Connect Codex MCP.cmd` once and restart Codex. The script registers this checkout with `codex mcp add frenchprep` using absolute local paths.

FrenchPrep exposes a **local stdio MCP server**. It does not call an AI provider itself. The MCP host generates the answer using its account, then saves it through the server. The web app and MCP share the same SQLite database; refresh the study page to see changes.

Configure a desktop MCP client using `mcp.example.json`, replacing both absolute paths for your installation. For Codex's TOML configuration, the equivalent is:

```toml
[mcp_servers.frenchprep]
command = "node"
args = ["<project-path>/node_modules/tsx/dist/cli.mjs", "<project-path>/scripts/mcp-server.ts"]
```

Replace `<project-path>` with the absolute path to your own checkout. Do not copy another machine's local paths into shared configuration.

The server exposes tools for lesson analysis, writing generation and evaluation, and grammar generation. Ask your host: **“Use FrenchPrep to analyze my latest lesson, then save the result.”** Or: **“Create and save a B1 lesson on dont vs lequel in FrenchPrep.”** Saving tools modify your local database and are annotated accordingly. No credentials are shared with FrenchPrep.

This configuration is for clients supporting local stdio MCP. ChatGPT web custom apps require a different remote transport; Antigravity-specific compatibility is not verified. An MCP connection is not a transferable subscription or inference API.

## Learning features

- Import RFI articles (including `https://rfi.my/D3L5`), YouTube French captions/audio, MP3/WAV/M4A uploads up to 25 MB, or pasted French text.
- Audio speed controls at 0.75×, 0.85×, 1×, and 1.25×; sentence seeking and looping where timestamps exist. AI audio timestamps are labelled estimates. Untimed sources remain untimed: no fake proportional alignment.
- Contextual vocabulary, English translations, CEFR tags, grammar notes, and color-coded logical connectors. Additional words can be looked up on demand.
- Three to five evidence-backed MCQs per analyzed lesson, with plausible distractors and explanations hidden until submission. Practice content, not a full certified exam simulation.
- Save chosen expressions to SM-2 flashcards. Again schedules a ten-minute retry; successful repetitions use 1 day, 6 days, then ease-scaled intervals. Actual next intervals are displayed. Export saved cards as UTF-8 Anki CSV.
- Writing drafts persist in the browser. TCF has three tasks; TEF has sections A and B. Feedback includes task fulfilment, grammar, vocabulary, coherence, corrections, connector use, and priorities. NCLC/CEFR estimates are formative—not certified scores or proof of immigration eligibility.

For Anki, import the CSV as comma-separated UTF-8 and map French, English, Context, Notes and Tags to your note type. HTML is disabled. `.apkg` export is not included.

## Media dependencies and limitations

RFI parsing uses Cheerio and allows known RFI domains, including checked short-link redirects. Site changes or missing transcripts produce an actionable fallback. Uploads validate extension, size and basic file signature, are stored outside `public`, and are served with byte-range support.

YouTube requires **yt-dlp and FFmpeg** installed separately. Set executable paths in `.env.local` if they are not on `PATH`; `ASR_PYTHON_PATH` can point to the Python environment with the speech-recognition dependencies. Only single videos under 30 minutes are accepted. French captions are preferred; available downloaded audio can be transcribed by Gemini when captions are absent. Restricted videos and missing executables fall back to pasted text or upload. Downloads may be blocked by YouTube and are not guaranteed.

If an upload has no transcript, paste one or explicitly choose Gemini transcription. Gemini API credentials are required for this audio transcription route; text analysis also works through the local account and MCP options.

## Data, privacy, and open source

- SQLite database: `prisma/dev.db`; media: `data/audio/`; browser drafts: localStorage. Back up database and audio together while the app is stopped.
- Do not commit `.env.local`, database files, downloaded media, or account credentials. These are ignored by Git.
- Only selected study content is sent to a selected AI provider. Provider data-use terms apply, including Gemini free-tier terms.
- This is a local single-user application. Public hosting needs authentication, per-user ownership, rate limits, background jobs, and deployment-specific storage.
- The application code and original practice sample are MIT licensed. External articles, recordings, transcripts, exam trademarks, and provider SDKs retain their respective rights. Seed data contains original content, not a redistributed RFI transcript.

## Verification

```sh
npm run typecheck
npm test
npm run build
npm start
# In a second terminal, with Chrome installed:
npm run test:e2e
```

Unit tests cover scheduling, JSON/schema validation, transcript fidelity, citation grounding, URL restrictions, parser fixtures, local CLI output parsing, and MCP startup/tool discovery. Browser tests exercise import → manual analysis → quiz → flashcard review, writing draft/feedback, mobile layouts, and cross-origin protection. They create and clean up their own records; run against a development database.

The Prisma 6 series preserves the schema layout specified in `IMPLEMENTATION_PLAN.md`. Additions track analysis/timing provenance, intentionally saved vocabulary, quiz attempts, and reviews. `deepmerge-ts` is overridden to its patched 8.0.2 release; database generation and build are verified with it.

## Project updates

Version history and user-facing update notes are kept in [`CHANGELOG.md`](CHANGELOG.md). Add an entry there whenever a change is prepared for backup or release.

Official references: [TCF Canada](https://www.france-education-international.fr/test/tcf-canada), [TEF Canada](https://www.lefrancaisdesaffaires.fr/en/candidate/test-evaluation-francais/tef-canada/examination/), [Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing), [Gemini CLI authentication](https://geminicli.com/docs/get-started/authentication/), [Codex authentication](https://learn.chatgpt.com/docs/auth), [OpenAI API pricing](https://developers.openai.com/api/docs/pricing).

