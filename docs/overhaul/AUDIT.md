# AI systems audit and merge plan

Date: 2026-11-05. Code read at commit `2ca5d16d` (branch `claude/competences-overhaul`, after Chunk 5.4). Saved data read from the study app's database, opened in read-only mode, up to 2026-11-05 09:56 UTC. Nothing was run against AI or audio, and only this file was written.

**How to read the labels**
- **[M]** measured from saved data or eval reports.
- **[C]** read from the code.
- **[I]** inferred: my judgement from M and C, not proven.

---

## 1. The short version

**Why generation is slow and fails.** The model is rarely unavailable and the queue is rarely the hold-up. The time goes on a loop: the app writes a whole activity, an AI reviewer rejects it, and the whole activity is rewritten and reviewed again.

- For activities the learner starts, only **28%** of the time is the first draft. **27%** is review and **44%** is rewriting [M, approximate].
- Reviewers reject **80%** of what they see, and **77%** of already-repaired versions [M]. So the loop often doesn't settle.
- **39%** of activity generation time went on runs that ended with nothing [M].
- About **1 in 3** learner-started activities failed (36 of 109), and **5 of 18** still have since 30 October [M].
- Queue waiting is about **3%** of AI time [M]. Merging queues won't make anything faster by itself. It is worth doing for reliability, Stop, and knowing what happened.

**The 43% "unnamed" requests are not a blind spot.** All 798 can be identified from their saved prompts [M]. They are mostly background preparation, which saves one row per AI call instead of one row per job. The real blind spot is different: those rows can't record whether the activity finally succeeded, so failure rates for background preparation can't be counted.

**What to merge first:** one gateway that every AI call passes through, old queue and new engine alike (section 11, chunk 5.5). Today the new engine skips the call limit, the learner-first rule and timing records [C]. Every other merge needs the gateway's numbers to prove it worked.

**Decisions needed from you** are at the end of section 11.

---

## 2. Evidence and its limits

| Source | State |
|---|---|
| Study app `prisma/dev.db` | Opened with `mode=ro`. 1,822 saved requests from 20 Oct to 5 Nov, plus 2,422 saved AI replies (checkpoints) |
| `data/telemetry/generation-calls.jsonl` | **Not present** in either folder. The study app's version (1.7.10+20) predates it, and this branch's real runs used throwaway databases |
| `data/eval-reports/` | Present. Baseline numbers come from `BASELINE.md`; the 5.3 question runs from `PROGRESS.md` |

**Checking the starting point.** Confirmed: of the 1,744 rows marked deleted, 758 have no feature (43.5%). Including live rows it is now 798 of 1,822 (43.8%). Saved errors: 78 of 1,822 (4.3%) [M].

**What this data can't show**
- **One learner, 16 days.** The study app's code also changed during this time. Some errors below are already fixed on this branch; I say so where I checked.
- **Failures are undercounted.** Retry deletes the saved error (`request-queue.ts:245`) [C]. Clearing the list overwrites the status with `deleted` (`:220`) [C]. So 1,744 of 1,822 rows no longer show how they ended. 29 rows have neither an end time nor an error, so they were stopped or lost in a restart, and I can't tell which [M].
- **Validation failures that later repairs fixed** leave no error row. I counted them from the saved prompts and replies instead.
- **Timing inside a multi-call job** is the gap between saved replies. That is accurate for one call after another, and approximate where calls ran side by side (grammar parts).
- **Zero recorded use in this window:** `/api/tutor` chat, `/api/quiz/generate`, `/api/reading/*`, `/api/speaking/*`, `/api/exams/*`, `/api/lookup`, `/api/practice` generation. These routes are all queue-wrapped, so use would have left a row [C, M]. Their error rates are unknown, and everything said about them is from code.
- **Not checked:** real provider behaviour beyond the baseline, `gemini-cli` and API providers (41 Gemini rows only), whether reviewers' rejections were correct at scale (I read a random 18), and exam accuracy.

---

## 3. Every AI path

Almost everything calls `generate()` in `src/lib/ai/client.ts`, which runs the provider through the queue's slot gate. So every path below can be stopped at the provider level, unless noted. There are 131 `generate(` call sites and 37 `generateValidatedJson(` uses [C]. 69 of 151 API routes are wrapped in `withAIQueue` [C].

"Job row" means the route is wrapped: one queue row, with all its calls and saved replies under it. "Per call" means it isn't: each call becomes its own "Génération IA" row.

### Generation

