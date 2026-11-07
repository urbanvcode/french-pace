# Compétences and quiz overhaul: staged plan

## 1. Why this exists
Lesson generation in the four Compétences fails too often and is slow. Link lessons can end with no questions. There are at least 8 separate quiz players and about as many results screens. Learners see technical details (GPU, provider names, credits, debug logs), and the old green look is still everywhere.

**End result**
- One fast, resumable generator covering Activities, LessonCreator and link lessons.
- Link lessons in one action, with questions first and failed parts retried on their own.
- Dependable ElevenLabs on every Compréhension orale path.
- One quiz UI and quiz generator used everywhere, with redesigned results and an "Analyser mes réponses" option that explains answers visually.
- A complete visual overhaul of these areas: Apple style, frosted glass, no green, colour only for competencies.

## 2. Is this a complete visual overhaul?
**Yes, for every screen below.** "Rebuild" means a new layout, new components and new styling, while keeping each learner feature and accessible label. It doesn't mean recolouring the old screen.

| Area | Screens | Treatment |
|---|---|---|
| Compréhension orale | Landing, setup, generation, player, questions, results, history | Rebuild |
| Compréhension écrite | Landing, setup, generation, text and questions, results, history | Rebuild |
| Expression écrite | Landing, setup, generation, `WritingEditor`, `WritingAssistance`, evaluation | Rebuild |
| Expression orale | Landing, setup, `SpeakingScriptMode`, `SpeakingLessonSession`, `FreeFlowConversation`, `VoiceRecorder`, `SpeakingActivityPlayer` | Rebuild |
| Lessons | `LessonCreator`, `StudyDesk`, `FullAnalysisView`, `SkillLibrary`; `AnalysisPanel` is removed | Rebuild |
| Quizzes everywhere | Every player, results and review screen | Rebuild on one system |
| Exams | Library, players, timers, sessions, scoring, generators, results, history | Rebuild |
| Audio | `ActivityAudioStudio`, `ActivityListeningPlayer` | Rebuild |
| Generation and errors | Progress, partial results, errors | Rebuild |
| Graphics | New SVG set per skill plus existing Lottie | New |
| Whole app | Green-tinted neutrals and real green removed | Colour only, same layouts |

**Deliberately not rebuilt:**
- Approved grammar lesson pages, word card and Planifier. They get the green sweep only, and the grammar quiz dialog moves to the shared quiz.
- Dashboard, vocabulary, Réglages and other pages outside Compétences. They get the green sweep only, except the new connection and diagnostic sections in Réglages.

Screens are shown as screenshots at the review gates in section 7 before they're committed.

