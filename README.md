<div align="center">

# FrenchPrep

### Du français réel. Des progrès durables.

A personal French-learning workspace for **A1–C2**. Listen, read, write, speak — and turn what you discover into a daily learning habit.

[Feature tour](docs/media/frenchprep-feature-tour.mp4) · [Get started](#get-started) · [Learning workspace](#your-learning-workspace) · [Audio](#listening-that-feels-like-a-scene) · [Release notes](CHANGELOG.md)

</div>

![The redesigned FrenchPrep home screen: daily discoveries, word of the day, news and study progress](docs/media/screenshots/dashboard.png)

FrenchPrep brings authentic material, guided practice, a personal dictionary and a study planner into one local app. Build a routine around your level and interests, practise independently for **TCF Canada or TEF Canada**, and return to your saved work whenever you want.

**New in 1.7:** a complete listening activity workspace, animated conversations, retained audio interpretations, Audio Lab, contextual word cards and a home screen built around discovery. AI connections now work automatically, with saved manual selections migrated to an available connection. [Latest update](CHANGELOG.md#172--2026-10-24).

## Watch the tour

[![Watch the new FrenchPrep feature tour](docs/media/tour-poster.png)](docs/media/frenchprep-feature-tour.mp4)

A 70-second cinematic tour combines real app interactions, moving close-ups, perspective transitions and selected Kling 4.0 footage with the original ElevenLabs soundtrack. Explore the home screen, planning, listening, activity creation, dictionary, word tools, grammar, reading, assessments, news and writing. The film keeps presentation titles, counters and version numbers off screen. [Open the MP4](docs/media/frenchprep-feature-tour.mp4) · [Scenes and production guide](docs/media/README.md). Screens show saved example study content; they are not bundled learner data.

## Get started

You need **Node.js 22.12 or later**, npm and a modern browser. Development and CI use Node 24.

```sh
git clone https://github.com/ddsaamir/french-prep-backup.git
cd french-prep-backup
npm install
npx prisma db push
npm run db:seed
npm run dev
```

Open [127.0.0.1:3000](http://127.0.0.1:3000). On Windows, you can instead double-click **`Start FrenchPrep.cmd`**: it prepares missing packages and SQLite, starts the app and opens the browser. Stop it with Ctrl+C or close its terminal.

For a production build on your own device:

```sh
npm run build
npm start
```

Choose an automatic account or API connection in **IA et réglages**. Local CLI accounts and desktop MCP connections do not require a FrenchPrep API key. Configure API connections in settings or by copying `.env.example` to `.env.local`. Provider and model changes may need a server restart; the ElevenLabs connection is read when used.

## Your learning workspace

**Experimental universal search:** use **Ctrl/⌘ + K** to find saved words, grammar, activities, lessons, series, lists, conversations and news. Word cards open over your current page. Coloured category icons have tooltips; activity and lesson filters use the app’s competency colours. Suggestions let you configure something new before generation starts. Try `grammaire: passé composé`, `mot: prévues`, `créer une activité sur les pronoms` or `> réglages`. In **Paramètres → Expérimental**, enable or disable search, change its shortcut and optionally show its header button (hidden by default). These preferences are saved in this browser.

| Space | What you can do |
| :--- | :--- |
| **Tableau de bord** | Discover the word of the day and news, see recent study totals, open today's programme and return to recent sessions. |
| **Activités & révision** | Start an activity on demand or from your plan; filter saved missions, resume attempts, repeat an exercise and review corrections. |
| **Planifier** | Build a programme around your current and target levels, available time and goals; follow daily missions and move activities when plans change. |
| **Actualités faciles** | Browse dated editions and source links, open a story, simplify it for your level and study its vocabulary, grammar and questions. |
| **Vocabulaire** | Search the dictionary and your collection, discover daily words, generate thematic series and explore related word families. |
| **Grammaire** | Study a structured lesson with explanations, examples, common mistakes and exercises, then revisit the saved lesson. |
| **Analyse de texte** | Work through French material and free writing with vocabulary, grammar explanations and writing assistance. |
| **Compétences** | Open dedicated listening, reading, writing and speaking workspaces with learning and exam-oriented practice. |
| **Examens et résultats** | Choose TCF or TEF Canada practice, return to saved attempts and inspect answer reviews and formative level estimates. |
| **Daily French & Tuteur IA** | Practise everyday exchanges and ask for explanations while working with French. |

### Listening that feels like a scene

![A listening activity with character portraits, playback controls and comprehension questions](docs/media/screenshots/listening-activity.png)

Create a conversation or a single-speaker document, including news briefings, factual explanations and argued viewpoints. Combine listening goals: **key details, chronology, comparing options, intentions, announcements and instructions, or short dictation**. Responses use interactive formats suited to the goals, including choices, ordering and classification.

Distinct characters and voice assignments make conversations easier to follow. The player includes a waveform, seeking, speed controls, timed transcript bubbles, focused replay and listening notes. Optional recorded ambience sets the location; background volume and telephone-style voice effects have separate controls. Character animation respects reduced-motion preferences.

Prepared recordings belong to the session. Refreshing or returning to an activity reuses its saved audio and restores playback position paused. **Audio Studio** keeps alternative interpretations so you can compare and select takes without losing earlier recordings. Changing settings retains separate versions, and progress distinguishes content checks, audio rendering, assembly and loading.

Factual solo activities retain retrieved source links and dates. Generation checks evidence, answer support, mission coverage, level and editorial quality, with bounded repair attempts. These checks improve study material; they do not guarantee that generated content is error-free.

<details>
<summary><strong>See the listening activity generator</strong></summary>

![Listening activity creation with combined objectives and document formats](docs/media/screenshots/activity-generator.png)


</details>

### A plan connected to practice

Your programme links missions to their learning material and activity history. Activities carry their own objectives and level; saved answers, hints and corrections make the next visit useful. You can also create a focused activity without building a full programme.

<details>
<summary><strong>See the planner and activity collection</strong></summary>

![Study planner with daily missions and programme navigation](docs/media/screenshots/planner.png)

![Activity collection with skill, status and date filters](docs/media/screenshots/activities.png)

</details>

### Words you can use, not just collect

Look up a word directly or open it from a sentence. Context helps distinguish conjugations, inflections and ambiguous noun/verb forms. Word cards open over the current page, keeping your activity, answers and scroll position available underneath.

A card brings together definitions, examples, relationships, grammar or conjugation, pronunciation and practice. Saved vocabulary supports thematic series, word families, sentence work and spaced repetition. Dictionary pagination and collection filters help you navigate larger collections.

Review uses an **SM-2 schedule**: “Again” offers a ten-minute retry; successful repetitions progress through one day, six days and ease-scaled intervals. Export saved flashcards as UTF-8 **Anki CSV** with French, English, Context, Notes and Tags fields. APKG export is not included.

<details>
<summary><strong>See the mini-card dictionary, word hover, highlights and word actions</strong></summary>

![The dictionary collection with saved vocabulary mini-cards](docs/media/screenshots/dictionary.png)

![Hovering permettre, an existing saved dictionary entry, reveals its meaning in context](docs/media/screenshots/word-hover.png)

![Contextual word actions for the saved dictionary entry permettre](docs/media/screenshots/word-options.png)

![Highlighted learning terms and a selected phrase with contextual actions](docs/media/screenshots/word-highlight.png)

![An open word card with meaning, examples, relations, conjugation and practice tabs](docs/media/screenshots/word-card.png)

</details>

### Read, understand, write and speak

**Grammar and quizzes.** Follow explanations and worked examples, then practise with interactive questions and corrections. Quoted learning terms use inline emphasis and keep their dictionary interactions.

**Reading and news.** Explore French in context, reveal translations where available and build practice from real material. Import RFI articles, YouTube French captions or audio, pasted text, or MP3/WAV/M4A files up to 25 MB.

**Writing.** Use free writing or TCF/TEF tasks, keep drafts and request structured feedback on task fulfilment, grammar, vocabulary and coherence. Writing assistance offers ideas (Idées), plans (Plan), formulas (Formules) and examples (Exemple); optional local suggestions for words, expressions and grammar can be controlled globally or per editor. Suggestions are accepted explicitly.

**Speaking.** Choose guided scenarios, exam tasks or open conversation, with transcripts and useful expressions for later study. Audio input, recognition and pronunciation tools depend on your configured speech setup.

<details>
<summary><strong>See grammar, quiz, news, writing and speaking screens</strong></summary>

![A current structured grammar lesson](docs/media/screenshots/grammar-lesson.png)

![A reading activity with a passage and interactive comprehension questions](docs/media/screenshots/reading-activity.png)

![A corrected reading-comprehension answer with the correct choice and explanation](docs/media/screenshots/quiz-correction.png)

![The assessment of a completed reading-comprehension activity](docs/media/screenshots/reading-assessment.png)

![A vocabulary activity uses comprehension questions rather than a writing editor](docs/media/screenshots/vocabulary-activity.png)

![Easy News with dated editions and study stories](docs/media/screenshots/easy-news.png)

![The writing editor with the AI assistance panel and Formules tab open on the right](docs/media/screenshots/writing-formulas.png)

![Writing assistance with a saved plan beside the editor](docs/media/screenshots/writing-assistance.png)

![A saved writing assessment with scores and learning priorities](docs/media/screenshots/writing-assessment.png)

![Detailed writing corrections and feedback](docs/media/screenshots/writing-corrections.png)

![The one-to-one speaking workspace](docs/media/screenshots/one-to-one-voice.png)

</details>

### Independent exam preparation

TCF Canada and TEF Canada practice is organised by track, skill and level, with saved attempts, answer review and session timers where supported. Listening and writing offer short or full sessions; TCF writing covers three tasks and TEF writing covers sections A and B. Speaking includes TCF tasks and TEF sections. Available reading formats include focused passages and exam practice.

FrenchPrep is **not affiliated with either exam administrator**. Scores and CEFR/NCLC estimates are formative practice feedback, not certified results or immigration eligibility assessments.

## Connect the AI you use

| Connection | Setup | Where the model runs |
| :--- | :--- | :--- |
| **Gemini CLI account** | Install the official CLI, sign in, then select it in settings. | Through the CLI's authenticated account. |
| **Codex CLI account** | Install the official CLI, run `codex login`, then select it in settings. | Through the CLI's authenticated account. |
| **Desktop MCP client** | Connect the local FrenchPrep stdio server to a compatible AI client. | The connected client supplies inference. |
| **API provider** | Configure Gemini, Anthropic, OpenAI or OpenRouter credentials and a model. | The selected provider's API. |

Accounts, API billing, quotas and model access are separate and depend on the provider. FrenchPrep does not automatically fall back to a paid provider. The generation queue exposes waiting, running, completed and failed jobs; feature-specific generation policies and validation apply to automated work.

The local CLI adapters send prompts through standard input without a shell, use temporary working directories, restrict tool execution and omit API keys from the child environment. Official CLIs manage their own login credentials. Set `GEMINI_CLI_PATH` or `CODEX_CLI_PATH` if automatic discovery fails, using an absolute official JavaScript entrypoint or native executable rather than a shell wrapper.

### Connect a desktop MCP client

On Windows, run **`Connect Codex MCP.cmd`** once and restart the client. For another compatible local stdio client, adapt [`mcp.example.json`](mcp.example.json) with absolute paths for your checkout. The server runs with:

```sh
npm run mcp
```

The MCP host reads prompts, generates responses using its own model and saves validated results into the same local SQLite database as the app. Tools cover lesson analysis, writing generation/evaluation and grammar generation. Try: **“Use FrenchPrep to analyse my latest lesson and save the result.”** Refresh the study page after saving.

This is a local stdio connection. Web clients that require a remote MCP transport need a different integration; connecting MCP does not turn a subscription into a general inference API.

## Audio engines and Audio Lab

Listening uses standard French Edge voices by default. Optional local engines include **Qwen, Chatterbox, Piper and Kokoro**, subject to installed models and runtime availability. Browser speech is another available option. Python environments and GPU/model setup are separate from the basic Node installation; opening a page does not install models.

**Audio Lab** at `/settings/audio-lab` compares fixed French scripts across available engines, including experimental Bark Small and an optional ElevenLabs connection. Inspect speaker identity and performance directions, audition existing voice previews, save recordings and record your own pronunciation, consistency, naturalness and fidelity reviews. Labels can be hidden for listening comparisons.

ElevenLabs generation is an explicit paid action: the app checks the selected voices, account balance and estimate ceiling before submission, disables automatic paid retries and retains completed takes. Existing voice previews and estimates do not synthesize new speech. Provider charges may differ from estimates.

See the [Audio Lab guide](docs/audio-lab.md), [dialogue design notes](docs/elevenlabs-dialogue-design.md), [Qwen setup script](scripts/install_qwen_tts.ps1) and [ambience asset guide](public/audio/ambience/README.md). The release includes compressed ambience loops; source WAV masters remain local.

### Imported audio and video

YouTube import needs **yt-dlp and FFmpeg**, installed separately and available on `PATH` or through `.env.local` paths. Only single videos under 30 minutes are accepted. French captions are preferred; restricted videos or failed downloads can be replaced with pasted text or an upload. YouTube availability is not guaranteed.

For audio without a transcript, paste the text or explicitly request Gemini transcription with configured Gemini API credentials. Optional local recognition uses the configured Python runtime. Untimed transcripts stay untimed; AI-estimated timings are labelled accordingly. Uploaded audio is stored outside `public` and served with byte-range support.

## Local data and API keys

FrenchPrep is a **local, single-user application**. Keep it bound to the loopback address. Public multi-user hosting requires authentication, data ownership, request limits, background-job infrastructure and suitable storage.

| Data | Location | Included in Git? |
| :--- | :--- | :--- |
| API keys and local configuration | `.env.local` | **No** — ignored. `.env.example` contains blank credential fields. |
| Lessons, vocabulary, plans and attempts | `prisma/dev.db` | **No** — SQLite files are ignored. |
| Imported/generated audio, voice references and lab recordings | `data/` | **No** — ignored. |
| Browser drafts and preferences | Browser localStorage | No. |
| Curated screenshots, feature tour and packaged ambience | `docs/media/`, `public/audio/ambience/*.mp3` | Yes — intentional release assets. |

Keys entered in settings are saved on the local server, not returned as key values to the browser. Requests use the selected provider; study content sent for generation or transcription is subject to that provider's terms. “Runs locally” describes the app and storage, not every optional AI or speech service.

Back up the SQLite database and `data/` together while the app is stopped. Use the app's local data controls where appropriate. See [SECURITY.md](SECURITY.md) for vulnerability reporting.

## Development

Built with **Next.js 16, React 19, TypeScript, Prisma 6 and SQLite**, with Node/Python speech workers, Playwright browser coverage and a local MCP server. Routes and UI live in `src/app` and `src/components`; learning, generation and server services live in `src/lib`.

```sh
npm run typecheck
npm test
npm run build
# With the app running, and Chrome installed:
npm run test:e2e
```

Tests cover scheduling, vocabulary/context resolution, schema and editorial validation, factual grounding, audio caching/versioning, queue behaviour, provider adapters and MCP, plus browser flows for the study workspaces. Some integration tests need the local app running; browser tests can create and remove their own fixture records, so use a development database. Offline tests do not establish live provider quality, authentication, quotas or subjective speech quality.

Read [AGENTS.md](AGENTS.md) before contributing: this checkout's Next.js documentation is authoritative for its installed version. Keep package versions synchronized and record user-visible changes in the changelog. CI installs dependencies, prepares a seeded database, audits packages, checks types, builds and runs unit/API tests.

## Updates and licence

[CHANGELOG.md](CHANGELOG.md) groups published updates by feature, with a linked detailed development history. GitHub releases carry the matching notes and version tags.

Application code and original practice samples are [MIT licensed](LICENSE). External articles, recordings, transcripts, exam trademarks, model assets and dependencies keep their respective rights and terms. Imported personal content and downloaded model files are not redistributed in this repository.