| Path | Entry point | Prompt source | Validation and repair | Retries | Failure handling | Queue |
|---|---|---|---|---|---|---|
| Activities: reading, writing, speaking, vocabulary, listening; planned, custom, new version | `POST /api/scheduled-activities` → `generateActivityAttempt` (`scheduled-activities.ts:706`) | `activity-content.ts`, `listening-content.ts`, `speaking-*`, `thread-context.ts`, plus inline text | `validateFreshExercise` (`:963`, about 215 lines), then an AI review. Repair resends the whole document (`activityRepairPrompt`, chosen by regexes) | Up to 6 rounds (`activity-generation.ts:80`); each review up to 3. Measured maximum 20 calls | Fails after 6 rounds. Quality-only issues ship at 4 minutes, but correctness issues never do | Job row |
| Grammar activity | Same, → `generateGrammarActivity` (`grammar-activity-workflow.ts:252`) | `grammar-sections.ts` | Writes each part, then one combined "edit and check" call per part; shared checks | 2 tries per part | 90s per call, 150s+ overall (`scheduled-activities.ts:958,1185`). A failing part may be dropped | Job row |
| Prepare-ahead | `POST /api/scheduled-activities/prepare` → `prepare-ahead.ts:74` (from `ScheduleView.tsx:161`) | As activities | As activities | 2 failed runs per activity | Failures only in an in-memory report, never saved | **Per call** |
| Listening extras | Factual source and audit (`listening-factual-source.ts`, inline audit at `scheduled-activities.ts`) | Inline | Audit up to 2 tries; a negative verdict triggers an author repair | As above | Planned falls back to dialogue; custom fails | Inside the activity |
| Link lesson analysis | `POST /api/analyze` | `lib/ai/prompts.ts` | `analysisSchema`, alignment, `saveAnalysis` all-or-nothing | 1 repair, whole document | "Analyse incomplète"; source kept | Job row |
| Lesson creator: reading | `POST /api/reading/generate` | Inline | Schema, 1 repair, 1 expansion | 2 extra calls | Error shown | Job row |
| Lesson creator: writing | `POST /api/writing/generate` | Inline | Schema only | None | Error shown | Job row |
| Lesson creator: speaking | `POST /api/speaking/generate` | Inline | Schema; opening practice is optional | None | Opening failure tolerated | Job row |
| Audio-file lessons | `lib/ingestion/audio-uploader.ts` | Inline | Basic | None | Gemini only (Stage 7.5) | Inside its route |
| Grammar lessons, old | `/api/grammar/generate`, `[id]/regenerate`, `[id]/examples`, `[id]/ask`, `analyze-topic` | Inline, `generated-content.ts` | Schema | Own loop (`grammar/generate:46`) | Error shown | Job row |
| Grammar quiz | `/api/grammar/[id]/exercises` → `quiz-review.ts` | Inline | Integrity check, AI review, repair | 3 review passes | Nothing saved on failure | Job row |
| Grammar Lab and Studio | `/api/grammar-lab/*`, `lib/grammar-lab/*` | Inline, `studio-generation.ts` (629 lines) | Plan → lesson → checks → review → span and plan repairs | Several nested validated blocks | Failed rows can restart from the rejected block | Job row, plus 46 per-call rows on 26–27 Oct [M]; none since |
| Quizzes | `/api/quiz/generate`, `/api/quiz/explain` | Inline | Schema, 1 repair | 1 | Error shown | Job row |
| Revision and practice | `/api/practice` → `lib/revision.ts:346` | Inline | Schema, `validateInteractiveQuestion` | None | Error shown | Job row |
| Vocabulary exercises and quizzes | `/api/vocabulary/exercise`, `/quiz`, `/essentials`, `/pack` | Inline | Schema, interactive check | None | Error shown | Job row |
| Course plan | `/api/schedule/*` → `schedule/generation.ts:339` | `schedule-prompt.ts`, `curriculum-generator.ts` | Schema | 2 tries per batch | Error shown | Job row |
| News, daily French | `/api/easy-news/*`, `/api/daily-french/generate` | Inline | Schema | None | Error shown | Job row |
| Text analysis | `/api/text-analysis` → `server/text-analysis.ts:125` | Inline | Per-chunk schema | 3 tries per chunk | Chunk status saved | **Per call** |

### Words

| Path | Entry point | Prompt source | Validation and repair | Retries | Failure handling | Queue |
|---|---|---|---|---|---|---|
| Word card | `WordQueuePanel` → `/api/vocabulary/queue` → `word-add-queue.ts`, which imports and calls the POST of `/api/vocabulary/search` (817 lines) | Inline at `:646` | Zod plus verb checks; repair rewrites the whole card | Up to 2 (`:699`) | Word job fails; retry reuses saved stages | **Two queues**: `word_add_queue` owns an `ai_request_queue` child |
| Word series | `/api/vocabulary/daily` | Inline | Schema, duplicates, required words | 1 replacement; batches stop after 3 stalls (`:286`) | Draft kept in `vocabulary_series_draft` | Job row |
| Card updates | `/api/vocabulary/updates`, `/enrich`, `/random`, `/family/save` → `vocabulary-jobs.ts`, `vocabulary-cards.ts` | `vocabulary-cards.ts` | Per-card checks | Up to 5 (`jobs:311`), plus 2+2+2 in `cards:153,218,325` | Own job kind, pausable | Job row inside its own tracker |
| Hover lookup | `InteractiveText.tsx:247` → `GET /api/vocabulary/search`, `GET /api/text-analysis/word` | **No AI on hover** [C]: dictionary, morphology and saved words, with a 60s browser cache (`hover-lookup-cache.ts`) | n/a | n/a | "Recherche indisponible" | None, correctly |
| "Dans cette phrase" | `/api/vocabulary/context` → `word-context-help.ts` | Inline | `generateValidatedJson`, saved as `word_context_help` | Default 3 | Error shown; replies reused from the saved copy | Job row |
| Translation, examples | `/api/vocabulary/translate`, `/sentences`, `/text-analysis/word` | Inline | Schema | None | Error shown | Job row |

### Conversation and marking

| Path | Entry point | Prompt source | Validation and repair | Retries | Failure handling | Queue |
|---|---|---|---|---|---|---|
| Tuteur IA | `TutorChatView.tsx:358` → `/api/tutor` | Inline, long | Free text; tries JSON first | None | Error appears as a chat message | Job row. History in `localStorage`, last 8 messages sent |
| Mini tutor | `SmartTutor.tsx` (in the root layout) → `/api/tutor` with `compact` | Inline | Free text | None | Error in chat | Job row; `task` ignored (bug 7) |
| Tutor suggestions | `/api/tutor/suggestions` | `tutorSuggestions.ts` | Schema, static fallback | None | Falls back to static suggestions | Job row |
| Learning help | `/api/learning-help` → `learning-help.ts` | Inline | Validated, saved | 2 tries | Error shown | Job row |
| Writing correction | `/api/writing`, `/writing/free` → `writing/generate-evaluation.ts` | `writing/*` | Validated, evaluation rules | Default 3 | Text kept; marked failed (2 of 27 saved) | Job row |
| Writing help | `/api/writing/assist` | Inline, `writing/*` | Validated | Default 3 | Saved per request in `WritingAIRequest` | Job row |
| Activity marking | `scheduled-activities.ts` (`answer-grading`), `/api/practice/diagnosis` → `quiz-diagnosis.ts` | Inline | Validated | 2–3 | Error shown | Job row. After 5.4, click answers use no AI; old typed rows still do |
| Speaking notes | `speaking-notes.ts` | Inline | `checkSpeakingNotes` | Validated | Error shown | Job row or per call (5 rows per call [M]) |
| Speaking, free conversation | `/api/speaking/conversation` | Inline at the route | Schema | Always Gemini, then a made-up reply (bug 3) | **Never reports failure** | Job row |
| Speaking, evaluation and coach | `/api/speaking/evaluate`, `/coach-tips`, `/suggestions`, `/pronunciation-test/generate` | Inline | Schema | None | Error shown | Job row |
| Exams, generation | `/api/exams/generate` (425 lines), `/api/exams/from-source`, `/api/reading/exam/generate` | `competency-exam.ts`, inline | Own validators, then an **independent solver** | Nested loops at `exams/generate:28,209,225,341`; `reading/exam` 3 + 1 rewrite | Earlier batches kept | Job row |
| Exams, marking and turns | `/api/exams/evaluate`, `/api/exams/turn` | Inline | Schema | None | Error shown | Job row |