## 3. Decisions
**Confirmed by you**
- No logins. Technical controls move to Réglages. This doesn't protect API credits if other people can open the app.
- Activities, LessonCreator and link lessons use the new generator.
- Reading keeps its teal (#398676).
- All work is on a new branch, and your study app keeps working.
- Exam timers, sessions, scoring and generators are rebuilt too.

**Defaults, say if you disagree**
- **Provider:** tune for `codex-cli`, keep every other provider working. Your actual choice lives in browser `localStorage`, so Chunk 2.5 displays it in Réglages.
- **No hardcoding:** models, caps, timeouts, voices and provider branches move to typed config and registries, with Réglages overrides where a person would change them. Pedagogy and exam rules move to versioned recipes. Secrets stay in env. Not every constant becomes a setting.
- **Correct and incorrect:** neutral surface, charcoal Check or muted-red X, always with a label. Skill colour marks identity only, never right or wrong.
- **Frosted glass:** floating chrome only (nav, sticky player, dialogs, toasts). Reading surfaces stay opaque for legibility.
- **Exams:**
  - Rebuilt after the quiz system, so they reuse it. They lose green early, in Chunk 9.2.
  - Scores stay clearly labelled as practice estimates, never official TCF or TEF results.
  - Exam formats and score tables are checked against official sources, not written from memory.
  - Finished attempts keep the score they were given; they're never silently recalculated.
  - Speaking exams keep recording; the no-recording rule applies to the speaking workshop only.
- **Learning rules stay:**
  - No typed answers in new generated practice.
  - Custom activities stay standalone.
  - Planned listening continues the story with returning characters and voices; custom listening stays fresh.
  - The reading ladder and grammar parts stay as approved. "Les mots appris" stays paused.
  - Speaking keeps its four stages, with no recording or AI scoring in the workshop.
  - Paid audio only ever starts on an explicit click.

## 4. How to work through this plan
### Budget rules
- **One chunk per session.** S is about half a session, M about one. There are no larger chunks; split a chunk if it grows. These sizes are estimates, so recalibrate them in `PROGRESS.md` after Stage 1.
- **Tier:** `Std` needs routine care and suits a cheaper model. `Deep` needs architecture or correctness judgement and suits the strongest model.
- **Read only the files a chunk lists.** Use search for `src/app/globals.css` (48,598 lines), never a full read.
- **No subagents by default.** Run only the tests a chunk lists; the full suite runs at the end of a stage.
- **Stopping is safe at any chunk boundary.** If a chunk runs out of budget mid-way, commit it behind its flag and write what's left in `PROGRESS.md`.

### Handoff files (created in Chunk 0.2, on the branch)
- `docs/overhaul/PLAN.md`: a copy of this plan, which is the source of truth from then on.
- `docs/overhaul/PROGRESS.md`: each chunk's status, the current chunk, decisions, measured numbers and known issues.
- `docs/overhaul/REVIEW/`: screenshots for review gates.

### Every chunk ends with
1. The chunk's listed tests passing.
2. `package.json` and `package-lock.json` bumped in sync on the `1.7.x` `+N` series, plus a `CHANGELOG.md` bullet, if anything user-visible changed.
3. One commit on `claude/competences-overhaul`, titled `<chunk id>: <summary>`.
4. `PROGRESS.md` updated with the next chunk and anything the next person must know.

### Prompt to start any session (works for anyone)
> Work in `E:\Generation\french-prep-competences` on branch `claude/competences-overhaul`. Read `AGENTS.md`, `docs/overhaul/PROGRESS.md`, and only the current chunk in `docs/overhaul/PLAN.md`. Complete only that chunk, meet its "Done when", then follow the end-of-chunk steps. Don't touch `E:\Generation\french-prep`. Don't push, merge or start paid audio. Stop at any review gate and show the screenshots.

## 5. Separate branch setup
| Item | Your study app | New work |
|---|---|---|
| Folder | `E:\Generation\french-prep` | `E:\Generation\french-prep-competences` |
| Branch | `main`, unchanged | `claude/competences-overhaul`, from `main` |
| Address | `127.0.0.1:3000` | `127.0.0.1:3001` |
| Database | your `prisma/dev.db` | one-time snapshot copy |
| Audio and data | your `data/` | own copy |
| `node_modules` | yours | **own real install, never a junction**, because the Prisma client is generated there |
| Keys | your `.env.local` | copied |

- **Shared accounts:** Codex and ElevenLabs usage counts against the same limits in both apps.
- **Left alone:** `E:\Generation\french-prep-overhaul` and `claude/course-overhaul`, an older separate effort that is 40 commits ahead of and 19 behind `main`.
- **Don't use on the new branch:** `start-frenchprep.ps1` and `Stop FrenchPrep`, which assume port 3000.
- **Nothing is pushed, merged or released unless you ask.**

## 6. Why things fail today (evidence for the design)
- **Pipelines:** Activities (`scheduled-activities.ts:700`) and LessonCreator routes duplicate each skill with separate schemas and prompts.
- **Whole-document generation:** one defect resends all the JSON, up to 6 rounds (`activity-generation.ts:80`). Repair is chosen by regexes over French error text (`:12-78`).
- **Truncation:** no branch detects it, so it's reported as invalid JSON and repair asks for even more output (`validated-json.ts:184`).
- **Time limits:**
  - One Gemini call can take 16 minutes (`client.ts:85-123`), longer than the 15-minute lease, which is never renewed.
  - Retried jobs may die at Node's 300s headers timeout (`request-queue.ts:585`). Chunk 1.3 reproduces this.
- **Stale retries:** `request-queue.ts:220` looks for "essais" but `activity-generation.ts:126` says "tentatives", so retries replay rejected checkpoints.
- **Old rows:** strict validators on stored rows can block new generation (`scheduled-activities.ts:859` and others).
- **Speed theory, to measure:** Codex starts one process per call, with `high` reasoning for drafts, repairs and reviews (`generation-policy.ts`), so one activity can take 12+ sequential calls.
- **Link lessons:**
  - Import saves the lesson; questions exist only if one huge `/api/analyze` call succeeds.
  - That call retypes every sentence, translates it and writes vocabulary, connectors and the quiz. `alignAnalysisToSource` (`schemas.ts:163`) then discards the retyped French.
  - `saveAnalysis` (`lessons.ts:3`) is all-or-nothing, so one bad connector loses everything.
  - A saved `quiz=false` preference (`LessonCreator.tsx:483`) can also skip questions silently.
- **Audio:** a later block failing loses earlier paid blocks, and retry pays again (`activity-audio-versions.ts:639-644`). `/study` lessons can't reach ElevenLabs.
- **Quiz:**
  - `ScheduledActivities.tsx:821` overrides `--green` with the skill colour, which is why "correct" looks purple or green.
  - The count appears up to 6 ways on one screen.
  - "La situation" can hold the real question (`quiz-question-text.ts:71-73`).
  - Likely bug: `ScheduledActivities.tsx:1513` can show `options[0]` as the expected gap answer.
- **Exams:**
  - Two separate generators (`api/exams/generate` 424 lines, `api/reading/exam/generate` 265) and two session routes (`api/exams/session` 314, `api/reading/exam/session` 243), plus two players of over 1,000 lines each.
  - Practice time is kept only in browser `localStorage` (`PracticeTimer.tsx:11`), while the simulation deadline is on the server (`api/exams/session/route.ts:72`).
  - The score tables and ability model are constants in `exam-scoring.ts:14-25,145-155`.
  - `PracticeTimer.tsx:102` reads a ref for its label, so the accessible label can go stale.
  - Results show totals and CEFR but no per-question review.

## 7. Stages at a glance
| Stage | Goal | Chunks | Needs | Review gate |
|---|---|---|---|---|
| 0 | Safe branch setup | 2 | none | Confirm study app untouched |
| 1 | Measure today | 3 | 0 | Baseline report |
| 2 | AI foundation, no hardcoding | 5 | 1 | Connection display |
| 3 | Old data can't block anything | 2 | 2 | none |
| 4 | Durable generation engine | 4 | 3 | none |
| 5 | Quiz model and generator | 4 | 4 | none |
| 6 | Skill recipes and cut-over | 8 | 5 | Reliability and speed vs baseline |
| 7 | Link lessons | 6 | 5 | Try real links |
| 8 | ElevenLabs | 5 | 2 | Paid test with your approval |
| 9 | Design system and leak removal | 5 | 0 | **Visual direction** |
| 10 | Quiz UI everywhere | 10 | 5, 9 | **Question and results screens** |
| 11 | Analyser mes réponses | 4 | 10 | **Analysis visuals** |
| 12 | Skill screens rebuilt | 8 | 6, 7, 8, 9 | **Each skill** |
| 13 | Exams rebuilt | 9 | 5, 10 | **Exam formats; exam screens** |
| 14 | Finish and switch | 4 | all | **You choose when to switch** |

**After Stage 5, these can run in parallel in separate sessions or by different people:** Stage 6, Stage 7, Stage 8 and Stage 9. Chunks 13.1–13.6 can also run alongside them, except that 13.5 and 13.6 reuse recipes from Stage 6. Avoid touching the same chunk files at once.

**Useful stopping points:** after Stage 7, generation and link lessons work on the branch with their current screens. After Stage 11, the quiz system is finished too. After Stage 12, everything but exams is done.

---

## 7a. Working order: most valuable first
**Chosen by the user on 2026-11-04. This order overrides the stage numbers.** The user's Claude Pro limits are the main constraint, so each step leaves something useful if work stops there. Keep each chunk's "Needs" in mind, and check a chunk's dependencies before reordering further.

| Step | Chunks | What the user gets |
|---|---|---|
| 1 | 1.3, then 2.1–2.5 | Real numbers; safer AI calls and clear errors on every generation |
| 2 | 3.1, 3.2 | Old saved data can't block new work |
| 3 | 4.1–4.4, 5.1, 5.2, 5.2a, 5.2b, 5.3, 5.4 | The engine and quiz model that later steps need; little to see yet |
| 3a | 5.5, 5.6, 6.0 | One gateway for every AI call, the audit's bug batch, and a usage and errors report |
| 3b | 5.7, 5.8, 5.9 | Repair only the failed question, missions that can't contradict their format, one required AI review |
| 4 | 6.1–6.6 | Activities on the new generator: fewer errors, faster |
| 4b | T.1–T.3 | The mini and full tutor redesigned from the ground up. Added and moved up by the user on 2026-11-05 |
| 4a | V.1, V.2 | Word card and series plumbing on the engine; no new word features |
| 5 | 7.1–7.6, 6.7 | Link lessons in one action, with questions first; LessonCreator moved over |
| 5a | Q.1, Q.2 | One job list; the old queue removed |
| 5b | U.1–U.8 | The queue, the sound popup and the tutor entry redesigned together. Added by the user on 2026-11-07. U.1 is the samples; the rest are proposed |
| 6 | 9.1, 9.2, 9.5 | No green, no technical clutter. Needs nothing above, so it can move earlier or run in parallel. 9.5's `AIJobBar` work uses Q.1 if ready, otherwise it stays to wording |
| 7 | 9.3, 9.4, 10.1–10.5 | New quiz and results on the most-used screen |
| 8 | 11.1–11.3 | Analyser mes réponses |
| 9 | 8.2, 8.3 | Paid audio blocks aren't paid for twice; clearer audio errors |
| 10 | 6.7, 6.8, 10.6–10.10, 11.4 | LessonCreator and the remaining quizzes moved over |
| 11 | 8.1, 8.4, 8.5 | Voix premium on every listening path |
| 11b | Stage 10 close | Full browser suite, before Stage 12 |
| 12 | 12.1–12.6, 12.9–12.19 | Every screen rebuilt or redesigned on the one system: skills, vocabulary, Réglages, Grammar Studio, home, Planifier, progress, Activités, grammar, Daily French, Actualités, Analyse de texte, word cards and the small pages |
| 13 | 13.1–13.9, 12.7, 12.8 | Exams and the two largest speaking screens |
| 14 | 14.0, 14.2, 14.2a, 14.2b, 14.1, 14.2c, 14.3, 14.4 | Every screen on the one system with nothing hardcoded, browsers and screen reader, final check, real failure drills, then rehearsal and switch |
| Later | 15.1, then tutor, hover, word features and per-profile settings | The user's later list, on the gateway; not sized |

**Changed by the user on 2026-11-05 after [AUDIT.md](AUDIT.md):** activities move ahead of link lessons, and steps 3a, 3b, 4a and 5a are new. **Decisions accepted the same day:** free conversation uses the chosen connection, shows a clear error and never invents a reply or score; Grammar Studio gets the gateway only for now; a question that can't be fixed is dropped if the set still meets its minimum; the review part must catch at least 90% of seeded faults and wrongly block under 10% of clean sets, revised after the first live run; prepare-ahead keeps today's limit; unused features aren't deleted yet.

**Visual scope changed by the user on 2026-11-05 after [VISUAL-AUDIT.md](VISUAL-AUDIT.md), overriding section 2's "green sweep only" for vocabulary and Réglages:** one app-wide design system. Chunk 9.1 grows into 9.1a (tokens, materials, icon rules, one competence source, a `check:design` ratchet that freezes today's counts), 9.1b (shared components, frost slider in Réglages, liquid-glass sample, direction samples for approval) and 9.1c (kept screens move onto the system). Rebuild screens are rebuilt on it in Stages 10, 12 and 13, not converted first.
- **Single AI icon:** `Sparkles` on every AI action, with non-AI uses moved to other icons. The "Tuteur IA" navigation entry alone keeps one chat icon. Lottie is for the generating state only.
- **Competences:** one colour, icon and label source. The user chooses the final ones from the 9.1 samples.
- **Keep, moved onto the system only:** dashboard, sidebar and shell, Activités, audio studio, speaking workshop and home, Daily French, Actualités, Analyse de texte, shared dialogs, word card and help panels, Planifier, grammar lessons, Search, audio pill, job bar, word queue.
- **Rebuild, features kept:** landings, library, study desk, `FreeFlowConversation`, recorder and pronunciation, listening player, quizzes and results, exams, vocabulary, word lists and Essentials, tutor (timing to check against the later list), Réglages, lesson creator (12.1), Révision (10.6), writing editor (12.5). Each still needs screenshot approval.
- **Grammar Studio:** in scope since 2026-11-07, see 12.11. Before that it was left for now, to revisit with 6.0's data.
- **No hardcoding, the whole app (user, 2026-11-07):** "we don't want any hardcoded stuff, we want to unify the design language so it's easier to change or update or redesign." Every screen ends on the one system, proved by zero counts and a token swap test. New chunks 12.9, 12.10, 12.11, 14.0 and 14.2a. `check:design` passing only means no count rose, so it isn't the proof until the counts reach zero.
- **Liquid glass:** Chromium first, with real rim bending; other browsers get blur and a bright rim; only on a few floating pieces, sample approved first.
- **Consistent motion and popups (user, 2026-11-05), added to 9.1b:** one set of motion rules for the whole app, and one shared component each for dialogs, loading and creating popups, other popups, and in-app tooltips. All respect reduced motion and are shown in the 9.1b samples. Screens move onto them in 9.1c and the rebuilds, not in 9.1b.
- **Nicer animations and graphics (user, 2026-11-05):** 9.1b also samples richer animations for key moments (generating, correct answer, results, screen changes). 9.3 grows into a richer illustrated and animated set for landings and empty or success states, built right after 9.1b's approval so it uses the chosen competence colours and icons, with its own sample approval.
- **Typing suggestions (user, 2026-11-05), new chunks:** W.1 improves accuracy with smarter local rules and no AI, measured on a test set of real sentences covering irrelevant expressions, wrong grammar forms, misread typing and missed words. W.2 gives the popup a new look and animation on 9.1b's shared popup and motion rules, after 9.1b's approval, with screenshots approved before commit. 12.5 keeps the editor rebuild and reuses both.
- **Overlaps to avoid:** see audit section 7.8. 12.3 and 12.6 drop the kept audio studio and speaking screens, and 9.5 skips files rebuilt later.

**Parallel rules (user, 2026-11-05):** at most 6 at once (3 Sonnet on high effort, 2 Opus, 1 Sol). Up to 3 may start without asking for planned work; above 3 needs the user's yes each time. Each parallel writer gets its own folder, install and database copy. The project manager merges finished branches into the overhaul branch one at a time, with tests after each. Merges of shared code wait for the unreliable-tests investigation. Sol builds first, where a chunk fits.

**Going public (user, 2026-11-05):** future planning only, not part of 2.0, and nothing starts until the user says so. See [PUBLIC-FUTURE.md](PUBLIC-FUTURE.md), including GDPR and US privacy compliance.

Budget notes:
- Chunk 8.2 needs a small part of 8.1 first. Split it if that's cheaper than doing all of 8.1.
- Routine `Std` chunks may run in another tool, such as Codex with Luna. Check them at the review gates.
- Switching over doesn't have to wait for the whole plan. The user can ask to run 14.3 and 14.4 after any step, once the code left behind flags is confirmed working. Until step 14, unfinished paths stay on `legacy`.

## 8. Chunks

### Stage 0: Setup

**0.1 Create isolated worktree** · S · Std
- Goal: the new folder runs without affecting the study app.
- Steps:
  1. `git worktree add E:\Generation\french-prep-competences -b claude/competences-overhaul main`.
  2. Run `npm ci` there and confirm `node_modules` is a real folder.
  3. Copy `.env.local`.
  4. Snapshot `prisma/dev.db` with SQLite's backup API, not a raw copy of a live file.
  5. Copy `data/audio`, `data/exams`, `data/speaking-notes`, `data/cache`.
  6. Check `ttsWorker.ts:63,128` and `audio-lab.ts:189-249` for what `data/models` and `data/venvs` need. Copy them if practical. If linked instead, record in `PROGRESS.md` that links must be removed with `cmd /c rmdir` before removing the worktree.
  7. Run `npx prisma generate` in the new folder.
