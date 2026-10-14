# FrenchPrep

**A local French-learning workspace from A1 to C2, with independent TCF Canada and TEF Canada practice.** Build lessons from real French material, practise all four skills, and keep vocabulary and progress in one place. Designed for a single learner on their own device.

FrenchPrep is an independent study tool. It is not affiliated with the TCF or TEF administrators, and its practice results are not official scores or proof of immigration eligibility.

This repository can be shared publicly as source code, but the app is designed to run locally for one learner. Do not expose the running server to the internet without adding authentication, per-user data isolation, request limits, and deployment-specific storage. Keep `.env.local`, SQLite databases, downloaded media, and personal study content out of Git.

<p align="center"><a href="docs/media/frenchprep-feature-tour.mp4"><strong>▶ Watch the feature tour (MP4)</strong></a></p>

<p align="center">
  <img src="docs/media/screenshots/dashboard.png" alt="FrenchPrep dashboard with study plan and activity" width="49%">
  <img src="docs/media/screenshots/tcf-lesson.png" alt="A saved B2 TCF Canada reading series from the lesson library" width="49%">
</p>

## What you can do

- **Prepare for TCF and TEF Canada.** Work by skill and level, use short practice sets or full sessions where available, and revisit saved attempts with answer review and provisional CEFR/NCLC practice estimates.
- **Practise listening, reading, writing, and speaking.** Listen to French with playback controls; explore texts with in-context vocabulary; draft exam responses with detailed feedback; or use guided speaking tasks and open conversation practice.
- **Learn from material you care about.** Import RFI articles, YouTube French captions or audio, audio files, and pasted text to build a study lesson around it.
- **Understand and remember more.** Study structured grammar lessons, look up words while you read, save expressions, and review them with spaced-repetition flashcards.
- **Keep a steady routine.** Use the dashboard and study planner to pick up where you left off and track daily activities.
- **Choose how AI connects.** Use a manual copy-and-paste flow, a signed-in local Gemini or Codex CLI, a connected desktop MCP client, or an API provider. FrenchPrep does not require one specific AI subscription.

### See the learning screens

<p align="center">
  <img src="docs/media/screenshots/grammar-lesson.png" alt="A saved B1 grammar lesson scrolled to its conjugation guide" width="49%">
  <img src="docs/media/screenshots/dictionary-open-card.png" alt="An opened dictionary card with definition, grammar, and context" width="49%">
</p>
<p align="center">
  <img src="docs/media/screenshots/quiz-correction.png" alt="Quiz feedback shows the incorrect choice, correct answer, and explanation" width="49%">
  <img src="docs/media/screenshots/daily-french-conversation.png" alt="A Daily French dialogue with answer feedback and a coaching note" width="49%">
</p>
<p align="center">
  <img src="docs/media/screenshots/one-to-one-voice.png" alt="One-to-one French speaking conversation with audio and reply suggestions" width="49%">
  <img src="docs/media/screenshots/easy-news-story.png" alt="A France Info story in simplified French with vocabulary and grammar notes" width="49%">
</p>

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

### TCF and TEF Canada practice

Choose an exam track, skill, and level. The exam area brings practice libraries, skill workspaces, session timers where applicable, saved attempts, answer review, and provisional CEFR/NCLC practice estimates together. Listening and writing support short or full sessions; speaking includes the TCF tasks and TEF sections. Reading has focused text work and exam-format practice. These are study tools, not certified exam simulations or official score reports.

### Four skills, with a clear next step

- **Listening:** work with available French audio and transcripts, adjust playback speed, seek or loop timed segments, and answer listening questions. AI-generated timestamps are marked as estimates; sources without timing remain untimed.
- **Reading:** explore original or imported texts paragraph by paragraph, open vocabulary in context, and practise targeted questions or reading-exam formats.
- **Writing:** create TCF, TEF, or general prompts; TCF writing covers three tasks and TEF covers sections A and B. Drafts persist in the browser. Configured AI feedback reviews task fulfilment, grammar, vocabulary, coherence, corrections, and priorities. Feedback and level estimates are formative.
- **Speaking:** choose open conversation or guided scenarios, including TCF tasks and TEF sections. Sessions can keep a transcript and useful expressions for later review. Pronunciation tools and local speech recognition depend on the configured audio setup.

### Grammar, vocabulary, and review

- Grammar lessons connect explanations to examples, common errors, and interactive exercises.
- Look up French words and expressions while studying, save useful items, and review them with an SM-2 flashcard schedule. “Again” sets a ten-minute retry; successful repetitions use one day, six days, then ease-scaled intervals. The next due date is shown.
- Export saved flashcards as UTF-8 Anki CSV. For Anki, map French, English, Context, Notes, and Tags to your note type. HTML is disabled; APKG export is not included.

### Daily study and authentic material

Use the dashboard and planner to shape a repeatable study routine. Daily French and Easy News offer additional short reading and listening material. The AI tutor can help explain French in the study workspace. Import RFI articles, YouTube French captions/audio, MP3/WAV/M4A uploads up to 25 MB, or pasted French text to create a lesson from material you choose.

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