### Audio and plumbing

| Path | Entry point | Notes |
|---|---|---|
| Voice Director (AI) | `audio/versions/route.ts:92`, `activity-audio-versions.ts:409`, `news-audio.ts`, `/api/easy-news/audio/direct` | Reused schema via `generateValidatedJson`; **per call** on the activity route (31 rows [M]) |
| ElevenLabs, app voices | `activity-audio-versions.ts:423`, `elevenlabs-lab.ts`, `ttsWorker.ts` | No text model, not in the AI queue. Own job map and receipts. Paid only on click [C] |
| Request queue | `src/lib/ai/request-queue.ts` (797 lines) | Stores jobs in `PracticeSession`. Saves each reply and replays on retry. Limits jobs and calls, with learner jobs first. Pause, stop, delete, retry. Waiters poll the database every 100–250ms [C] |
| Old provider layer | `client.ts`, `local-cli.ts` | `client.ts` is now a thin layer over the new adapters. `generateWithCli` and `extractCliResponse` are only used by tests and `scripts/codex-spike.mts` [C] |
| New provider layer | `src/lib/generation/providers/` | Typed errors, cut-off detection, per-provider call limit, config. Used by every path through `client.ts` |
| New engine | `src/lib/generation/{engine,runner,api}`, tables `GenerationJob`, `GenerationPart` | Allowlist empty; **nothing in the app can start it yet** [C]. Calls `provider.complete` directly (`engine/run.ts:59`) |

---

## 4. Where errors come from

### Failures by feature [M]

| Feature | Requests | Errors saved | Rate | Notes |
|---|---:|---:|---:|---|
| Activity generation, learner-started | 109 | 36 | **33%** | 31 of 104 without the old ID bug. 5 of 18 since 30 Oct |
| Grammar Studio, new lesson | 38 | 17 | **45%** | All on 26–28 Oct; 0 of 5 since |
| Link analysis (`/api/analyze`) | 2 | 2 | 2 of 2 | Far too few to state a rate |
| Practice diagnosis | 3 | 2 | 2 of 3 | Both Gemini 503 |
| Word series | 268 | 9 | 3.4% | 6 are one bug (bug 2) |
| Word card | 310 | 5 | 1.6% | |
| Writing help | 28 | 1 | 3.6% | |
| Writing correction | 15 | 1 | 6.7% | Pasted invalid JSON |
| Other named features | 251 | 2 | under 1% | Includes 123 activity marking and help rows, with no errors |
| Background rows (per call) | 798 | 3 | n/a | These rows can't record a whole job's failure |

### Failures by type [M]

Classified by matching the saved error text; the groups are mine.

| Type | Total | Share | Activity generation | Studio | Word series and cards |
|---|---:|---:|---:|---:|---:|
| App rule on the content (missing word, wrong format, overlapping highlights) | 23 | 29% | 4 | 10 | 8 |
| AI reviewer rejected and repairs ran out | 17 | 22% | **15** | 1 | 0 |
| Provider, connection, limit (503, usage limit, timeout, `fetch failed`) | 14 | 18% | 3 | 4 | 1 |
| Shape check on the reply (bad enum, wrong count) | 11 | 14% | 7 | 2 | 2 |
| App bug | 9 | 12% | 5 | 0 | 3 |
| Malformed or incomplete reply | 3 | 4% | 1 | 0 | 0 |
| No source found | 1 | 1% | 1 | 0 | 0 |

**Plain reading:** 54 of 78 errors (69%) are the model's content failing a check. Provider trouble is 18%. In activities, it's 27 of 36 (75%), and only 3 are the provider.

Already fixed on this branch [C]: the five `requestId` errors, `EBUSY` losing a finished reply (`cli-provider.ts`), the two `reading 'has'` errors (hot reload, 20 Oct only, inferred), and `fetch failed` at 300s (`local-route-request.ts`).

### The reviewer loop, the biggest source [M]

| Reviewer | Saw | Rejected | Rate |
|---|---:|---:|---:|
| Activity editorial, first look and later looks | 119 | 95 | 80% |
| Listening quality check | 34 | 30 | 88% |
| Grammar quiz review | 13 | 10 | 77% |
| Studio lesson review | 21 | 15 | 71% |
| **All** | **187** | **150** | **80%** |

- **First looks are rejected 84 of 100 times, and looks at a repaired version 41 of 53 (77%).** The re-review prompt tries to stop the target moving (`editorialReReviewGuidance`), but a repair rarely gets through.
- **72 of 93 repair rounds (77%) were triggered by an AI reviewer**, not by a code check.
- **Half the "must not ship" verdicts weren't chosen by the reviewer.** Of 95 editorial rejections, 21 said critical, 28 said not critical and 46 gave no value. Missing means critical (`activity-editorial.ts:61`), so those 46 can never ship.
- Listening rejections: missionFit 25, answerSupport 15, levelFit 7, deliveryFit 2, freshSituation 0.