- Done when: the new app starts on 3001 with your copied lessons, and the study folder's `git status`, `HEAD` and Prisma client are unchanged.

**0.2 Handoff files and flags** · S · Std
- Create the three handoff items in section 4, and `src/lib/generation/flags.ts` with per-recipe `engine: legacy | v2`, default `legacy`.
- Commit the plan. Record the setup in `PROGRESS.md`.
- Done when: a new session can start from the prompt in section 4 alone.

### Stage 1: Measure (no behaviour change)

**1.1 Recorded-response fixtures** · M · Std
- New `tests/generation/` with fixtures for each failure: truncated, empty, prose-wrapped, bad enum, critical answer-key defect, stray closers.
- Runs in the normal isolated suite (`FRENCHPREP_BLOCK_AI=1`).
- Done when: fixtures document current behaviour, failing cases are marked as expected failures, and they're ready to turn green in Stage 2.

**1.2 Timing and live eval runner** · M · Deep
- Add per-call timing telemetry (provider, task, reasoning, duration, output size, outcome) to the shared client, stored locally.
- Add `scripts/live-eval.mjs`, opt-in with `FRENCHPREP_LIVE_EVAL=1`, with a run budget and a small matrix: skill × mode (planned, custom, new version, link) × level (A2, B1, B2, C1) × configured providers.
- Metrics: usable outcome rate, critical defects, time to first content, time to complete, repairs.
- Done when: a one-cell run produces a report file.

**1.3 Baseline and Codex spike** · M · Deep
- Run the baseline matrix within budget.
- Spike `codex exec`:
  - low, medium and high reasoning on the same prompts
  - process startup vs model time
  - `--output-schema` with a real app schema (exists in the installed binary, untested)
  - whether `--json` gives usage or deltas
  - 1–4 parallel processes and account limits
- Reproduce the 300s headers timeout. Break a 6-round activity down call by call.
- Done when: `docs/overhaul/BASELINE.md` holds real numbers, starting stage settings and recalibrated targets. **Review gate: share the numbers.**

### Stage 2: AI foundation

**2.1 Config registry** · M · Deep
- New `src/lib/generation/config/`: per-provider, per-stage defaults (`plan`, `document`, `questions`, `enrich`, `repair`, `review`, `audit`, `analysis`) for model, reasoning, timeout, token cap, retries.
- Starting `codex-cli` values come from 1.3. `FRENCHPREP_CODEX_*` env overrides remain.
- Replaces: `client.ts:88-90`, `local-cli.ts:60,65,300`, `CODEX_TASK_REASONING`, the 14000 cap.
- Done when: unit tests cover resolution order (default → settings → env).

**2.2 Provider interface and API adapters** · M · Deep
- New `src/lib/generation/providers/`: `GenerationProvider` with `capabilities()`, `status()`, and `complete()` returning `finish: stop | length | unknown`, usage and timing.
- Adapters: Gemini, Anthropic, OpenAI, OpenRouter. Fallback models come from config and are bounded by the deadline. Native structured output is used where supported; confirm each SDK.
- Typed errors: `Truncated`, `Empty`, `RateLimited`, `Auth`, `Transient`.
- Done when: contract tests pass on recorded responses, including truncated and empty.

**2.3 CLI adapters** · M · Deep
- `codex-cli` and `gemini-cli` adapters. Codex parses JSONL line by line for liveness and uses `--output-schema` only if 1.3 proved it. Incomplete JSON becomes a typed `Incomplete` defect.
- Add a per-provider semaphore, starting from the 1.3 result, that backs off on limit errors. Separate job limits from call limits (`request-queue.ts:104,389,551`).
- Done when: contract tests pass and a mocked limit error reduces parallelism.

**2.4 Keep existing callers working** · M · Deep
- `generate()` stays as a shim over the registry for its ~100 callers. Audio and file input errors clearly on providers without support.
- Fix the checkpoint retry message mismatch and `cursor++` replay race. Fix the headers timeout if 1.3 reproduced it.
- Done when: existing AI tests (`tests/ai-request-queue.test.ts` and others) pass, and Stage 1 fixtures turn green.

**2.5 Server-side provider and connection display** · M · Std
- Server setting for the provider, copying any `frenchprep:ai-provider` value once. `src/lib/use-ai-provider.ts` keeps its interface. Jobs record provider at creation.
- In `AIProviderSettings`: "Connexion IA actuelle" in plain language, "Tester la connexion", "Changer"; model and timing under Diagnostic.
- Done when: **review gate: you can see which connection you really use.**

### Stage 3: Old data

**3.1 Tolerant reader** · S · Deep
- New `readExercise(row)` plus an additive `schemaVersion` on `ScheduledActivityAttempt`. Strict validation applies only to new drafts.
- Done when: fixtures of old and malformed rows read safely or return a typed "unreadable".

**3.2 Replace direct readers** · M · Std
- Replace `scheduled-activities.ts:558,859,1012,1078,1097,1114`, `api/.../writing/route.ts:45`, `writing/assist/route.ts:103`, `speaking-notes.ts:22`, `audio/route.ts:26`, `audio/versions/route.ts:28,139`, `thread-context.documentOf`. Unreadable activities show a friendly "Recréer".
- Done when: a deliberately malformed row can't block generating a new version or opening others. Tests: `tests/scheduled-activities*.test.ts`.

### Stage 4: Engine

**4.1 Job tables** · S · Std
- Additive `GenerationJob` (owner, recipe, version, status, lease, `deadlineAt`, provider, telemetry) and `GenerationPart` (key, input hash, status, output, defects, attempts, timings). Apply only to the branch database.
- Done when: schema pushes on the copy, and the main app's schema is untouched.

**4.2 Durable runner** · M · Deep
- New `src/instrumentation.ts` starts an in-process worker that resumes on boot, with a 30s lease heartbeat and one job deadline. Pause, stop and retry match the current queue's behaviour. Retry reruns failed parts only. Read the local Next docs before using `instrumentation`.
- Done when: a test kills the worker mid-job and it resumes without repeating finished parts.

**4.3 Part engine and defects** · M · Deep
- `src/lib/generation/engine/`: runs recipe DAGs (plan → document → questions/enrichments → checks → review → assemble) with parallel parts.
- Structured defects (`code, partKey, severity, path, message`). Repair resends only the failed part, at low reasoning then one escalation. Truncation splits the part. Critical defects never ship; soft ones ship after one repair or at the deadline.
- Done when: fixture recipes prove each rule.

**4.4 Job API and progress** · M · Std
- `POST /api/generation/jobs`, status and retry routes; a client hook returning stages and partial output; `AIJobBar` reads job state without model details.
- Done when: a fake recipe shows content appearing before it finishes, in an e2e test.

### Stage 5: Quiz model and generator

**5.1 `QuizItem` and adapters** · M · Deep
- `src/lib/quiz/`: versioned union (`choice`, `order`, `match`, `classify`, `gapText`, `build`, `repeat`), shared `prompt`, `rationale {whyCorrect, perOption, evidence}`, `targets`. Read-only adapters from `grammarQuestionSchema`, listening tasks, `QuizQuestion` and exam units, plus output back to `activityExerciseSchema`. Old typed questions convert to a legacy display kind.
- Done when: round-trip tests pass on real stored samples.

**5.2 Unified checks** · M · Deep
- Merge `validateInteractiveQuestion`, `validateQuizQuality`, `assertFreshQuizIntegrity` and listening validation into coded defects.
- Add a fixture for each past defect: ambiguous answer, answer leak, missing key, weak distractor, repeated stem, malformed output. Require evidence and per-option rationale on new questions.
- Done when: all fixtures produce the expected defect codes.

**5.2a Double-call protection and `:160`** · M · Deep — added at the user's request on 2026-11-05. **Must finish before 5.3**, the first chunk with real recipes. Codex proved with fake providers that a part's AI call can run twice when a run loses its lease, and that the old call may still be running (`PROGRESS.md`, "Runner: :160 diagnosis at fad61e77"). Limit repeat paid calls as far as is really possible, and say plainly what can't be guaranteed. Settle `tests/generation-runner.test.ts:160`, which still fails on its own with an unknown cause, plus the intermittent engine tests `tests/generation-runner.test.ts:480` and `tests/generation-api.test.ts:115`, checking whether they share a cause. The user decides any change to the tests.

**5.3 Questions stage** · M · Deep
- One question prompt source replacing duplicates in `activity-content.ts`, `grammar-sections.ts:124-139` and `listening-content.ts:477-480`. Click-only output. Questions always receive the final document. Answer positions are balanced once and saved (replacing `scheduled-activities.ts:561` rotation for new content).
- Done when: live eval on one reading and one listening document has zero critical defects.

**5.4 Single grading path** · S · Std
- `assessInteractiveAnswer` handles all click formats. AI grading remains only for legacy typed rows. Reproduce and fix the gap-answer bug at the data level.
- Done when: grading tests cover each format, and correct gap answers survive correction.

Chunks 5.5–5.9, V.1, V.2, Q.1 and Q.2 come from [AUDIT.md](AUDIT.md) section 11, which holds their evidence and measures.

**5.5 Call gateway** · M · Deep — one function every AI call passes through, from `client.ts` and `engine/run.ts`. Takes feature, job, stage and profile. Holds the call limit, learner-first order, telemetry and typed errors. Feature is required, so "Génération IA" can't occur.
- Done when: 100% of calls are named in telemetry, including a test engine job; a mocked limit error slows both paths; existing queue tests pass.

