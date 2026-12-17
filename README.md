<div align="center">

# FrenchPace

### Du français réel. Des progrès durables.

A personal French-learning workspace for **A1–C2**. Listen, read, write, speak — and turn what you discover into a daily learning habit.

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-support-FFDD00?logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/urbanvcode)

FrenchPace is free, and its code is open to read. If it helps you, you can [buy me a coffee](https://buymeacoffee.com/urbanvcode) ☕

**Free for noncommercial use.** Selling it or using it in a business needs a licence: see [Commercial use](#commercial-use).

[Feature tour](docs/media/frenchpace-feature-tour.mp4) · [Install](INSTALL.md) · [Get started](#get-started) · [Learning workspace](#your-learning-workspace) · [Audio](#listening-that-feels-like-a-scene) · [Release notes](CHANGELOG.md)

</div>

![The FrenchPace home screen: « Bonjour. », the word of the day with its example, today's five activities, the news and the words to review, on frosted glass over a colour wash](docs/media/screenshots/dashboard.png)

FrenchPace brings authentic material, guided practice, a personal dictionary and a study planner into one local app. Build a routine around your level and interests, practise independently for **TCF Canada or TEF Canada**, and return to your saved work whenever you want.

**The 2.0 redesign:** every screen now sits on frosted glass over a moving colour wash, with each space in its own colour and the compact round menu in the corner. New since 1.7: the AI tutor, TCF and TEF exam players with their reports, Daily French scenes, a daily welcome, a study streak with jokers and « Français libre ». [Release notes](CHANGELOG.md).

## Watch the tour

[![Watch the FrenchPace 2.0 film: the FrenchPace wordmark, « Le français, à votre rythme. » and 2.0 on a colour wash](docs/media/tour-poster.png)](docs/media/frenchpace-feature-tour.mp4)

A 2 min 39 s film of the 2.0 app. It opens on the wordmark, then visits each space in turn, each announced by a short chapter card: the home screen, Planifier, Vocabulaire (hover, the word menu, selecting several words, the word card, the series creator and the dictionary growing), Grammaire, Activités et leçons (creating an activity, listening with its characters, writing with its AI help, reading), Tuteur IA, Actualités faciles and Daily French, and Examens. It ends with the name rolling through other languages: « Aujourd’hui, le français. Demain, toutes les langues. » Screens are cards and close-ups built for the film in the app's own design rather than raw window recordings. The music is an original electro-swing track with gypsy-jazz guitar, made with ElevenLabs, with light sound effects and a few spoken French lines. [Open the MP4](docs/media/frenchpace-feature-tour.mp4) · [Scenes and production notes](docs/media/README.md).

## Get started

**On Windows:** download **`FrenchPace-Setup-<version>.exe`** from the [latest release](https://github.com/urbanvcode/french-pace/releases/latest), open it and follow the steps. No administrator rights needed; your data is kept separately and survives updates.

> **Windows may warn you, and that's expected.** The installer is free and **not code-signed yet**, so SmartScreen can show "Windows protected your PC". Click **More info → Run anyway**. Download only from this repository's Releases page, and if you like, compare the file with `SHA256SUMS.txt` (how: [INSTALL.md](INSTALL.md#before-you-install-why-windows-may-warn-you)). Official builds say **« Version … · officielle »** at the foot of every page.

**Other ways** ([INSTALL.md](INSTALL.md) has all of them, with updating and uninstalling):

- **Portable zip:** unzip and double-click `Start FrenchPace.cmd`; everything stays in the folder.
- **Install file:** put `FrenchPace-Install.cmd` (on the release) in the folder you want and double-click it. FrenchPace and your data go in a `FrenchPace` folder right beside it; double-click it again to update.
- **One line in PowerShell:** `irm https://raw.githubusercontent.com/urbanvcode/french-pace/main/install.ps1 | iex`
- **winget:** `winget install urbanvcode.FrenchPace` (once published there).
- **macOS and Linux, from source:** `curl -fsSL https://raw.githubusercontent.com/urbanvcode/french-pace/main/install.sh | bash`
- **Let an AI agent do it:** paste one line into Codex or Claude Code; see [INSTALL-WITH-AN-AGENT.md](INSTALL-WITH-AN-AGENT.md).

**Then connect your own AI.** FrenchPace comes with no AI account, key or credits. The simplest is your ChatGPT account through the Codex CLI (`npm install -g @openai/codex`, then `codex login`), chosen in **Réglages → IA et connexions**; it uses the Luna model. On first start, a short welcome (French or English) helps with this and offers a guided tour; **Aide** in the menu explains the rest.

**Updating:** the app can check GitHub once a day for a new version (you can turn this off in Aide). To update, run the newer installer or the same install command again; your data is kept and the database is backed up first.

### For developers

You need **Node.js 22.12 or later**, npm and a modern browser. Development and CI use Node 24.

```sh
git clone https://github.com/urbanvcode/french-pace.git
cd french-pace
npm install
npm run db:upgrade
npm run db:seed
npm run dev
```

Open [127.0.0.1:3000](http://127.0.0.1:3000). On Windows, you can instead double-click **`Start FrenchPace.cmd`**: it prepares missing packages and SQLite, starts the app and opens the browser. Stop it with Ctrl+C or close its terminal. Configure API connections in settings or by copying `.env.example` to `.env.local`. Provider and model changes may need a server restart; the ElevenLabs connection is read when used.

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

![A listening activity playing: Inès and Malik in the player, the waveform and the first question, putting four moving-day steps back in order](docs/media/screenshots/listening-activity.png)

Create a conversation or a single-speaker document, including news briefings, factual explanations and argued viewpoints. Combine listening goals: **key details, chronology, comparing options, intentions, announcements and instructions, or short dictation**. Responses use interactive formats suited to the goals, including choices, ordering and classification.

Distinct characters and voice assignments make conversations easier to follow. The player includes a waveform, seeking, speed controls, timed transcript bubbles, focused replay and listening notes. Optional recorded ambience sets the location; background volume and telephone-style voice effects have separate controls. Character animation respects reduced-motion preferences.

Prepared recordings belong to the session. Refreshing or returning to an activity reuses its saved audio and restores playback position paused. **Audio Studio** keeps alternative interpretations so you can compare and select takes without losing earlier recordings. Changing settings retains separate versions, and progress distinguishes content checks, audio rendering, assembly and loading.

Factual solo activities retain retrieved source links and dates. Generation checks evidence, answer support, mission coverage, level and editorial quality, with bounded repair attempts. These checks improve study material; they do not guarantee that generated content is error-free.

<details>
<summary><strong>See the listening activity generator</strong></summary>

![« Une activité pour aujourd'hui » with Écoute chosen: a conversation as the document and two listening goals ticked, Repérer les informations and Reconstruire la chronologie](docs/media/screenshots/activity-generator.png)


</details>

### A plan connected to practice

Your programme links missions to their learning material and activity history. Activities carry their own objectives and level; saved answers, hints and corrections make the next visit useful. You can also create a focused activity without building a full programme.

The day's first visit opens with a short welcome: your streak, today's time and yesterday's words. A day counts toward the streak when « Objectif du jour » is met or 20 minutes of French are done, including « Français libre », French you choose outside the programme (listen, watch, read or speak).

<details>
<summary><strong>See the planner, the streak and the activity collection</strong></summary>

![Planifier: the B1 → B2 path with today on it, validated practice, the path left and the last planned session; one toolbar with Aujourd'hui, Semaine, Mois, Liste, À rattraper, a shortcut to Activités and the streak; then today's thread and the week at a glance](docs/media/screenshots/planner.png)

![The daily welcome over the home screen: the flame mascot, the streak's first day, the week's dots, today's planned time and yesterday's reviewed words](docs/media/screenshots/daily-welcome.png)

![« Français libre » in the Planifier: 20 minutes to keep the streak, with Écouter, Regarder, Lire and Parler and suggested French episodes to open](docs/media/screenshots/streak.png)

![Activités & révision: today's activities as cards in each skill's colour, with day, status and skill filters and « Créer une activité »](docs/media/screenshots/activities.png)

</details>

### Words you can use, not just collect

Look up a word directly or open it from a sentence. Context helps distinguish conjugations, inflections and ambiguous noun/verb forms. Word cards open over the current page, keeping your activity, answers and scroll position available underneath.

A card brings together definitions, examples, relationships, grammar or conjugation, pronunciation and practice. Saved vocabulary supports thematic series, word families, sentence work and spaced repetition. Dictionary pagination and collection filters help you navigate larger collections.

Review uses an **SM-2 schedule**: “Again” offers a ten-minute retry; successful repetitions progress through one day, six days and ease-scaled intervals. Export saved flashcards as UTF-8 **Anki CSV** with French, English, Context, Notes and Tags fields. APKG export is not included.

<details>
<summary><strong>See the mini-card dictionary, word hover, highlights and word actions</strong></summary>

![Vocabulaire: your saved words as mini-cards with level, word class, frequency, meaning, a sentence in context and review status](docs/media/screenshots/dictionary.png)

![Hovering conseil, a word already in the dictionary, in a reading text shows its meaning and grammar labels](docs/media/screenshots/word-hover.png)

![The word menu for conseil: pronunciation, meaning in English and French, labels, « Dans votre dictionnaire », and the actions Exemples, Ouvrir la fiche, Consulter la fiche and Demander au tuteur](docs/media/screenshots/word-options.png)

![A phrase selected across several words, « ressources déposées par leurs professeurs », with the selection bar: Écouter, Expliquer and Traduire](docs/media/screenshots/word-highlight.png)

![The word card for un conseil: status, difficulty, word family and themes, with the Sens, Exemples, Relations, Grammaire and Pratiquer tabs, a definition, an example in context and the trap to avoid](docs/media/screenshots/word-card.png)

</details>

### Read, understand, write and speak

**Grammar and quizzes.** Follow explanations and worked examples, then practise with interactive questions and corrections. Quoted learning terms use inline emphasis and keep their dictionary interactions.

**Reading and news.** Explore French in context, reveal translations where available and build practice from real material. Import RFI articles, YouTube French captions or audio, pasted text, or MP3/WAV/M4A files up to 25 MB.

**Writing.** Use free writing or TCF/TEF tasks, keep drafts and request structured feedback on task fulfilment, grammar, vocabulary and coherence. Writing assistance offers ideas (Idées), plans (Plan), formulas (Formules) and examples (Exemple); optional local suggestions for words, expressions and grammar can be controlled globally or per editor. Suggestions are accepted explicitly.

**Speaking.** Choose guided scenarios, exam tasks or open conversation, with transcripts and useful expressions for later study. Audio input, recognition and pronunciation tools depend on your configured speech setup.

**Tuteur IA.** Ask the tutor anything from one box. It starts from what you are working on, such as today's plan, your recent quiz mistakes or your newest words, and « Demander au tuteur » sends it a word, a selected passage or a wrong answer from anywhere in the app.

**Daily French.** Pick an everyday situation and your level, then play the scene: the other person answers, you choose your line, and a challenge and a hint keep you moving.

<details>
<summary><strong>See the tutor and a Daily French scene</strong></summary>

![Tuteur IA: « Bonjour ! On travaille sur quoi ? », the box with today's plan, three quiz mistakes and twelve saved words as context, and four suggested requests](docs/media/screenshots/tutor.png)

![A Daily French scene, « Chercher un appartement sans mauvaise surprise »: the exchange with Malik, the agent, your replies, and beside it his portrait, « Votre défi » and « Un coup de pouce »](docs/media/screenshots/daily-french-conversation.png)

</details>

<details>
<summary><strong>See grammar, quiz, news, writing and speaking screens</strong></summary>

![A grammar lesson on the present subjunctive: Apprendre and Exercices, eight steps from Situation to À vous, and the introduction with what you will learn](docs/media/screenshots/grammar-lesson.png)

![A reading activity with two short texts side by side and the first comprehension question below](docs/media/screenshots/reading-activity.png)

![« Vos réponses » after a reading activity: the wrong answer, the right answer and the explanation drawn from both texts](docs/media/screenshots/quiz-correction.png)

![The results of a finished reading activity: 5 out of 6, the question to review, « Revoir les questions », « Mes tendances », « Analyser mes réponses » and the next step](docs/media/screenshots/reading-assessment.png)

![A vocabulary activity: a short story with the day's words, then a question matching each expression to its explanation](docs/media/screenshots/vocabulary-activity.png)

![Actualités faciles: the day's edition with « Le résumé du jour », search, topic filters and the lead story](docs/media/screenshots/easy-news.png)

![The writing editor with the help panel open on Formules: one formula with blanks to fill, when to use it, and structures to remember](docs/media/screenshots/writing-formulas.png)

![The writing editor with a saved Plan beside it: four steps, the first being Ouverture with its aim and a phrase to adapt](docs/media/screenshots/writing-assistance.png)

![« Mon évaluation » for a saved letter: estimated level B1, 88 out of 100, five criteria scored out of 20, the task requirements checked and the next priority](docs/media/screenshots/writing-assessment.png)

![The corrections of a writing mission: each mistake struck out beside its correction and a short explanation, and the mission's objectives reached](docs/media/screenshots/writing-corrections.png)

![« Conversation libre » in Expression orale: a one-to-one conversation with a partner, playback and transcript tools, and « Un peu d'inspiration » with ready replies](docs/media/screenshots/one-to-one-voice.png)

</details>

### Independent exam preparation

TCF Canada and TEF Canada practice is organised by track, skill and level, with saved attempts, answer review and session timers where supported. Listening and writing offer short or full sessions; TCF writing covers three tasks and TEF writing covers sections A and B. Speaking includes TCF tasks and TEF sections. Available reading formats include focused passages and exam practice.

<details>
<summary><strong>See the exam player and an exam report</strong></summary>

![The TCF Canada listening exam player: question 1 of 39, the timer, « Correction après l'audio », and a picture question asking which image matches the sentence heard](docs/media/screenshots/exam-player.png)

![The report of a full TCF Canada reading exam: 23 out of 39, estimated CEFR B1 and NCLC below 4, the score by part, past attempts and the next attempt's options](docs/media/screenshots/exam-results.png)

</details>

FrenchPace is **not affiliated with either exam administrator**. Scores and CEFR/NCLC estimates are formative practice feedback, not certified results or immigration eligibility assessments.

## Connect the AI you use

| Connection | Setup | Where the model runs |
| :--- | :--- | :--- |
| **Gemini CLI account** | Install the official CLI, sign in, then select it in settings. | Through the CLI's authenticated account. |
| **Codex CLI account** (recommended) | Install the official CLI, run `codex login`, then select it in settings. Uses the Luna model by default. | Through your ChatGPT account. |
| **Desktop MCP client** | Connect the local FrenchPace stdio server to a compatible AI client. | The connected client supplies inference. |
| **API provider** | Configure Gemini, Anthropic, OpenAI or OpenRouter credentials and a model. | The selected provider's API. |

Accounts, API billing, quotas and model access are separate and depend on the provider. FrenchPace does not automatically fall back to a paid provider. The generation queue exposes waiting, running, completed and failed jobs; feature-specific generation policies and validation apply to automated work.

The local CLI adapters send prompts through standard input without a shell, use temporary working directories, restrict tool execution and omit API keys from the child environment. Official CLIs manage their own login credentials. Set `GEMINI_CLI_PATH` or `CODEX_CLI_PATH` if automatic discovery fails, using an absolute official JavaScript entrypoint or native executable rather than a shell wrapper.

### Connect a desktop MCP client

On Windows, run **`Connect Codex MCP.cmd`** once and restart the client. For another compatible local stdio client, adapt [`mcp.example.json`](mcp.example.json) with absolute paths for your checkout. The server runs with:

```sh
npm run mcp
```

The MCP host reads prompts, generates responses using its own model and saves validated results into the same local SQLite database as the app. Tools cover lesson analysis, writing generation/evaluation and grammar generation. Try: **“Use FrenchPace to analyse my latest lesson and save the result.”** Refresh the study page after saving.

This is a local stdio connection. Web clients that require a remote MCP transport need a different integration; connecting MCP does not turn a subscription into a general inference API.

## Audio engines and Audio Lab

Listening uses standard French Edge voices by default. Optional local engines include **Qwen, Chatterbox, Piper and Kokoro**, subject to installed models and runtime availability. Browser speech is another available option. Python environments and GPU/model setup are separate from the basic Node installation; opening a page does not install models.

**Audio Lab** at `/settings/audio-lab` compares fixed French scripts across available engines, including experimental Bark Small and an optional ElevenLabs connection. Inspect speaker identity and performance directions, audition existing voice previews, save recordings and record your own pronunciation, consistency, naturalness and fidelity reviews. Labels can be hidden for listening comparisons.

ElevenLabs generation is an explicit paid action: the app checks the selected voices, account balance and estimate ceiling before submission, disables automatic paid retries and retains completed takes. Existing voice previews and estimates do not synthesize new speech. Provider charges may differ from estimates.

See the [Audio Lab guide](docs/audio-lab.md), [Qwen setup script](scripts/install_qwen_tts.ps1) and [ambience asset guide](public/audio/ambience/README.md). The release includes compressed ambience loops; source WAV masters remain local.

### Imported audio and video

YouTube import needs **yt-dlp and FFmpeg**, installed separately and available on `PATH` or through `.env.local` paths. Only single videos under 30 minutes are accepted. French captions are preferred; restricted videos or failed downloads can be replaced with pasted text or an upload. YouTube availability is not guaranteed.

For audio without a transcript, paste the text or explicitly request Gemini transcription with configured Gemini API credentials. Optional local recognition uses the configured Python runtime. Untimed transcripts stay untimed; AI-estimated timings are labelled accordingly. Uploaded audio is stored outside `public` and served with byte-range support.

## Local data and API keys

FrenchPace is a **local, single-user application**. Keep it bound to the loopback address. Public multi-user hosting requires authentication, data ownership, request limits, background-job infrastructure and suitable storage.

| Data | Location | Included in Git? |
| :--- | :--- | :--- |
| API keys and local configuration | `.env.local` | **No** — ignored. `.env.example` contains blank credential fields. |
| Lessons, vocabulary, plans and attempts | `prisma/dev.db` | **No** — SQLite files are ignored. |
| Imported/generated audio, voice references and lab recordings | `data/` | **No** — ignored. |
| Browser drafts and preferences | Browser localStorage | No. |
| Curated screenshots, feature tour and packaged ambience | `docs/media/`, `public/audio/ambience/*.mp3` | Yes — intentional release assets. |

Keys entered in settings are saved on the local server, not returned as key values to the browser. Requests use the selected provider; study content sent for generation or transcription is subject to that provider's terms. “Runs locally” describes the app and storage, not every optional AI or speech service.

Back up the SQLite database and `data/` together while the app is stopped. Use the app's local data controls where appropriate. See [PRIVACY.md](PRIVACY.md) for exactly what leaves your computer, and [SECURITY.md](SECURITY.md) for vulnerability reporting.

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

Read [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md) before contributing: this checkout's Next.js documentation is authoritative for its installed version. Keep package versions synchronized and record user-visible changes in the changelog. CI installs dependencies, prepares a seeded database, audits packages, checks types, builds and runs unit/API tests.

## Updates and licence

[CHANGELOG.md](CHANGELOG.md) groups published updates by feature, with a linked detailed development history. GitHub releases carry the matching notes and version tags.

FrenchPace is **free and source-available**, under the [PolyForm Noncommercial License 1.0.0](LICENSE), © 2026 urbanvcode. You may use, study, change and share it for any noncommercial purpose: personal study, schools, libraries and charities. **Commercial use is not allowed**, including selling it, offering it as a paid service or using it inside a business. Because of that limit it is not "open source" in the official sense.

**Bring your own accounts.** FrenchPace includes no AI accounts, API keys or credits. You connect your own: the recommended one is your ChatGPT account through the Codex command-line tool. ElevenLabs works only with your own personal API key, and each provider's terms and prices apply to you.

**We don't own the parts made by others.** Voice and speech models, AI services, the Microsoft Edge voices, the French word data, fonts, packages, news articles and exam trademarks keep their own licences and terms. [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) lists each one. Downloaded models and imported personal content are never redistributed in this repository.

## Commercial use

FrenchPace is free for anyone to use, change and share **for free**. Making money from it is not included in that licence. You need written permission from urbanvcode to:

- **sell** FrenchPace, a changed copy of it, or access to it;
- run it as a **paid or ad-supported service**;
- include it, or parts of its code, in a **commercial product**;
- use it **inside a business** for commercial gain.

Free copies, forks and changes for noncommercial use need no permission, as long as they keep the [licence](LICENSE), the copyright notice and the [name and logo rules](#name-and-logo).

**To ask for a commercial licence,** open an issue titled "Permission request" with a short description of what you'd like to do and how to reach you privately. Leave out anything you don't want public; the maintainer will reply and continue in private.

## Name and logo

The licence covers the code, not the name. **"FrenchPace" and the F logo** identify the official project by urbanvcode.

- You may say that your copy is **"based on FrenchPace"** or **"a fork of FrenchPace"**, with a link here.
- A changed copy must **not** call itself FrenchPace, use the F logo as its own icon, or suggest that it is official or made or endorsed by urbanvcode. Give it another name and icon.
- Only builds made by this repository's release workflow show **« officielle »** in the footer. Please don't change that mark to look official.
- Unchanged copies shared for noncommercial use, with the licence and notices, may keep the name.

Questions about the name, the logo or commercial permission: open an issue titled "Permission request" (without private details) and the maintainer will reply.

## Help and contributing

- **Help:** [SUPPORT.md](SUPPORT.md). In the app, **Aide** answers the common questions and **Profil → Report a problem** prepares a GitHub issue for you.
- **Ideas and requests:** **Profil → Suggest an idea** in the app, or [open an idea](https://github.com/urbanvcode/french-pace/issues/new?template=idea.yml) on GitHub. One idea per issue; a 👍 on an existing one counts too.
- **Contributing:** [CONTRIBUTING.md](CONTRIBUTING.md) and the [code of conduct](CODE_OF_CONDUCT.md).
- **Support the project:** FrenchPace is free and made in my spare time. If it helps you, you can [buy me a coffee](https://buymeacoffee.com/urbanvcode) ☕ (also in the app: Aide, Profil and the page footer).
- **Security:** [SECURITY.md](SECURITY.md). **Privacy:** [PRIVACY.md](PRIVACY.md). **Terms of Service:** [TERMS.md](TERMS.md).