**Are the rejections fair?** I read a random 18 [M, small sample, my judgement]:
- About 7 were real defects: a French error, a second defensible answer, a question pointing to something absent.
- About 7 were **contradictions in our own instructions**, such as a mission asking for "une note de synthèse" while the activity's contract allows only click formats. No repair can fix those, so they use up all six rounds.
- About 4 were arguable.

So review is doing real work, which fits your decision to require it, but it's built in a way that wastes time and blocks too much.

### How much the 43% limits this

Very little for counting calls, and quite a lot for one thing [M]:

- **All 798 were identified from their prompts:**

| Kind | Rows |
|---|---:|
| Planned activity drafts | 214 |
| Grammar part edit-and-check | 208 |
| Activity editorial review | 121 |
| Activity repair | 93 |
| Listening quality check | 35 |
| Voice Director | 31 |
| Studio lesson review | 21 |
| Quiz review | 13 |
| Grammar lesson writing | 12 |
| Custom listening drafts | 7 |
| All other kinds (9) | 43 |

- About 700 are background preparation, from at least 60 runs, so about 12 calls per run. None of the draft, part, review or repair rows I tested falls inside a learner-started activity job.
- **What is lost:** whether a background run finally worked. Failures only go to an in-memory report (`prepare-ahead.ts:97`). 41 preparation attempts survive of 60 runs. The other 19 could be failures or removals; I can't tell.

---

## 5. Where time goes

### By feature [M]

Total AI work recorded: **21.4 hours** over 16 days.

| Feature | Rows | Hours | Share |
|---|---:|---:|---:|
| Grammar Studio and Lab | 87 | 7.88 | 37% |
| Activity generation, learner-started | 109 | 4.76 | 22% |
| Activity generation, background (includes 27 grammar-quiz rows) | 727 | 4.28 | 20% |
| Vocabulary (cards, series, context) | 627 | 3.24 | 15% |
| Everything else | 272 | 1.21 | 6% |

Learner-started activities [M]: when they succeed, **P50 93s, P90 310s**. When they fail, P50 157s, longest 522s. About 6 calls per request (5.0 on success).

### Inside a learner-started activity [M, approximate]

| Step | Calls | Time | Share | Average |
|---|---:|---:|---:|---:|
| First draft | 97 | 4,643s | 28% | 47.9s |
| AI review | 295 | 4,497s | 27% | 15.2s |
| Repair or rewrite | 254 | 7,213s | 44% | 28.4s |

That's 3 reviews and 2.6 rewrites for every draft. Grammar's combined edit-and-check calls count as "repair" here, so the repair share is slightly overstated.

Inside background runs [M]: repairs resend a **39,000-character** prompt and take **32s** (P50) to return a whole **6,400-character** document. A review takes 12–15s and returns 400–800 characters. Drafting takes 13.9s P50.

Grammar Studio [M]: rewrites are 96 of 185 calls and **15,794 of 20,415 seconds (77%)**, at 165s each, mostly `high`. P50 218s, P90 1,112s.

### What is *not* the hold-up

- **Queue wait: 2,280 seconds over 1,303 single-call rows**, about 1.75s each and about 3% of the total [M]. Most of it is a few spikes (maximum 233s).
- **Running at once:** 18.1 busy hours, of which only 2.2 had more than one row active [M]. So the branch's limit of 2 Codex calls (`defaults.ts:73`) should rarely bite, except in preparation bursts and grammar parts [I].
- **Process start** is small: 0.2–0.45s to the first events (`BASELINE.md` section 4).

### Speed wins, ranked

Estimates overlap, so don't add them. Each one needs its measure from section 11.

| # | Change | Evidence | Estimated effect [I] |
|---|---|---|---|
| 1 | **Repair only the failed question**, not the whole document, at most 2 rounds | Rewrites are 44% of activity time and 77% of Studio time [M] | Activity time down about 30% |
| 2 | **One bounded review** with a closed list of blocking faults, and fix the mission/format contradictions | 3 reviews per draft, 77% still rejected [M] | Time down about 15–20%, failures down sharply |
| 3 | **Ship without a question that can't be fixed**, if enough remain | 39% of time went on runs that produced nothing [M] | Most of that time becomes results |
| 4 | **Grammar Studio** on the new repair, at lower reasoning. *Your decision; the plan excludes it* | 37% of all AI hours [M], but only 5 uses in the last 7 days [M] | Large for Studio; nothing for activities |
| 5 | **Show parts as they finish**, since Codex can't stream (`BASELINE.md` section 4) | Today first content equals complete time | Waiting feels shorter; total unchanged |
| 6 | **Reasoning levels.** Already mostly done: this branch moved checks and repairs from `high` to `medium` (Chunk 2.1) | At `high`, background rows average 25.7s against 17.9s at `medium`, though the work differs [M]. The spike found `high` runs 40–60% longer | Already on the branch; not yet measured in real use |
| 7 | **Prepare less ahead.** 20 of 41 surviving preparation attempts were never answered, though some are recent [M] | 20% of AI hours, background | Saves quota, not waiting |
| 8 | Queue waits | About 3% [M] | Not worth chasing |

Combined target for learner-started activities [I]: P50 from 93s to about 50–60s, P90 from 310s to about 120–150s. That meets the `BASELINE.md` targets (P90 under 180s).

---

## 6. What is duplicated