**5.6 Bug batch** · S · Std — audit bugs 2, 3, 4, 5, 6, 7, 8 and 9 (section 9 of the audit). Needs 5.5. Added by the user on 2026-11-05: the other Windows file saves that use Audio Lab's pattern, and the Codex cap going from 2 to 4 with backoff on stalls (to 6 only after a longer real-length test or a real generation at 4 shows no stalls; evidence in [LUNA-LIMIT.md](LUNA-LIMIT.md)), then one small real Luna call through the merged code.
- Done when: each bug has a test, retrying a background row makes zero AI calls, and the Luna call is recorded in telemetry with its feature name.

**5.7 Question-level repair** · M · Deep — replace a single question, drop it if enough remain, re-check only what changed. Needs 5.5.
- Done when: a fixture repairs one bad question with no others changing, and the repair prompt is under half its current size.

**5.8 Mission contract** · S · Deep — turn a mission into a format contract at planning time, so it can't ask for a written note on a click-only activity. Mission fit is checked once, on the plan. Needs 5.5.
- Done when: saved missions produce no click-only activity with a written deliverable, and live missionFit rejections fall from 25 of 34 to under 5 of 34.

**5.9 AI review part** · M · Deep — required on every question set, with the closed blocking list and code hints in audit section 8. Needs 5.7 and 5.8.
- Done when: the seeded test passes (catch at least 90%, wrongly block under 10% of clean sets), with calls and seconds per set reported. A person also reads a sample.

### Stage 6: Recipes and cut-over

**6.0 Usage and errors report** · S · Std — added at the user's request on 2026-11-05, so metrics can guide improvements. It runs before 6.1, so activities have a "before" to compare with; the study app's saved requests can supply that, read only. Needs 5.5, which now holds the plumbing.
- The 43% of saved requests with no feature name can be identified from their prompts (audit section 4), so import them using that matching. What can't be recovered is whether a background run finally succeeded.
- Show per feature: requests, error rate, error types, retries, stopped requests and typical wait time, with a weekly trend. Features with heavy use and many errors must be easy to find.
- No prompt or reply text in the report, and no technical clutter on learner screens.
- Every metrics record carries a profile ID, set to one default profile for now, and can be filtered by profile for export or deletion. Check whether the jobs' existing owner field can be reused.
- Settle at the start: a screen in the app or a command that produces a report, and where longer history lives, because `data/telemetry/generation-calls.jsonl` is capped at 5 MB.

**6.1 Reading recipe** · M · Deep — one or two passages, translation, questions. Keeps depth ladder. Gate: must beat its baseline on `codex-cli`.

**6.2 Listening: document** · M · Deep — cast and plan, then dialogue, news, explainer, or argument. Keeps `spokenDialogueGuidance`, `checkSpokenDialogue`, `listeningSimilarity`, `listening-continuation`, `listening-factual-source`, characters and voices.

**6.3 Listening: questions and audit** · M · Deep — evidence-linked questions, chronology and classification as click formats, risk-triggered factual audit, answer-key checks.

**6.4 Writing recipe** · S · Std — task catalogue → documents → consigne. No quiz.

**6.5 Speaking recipe** · M · Deep — situation → turns → notes. Keeps `validateSpeakingExercise` and the four stages.

**6.6 Activity cut-over** · M · Deep — move `generateActivityAttempt` for each skill to v2 behind its flag, including planned, custom, new version, `prepare-ahead`, and the manual `response` path. Grammar remains on its own workflow, using the shared checks. Writes the same side records (`WritingPrompt`, `PracticeSession`). **Listening (user, 2026-11-06):** 6.6 builds the cut-over for all four skills, but listening's flag stays on `legacy` until 6.5c passes its targets. **Reading's time (user, 2026-11-06):** re-timed after 6.5a against the unchanged 100 s target, and reported to the user before reading's flag moves; still a miss if over. **Gate (user, 2026-11-05):** 5.9's review was merged with its wrong-block target unproven (39 of 42 caught, 4 of 20 clean sets wrongly blocked), so no real activity moves onto it until a test on 60 or more new, fully read clean sets shows at least 90% caught and under 10% wrongly blocked. Targets are not lowered. **Passed (user, 2026-11-06):** 5 of 67 clean sets wrongly blocked (7.5%, 95% range 2.5% to 16.6%); catch rate from the earlier run, 39 of 42 (93%). **Gender setting (user, 2026-11-06):** add one profile setting for how the learner is addressed (feminine, masculine or unset), with one question in Réglages, passed into the speaking recipe with no extra AI call. Unset keeps today's avoidance rule.

**6.5a Longest-answer fix (user, 2026-11-06)** · S · Deep — goes before 6.6. On new reading and listening sets the correct option is the longest 57–58% of the time, against about 25% by chance, so a learner can guess by length. Shared fix for both recipes: a prompt rule plus a code check, measured on held-back sets. Done when the share is reported against chance on a fresh gate, with no target lowered and reading's and listening's calls and repairs not made worse without saying so.

**6.5b Document code checks (user, 2026-11-06)** · S · Deep — goes before 6.6. The user chose code checks over any AI review of documents: no extra call and no added time. Length per level, voices against the mission, scene against mode, the speaking partner staying in role, and a plainer-question rule, so stems at B1 stop reading like B2. Also softens `spoken_dialogue`'s emotion clause to a remark (the user's choice on the 4-call limit, which stays at 4; repaired and sourced jobs keep being reported as misses). Vocabulary level and writing's French stay unchecked. The manager re-reads real sets after 6.6 and comes back to the user if faults remain. **Confirmed by the user, 2026-11-06, after measurement:** code covers 15 of 24 scene notes, but 0 of 8 length and level notes and 0 of 16 emotion notes; the choice stands. **New listening length target (user, 2026-11-06):** about 1,470 characters at A, 2,120 at B1, 2,760 at B2, 3,500 at C, asked for in the prompt and reported as a remark when over, not blocking. Planned talks stay one voice.

**6.5c Listening fix round (user, 2026-11-06)** · M · Deep — after 6.6, before listening's flag moves. `missionFit` stays the measure and no listening target is lowered. Includes a target-word check (code), seeding the factual audit (test only, before anyone softens it) and a blind solve for sorting (report its call cost). Listening stays on `legacy` until it passes its targets. **Plainer-question rule (user, 2026-11-06):** kept for now and run on and off on the same cells here, because calls rose after it (listening 49 to 61, reading 25 to 31, one run); the user decides on those numbers before any flag moves. Also measure whether 6.5a's spare options create second defensible answers. **From 6.5a:** the short-key opening rule (a shortened key can lose the opening the wrong options share, 1 to 4 of 132 in reading, 1 to 9 of 204 in listening; needs a fresh gate), the two sorting faults that cost usable jobs, and the `{"v":"q4"}` slip.

**6.5d Stable `missionFit` reader and re-measure (user, 2026-11-07)** · S · Deep — after 6.5c: first content, complete, calls and repairs were all missed, and `missionFit` read 61% against under 15%, but one reader changed its verdict on 23 of 41 sets when asked twice. Make the measure stable, for instance several reads per set, then measure again on the same cells, so any later fix goes at the real faults. The target isn't lowered and no softer audit. The plainer-question rule stays on (user, 2026-11-07), with `answerSupport` watched, as it rose to 30 of 41 against 21 of 39. Listening stays on `legacy`. Live Luna only, no paid credits. Done when: the same set read again agrees within a stated margin, and the user has the new rate before anything moves.

**6.5e Question-fit measure and the order fix (user, 2026-11-07)** · M · Deep — 6.5d's calibration: the reader rejected `missionFit` on 54% of reads on sets judged good (four AI reviews, informally agreed by the user), so its 66% can't be read as a fault rate. The target stays under 15%; `listening` stays on `legacy`. Test a changed reader (`missionFit` covers only objectives and deliverable, question complaints go to `answerSupport` with a quote, the key hidden on first read) and the four-AI panel (Gemini, Sol, Fable, Opus; gate time only, never in a job) on 6 clean sets and 12 planted copies, 3 reader reads each, about 54 Luna reads: a measure passes at most 15% of clean reads rejected and at least 90% of planted faults caught. If the reader passes, read the 41 saved sets 3 times each, about 180 Luna reads. The user runs Gemini and Sol. **Order fix:** a prompt rule to order only where the document marks it, plus "order not stated" in the blind sorting solve, which blocks (2 clear cases, up to 5, in 41 sets). The plainer rule's re-test, 39 shared cells, 2 reads a side, runs on whichever measure passes; the rule stays on until then. Details: PROGRESS.md, 6.5d.
- Done when: a measure has passed or failed on planted faults, the order fix is in, and the user has the real rate before any flag moves.
- **Result (2026-11-07, `1.7.14+42`):** the reader failed (83%, then 67% of planted faults); the panel passed on question verdicts, without Gemini for the rate (10 of 12). On all 41 saved sets, with at least two of Fable, Opus and Sol naming a fault: 8 of 41, 19.5% (range 8.8–34.9%), over the target, so `listening` stays on `legacy`. Half are orders the document doesn't mark. The user chose "order not stated" as a note, not a block, with the prompt rule kept, because the block rewrote 9 of 16 clean sets.