| Thing | Copies | Where |
|---|---|---|
| **AI review** | **9** | `activity-editorial.ts`, `listening-quality.ts`, factual audit inside `scheduled-activities.ts`, `quiz-review.ts`, `grammar-activity-workflow.ts` (edit and check), `grammar-lab/generation.ts` (`reviewLabContent`), `studio-review.ts`, `api/reading/exam/generate:135`, `api/exams/generate:287` |
| **Repair and retry loops** | **15+** | `validated-json.ts:117`, `reading-generation-json.ts:20`, `exams/generate:28,209,225,341`, `grammar/generate:46`, `text-analysis.ts:125`, `vocabulary-cards.ts:153,218,325`, `vocabulary-jobs.ts:312`, `schedule/generation.ts:339`, `vocabulary/search:699`, `vocabulary/daily:286`, `analyze`, `quiz/generate`, `reading/generate`, and the engine itself |
| **Repair prompts** | 10+ | `activityRepairPrompt` picks among 9 cases with regexes over French error text. Each route above has its own |
| **Job trackers** | **7** | `ai_request_queue`, `word_add_queue`, `vocabulary_update_job`, `vocabulary_series_draft`, `GenerationJob`, `WritingAIRequest`, audio's `jobs.active`. Plus in-memory `activity-preparation` and `listeningAudioProgress` |
| **Saved-reply stores** | 2 | Queue checkpoints, engine provider receipts |
| **Call gates** | 2, and they differ | Queue: limit, priority, telemetry. Engine: none of those (bug 1) |
| **Progress displays** | 9+ | `AIJobBar`/`WordQueuePanel`, `ActivityPreparationProgress`, `ListeningPreparationProgress`, `schedule/GenerationProgress`, `VocabularyProgress` and its dialog, `use-exam-generation`, `use-reading-exam-generation`, `GrammarGenerator`, `LessonCreator`, `EasyNews*` |
| **Question-writing prompts** | 11+ files | `quiz/question-prompt.ts` (new) plus `activity-content`, `listening-content`, `grammar-sections`, `prompts.ts`, `quiz/generate`, `revision.ts`, `vocabulary/exercise`, `vocabulary-essentials`, `exams/generate`, `competency-exam` |
| **Question validators** | Being merged | 5.2 built `quiz/checks.ts`, but the old ones still run in old paths until cut-over |
| **Parsers** | **Not duplicated** | `parseJson` just calls `parseGeneratedJson` (`schemas.ts:107`). Don't plan work here |
| **Provider code** | Nearly merged | Only dead code remains in `local-cli.ts` (`generateWithCli`, `extractCliResponse`) |

---

## 7. What to merge and what to keep separate

### Merge

| # | Merge | Into | Why this is the proper fix |
|---|---|---|---|
| A | The queue's call gate and the engine's direct call | **One call gateway** | Two gates means neither limit is real, and the report misses engine calls. Everything else depends on this |
| B | The 9 reviewers | **One review part** (section 8) | Same job, different strictness. They're the top failure source, and two of them are the only way some paths check answers |
| C | Whole-document repair loops | **Engine part repair**, plus new question-level repair | Rewrites are the largest single time cost |
| D | `ai_request_queue` and `GenerationJob` | **One job table**: single-call routes become one-part jobs | Stop, retry, history and display all split in two today. Most of the 69 wrapped routes will never need a recipe, so the queue must become an adapter rather than wait for them all to move |
| E | `word_add_queue`, `vocabulary_update_job`, series drafts | **Engine recipes** | Most-used learner path: 578 of 1,024 job rows [M]. Merge D can't finish otherwise |
| F | Skill question prompts | `quiz/question-prompt.ts` | Already planned for 6.x; 5.3 left the copies on purpose |
| G | Exam solvers | Review part, in 13.5 | Exam solving is the strictest review in the app and should become the shared one |
| H | Progress displays | One from 9.4, reading job state | Follows D |

### Keep separate

| What | Why |
|---|---|
| **Hover lookup** | Uses no AI and is fast. Moving it would only add risk |
| **Tutor and mini tutor chat** | A live reply with no document, parts or repair. Gateway only, so they're counted, limited and go first |
| **Single-call helpers**: context help, learning help, translation, examples | Saved, short, and 0 errors in 57 rows [M]. Gateway plus a one-part job, no recipe |
| **Marking and conversation turns**: writing correction, speaking turns, exam marking | The learner's text is the input, and failure must keep it. Different rules from content generation. Gateway, typed errors |
| **Audio synthesis** | Not a text model: paid per character, binary output, resumes per block. Stage 8's registry stays apart. Only the Voice Director call goes through the gateway |
| **Skill-specific checks** (spoken dialogue, continuation, speaking stages, reading ladder) | The rules really differ. Only their *defect format* is shared |
| **Grammar activity workflow** | **Don't merge for neatness.** It already works in parts, and its part calls are quick (208 calls, P50 18.7s) [M]. About 5 of the 36 learner-started failures look like its own, going by their messages, all on 29 Oct and none from the reviewer loop [M, my reading]. Use the shared checks as planned, and copy its edit-and-check idea |
| **Prepare-ahead's scheduling** | What to prepare and when is a separate decision. Its *runs* become one job each |
| **Course planning prompts** | Different kind of output and rarely run (12 rows) |

---

## 8. The AI review part

**Plain language.** After the questions are written, a second AI reads the document and tries to answer each question itself. It reports faults from a fixed list, naming the question. Only those questions get fixed. A question that still fails is dropped if enough remain. This replaces the current habit of rejecting the whole activity and rewriting it.

**What it must catch:** the two 5.3 defects are a wrong option that nearly matches what the speaker says, and an explanation naming the wrong speaker. Neither shows up in today's checks, because a quote check doesn't prove that the quote supports the answer.

### Where it fits

`document → questions → **review** → assemble`

- It's a `review` part with `audit: true`, which the engine already supports (`engine/run.ts:92`). Needs `document` and `questions`.
- It reports defects against `questions`, and the engine reruns the target and the audit (`:238`).
- It goes in every recipe that writes questions: 6.1, 6.3, 7.3, 13.5, and 6.8 where it's kept.
- It doesn't apply to writing tasks, speaking turns, or lesson bodies, which keep their own document checks.

### Engine changes needed first [C]

1. **Question-level repair.** `run.ts:283` passes the whole previous set, so a fix returns the whole set. Add item-level replacement and merging.
2. **Drop instead of fail.** After the repair budget, remove a question with a critical defect if the set still meets its minimum. Otherwise fail the part.
3. **Re-review only what changed**, plus a quick check that the changed questions still fit together.

### Blocking list (closed)

Each needs a question ID and a quote:

1. Wrong key: the reviewer's answer differs from the key.
2. A second defensible answer, including an option nearly matching the document without being the key.
3. No answer is supported by the document.
4. An explanation that contradicts the key, or credits the wrong speaker or fact.
5. An answer leaked by the stem or another question.
6. A French error in text the learner sees.
7. Forbidden format.

Anything else (level, style, variety, mission coverage) is a **note**: recorded, never blocking. A verdict with no severity is a note, the reverse of today's default. Mission and format fit moves to a check at the planning stage (chunk 5.8).

### Design choices

- **One call first: "solve before you compare."** Show each question with the answer key at the end of the prompt. Measure catch rate on seeded faults, and split it into a blind solver plus an explanation check only if it misses too many. Both exam solvers already strip the keys, and that design can't check explanations. A split costs one extra call but no extra wall time, because the two can run side by side [I].
- **Fix in the same reply where possible.** The reviewer proposes a replacement question, which then passes the coded checks. This copies the grammar workflow. Note: listening's `textFixes` option exists, but 0 of 34 reviews used it [M], so the prompt must ask plainly and the benefit is unproven.
- **Cheap code checks first, as hints:** a named speaker in an explanation versus the speaker of the evidence turn, and a wrong option too similar to a turn (reuse `listeningSimilarity`). These go in `quiz/checks.ts`.
- **Reasoning: start at `medium`.** The `audit` stage is set to `low` (`defaults.ts:76`) for mechanical checks. This isn't mechanical. Test `low` on the same seeded set and lower it only if the catch rate holds.

### Cost

| Case | Calls | Added time |
|---|---:|---:|
| Clean set | 1 | about 10–15s typical, 25–30s slow |
| One or more faults, fixed in the review reply | 1–2 | about 20–30s |
| One or more faults, separate repair and re-check | 3 | about 35–50s |
| Worst case (2 rounds), then drop | 5 | about 90–120s, capped by the job deadline |

Basis: today's reviews take 12.3–15.4s P50 and 25–43s P90 at `high` with 18,000–27,000-character prompts [M]. This prompt is 8,000–12,000 characters (document and questions only) at `medium` [I]. Whole-set question writing takes 46–53s for about 5 questions (5.3), so one question takes about 10–20s [I].

**Expected: about 1.8 calls and 20–25 seconds per set**, assuming 30–50% of sets are flagged [I; 1 of 2 sets had an explanation fault in the 5.3 human read]. Today it's about 5.6 extra calls and 121 seconds per activity [M]. So a required review, built this way, should reduce total time.

### How it will be proven

- **Seeded test:** at least 30 question sets with planted faults of each type, including both 5.3 defects, plus clean sets. On recorded fixtures for the engine; live for catch rate.
- **Pass:** catch rate at least 90%, and clean sets wrongly blocked under 10%. *These thresholds are my proposal; see the decisions.*
- A person reads a sample of shipped sets at every gate. **Review reduces wrong questions but can't guarantee none** [I].

---

## 9. Real bugs

Severity reflects harm if hit. "Learner" says whether a learner can hit it today in the study app or after a switch to this branch.

| # | Bug | Where | Severity | Learner? | Evidence |
|---|---|---|---|---|---|
| 1 | **The engine bypasses the call limit, learner-first order and timing records.** `acquireCall` and `measureGenerationCall` only exist on the old path. Once recipes run, Codex's limit of 2 isn't enforced overall, and 50s stalls return. The 6.0 report would miss all engine calls | `engine/run.ts:59`; compare `request-queue.ts:409`, `client.ts:67` | **High for 6.x** | Not yet; yes at first recipe | C |
| 2 | **A series can get stuck on a plural noun.** Required word "les charges", saved card "la charge". `lexicalMatches` doesn't link them, so the series fails. It failed 6 times in a row with **zero AI calls**, because retry reuses the saved draft | `vocabulary/daily/route.ts:207-216`, `lexical-match.ts:36` | Medium | **Yes** | M (6 rows, 28 Oct), C |
| 3 | **Free conversation ignores your connection and hides failure.** If you chose Codex or Gemini CLI, it always uses the Gemini API with your key instead. If that fails, it invents a reply with `buildSmartContextualReply`, and can save a score from it. The learner isn't told | `speaking/conversation/route.ts:127-133,292,312` | Medium | **Yes** | C; no recent use |
| 4 | **Grammar's 90-second timers run while waiting for a turn.** The timers start before the queue wait. If a part waits too long, the call dies at once, reporting that the AI took too long, with no model call made. More likely on this branch, with the Codex limit reduced from 5 to 2 | `scheduled-activities.ts:958,1185`, `client.ts:83-91` | Medium | After a switch | C; I for frequency. P99 wait 37s, maximum 147s at the old limit [M] |
| 5 | **Retrying a background row pays for an answer nobody reads.** The AI runs, and its reply is saved only in that row | `request-queue.ts:645-652`, button at `AIJobBar.tsx:443` | Medium | **Yes** | C |
| 6 | **"Stop all" doesn't stop background preparation.** It stops today's rows, but the loop only checks for pause and moves on to the next activity, creating new rows | `prepare-ahead.ts:103-116` | Medium | **Yes** | C |
| 7 | **Mini tutor ignores its task**, so translation and example questions run at `medium` instead of `low` | `tutor/route.ts:54` (the full tutor passes it, `:170`) | Low | **Yes** | C |
| 8 | **Reviewer default blocks shipping.** 46 of 95 editorial rejections had no severity and became "critical" | `activity-editorial.ts:61` | **High for reliability** | **Yes** | M, C |
| 9 | **Saved history erases itself.** Retry deletes errors and clearing overwrites status, which directly limits 6.0 | `request-queue.ts:220,245` | Low now, matters for 6.0 | Indirectly | C, M |
| 10 | **The queue shows one row per call**, labelled only "Génération IA" (798 rows, 321 of them on one day), with model and reasoning shown to the learner | `request-queue.ts:348`, `AIJobBar.tsx:134-135` | Low | **Yes** | M, C. 9.5 covers the display, not the cause |
| 11 | **After a restart, word jobs can appear stuck for up to 15 minutes** if their child row was cleared. The check also parses every finished row on each poll | `word-add-queue.ts:58-103` | Low | Rarely | C |