**6.5f Re-measure on fresh sets (user, 2026-11-07)** · S · Deep — after the 10 Nov reset. The 41 sets predate the new prompt rule, so generate fresh sets with it, and have the panel (Fable, Opus, the user's Sol) read them, alongside the plainer rule's re-test, about 750k tokens on Fable and Opus. Size the sample so the result can show under 15%: about 20 sets with none faulted, or at most 1 of 41. Live Luna only, no paid credits.
- Done when: the user has the rate on fresh sets. If it's still over 15%, "order not stated" goes back to a block, as the user chose, and it's measured again. Listening's flag moves only on the user's yes with these numbers.

**6.7 LessonCreator cut-over** · M · Std — `api/reading/generate`, `api/writing/generate`, `api/speaking/generate` route to recipes, writing existing `Lesson`, `WritingPrompt`, `SpeakingPrompt`. `scripts/mcp-server.ts` keeps working through output adapters.

**6.8 Remaining quiz generators** · M · Std — trace then move `/api/quiz/generate`, `revision.ts`, `vocabulary/exercise`, `vocabulary/quiz` and Essentials onto the questions stage and checks. Exam generators move in Stage 13.

Each recipe's **done when**: its gate passes, meaning ≥98% usable on `codex-cli` and API providers, ≥90% on `gemini-cli`, zero critical defects, time targets met. **Review gate at the end of 6.7: compare with the baseline.**

Starting targets, recalibrated in 1.3:

| Generation | First content | Complete |
|---|---|---|
| Compréhension orale | ≤45s | ≤2 min |
| Compréhension écrite | ≤40s | ≤100s |
| Expression écrite | ≤30s | ≤45s |
| Expression orale | ≤40s | ≤90s |
| Link lesson | source ≤10s (YouTube ≤60s) | ≤3 min |

### Tutor redesign

Added by the user on 2026-11-05: the mini tutor and the full tutor need a complete redesign from the ground up, not small improvements. Runs after 6.1–6.6 in the first activities work, ahead of its earlier place on the later list. 9.1c's tutor changes are a stopgap, and its later batches leave `SmartTutor` and `TutorChatView` out. Sizes come from T.1.

**T.1 Tutor audit** — what `SmartTutor`, `TutorChatView`, `/tutor`, `SelectionTutorActions` and their APIs do today and which features must be kept, on the gateway. Includes the later-list aims: one tutor in full and mini forms, knowing what the learner is studying, live replies, history, actions from chat. Which of these go in is confirmed with the user. Done when: a feature list and chunk sizes are approved.

**T.2 Tutor design samples** — direction samples on the design system, for both forms, light and dark. Done when: the user approves one by screenshot.

**T.3 Tutor build** — one tutor with two forms on the shared components, keeping the features chosen in T.1. Split per [TUTOR-AUDIT.md](TUTOR-AUDIT.md) section 7: T.3a reply contract, context pack and conversation store (M, Deep); T.3b tutor kit and full page (M, Std); T.3c reply renderer (M, Deep); T.3d mini form and entry points (M, Std); T.3e starters, history polish and settings (S, Std); T.3f removal of old code and rules (S, Std); T.3g streaming, optional and unscheduled (M–L, Deep). Done when: the user approves screenshots and the old tutor code and its `globals.css` rules are gone.

**Tutor direction (user, 2026-11-06):** A · Le fil from the T.2 samples, with the mini window docked to the edge as in B.

**Tutor decisions (user, 2026-11-06):** a better wait state first (progress line, elapsed time, cancel), with word-by-word replies left to T.3g. History in the app's database, shared by both forms. By default the tutor sees the current screen, today's plan, quiz mistakes, saved words and writing, and the learner sees what's attached and can remove it; check the effect on prompt length and reply time in T.3a. One tutor in two forms sharing one conversation. Short corrections, only when there's a mistake. The image control only on connections that accept images. All six reply parts, plus "open this exercise in Activités" and "add to my plan". Actions from chat (start an activity, open a lesson, add a task to the plan, save a note) are buttons the learner clicks; the tutor never acts alone. French only by default, warmer tone. Starters from the plan and open screen, fixed list as fallback, no AI call to open. Level and French-only in one small control; text size becomes one app-wide reading-size setting in Réglages (T.3e). `SelectionTutorActions` and its two test files are renamed in T.3d. Details and sizes: [TUTOR-AUDIT.md](TUTOR-AUDIT.md) section 9.

### Word plumbing and one job list

These come from [AUDIT.md](AUDIT.md) section 11. Recipes 6.1–6.5 and 6.6 also change: they use 5.7 and 5.9, remove the 6-round loop and `activityRepairPrompt`, and target at most 4 calls and 2 repairs per activity. 6.6 makes each prepare-ahead run one job with a saved outcome, and adds a "Stop all" test. 7.3 and 13.5 use the review part.

**V.1 Word card recipe** · M · Deep — plumbing only: core, family, checks, with field-level repair. Needs 5.7.
- Done when: time and errors are measured against today's 19 s per call, 23% repairs and 1.6% errors.

**V.2 Series recipe and tracker merge** · M · Deep — series and update jobs move over; `word_add_queue` and `vocabulary_update_job` go. Needs V.1. **Added by the user, 2026-11-06:** V.2 also moves `/api/vocabulary/search` onto the word card recipe, and the 5.9 review reads word card quizzes (about +1 call and 13 s, in the background job); report its cost and how many faults it catches.
- Done when: one failed word doesn't fail the series, and old job kinds get no new rows.

**Q.1 One job list** · M · Deep — `withAIQueue` creates a one-part `GenerationJob`; `AIJobBar` reads one list; Stop, retry and pause live in one place. Needs 6.6 and V.2.
- Done when: new AI work creates no `ai_request_queue` rows, and all controls are tested.

**Q.2 Remove the old queue** · S · Deep — delete the queue's scheduler, checkpoints and the dead code in `local-cli.ts`, keeping old rows readable. Needs Q.1 and 6.7.
- Done when: `request-queue.ts` is under 200 lines or gone, and the full suite passes.

### Queue, sound and tutor entry

The three floating pieces, redesigned together. The queue and tutor entry stay on screen; the sound popup shows only while sound is playing or the voice is in use, so it keeps no permanent slot (user, 2026-11-07). Added by the user on 2026-11-07. **The user's pick (2026-11-07):** C · L'étagère, with B's top strip on phones, and the colourful set by default with a setting for the ring and bars.

**U.1 Direction samples** · M · Deep — `/design/dock`: three directions for the three together, with both animation looks, light and dark, at 1440 and 390 px. No live behaviour changes. Review gate. Needs Q.2.
- Done when: the user has picked a direction and an animation look from the shots in `E:\Generation\fp-work\u1-shots`.

**U.2 Stay above popups** · M · Std — put the job bar, the sound popup and the tutor's entry in one `FloatingLayer`, removing `AIJobBar`'s own portal and popover code and the z-index rules. Add `.floating-clear` to `Dialog` and the 9 other files that call `showModal`. Check screens that fake a modal with a fixed `div` and a high z-index (`ActivityResourcePreview`, `ListeningTaskAnswer`, `TextAnalysisWorkspace`). A panel moves the popup aside rather than covering its buttons. Needs U.1.
- Done when: on every real popup all three stay sharp and clickable, the popup's own buttons are never covered, and a browser test proves it for each kind of popup.

**U.3 Placement and the tutor entry** · M · Std — the chosen direction's place at 1440 and 390 px, with the designed entry, its context line and the page room it needs. Depending on the pick, this changes the sidebar's foot or how pages declare a bottom action bar. Keeps T.3b's rule: only the tutor's own turn is hidden from the bar. Needs U.2 and T.3d.
- Done when: a test on real screens shows nothing covers Cancel, a composer or a page's main action, with the docked mini open and sound playing.

**U.4 Job details and results** · M · Std — steps, time so far, a plain reason and Retry on failure, one click to the result, the small notice and the tab title. Keeps what the panel does today, including the manual reply for `waiting_input` and read-only old rows. Needs U.2.
- Done when: every job kind shows the right details from `/api/ai/queue`, tested on real rows.

**U.5 History and queue settings** · M · Std — a short history of recent jobs, and the settings: show always, during a job or hidden; close by itself; clean up finished jobs after 1 h, 1 day, 7 days or never; notice and tab title. They sit in the queue's panel, with a way to Réglages. Cleaning up only hides the row, as « Retirer » does, so the usage report keeps it. Failures stay until removed. Needs U.4.
- Done when: each setting survives a reload and changes behaviour, and cleanup never touches a result or a running job.

**U.6 Run next and reorder** · S · Deep — a new nullable order on queued jobs, as proposed below. Needs U.4.
- Done when: a tested order holds across a restart, with no change to leases, the worker cap or takeover.

**U.7 Seek, speed and what's playing** · M · Deep — draggable progress, back and forward 10 s, speed, the title, the current sentence and a click back to the lesson, in `lib/audioSettings.ts` and `GlobalAudioControl`. Recording and analysis keep their modes. Three things to settle: browser speech can't seek or change speed once started, so those controls need an honest disabled state there; long text plays as several clips (`splitTextForTts`), so progress and seek must span them; every caller has to pass a title and a way back. Screens with their own player (`ActivityListeningPlayer`, `NewsAudioStudio`) must stay in step. No paid audio in tests. Needs U.2.
- Done when: seek and speed work on every audio path that can do them, are disabled with a reason on the ones that can't, and the existing audio tests pass.

**U.8 Animation pass** · S · Std — the user's choice: the app's colourful set (Perles, Goutte, Onde) by default, given room to read, and a setting in the queue's Réglages to switch to the ring and bars. Both looks stay. On all three, through `motion.css` and `animations.ts`, with the animations themselves unchanged. Measure the idle cost over a long run. Reduced motion checked. Needs U.3, U.4, U.5 and U.7.
- Done when: the setting survives a reload and switches every mark, reduced motion stops every loop in both looks, nothing animates when idle, and the cost is measured on a real page.

**U.9 Notifications, messages and user buttons** · M · Std — added by the user on 2026-11-07. Three icon buttons at the foot of the menu, in one shared utility capsule, with tooltips and accessible names; on phones they live with the shelf's top strip. In-app only, no system notifications and no AI calls.
- **Notifications:** finished jobs say they're ready and one click goes to the result; failed jobs say so plainly and offer Retry; today's plan reminders, including a missed day; words and mistakes due for review; app updates, from `CHANGELOG.md`. Unread marker, read state kept across a reload. Uses U.4's job details, so it replaces U.4's small notice only if the two would repeat each other.
- **Messages:** the button shows now and opens a "coming later" panel, ready for partners and the community after 2.0. No fake conversations.
- **User:** a simple menu with name and picture, and links to Réglages, backup and theme. No accounts. Built so 15.1's profiles can slot in later.
- **Icons and animations (user, 2026-11-07):** a colourful animated family made for these three, like the app's own set, plus plain counterparts, switched by the same setting as ring and bars. Samples first, for the user's pick by shots; these can start before U.3 merges.
- Building the buttons needs U.3 and U.4. Done when: each notification kind is tested on real data with its click target, read state survives a reload, nothing covers a popup's buttons, and the user approves shots in light and dark at 1440 and 390 px.

**Does the reorder need a new way to order the job list? Yes, a small one.** Every worker takes the oldest queued job (`orderBy: { createdAt: "asc" }`): `claimNextJob` for engine and request jobs, and `runWordAddQueue` for word rows.
- **Why not change `createdAt`:** the list, the usage report and an index read it as the real time.
- **Proposal:** a nullable `queueRank` on `GenerationJob`, set only by Run next or Move up, and read only when claiming. Claiming sorts ranked jobs first, then by `createdAt`. An orphaned engine job waiting for takeover goes ahead of both, so it can't be starved.
- **Why workers and leases are safe:** claiming stays the same one conditional update, so the cap, leases and takeover are untouched. Only queued jobs can move. A running job is never interrupted.
- **Retry:** a retried job goes back to the normal order.
- **Limit to say plainly:** there are three pools with their own slots: engine jobs, AI requests and word rows. So « Lancer ensuite » means next in its own pool, and it never holds back a job in another pool. Word rows live in `practiceSession`, so their rank goes in the row's JSON and they sort in code, as there are few.
- **Migration:** one column, to run on the real database with the switch steps.

### Stage 7: Link lessons

**7.1 Source resolvers** · M · Std — registry for RFI, YouTube, article or podcast, upload and text, returning `{title, text, segments, audio, warnings}`. Moves `LessonCreator.tsx:738` ingest and `/api/ingest` logic into the job, keeping yt-dlp off the request path. Long captions merge into sentences rather than failing.

**7.2 Lesson parts and stable IDs** · M · Deep — replace all-or-nothing `saveAnalysis` with per-part writes on stable sentence IDs. `analysisStatus` gains `partial`. Touches `StudyDesk` reads, so cover with e2e.

**7.3 Questions first** · M · Deep — link recipe's first part generates questions from the actual source, for both listening and reading. Remove the silent `quiz=false` skip. Question count remains a setting.

**7.4 Enrichment parts** · M · Std — batched translations by sentence index with no retyped French, then vocabulary and connectors. Bad rows are normalised or dropped individually.

**7.5 Transcriber adapter** · S · Std — replace Gemini-only `transcribeAudio` with a `Transcriber` adapter for audio-capable providers. If none is available, the lesson still completes with a friendly note, and optional timing follows the same rule.

**7.6 One-action flow** · M · Std — one field for a link, file or text; the lesson opens at once and fills in place. Per-part "Réessayer". Remove `AnalysisPanel` and the English "Make this lesson yours" card from `/study`. Keep `/api/analyze` for old callers until 14.2. **From 7.5:** an upload with no text and no way to transcribe still ends in an error box with the dialog open, so give it a note on the opened empty lesson; the creator placeholder « Laissez vide pour la transcrire automatiquement » still promises transcription to learners who can't get it; and a YouTube video with no captions and no audio keeps an English message. **Review gate: try real links (RFI, YouTube, article).**

**7.7 Faster link questions (user, 2026-11-07)** · M · Deep — the clean rerun on quiet Luna: 7 of 7 usable and first content met, but 3 of 7 complete within 3 minutes (median 186 s, slowest 388 s). The questions call takes 118-147 s for 27-33k characters of output, each questions repair about 146 s, and other parts wait up to 60 s behind it in the call queue. Split the big call into smaller ones that run at once, repair only the question that failed, and re-measure on the same 7 links. The target isn't lowered. The link-lesson flag holds until these numbers reach the user. Live Luna only, no paid credits. `/api/ingest` stays as it is until the flag moves (user, 2026-11-07).
- Done when: the same 7 links measured one at a time on quiet Luna, with usable, question quality and repairs not worse than the rerun, and the 3-minute count against its target.

Stage **done when**: all source fixtures pass, a link lesson with one failed part still has questions, and retrying that part doesn't touch the others.

### Stage 8: ElevenLabs

**8.1 Audio provider registry** · M · Deep — `src/lib/audio/`, `AudioProvider` with `quote`, `synthesizeBlock`, `listVoices` for app voices and ElevenLabs. Replaces hard-coded branches at `activity-audio-versions.ts:262,458` and the `eleven_v4` and voice settings values, using config.

**8.2 Resumable blocks** · M · Deep — persist PCM and segments after each block. Retry starts at the first missing block. Mocked test: block 3 of 5 fails, and retry calls the provider only for 3–5.

**8.3 Errors** · S · Std — separate rate limit, no credits, auth, transient and rejected errors, in French, with backoff on transient. Fixes the shared 429 message (`elevenlabs-lab.ts:28`).

**8.4 Reach every listening path** · M · Deep — owner-neutral audio version store for lessons as well as attempts. `/study` lessons with no media can get a voice. Lessons with real audio keep it, with premium voice as an optional alternative.

**8.5 Voix premium flow** · M · Std — learner sees "Voix premium", cost in plain words and a confirm dialog. Credits, stages and Voice Director move to Réglages. Default is set in Réglages, overridable per lesson. **Review gate: one real paid generation only with your approval.** **Speaking options (user, 2026-11-06):** options are voiced by the paid voice, so step 1 plays them instead of the default audio. If the audio is generated before the student selects, generate all options, traps included; if generated after they've selected, generate only the correct ones. Check that step 1 actually uses them. Also from 8.1: the studio opens with the paid voice preselected and generating has no confirm dialog, and a few learner messages still name the service (« Repères de dialogue ElevenLabs invalides », « Audio ElevenLabs invalide », « Eleven v4 · dialogue »).

### Stage 9: Design system

**9.1 Tokens, materials and direction samples** · M · Deep
- New `src/styles/tokens.css` and `materials.css`; components use CSS modules; nothing is added to `globals.css`. Add `--quiz-correct/incorrect/partial` state tokens. `--green` stays as a charcoal alias.
- `skill-appearance.ts` becomes the only skill-colour source, removing duplicates at `globals.css:36165-36177,42980-42995`, `ActivityListeningPlayer.module.css` and `speaking/page.tsx:363,372,381`.
- Done when: **review gate: sample question, results, landing and glass screens in light and dark. Your approval sets the direction for Stages 10–12.**

**9.2 Green sweep** · M · Std
- `scripts/check-green.mjs` reports any green-hue colour, including near-white tints and dark mode.
- Fix real green and tints across the app: `revision.css:4-33`, `#f7faf8`-style values in `globals.css`, `ExamWorkspace.module.css`, `ReadingExamPlayer.module.css`, hero gradients at `globals.css:9397,9460,9470`, `QuizPlayer.tsx:590`, `PracticeRunner.module.css:2,729`, `globals.css:43550-43578,48346-48347`, `ConversationWorkspace.module.css:515`, `AppearanceSettings.tsx:17` "Forêt", `skill-appearance.ts:13` fallback. Reading teal is allowlisted.
- Done when: the script passes, and approved-page screenshots show the same layouts.

**9.3 Graphics set** · M · Std (grown by the user on 2026-11-05, see section 7a; review gate: samples approved first) — one inline SVG set in `src/components/competence/skill-graphics/`, tinted with `currentColor`. Lottie stays for AI and voice moments. At most one gradient.

**9.4 Shared shell** · M · Std — `src/components/competence/`: `SkillLanding`, `SkillSetup`, `GenerationProgress`, `PartialState`, `HistoryList`, based on `app/speaking/SpeakingHome.module.css` and `ControlButton`. Progress uses learner language ("Écriture du texte", "Préparation des questions").

**9.5 Leak removal and errors** · M · Std
- `lib/service-error.ts` becomes a code → French message map.
- Move to Réglages > Diagnostic: `SpeechHardwareStatus`, `SpeakingAudioMenu` engine details, `VoiceRecorder.tsx:872,920,1151,1193-1272`, `AIJobBar.tsx:98-99,127`, `WordQueuePanel.tsx:383-386`, `FullAnalysisView.tsx:424-428`.
- Friendly copy: `ListeningPreparationProgress.tsx:27,32`, `SpeakingActivityPlayer.tsx:626,665`, `LessonCreator.tsx:1065-1073,1104`, `WritingAssistance.tsx:661`, `SentenceLookup.tsx:101-102`, `ui.tsx:24,32,128`, `FreeFlowConversation.tsx:1268,1329,1363,1603`, `ReadingExamPlayer.tsx:444`, `listening/page.tsx:60`, `reading/page.tsx:66,102`.
- Done when: a search finds no provider names, hardware terms or raw errors on learning screens.

### Stage 10: Quiz UI everywhere

**10.1 `QuizShell`** · M · Deep — `src/components/quiz-system/`: one count and progress display, navigation, focus, reduced motion, keyboard (1–4, arrows, Enter), modes `practice-immediate`, `practice-batch`, `exam`, `review`, and the caller's `load/save/grade/finish` adapter.

**10.2 Choice renderer and question layout** · M · Deep — flat layout, skill identity once, real situation box only when one exists (fixes `quiz-question-text.ts:71-73`), full-width rows, audio that doesn't crowd every row, translations and hints kept, correct ARIA. **Review gate: screenshots.**

**10.3 Other renderers** · M · Std — order, match, classify, gap text, build, repeat, legacy typed display; extends `InteractivePracticeAnswer` and `ListeningTaskAnswer`.

**10.4 Shared results and review** · M · Deep — `QuizResults` rebuilt: score once, right, partial and wrong with distinct icons, section breakdown, review list with your answer next to the correct one, "À revoir" and "Tout" filter, format-specific views. Replaces the generic "Ce que vous avez appris" text. **Review gate: screenshots.**

Each mount chunk below moves one caller to the shell, keeping its data behaviour, and deletes its old question UI and results. **Done when**: that mount's e2e passes, and it's verified in the learner's real flow.

| Chunk | Mount | Size | Tier | Care |
|---|---|---|---|---|
| **10.5** | `ScheduledActivities.tsx` | M | Deep | Drafts, leases, global `.revision-*` CSS; remove the `:821` override |
| **10.6** | `RevisionStudio.tsx` | M | Deep | Immediate grading, flashcards |
| **10.7** | `PracticeRunner.tsx` | M | Deep | Studio, writing assistance, grammar dialog keeps width and placement |
| **10.8** | `QuizPlayer` | M | Std | `/api/quiz`, flags, old attempts |
| **10.9** | `ExerciseStudio.tsx`, `EssentialsHub.tsx` | M | Std | AI route, hints |
| **10.10** | `LabPractice`, `EasyNewsStudy`, `DailyFrenchConversation`, `WordCard` quiz | M | Std | Approved word card keeps its layout |

Exam players move to the shell in Stage 13.

### Stage 11: Analyser mes réponses

**11.1 Visual layer, no AI** · M · Deep
- Server endpoint reads stored `generatedJson` (answers and evidence aren't sent to the client before grading) and the learner's answers, tolerating older shapes (`QuizPlayer` parser, `PracticeAnswer.responseText`).
- Views: answer map (each option with your choice, the correct one, and any stored reason), evidence highlight in the source with a listening turn jump (reuse `ActivityWritingEvaluation.tsx:42-72`), sentence diff, order and classification comparison.
- Where the choice wasn't recorded, it says so rather than guessing.

**11.2 AI analysis recipe** · M · Deep
- Generalise `QuizDiagnosis` and `quiz-diagnosis-v2` (`/api/practice/diagnosis`) beyond grammar, as a recipe with partial results per question.
- Output per question: decision path (clue → rule → conclusion), why your choice was tempting, why it fails here, why the right answer works, minimal change where one exists. For correct answers: why your reasoning holds and which trap you avoided.
- Every quoted piece of evidence must match the source exactly before being highlighted. Saved through `PracticeSession` `kind`/`reference`, keyed by question revision and answer.

**11.3 Graphical UI** · M · Deep
- "Analyser mes réponses" on results and "Analyser" per question, only spending AI on click. Decision path as a step diagram, connected evidence highlights, loading per question. **Review gate: screenshots.**

**11.4 Patterns across quizzes** · S · Std
- Results by target or section as a chart, plus recurring error patterns and what to review next. Read the `dataviz` skill before charting.

Stage **done when**: analysis works on old and new attempts in all formats, reopening is instant and free, and a failed question doesn't affect the others.

### Stage 12: Skill screens

Before committing each chunk, put screenshots (light, dark, desktop, phone) in `docs/overhaul/REVIEW/` and **stop for your review**.

| Chunk | Rebuild | Size | Tier |
|---|---|---|---|
| **12.1** | `LessonCreator.tsx` (2296 lines) split into per-skill `SkillSetup` and one source field | M | Deep |
| **12.2** | Listening landing, reading landing, `SkillLibrary`, writing landing | M | Std |
| **12.3** | Orale: `ActivityListeningPlayer`, `ActivityAudioStudio` learner view, player + questions | M | Deep |
| **12.4** | Écrite and lessons: `StudyDesk`, `FullAnalysisView`; text and questions side by side | M | Deep |
| **12.5** | Expression écrite: `WritingEditor`, `WritingAssistance`, evaluation | M | Std |
| **12.6** | Expression orale: landing, `SpeakingScriptMode`, `SpeakingActivityPlayer` and its four stages | M | Std |
| **12.7** | `FreeFlowConversation` (3483 lines): split, rebuild, remove 81 inline styles and indigo/pink gradients | M | Deep |
| **12.8** | `VoiceRecorder` (1346 lines) and `SpeakingLessonSession`: rebuild, remove 53 inline styles | M | Deep |
| **12.9** | Vocabulary and word lists: `app/vocabulary`, its `workspace.css`, word lists and Essentials' screens. Added by the user on 2026-11-07. Needs 10.9 | M | Std |
| **12.10** | Réglages: `app/settings`, `settings/audio-lab`, `AudioSettingsPanel`. Added by the user on 2026-11-07. Keeps 2.5's connection and diagnostic sections and the frost slider. Needs U.5 | M | Std |
| **12.11** | Grammar Studio: `grammar-lab/studio`, `StudioViewer`, `StudioLessonLibrary`, `GrammarPracticeStudio`, onto the system with features kept. Added by the user on 2026-11-07 | M | Std |
| **12.12** | Tableau de bord, the app's « Aujourd'hui » home page. Added by the user on 2026-11-07, as with all of 12.12 to 12.19 | M | Std |
| **12.13** | Planifier (`schedule`) | M | Std |
| **12.14** | Mes progrès (`progress`) | S | Std |
| **12.15** | Activités list (`flashcards`), around the quiz 10.5 moved | M | Std |
| **12.16** | Grammar library and lesson pages | M | Std |
| **12.17** | Daily French, Actualités and Analyse de texte: their screens, around the quizzes 10.10 moved | M | Std |
| **12.18** | Import, search, the selection toolbar, error and 404 pages | S | Std |
| **12.19** | Mini and full word cards: a pass onto the one language, keeping what the user approved unless they choose otherwise. Coordinate with 12.9 | M | Deep |

**H.1 Word hover lookup (user, 2026-11-08)** · M · Deep — moved into 2.0 from the later list by the user: better meaning in context, faster and steadier. Measure first, on real sentences: time to show a meaning, how often it's wrong for the context, failures. Set targets before reading, then fix. The popup itself wasn't asked to be redesigned and links-to-learning weren't picked; it still ends on the one design language with 12.19. Live Luna only, no paid credits. Live copy for the user to try.
- Done when: the numbers beat today's on the same sentences, against the targets, and the user has tried it.

**12.21 Real liquid glass, in chosen places (user, 2026-11-08)** · S · Std — needs 12.20. "we can definitely add it at places u mentioned not everywhere we have frosted, lets put it on 12.x but with an option to disable it." Use `LiquidGlass`, real bending with a bright rim, on: the compact menu's corner circle, the full sidebar's edge if it holds up, the bottom row when no reading text is behind it, and small marks and badges on home. Not on panels: those stay frost. The 5 Nov rule stands: no bending behind reading text, no large bending panels on real screens; the sidebar's edge is the one test of that, and it goes to the user live. A setting in Réglages, Apparence turns bending off, leaving blur and the rim, as other browsers already get. Tried live on the review copy, and contrast measured.
- Done when: the user has tried each place live, the setting survives a reload and applies before first paint, and bending never sits over reading text at any row position.

**12.20 The sidebar (user, 2026-11-07)** · M · Deep — "remake the side bar properly it doesnt fit now wiht the new ehtmeing and icons and animation and liquidglass etc." Samples first, on the design standard below. The theme toggle and Réglages stay in Profil, as the user confirmed. Needs 12.12.

**Design standard: colour wash and glass, each screen with its own identity (user, 2026-11-07), for every Stage 12 and 13 chunk and 14.0:** "i like the way we made the homescreen with colours in background etc. and liquid glass cards etc, lets use that design stadard for other screens ... with its own twitst i dont meant ot make it same, but we need to use similar philosophy and elements. each activity can have its unique intdentity or each tab/ feature can have its unique indetnity." 12.12 builds the shared page wash and glass surface in the design system, with each screen's or skill's identity as tokens, not one-off styling. The Réglages setting that turns glass into white cards applies app-wide. Screens differ on purpose but share the philosophy: clean and calm, no fancy graphics, motion only on change, text contrast measured on the wash, frost rather than bending behind reading text, no green except right answers. Big screens (home, Planifier, landings, Activités, progress) get samples and the user's pick first; small pages a clean pass with shots. **Animations (user, 2026-11-07):** "reusing anitmaitons and creating anitmations is also imporatnt." Every screen reuses the app's animation set (`animations.ts`, `motion.css`, the Lottie set) and creates new ones where a moment deserves it, added to the shared set so others can use them, in flag colours through `--aura-*`, respecting reduced motion, nothing looping while idle. Shots can't show this, so chunks with new motion bring a short video. **Competence washes (user, 2026-11-07):** during an activity or on a tab of one skill, the wash takes that competence's colour from `skill-appearance`, softly; home and screens with no one skill keep the flag wash.

**Whole-app streamlining (user, 2026-11-07), for every Stage 12 chunk and 14.0:** cover all the pages, "basically everything and anything", so there aren't different styles of buttons, icons, colour system or design. This overrides the "keep, moved onto the system only" list in section 7a: kept screens get a real pass too. No screen is left out, every file a chunk owns ends at zero in `check:design`, features stay, and each chunk's shots come to the user.

**Stage 10 close: full browser suite (user, 2026-11-07, moved 2026-11-08)** · S · Std — the whole browser suite with retries off, and fix what it finds. **Moved by the user, 2026-11-08:** "lets do the test after we are fully done with all the chunks and merge it for me to try, so when i am trying u can do the tests." It no longer gates Stage 12. Each chunk still runs its own specs and full checks at merge. Seven runs on 7 to 8 Nov found and fixed real bugs; what's open is in PROGRESS.md. Done when: after all chunks, 0 failures, each skip named, flaky tests traced, while the user tries the merged app.

If 12.7 grows, split it by conversation setup, transcript and controls, each as its own chunk.

### Stage 13: Exams

**13.1 Exam format and score source** · M · Deep
- `src/lib/exams/formats/`: versioned TCF and TEF specs (sections, question counts, timing, task types) and score tables as data, replacing constants in `exam-scoring.ts` and `competency-exam.ts`.
- Check each value against official sources, starting with the IRCC page at `exam-scoring.ts:11`. Record the source and date beside the data. Anything that can't be confirmed is listed, not guessed.
- Done when: **review gate: you see the format table and any open questions.**

**13.2 One session engine** · M · Deep
- `src/lib/exams/session/`: one server-side state machine for start, sync, save, navigate, listen, audio-ended, interrupt, advance and finish, merging `api/exams/session/route.ts`, `api/reading/exam/session/route.ts`, `exam-attempt.ts` and `reading-exam-session.ts`. Keeps storage in `PracticeSession` with a versioned state.
- Both routes become thin adapters at first. Keys stay on the server until the session ends.
- Done when: new tests cover each action, resume after restart, expired deadlines, and reading old in-progress and finished attempts.

**13.3 One timer** · S · Std
- Rebuild `PracticeTimer` as one component. The server owns time for both modes, so practice time no longer lives only in `localStorage`; any existing saved value is copied once. Practice can pause, simulation can't. Quiet time warnings, reduced-motion support, and a fix for the stale label at `PracticeTimer.tsx:102`.
- Done when: tests cover hidden tab, reload, expiry and pause rules.

**13.4 Scoring** · M · Deep
- `src/lib/exams/scoring/`: pure, versioned functions using 13.1 data, with one entry point and a stored `scoringVersion`. Keep the honest ranges and "insufficient" states. Review the ability model (`exam-scoring.ts:145-155`) and the expression anchors (`:188`), changing them only with stated reasons in `PROGRESS.md`.
- Add breakdowns per section and level, without implying official accuracy.
- Done when: fixtures pin expected results, and old attempts display their stored score unchanged.

**13.5 Comprehension generator** · M · Deep
- A recipe replacing `api/exams/generate` comprehension and `api/reading/exam/generate`, plus `api/exams/from-source`: format-driven level spread, documents, then questions. Keeps the independent solver (`reading/exam/generate:122`, `exams/generate:287`) as a required check. Listening uses `server/exam-audio.ts` through the audio registry.
- Done when: eval passes with zero critical defects, and level distribution matches the spec.

**M.1 Measure writing marking (user, 2026-11-07)** · M · Deep — before 12.5 and 13.6. Four separate markers judge writing (practice, free writing, written activities, exams), none ever measured, so one text could get different levels. Measure consistency, planted errors caught, false corrections, level accuracy against a stated reference, agreement across markers, and whether corrections and next steps help. Method and proposed targets committed before any read. Live Luna only, no paid credits. No change to how the app marks.
- Done when: the user has the numbers per marker against the targets, with real examples, and chooses the targets for M.2.

**M.2 One writing judgement (user, 2026-11-07)** · M · Deep — after the reset, needs M.1. One shared core for level and criteria, each screen showing what it needs, so a text gets one level everywhere; fixes from M.1's findings; old saved corrections keep opening; recurring writing mistakes reach Analyser and Mes tendances, which skip writing today. The oral exam shares the exam route and needs its own check.
- **User's choices after M.1 (2026-11-08):** targets: same level when re-marked 90%, faults caught 90%, false errors at most 15%, within one level 90%, same level across screens 80%. Practice's structure with Free's way of judging level; the target level leaves the judgement. An off-topic text gets a low score, as an exam would, with a plain line saying it's off-topic and what level the language shows. Range widening when tasks disagree is decided here, from these numbers. Fix Activity's stored level, Exam's connector misses and unstable labels, and its refused replies. The user is checking the TCFLE-8 corpus at `france-education-international.fr/corpus`; if they save it to `fp-work\m1-data`, use it locally for the level check, never in the repo. Findings: `docs/overhaul/M1-writing-marking-report.md` on M.1's branch.
- Done when: re-measured on M.1's method against the user's targets, and the user has the numbers.

**13.6 Expression generator and evaluation** · M · Deep — uses M.2's core for written tasks.
- Writing and speaking exam tasks as recipes using the task catalogues. Move `api/exams/evaluate` and `api/exams/turn` onto the provider layer with typed errors and partial results. Keep `api/exams/record`.
- Done when: a failed evaluation never loses the learner's writing or recording, and can be retried alone.

**13.7 Comprehension player** · M · Deep — `ReadingExamPlayer` (1118 lines) and the comprehension side of `CompetencyExamPlayer` (1385) move to `QuizShell` `exam` mode with the 13.2 engine. Keeps flags, evidence highlight after the session, and audio rules.

**13.8 Expression player** · M · Deep — the writing and speaking side of `CompetencyExamPlayer`, split out and rebuilt. Keeps prep phases, recording and turns.

**13.9 Library, results, history** · M · Std — `app/exams/page.tsx`, `ExamLibrary`, `ExamResults`, `ExamHistory`, `AttemptHistory`, `use-exam-generation.ts`. Results gain the shared review list and Analyser after the session ends. **Review gate: exam screens, including a keyboard-only and timer-expiry run.**

Stage **done when**: no answer key reaches the browser before a session ends (checked by a test that inspects responses), a server restart loses nothing, and old attempts still open.

### Stage 14: Finish

**14.0 Whole-app design walk** · L, split by screen group · Std — added by the user on 2026-11-07. After Stages 10, 12 and 13, walk every route in light and dark at 1440 and 390 px, including popups, empty, loading and error states. Anything off the system is fixed, not listed. Shots go to the user by group. No new features and no feature removed.
- Done when: `check:design` is at zero in `colour-literal`, `backdrop-filter`, `raw-button`, `direct-icon`, `ai-icon` and `inline-colour` outside the system's own source files, with any exception named and approved by the user; and a **token swap test** passes: changing the shared tokens for colour, radius, type, material and motion changes every route's look, with nothing left behind. That test stays in the suite, so a later redesign can be done from the shared system.

**14.1 Whole-flow check** · M · Deep — runs after 14.2a, so it checks the final code. Full test suite, full live eval, hue check, leak search, e2e across all skills, screenshots across themes and widths. Fix findings or list them.

**14.2 Remove old code** · M · Std — after an import check: flags set to v2, old pipeline paths, `validateFreshExercise`, `activityRepairPrompt`, the old players, results, exam routes and timer, unused `/api/analyze` UI paths, `PronunciationLab`, `ReadingGenerator`, `WritingGenerator`, `GuidedSpeakingLesson`.
- **Dead files and leftovers sweep (user, 2026-11-06):** also find anything else no longer needed: unused files, components, scripts, styles, dependencies and temporary leftovers from the overhaul.
- **Working functions stay.** Nothing goes on "looks unused". Each removal needs evidence that nothing reaches it: no imports, routes, scripts, tests, dynamic loads or string references. Code that reads old saved content stays, so old lessons and attempts keep opening.
- **The user approves first.** Show the list of proposed removals, each with its evidence, before anything is deleted. Nothing under `data/`, no database and none of the user's files is in scope.
- **Small batches.** Remove in separate commits that can each be reverted, with unit tests, typecheck and build after each batch, and the full browser suite before moving to 14.3.

**14.2a `globals.css` cleanup** · M · Std — added by the user on 2026-11-07. After 14.2's removals, take out or move every remaining hard-coded colour and one-off rule in `globals.css` (about 2,770 colours on 2026-11-07), keeping only what the shared system owns. Each batch is a separate commit, with before and after shots on the screens that used those rules. Nothing a learner sees changes except by the user's approval. Needs 14.0 and 14.2.
- Done when: `globals.css` holds no hard-coded colour, and the token swap test still passes.

**14.2b Browsers and screen reader (user, 2026-11-07)** · M · Std — one pass in Firefox, in Safari or WebKit (Safari can't run on Windows directly; say what was really used), and with a screen reader on the main flows, including the shelf's controls inside popups. Fix findings or list them for the user. Runs before 14.1.

**14.2c Real failure drills (user, 2026-11-07)** · M · Deep — a real provider failure, a real crash and restart, and a real usage limit, on Luna, no paid credits. Each shows what the learner sees and that nothing is lost. These have been unverified throughout. Runs before 14.3.

**14.3 Switch rehearsal** · S · Deep — **Schema (checked on a copy of the real database, 2026-11-07):** use `prisma db push --skip-generate`, not `prisma migrate deploy`. The real database records only 1 of 9 migrations, so deploy stops at "table already exists". Push added U.6's `queueRank` and the new tables, and no existing row count changed. Without `queueRank` no job can be claimed, so this must run before the new code does, at 14.4 too. Take a **fresh** backup of your real `dev.db` and audio; merge the latest `main` into the branch; run the schema push on a copy; check saved lessons, attempts, progress and audio open correctly.

**14.4 Switch, only when you say so** · S · Std — back up, merge into `main`, apply the additive schema, check your real data. Remove the worktree, removing any data links first. Consolidate `CHANGELOG.md` and prepare a release only if you ask.

### Later: not scheduled

**15.1 Student profiles and their data** · size not estimated · Deep — real student profiles, linking data to a profile, uploading it and removing it, plus per-student reports such as which features a student uses most and where they run into the most errors. Needs 6.0's profile ID. Data stays on the device unless the student chooses to upload it, removing a profile's data really deletes it, and uploads never include prompt or reply text. The app has no server to receive uploads today, so settle that, consent and deletion before building this.

## 9. Verification reference
- **Unit and fixtures:** normal isolated suite. `npm run test:e2e -- <spec> -g <test>` for browser tests. No preview server unless you ask.
- **Existing tests to keep green:** `tests/activity-generation.test.ts`, `tests/ai-request-queue.test.ts`, `tests/reading-generation.test.ts`, `tests/scheduled-activities.test.ts`, `tests/scheduled-activities-storage.test.ts`, `tests/listening-activities.test.ts`.
- **Live eval:** opt-in with a budget, at low parallelism, because it uses your shared Codex quota.
- **Isolation:** at the start of each stage, confirm the study folder's `HEAD` and `git status` haven't changed from this work.
- **Screenshots guard** grammar, word card, Planifier, dashboard and vocabulary layouts.

## 10. Risks
- **Size:** about 79 chunks, so this is a long project. Budget is managed by stopping at any chunk boundary. The stage order delivers working generation before visual work.
- **Exam accuracy:** wrong formats or score tables would mislead your exam preparation, so 13.1 checks official sources and scores stay labelled as estimates.
- **Exam test coverage:** I found no dedicated exam test file by name, though exam terms appear across existing tests. Stage 13 adds tests before replacing behaviour.
- **Parts can lose coherence:** questions always receive the final document, and the assembled result is checked.
- **Low reasoning can reduce quality:** defects are tracked per stage, and config raises a stage without code changes.
- **CLI limits or flag changes:** the semaphore backs off, and a contract test plus "Tester la connexion" show failures clearly.
- **Shared CSS:** `.revision-*` and `globals.css` selectors span pages, so screenshots guard each sweep.
- **Branch drift:** merge `main` in if it changes. Your data keeps growing on `main`, so 14.3 rehearses on a fresh copy.
- **Targets and sizes are estimates** until Stage 1 produces real numbers.

## 11. Out of scope
Logins and roles; multi-process workers. **Changed by the user on 2026-11-07:** Grammar Studio and the full `globals.css` cleanup are now in scope, see 12.11 and 14.2a.