**Checked and not a bug:**
- Double paid calls from the queue claiming a background row: possible in theory, but 0 of 798 rows have more than one saved reply [M].
- Parser duplication: already merged.
- The 300-second limit is fixed for queue jobs. Codex's own 300s kill limit remains, and real-page analysis has been measured at 256–280s.

---

## 10. Your later additions

They mostly exist already.

| Addition | What exists | What's weak | How it reuses the merged system |
|---|---|---|---|
| **Word card generator** | Full: core card, family, verbs, saved stages. **Most used AI feature**: 310 requests, 1.6% errors, P50 19s per call [M] | Second queue on top of the first. Route imported as a function. 817-line route. 23% of calls are whole-card repairs [M]. Model names in the panel | Recipe: core → family → checks, with field-level repair |
| **Word series** | Full: batches, duplicates, drafts. 268 requests, 3.4% errors [M] | Bug 2. Own tracker. 5-try and 2-try loops | Recipe with per-word parts; a failed word doesn't sink the series |
| **Hover lookup** | Full, and uses no AI. "Dans cette phrase": 40 requests, 0 errors, P50 4.5s, saved [M] | `InteractiveText.tsx` is 2,570 lines. Lookup is fine | Stays separate; AI help through the gateway |
| **Tuteur IA, mini tutor** | Both exist, with images, levels, immersion and suggestions. **0 chat requests in 16 days; 10 suggestion requests** [M] | No streaming. History only in `localStorage`. Errors shown as chat text. Bug 7. Text pattern parsing | Gateway with `feature: tutor`, top priority. Later: a server-side store with a profile ID |
| **Settings with per-profile controls** | Réglages has provider, concurrency, appearance, learning choices, audio. **No profiles**: the word appears only in unrelated code [C]. 51 files use `localStorage`, with about 30 keys [C] | Settings are per browser, not per person | Gateway reads settings for a profile. 6.0's profile ID is the starting point |

### Is your chosen order right?

**Mostly yes, with one change.**

- **Fine to leave for later:** hover, tutor, and settings. The gateway gives them counts and limits without further work. Tutor had no use in this window [M], so it isn't urgent on the evidence.
- **Should move earlier: the plumbing of word cards and series**, though not any new features for them. Reasons:
  - The old queue can't be removed while `word_add_queue` depends on it (`word-add-queue.ts:5-8`), so 14.2's cleanup would have to leave the old system in place.
  - It's the highest-volume learner path, so it's the best real test of the new system.
  - Low error rates mean this isn't urgent for reliability. It's about finishing the merge.
- **Per-profile settings:** have the gateway take a profile ID from the start (always the default one). That costs little now and avoids touching every call later [I].

---

## 11. Proposed plan change

**Sizes:** S about half a session, M about one. **Tier** as in the plan.

### Ordered list

| Order | Chunk | Change | Size, tier | Needs | Measured by |
|---|---|---|---|---|---|
| 1 | **5.5 Call gateway** | **New.** One function all AI calls pass through, from `client.ts` and `engine/run.ts`. Takes feature, job, stage, profile. Holds the call limit, learner-first order, telemetry and typed errors. Feature is required, so "Génération IA" can't occur. Fixes bug 1 | M, Deep | 5.4 | 100% of calls named in telemetry, including a test engine job. A mocked limit error slows both paths. Existing queue tests pass |
| 2 | **5.6 Bug batch** | **New.** Bugs 2, 3 (after decision), 4, 5, 6, 7, 8, 9. For bug 8, a missing severity stops meaning "critical", which helps the old path until cut-over. Keep status and error history when retrying or clearing. Bug 10 is fixed by 5.5 and bug 11 by V.2 | S, Std | 5.5 | One test per bug; bug 5's retry makes zero AI calls |
| 3 | **6.0 Usage and errors report** | **Changed, moved earlier, smaller.** Plumbing moves to 5.5, leaving the report. Import the study app's saved rows as the "before", using this audit's prompt matching | S, Std | 5.5 | Report reproduces section 4's tables from the same data |
| 4 | **5.7 Question-level repair** | **New.** Item replacement, drop-if-enough-remain, re-check only changed items | M, Deep | 5.5 | Fixture: one bad question repaired without other questions changing; a repair prompt under half the current size |
| 5 | **5.8 Mission contract** | **New.** Turn a mission into a format contract at planning time, so it can't ask for a written note on a click-only activity. Mission fit checked once, on the plan | S, Deep | 5.5 | Test on saved missions: no click-only activity with a written deliverable. Live: missionFit rejections from 25 of 34 to under 5 of 34 |
| 6 | **5.9 AI review part** | **New**, required (section 8). Includes the blocking list and code hints | M, Deep | 5.7, 5.8 | Seeded test (section 8), calls and seconds per set |
| 7 | **6.1–6.5 Skill recipes** | **Changed.** Use 5.7 and 5.9. Remove the 6-round loop and `activityRepairPrompt`. Keep the skill checks | As planned (6.1 M, 6.2 M, 6.3 M, 6.4 S, 6.5 M) | 5.9 | Gate as planned, plus: calls per activity at most 4, repairs at most 2; compared with the "before" |
| 8 | **6.6 Activity cut-over** | **Changed.** Prepare-ahead runs become one job each with saved outcomes. Add a "Stop all" test | M, Deep | 6.1–6.5 | Background failure rate is now countable; Stop test |
| 9 | **V.1 Word card recipe** | **New, moved earlier from "later"** (plumbing only) | M, Deep | 5.7 | Time and errors against 19s per call, 23% repairs, 1.6% errors |
| 10 | **V.2 Series recipe and tracker merge** | **New.** Series, update jobs; remove `word_add_queue` and `vocabulary_update_job` | M, Deep | V.1 | One failed word doesn't fail the series; old job kinds get no new rows |
| 11 | **7.1–7.6 Link lessons** | **Changed.** 7.3 uses the review part. *Moved after activities: your decision* | As planned | 5.9 | As planned |
| 12 | **6.7 LessonCreator cut-over** | Unchanged | M, Std | 6.1–6.5 | As planned |
| 13 | **Q.1 One job list** | **New.** `withAIQueue` creates a one-part `GenerationJob`. `AIJobBar` reads one list. Stop, retry, pause in one place | M, Deep | 6.6, V.2 | New AI work creates no `ai_request_queue` rows; all controls tested |
| 14 | **Q.2 Remove the old queue** | **New.** Delete the queue's scheduler, checkpoints and the dead code in `local-cli.ts`. Keep old rows readable | S, Deep | Q.1, 6.7 | `request-queue.ts` under 200 lines or gone; full suite passes |
| 15 | **6.8 Remaining quiz generators** | **Changed, smaller.** `/api/quiz/generate` had 0 uses in 16 days [M]. Move what's still used; for the rest, *your decision* whether to delete | S–M, Std | 5.9 | As planned |
| 16 | **13.5 Comprehension generator** | **Changed.** Review part replaces both solver copies; keep its strictness | M, Deep | 5.9, 13.1 | Seeded test on exam formats |
| 17 | **9.x, 10.x, 11.x, 12.x, 8.x, 13.x, 14.x** | Unchanged, except 9.5's `AIJobBar` work uses Q.1 if it's ready, and 8.x's Voice Director uses the gateway | As planned | As planned | As planned |
| 18 | **14.2 Remove old code** | **Smaller**, since Q.2 did most of it | S, Std | All | As planned |
| Later | **Tutor, hover, word features, per-profile settings** | Your later list, on the gateway | Not sized | 5.5, 15.1 | Report per feature |

**Deleted:** nothing outright. Work moves as above: 6.0's plumbing to 5.5, and 14.2's queue removal to Q.2.

**About 9 new chunks** (5.5, 5.6, 5.7, 5.8, 5.9, V.1, V.2, Q.1, Q.2): 6 M and 3 S. Offsets: 6.0 and 6.8 get smaller, and 14.2 too.

### What can run in parallel safely

| Together | Safe? | Why |
|---|---|---|
| 5.5 and 9.1, 9.2, 9.5 | Yes | No shared files, except 9.5 and `AIJobBar`: do the display work after Q.1 or keep it to wording |
| 5.7 and 5.8 | Yes | Engine against the planner |
| 6.1, 6.2–6.3, 6.4, 6.5 | Yes, in separate sessions | One skill each. **Don't share the Codex account with a live eval**: the spike saw stalls at 4 processes |
| V.1 and 6.x | Yes | Different routes |
| 7.x and 6.x | Mostly | 6.6 and 7.2 both touch shared lesson and job code; check first |
| Anything with 5.5, 5.6, Q.1 or Q.2 | **No** | They change the shared call path. One at a time |
| 6.6 and 6.7 | **No** | Same routes and side records |

### Measures every chunk reports

From the 5.5 telemetry and a fixed eval set: usable rate, critical defects, calls per job, repairs per job, seconds per job (P50 and P90), share of time in repair and review, reviewer rejection rate on first and later looks. A person reads a sample at each gate, because checks can't see every wrong answer.

### Decisions for you

| # | Decision | My recommendation |
|---|---|---|
| 1 | **Move activities ahead of link lessons?** You set the order on 4 Nov. Activity generation: 109 learner requests and about 60 background runs, 33% failing. `/api/analyze`: 2 requests in 16 days [M] | **Yes, activities first.** Link lessons still fail at a high rate on real pages (baseline), so they stay next, not last |
| 2 | **Move word card and series plumbing up, before the rest of "later"?** | **Yes**, plumbing only, or the old queue can't be removed |
| 3 | **Grammar Studio.** The plan excludes it, but it's 37% of AI hours, and it had 45% failures in late October, with none since [M]. Options: leave it; gateway only (needed anyway, and it comes free); or a repair and reasoning fix | **Gateway only for now**, then revisit with 6.0's data: only 5 uses in the last 7 days |
| 4 | **Free conversation.** Use your chosen connection, and stop the invented reply? It has no recent recorded use, and a replacement could be slower, because Codex can't stream | **Yes.** Show a clear error, keep the learner's text. The invented score should never be saved |
| 5 | **Review part pass marks:** catch at least 90%, wrongly block under 10% of clean sets | Accept, and revise after the first live run |
| 6 | **When a question can't be fixed: drop it or fail?** | **Drop it** if the set still meets its minimum. A shorter set beats no activity |
| 7 | **Prepare-ahead amount.** About half of prepared activities went unanswered [M] | Keep today's limit (one day) until 6.0 shows real use. Then consider preparing only the next activity |
| 8 | **Unused features.** Quiz generator, `/api/lookup`, and old reading and speaking generators had no use in 16 days [M] | Don't delete on 16 days of data. Check 6.0 after a month, then decide |

### Changes `PLAN.md` will need

Section 6's description of 6.0 uses the 43% as a missing-data problem; it should say the rows are identifiable. Section 7a needs the new order. Section 11 ("Out of scope") needs the Studio decision. The sentence "Grammar remains on its own workflow" in 6.6 stands, with evidence from this audit.

---

## 12. How the numbers were produced

Scripts were kept in the session scratchpad, not this repository. The study database was opened with `file:...?mode=ro`, and no copy was made. Requests come from `PracticeSession` where `kind='ai_request_queue'`, and replies from `kind='ai_queue_checkpoint'`. Unnamed rows were sorted by the opening words of their saved prompts; nineteen openings cover all 798. Review results come from parsing the saved reply of each review row: 153 of the 156 editorial and listening reviews had a parseable reply and were counted for the first-look figures (119 + 34). Feature hours use `completedAt − createdAt`, so rows with no end time aren't counted. Step types in learner jobs were guessed from the reply's shape (a verdict is a review, the first document is a draft, later ones are repairs). Prompt text was read only to sort rows and sample reviewer notes, and no prompt or learner text is quoted here beyond short phrases.
