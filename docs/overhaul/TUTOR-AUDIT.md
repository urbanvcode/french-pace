# Tutor audit for chunk T.1

Read-only audit of `src/` and the tests on `claude/overhaul-t-1-tutor-audit`, branched from the overhaul branch at `0eb753e6` (version `1.7.12+30`), 6 Nov 2026. No app code was changed, no AI call was made, and nothing was run in a browser: this folder has no install or database. Every statement about how a screen looks or feels is from reading the code, not from seeing it.

Labels on claims: **[C]** counted by script or grep, **[R]** read from code, **[M]** measured by `AUDIT.md` or `USAGE-BEFORE.md`, **[J]** my judgement, **[U]** not verified.

The user's words, for reference: the mini and full chat need "a bigger refresh in ui, not just small improvements, from groundup it needs change, complete redesign". Their earlier aims: one tutor in full and mini forms, knowing what you're studying, live replies and history, actions from chat.

---

## 0. In plain words

1. **Two separate tutors share a name and some code, but not a conversation.** The full tutor (`/tutor`, `TutorChatView.tsx`, 1,096 lines) and the mini tutor (`SmartTutor.tsx`, 412 lines, floating on every page) call the same endpoint with two different prompts. The mini tutor's "open the full tutor" button carries only what is typed in the box. The conversation is lost **[R]**.
2. **"Knows what you're studying": almost none of it exists.** The model gets your level, an immersion switch, the last 6 or 8 messages and an optional image. It does not get the page you're on, the lesson, the quiz question, your plan, your saved words or your mistakes. Nine buttons across three screens write a prompt with the sentence pasted in, and that's the only context **[R]**.
3. **"Live replies": no.** A reply is one block of text returned when the whole call finishes. No layer of the AI path can stream **[C]**. There is no measured chat time, because **0 chat requests were recorded in 16 days** **[M]**; the nearest figure is the tutor's idea-suggestion calls at a median of 8.8 s and a slowest-tenth of 15.4 s **[M]**.
4. **"History": the full tutor has it, in the browser only.** 50 conversations in `localStorage`, with search, groups, archive and delete. The mini tutor has none and has no "new chat" button. Pictures are saved inside that history as base64, which can fill the browser's storage and stop saving **[R, J]**.
5. **"Actions from chat": thin.** Real ones: listen to a reply, paragraph, word or example; copy; click any word for a menu; add a word to the lexicon; take an in-chat quiz; three shortcuts that open the lesson creator. Nothing in a reply can start an activity, open a lesson or add to the plan **[R]**.
6. **The look has the same problem as the code.** 59 raw buttons in three files, 25 inline styles, about 590 selector lines of `tutor-*`, `compact-*`, `smart-tutor` and `selection-tutor` CSS spread over 22 places in `globals.css` **[C]**, and two hand-written regex parsers that turn model text into cards **[R]**.
7. **Names mislead.** `SelectionTutorActions` is not a tutor. Its "Expliquer" button opens the structured learning-help panel, not a chat. Its only tutor link ("Tuteur complet") is hidden under "…" **[R]**. The word menu does the same with its own "Tuteur complet" link.
8. **Image attach is likely a trap on the usual setup.** It works only on connections that accept images. Codex CLI and Gemini CLI do not, and the plan tunes for Codex **[R]**.
9. **Recommendation:** rebuild as one tutor with one conversation store and one typed "open the tutor with this context" call, a structured reply instead of text-pattern parsing, and the existing shared components. Keep most learner features (section 5 lists each). Drop the dead and duplicate pieces. Section 7 splits the work into one design chunk and six build chunks. Section 8 lists the questions only the user can answer.

---

## 1. What exists today

### 1.1 Surfaces and where they open

| Surface | File | Mounted at | Opens from |
|---|---|---|---|
| Full tutor page | `src/app/tutor/page.tsx` → `components/tutor/TutorChatView.tsx` | `/tutor` | Sidebar "Tuteur IA" (`Navbar.tsx:256`), search (`lib/spotlight.ts:254`), "Tuteur complet" links, "Maximiser" in the mini tutor |
| Mini tutor | `components/SmartTutor.tsx` | Root layout, so on every page (`app/layout.tsx:37`) | Floating pill "Demander au tuteur" bottom right; nine `frenchprep:ask-tutor` events |
| Reply renderer | `components/tutor/FormattedText.tsx` (2,045 lines) | Inside both tutors | n/a |
| Selection toolbar | `components/SelectionTutorActions.tsx` + `.module.css` | Root layout (`layout.tsx:38`) | Any text selection outside inputs |
| Word menu "Tuteur complet" | `vocabulary/InteractiveText.tsx:2422,2438,2485` | Any `InteractiveText` | Click a word |
| Parser and suggestions | `lib/tutorMessageParser.ts` (145), `lib/tutorSuggestions.ts` (367) | n/a | n/a |
| Endpoints | `app/api/tutor/route.ts` (194), `app/api/tutor/suggestions/route.ts` (95) | n/a | n/a |

The mini tutor shows on `/tutor` itself too. No code hides it there **[R]**; whether that looks wrong on screen is **[U]**.

### 1.2 Every way into the tutor (callers)

| Caller | What it sends | How |
|---|---|---|
| `QuizPlayer.tsx:409-421`, button at `:746` | "Dans cette question… j'ai choisi… la bonne réponse est…" with the question and both options | `ask-tutor` event → mini tutor, box prefilled, **not sent** |
| `StudyDesk.tsx:1352, 1508, 1821` | "Explique-moi l'expression/le connecteur « X »… dans la phrase…" for a vocabulary or connector item | `ask-tutor` event (3 senders) |
| `FullAnalysisView.tsx:45` (5 call sites at 166, 221, 282, 327, 386) | Prompts for analysis items | `ask-tutor` event |
| `SelectionTutorActions.tsx:339` "Tuteur complet" (under "…") | `Explique ce passage : « … »` | Writes `frenchprep:tutor-draft` in `localStorage`, then navigates to `/tutor` |
| `InteractiveText.tsx:2422, 2438, 2485` "Tuteur complet" | `Explique-moi « mot » en détail.` | Same draft + navigation |
| `SmartTutor.tsx:169` "Maximiser" | The typed text only | Same draft + navigation |
| `LessonCreator`, `SkillLibrary`, `SpotlightSearch`, `CreationMenu`, `ActivityBoard`, `CompetencyExamPlayer`, `ReadingExamPlayer`, `OpenLessonCreator` | `frenchprep:create-lesson` | **Not tutor callers.** The mini tutor and the full tutor's "Capacités" drawer also send this event (section 2.2) |

Dead wiring **[C]**: the full tutor listens for `frenchprep:full-tutor-draft` (`TutorChatView.tsx:272`) and nothing in `src/` or `tests/` sends it. The `task` field of an `ask-tutor` event is read by both tutors, and no sender in `src/` sets it. Only a stale assertion in `tests/browser/word-options.spec.ts:212-231` expects one, and it asserts it is `undefined`.

### 1.3 Three different "explain this" helpers (confusing for a learner) **[R, J]**

| Helper | What answers | Where the answer appears | Saved? |
|---|---|---|---|
| Selection toolbar "Expliquer" / "Grammaire", word menu "Exemples" and "Dans cette phrase" | `/api/learning-help`, feature `learning-help`, structured, validated | Small panel by the text | Yes, cached by key |
| "Demander au tuteur" buttons (quiz, study desk, analysis) | Mini tutor chat | Floating window, after you press Enter | No |
| "Tuteur complet" links | Full tutor chat | Another page (you leave your lesson or quiz) | Yes, in browser history, after you send |

The learner gets different kinds of answer to the same question from the same place, depending on which small icon they pick.

---

## 2. Every feature, per form

States: **Works** (code complete and wired; not run live), **Half** (works but with a gap that matters), **Dead** (code with no way for the learner to reach it, or no effect). "Works" is from reading the code, not from using it.

### 2.1 Full tutor (`/tutor`)

| # | Feature | State | Where | Notes |
|---|---|---|---|---|
| 1 | Send a message (Enter sends, Shift+Enter new line) | Works | `TutorChatView.tsx:327-390` | Input clears at send. On failure the text is not restored |
| 2 | Level A1–C2 | Works | `:302-312`, `:523` | Shared with the mini tutor through `frenchprep:tutor-level`. Each click also starts an AI call for new suggestions (see 12) |
| 3 | "Français uniquement" switch (default on) | Works | `:410`, prompt at `route.ts:69,85-100` | Changes the instructions for the reply language. The mini tutor ignores it |
| 4 | Text size (3 steps) | Works | `:539-546` | Classes `tutor-text-size-0/1/2` are built from a template |
| 5 | Welcome message | Works | `:100` | An opening block of about 60 words. A chat is saved only once you have written a message |
| 6 | Reply cards: "Votre message en français", "Corrections & Précision", final question "À vous la parole", follow-up pills | Half | `:697-800`, `tutorMessageParser.ts` | Depends on the model writing exact `###` headers. When it doesn't, pills fall back to four fixed generic sets (`:78-107`). The corrections card marks "flawless" by matching the word "félicitations" |
| 7 | Rich blocks in the reply body: word cards, example boxes, tips, transformation tables, formula, trap, quiz, quiz evaluation | Half | `FormattedText.tsx:319-899` (`parseBlocks`) | All parsed from bullet text with regexes. Not exported, so tests can't call it |
| 8 | Click any word in a reply for a menu | Works | `FormattedText.tsx:1060-1100, 1780-2000` | Own menu, own look-up (`/api/vocabulary/search`). Duplicates the app's shared word menu |
| 9 | Menu actions: pronounce, "Explique" and "Exemples" (fill the box), open the card, add to lexicon | Works | `:1990-2020` | "Explique/Exemples" prefill the box; they don't send |
| 10 | "Ajouter" on a word card | Half | `FormattedText.tsx:1215` | `void onSaveWord(...)`: starts an AI word-card job with **no feedback and no error handling** (the word-menu route shows a banner; this button shows nothing) |
| 11 | Listen to a whole reply | Works | `TutorChatView.tsx:418-454, 803-822` | Uses the learner's audio setting through `playFrenchAudio`, not ElevenLabs. Click only |
| 12 | Listen to a word, an example, one paragraph | Works | `FormattedText.tsx:1160, 1230, 1766` | Same audio path |
| 13 | Copy reply | Works | `:456-462` | |
| 14 | In-chat quiz: pick answers, "Valider", the answers go back as one message | Works | `FormattedText.tsx:938-960` | Whether the quiz is well made depends on the model |
| 15 | Quiz evaluation card | Half | `FormattedText.tsx` (`quiz_eval`) | Parsed from "### Évaluation du quiz". A reply that misses the format shows as plain text |
| 16 | Ideas panel (7 categories × 5 chips, "IA" tag) | Works | `:140-146, 887-988` | See 12 |
| 17 | "Capacités" drawer | Works, duplicates 16 | `:593-650` | The same 26 fixed prompts, by category, plus the 3 lesson shortcuts |
| 18 | Lesson shortcuts: listening, reading, writing | Works | `:612-614` | Dispatch `frenchprep:create-lesson`. Speaking is missing |
| 19 | Image attach (button, paste, drag and drop, 8 MB) | **Half to dead on Codex/Gemini CLI** | `:157-216`, `route.ts:48,170-177`; `generation/providers/codex-cli.ts:111`, `gemini-cli.ts:41`, `attempts.ts:79` | Works only on API connections that accept images. On the two CLI connections the call is rejected with an error. See section 3.5 |
| 20 | Conversation history: auto-save, restore on reload, list, search, group filter, sort, archive, delete | Works | `:283-300, 409-416, 652` | `localStorage`, 50 conversations, key `frenchprep:tutor-history-v1`. Delete has no confirmation |
| 21 | New chat | Works | `:399-407` | |
| 22 | Open with a draft from another screen | Works | `:278-279` | Reads and removes `frenchprep:tutor-draft` once on mount |
| 23 | Manual-connection notice | Works | `:655-673` | Text mentions "API ou modèle local", the kind of wording 9.5 removes |
| 24 | `frenchprep:full-tutor-draft` listener, `generationTask` | **Dead** | `:132, 272` | Nothing sends the event, so the task is always `tutor` |
| 25 | Drag-and-drop overlay | Works | `:474-482` | |
| 26 | Group labels for history ("Grammaire", "Travail", …) | Half | `:113` | Guessed from the first message by regex that checks exams, then grammar, then work, then vocabulary; a first message about the subjonctif at work lands in "Grammaire" |

### 2.2 Mini tutor (`SmartTutor`)

| # | Feature | State | Where | Notes |
|---|---|---|---|---|
| 1 | Floating pill and a 380 × 590 window (full height on phones) | Works | `SmartTutor.tsx:155-409`, `globals.css:3527-3657, 3827-3834` | Fixed bottom right, `z-index: 180` |
| 2 | Send a message, concise reply (≤ 90 words, ≤ 3 blocks) | Works | `:108-147`, `route.ts:52-63` | Sends the last 6 messages. `immersion: true` is sent but the compact prompt never reads it |
| 3 | Level pills | Works | `:182-197` | |
| 4 | Three lesson shortcuts (écoute, lecture, écriture) | Works | `:199-242` | Close the window, then fire `frenchprep:create-lesson`. Same three as the full tutor, no speaking |
| 5 | Prefilled question from nine "Demander au tuteur" buttons | Works | `:49-60` | Opens, fills the box, does not send and does not focus the box |
| 6 | "Idées IA" drawer: 3 chips, "Autre idée" | Works | `:66-104, 305-355` | "Autre idée" is an AI call each press; static and rotating on a manual connection |
| 7 | Follow-up chips, latest reply only (≤ 3) | Half | `:268-289` | Same text parser and the same generic fallbacks |
| 8 | Word menu on reply words | Half | `FormattedText.tsx` with no `onAskWord`, `onSaveWord` | Pronounce and open card; "Explique/Exemples" hidden (no `onAskWord`). Add-to-lexicon takes the component's default path (not checked) |
| 9 | "Maximiser" to the full tutor | **Half** | `:168-174` | Saves only the text in the box. The conversation is not passed on and is lost on leaving the page |
| 10 | Conversation memory | Half | `:35-40` | In component state: it survives moving between pages (the layout stays mounted) but not a reload. Never saved, no history, **no clear or "new chat" button** |
| 11 | Listen, copy, image, immersion switch, save word | **Missing** | n/a | Not in the mini tutor at all |
| 12 | Welcome message | Works | `:35-40` | |

### 2.3 Selection toolbar (`SelectionTutorActions`) **[R]**

Works as built, and is not a tutor: **Écouter** (audio), **Expliquer** (one word: `explain`, a phrase: `simplify`, through `LearningHelpPanel`), **Traduire** (`/api/vocabulary/translate`, session cache), under "…": **Grammaire** (learning help), **Copier**, **Tuteur complet** (link, hidden when the selection is inside the full tutor). It listens on `mouseup` and `keyup` for the whole app and skips inputs. Its look is its own module CSS (294 lines) on the shared `--glass-*` tokens, one of the four files that use them (`VISUAL-AUDIT.md` 5.2).

Tests that cover it: `tests/browser/selection-tutor.spec.ts` (222 lines) and `selection-toolbar.spec.ts` (185). The first is named "selection-tutor" but covers the toolbar, the learning-help panel and one `/api/tutor` check.

### 2.4 Suggestions endpoint

`POST /api/tutor/suggestions` builds a prompt from level, category and the last three messages, asks for JSON, validates it, strips emoji, and returns 1–8 chips. Any failure returns a random pick from 26 fixed prompts (`tutorSuggestions.ts`). Works **[R]**. These are generic by competence ("Plan type pour un essai argumenté", "Négocier un délai avec diplomatie"). They ignore the learner's actual plan **[R]**. `tabTarget` on 11 of the fixed items is set and read nowhere **[C]**, so it is dead.

### 2.5 What the learner can do versus what the code contains

- **Can do today, as far as the code shows:** chat in French or English; get corrections or a translation first; click words; hear replies; take a quiz in chat; keep, search and archive conversations; ask from a quiz, study desk or analysis (box prefilled); start a lesson from three shortcuts.
- **In the code, not reachable or not effective:** the `full-tutor-draft` event and the `task` switch (dead); image attach on Codex/Gemini CLI (rejected); `tabTarget` (unused); the `immersion` flag in the mini tutor (ignored); **15** CSS classes with no literal user in `src/` (3 of them, `tutor-text-size-0/1/2`, are built from a template and in use; the other 12 look dead) **[C]**.
- **Plan aims not in the code:** a tutor that knows the lesson, quiz, plan or errors; streaming; history shared between mini and full; history outside this browser; chat-driven actions beyond the three shortcuts and "Ajouter".

---

## 3. How replies travel

### 3.1 Path

1. **Screen** `post("/api/tutor", …)` (`components/ui.tsx:13`). The request carries the connection name, level, immersion, the last 6 (mini) or 8 (full) messages, an optional image and a task.
2. **Route** `withAIQueue("Tuteur", …)` (`api/tutor/route.ts:194`). A manual connection returns a canned French message at once as a normal 200 answer. Anything else becomes a **job row in the database** (a `practiceSession` row), and the HTTP request **polls that row every 250 ms** until it ends (`request-queue.ts:766-797`). So a tutor message is a saved queue job labelled "Tuteur" **[R]**.
3. **Gateway** `generate()` → `callAI()` (`ai/client.ts`, `ai/gateway.ts`) with feature `tutor` or `mini-tutor` (both registered in `ai/features.ts:64-66`). The gateway applies the call limit, learner-first order, limit-error cooldowns and telemetry.
4. **Provider** `GENERATION_PROVIDERS[provider].complete()`. Codex CLI starts one process per call; API providers make one HTTP call. All return the full text. **No streaming anywhere on this path** **[C]**: `grep` finds no `ReadableStream`, event-stream or reader in `ai/`, `generation/providers/` or the tutor files. The `stream` hits in `local-cli.ts` and `codex-cli.ts` are about Codex reconnect messages.
5. **Back:** `{ answer }` JSON. The screen appends it as one message. While waiting, the full tutor shows a spinner line, the mini a "Réponse en préparation…" line. Neither shows elapsed time or a cancel button; "Stop" lives in the job bar, and stopping produces the chat message "Génération arrêtée." **[R]**.

### 3.2 History and storage

| What | Where | Notes |
|---|---|---|
| Full-tutor conversations (≤ 50) and the open one | `localStorage` `frenchprep:tutor-history-v1`, `frenchprep:tutor-active-v1` | Written in a React state updater with no `try/catch` (`TutorChatView.tsx:300, 413-414`) |
| Level, immersion, draft | `frenchprep:tutor-level`, `…-immersion`, `…-draft` | |
| Suggestions per level and category | `sessionStorage` through `withSessionAI` | Per browser tab session |
| Mini-tutor conversation | React state in the layout | Lost on reload |
| The sent prompt and the reply | The database job row | Not shown to the learner as history. Whether "Effacer" in the job bar removes them is **[U]** |
| Clearing | Réglages → Données → "Historique du tuteur" clears `frenchprep:tutor-*` keys only (`data-reset-catalog.ts:52-62, 390-403`). The server case is a no-op (`granular-data-reset.ts:252`) | Job rows are not touched |

**Pictures in history [R, J].** A user message with an image stores `previewUrl` and `base64` in the message, and the whole history goes into `localStorage` (about 5 MB per site in most browsers). A few screenshots can exceed that. `setItem` then throws inside the state updater. The effect is most likely a render error or silent loss of history; I have not reproduced it **[U]**.

### 3.3 Errors

- A failed call becomes an assistant message: "Erreur : …" in the full tutor, the bare message in the mini (`TutorChatView.tsx:376-386`, `SmartTutor.tsx:133-143`). The text comes from `post()`, which maps service errors to French (`ui.tsx:33-36`).
- **The error is saved to history and then sent to the model as the previous tutor turn on the next message** **[R]**, because it sits in `messages` and `slice(-8)` takes it. **[J]** It can confuse the next reply and counts against the 8-message window.
- No retry button, and the box was already cleared. The learner must retype.
- A failed or stopped call still leaves a "Tuteur" row in the job list.

### 3.4 No provider, or a manual one

- **Manual:** the API returns a French notice as a normal answer. The full tutor also shows a bar with a link to settings. The mini tutor shows nothing special; it just answers with the canned text **[R]**.
- **Not ready:** before the connection is read (or if reading fails) `ready` is false and the send button is disabled with no message (`SmartTutor.tsx:393`, `TutorChatView.tsx:1067`) **[R]**.
- A different empty reply is replaced by "Je n'ai pas pu formuler/générer de réponse" (the full tutor adds "Vérifiez la configuration… dans Réglages").

### 3.5 Images

`api/tutor/route.ts` accepts one image and passes it to `generate()`. `codex-cli.ts:111` and `gemini-cli.ts:41` declare `image: false`, so `assertCanRun` (`attempts.ts:79`) rejects the call with "… does not accept images as input" (`PROGRESS.md:194` records this as a known side effect of 2.4). The plan tunes for `codex-cli` (`PLAN.md` section 3), and the real choice lives in the server setting **[U]**. If it is a CLI connection, the attach button, the paste hint ("Win+Shift+S puis Ctrl+V") and the drop overlay all promise something that fails.

### 3.6 Time and cost per message

- **Chat messages measured: none.** `AUDIT.md:45`: zero recorded `/api/tutor` chat use in 16 days, and the routes are all queue-wrapped, so use would have left a row **[M]**. `PROGRESS.md:689` notes that zero chats "may mean the tutor is weak rather than unneeded".
- **Nearest measured:** the tutor's suggestion calls: 10 requests and 9 calls, 0 failures, median 8.8 s, slowest tenth 15.4 s **[M]** (`USAGE-BEFORE.md:62,131`). Other short enrich-stage calls are similar: `word-context-help` 4.8 s median, `learning-help` 4.7 s **[M]**. **[J]** A chat reply is likely in the 5–20 s range on the default connection, with longer replies at the top. This is an estimate, not a measurement.
- **What a message sends [C, R]:** the full prompt is **7,548 characters** of fixed instructions plus up to 8 messages (each up to 32,000 characters). The mini prompt is about 700 characters plus up to 6 messages. Replies with cards and tables are long, and they come back in the history, so the prompt grows with every turn until the 8-message window cuts old turns **[J]**.
- **Model settings:** task `tutor` is the `enrich` stage. On Codex that means `gpt-6-luna`, `medium` reasoning, 300 s kill limit, no retry (`generation/config/defaults.ts:60-75, 124`). `translation` and `simple-examples` run at `low`. API connections: 120 s deadline, one retry (`API_BASE`).
- **No token or money figure exists** for chat. Telemetry records calls, durations and failures, not tokens or credits **[R]**. The only per-message cost known is the call itself.
- **Hidden extra calls [R]:** opening `/tutor` on a new chat starts an AI call for ideas (`:314-318`); each level change, category change and "Générer d'autres idées" does too; each "Autre idée" in the mini tutor does. They are cached per tab session, but a fresh tab pays again. "Ajouter" on a word is a word-card call (median 21 s, `USAGE-BEFORE.md` `word-card`).
- **Gap with Q.1 [R]:** chat goes through the old database queue, so its waiting is polling. It can wait behind other learner jobs at the call limit **[J]**. This changes in Q.1.

---

## 4. What the tutor knows about what you are studying

### 4.1 Today **[R]**

The prompt gets: level (set by the learner, per browser), the immersion switch (full tutor only), the last 6 or 8 messages, an optional image. That's all.

Context reaches it in one way: a screen writes the text into the prompt. The nine "ask" buttons put the sentence, the word and the question in the box. The "Tuteur complet" links put the selected text. It's free text, so the tutor can't tell it came from a lesson, which one, or what you answered.

Not known to the tutor: the current page or lesson (`/study/[id]`, `/listening`…), the open quiz or activity, today's planned activities, the learner's answers and mistakes, saved words and their status, weak grammar areas, recent writing or speaking work, level other than the self-chosen one, goal (TCF/TEF), or the exam date.

### 4.2 What data exists to feed it **[R, C]**

| Data | Where | What it would give |
|---|---|---|
| Today's plan and next activity | `lib/dashboard-summary.ts` (`getDashboardSummary`, `HomePlanPreview`), tables `StudySchedule`, `ScheduleDay`, `ScheduledActivityAttempt` | "You have a listening activity today": suggested questions, shortcut to open it |
| Quiz and practice results | `QuizAttempt`, `PracticeSession`, `PracticeAnswer`, `lib/quiz-diagnosis.ts`, `lib/learning-evidence.ts` | Which questions were missed and why; replace the pasted-prompt "ask about this question" |
| Lessons and sentences | `Lesson`, `Sentence`, `LessonConnector`, `StudyDesk` | The lesson text and the clicked sentence |
| Vocabulary and review state | `VocabularyItem`, `ReviewLog`, `VocabularyEssentialProgress` | Known words, difficult words |
| Writing and speaking | `WritingSubmission`, `WritingDraft`, `SpeakingSubmission` | Recent mistakes |
| Grammar | `GrammarLesson`, `GrammarLabSession` | Topics studied |
| Page and selection | the URL and the open screen | "What am I looking at" |
| Profile | `StudySchedule.profileJson` (setup answers), `DEFAULT_PROFILE_ID = "default"` in `ai/features.ts` | Level, goal. Per-profile settings come with 6.0 and 15.1 |

There are 44 tables with no owner field (`PUBLIC-FUTURE.md`), so every read is "the one learner".

### 4.3 What it would take to know more **[J]**

1. **A typed context pack**, built in the browser from the current screen and sent with the message, replacing free-text prefilled prompts. Each screen registers what it can offer: kind (`quiz-question`, `lesson-sentence`, `word`, `selection`, `activity`), a title, the text, the learner's answer if any, and an id. **Size: small per screen, but nine senders to move.**
2. **A server-side "study snapshot"** (today's plan, recent mistakes by topic, saved words near the topic, level) fetched by the route from the database, capped in size and given to the prompt. Read-only queries on tables that already exist. **Size: M, Deep**, because what to include and how much is a pedagogy and cost decision (every character is sent on every message).
3. **A visible "what the tutor sees" line** in the interface, so the learner knows what is attached and can remove it. A privacy and trust decision, not only technical.
4. **Cheap to do first:** page-aware suggestions and the "ask about this" prefills from the typed pack. **Costly:** anything that sends the learner's writing or quiz answers on every message.

---

## 5. What's wrong for the learner **[J unless marked]**

Marks: **[R]** is a code fact; the effect on the learner is my judgement.

**Structure and consistency**

1. **Two tutors, no shared conversation [R].** Ask in the mini window, press "Maximiser", and the conversation is gone. The mini tutor can't clear or restart. The two forms differ in level, in immersion, in prompt, in what you can do with a reply.
2. **The mini tutor sits over the full tutor [R].** On `/tutor` both the page and the floating launcher exist. [U] on screen.
3. **Three kinds of explanation** (section 1.3) with different looks, speed, saving and place.
4. **Naming.** "SelectionTutorActions", "Expliquer" with the chat icon `BotMessageSquare` [R, `SelectionTutorActions.tsx:281`] but no chat. `PROGRESS.md:928`/`icons.ts:47` already says that only the nav entry should keep the chat icon.
5. **"Tuteur complet" navigates away.** From a quiz, a lesson or an article, the learner leaves the page; from `StudyDesk` the same help opens a floating chat. Inconsistent.

**What it asks of the learner**

6. **Setting-up work before talking.** The first screen shows a level bar, a text-size control, a language switch, four buttons (Idées, Capacités, Historique, Nouveau chat), 7 category pills, 5 chips, an AI badge, a catalog link, and a welcome block of about 60 words. The first thing a learner might need, writing a sentence, is at the bottom. [Judgement, not tested with the learner.]
7. **Fixed suggestions ignore your study** (section 2.4). Two ways to the same list (Idées and Capacités).
8. **Corrections of your French happen on every French message.** The prompt orders a "### Corrections" section every time, plus exactly one question and 3–4 follow-up options, plus a lot of formatting. A short chat turn becomes a long structured answer. Whether this helps or tires is a design question for the user.
9. **English mode flips the app:** an English message gets a French translation card, which is useful, but the translation is the model's guess at an idiom with no check [J].

**Reliability and trust**

10. **No streaming and no stop.** A learner waits 5–20 s [J, estimate] looking at a fixed sentence; no progress, no cancel in the chat (section 3.1).
11. **Errors become chat turns and then pollute the next prompt** (section 3.3). No retry, input already cleared.
12. **Cost the learner doesn't see:** opening the tutor, changing level or category, and pressing "Autre idée" each spend an AI call (section 3.6).
13. **Image attach may fail on the likely connection** (section 3.5). The failure message comes from the provider layer, not a tutor-specific explanation.
14. **"Ajouter" is silent** (feature 10).
15. **History can stop saving with pictures** (section 3.2), is browser-only (private window, other browser, cleared data lose it), and deleting has no confirmation.
16. **Conversation groups are guessed** by regex (feature 26).
17. **Model text is the data format.** Everything shown as a card (corrections, vocabulary card, quiz, table) depends on the model writing the right headings. When it slips, the learner sees raw markdown or odd bullets. The prompt is 7,548 characters of formatting rules; the parser has 12 block kinds. Two parsers exist (`tutorMessageParser.ts`, `FormattedText.parseBlocks`) and they overlap.

**Look and accessibility**

18. **Old look, hand-rolled.** 59 raw buttons in `SmartTutor` (12), `TutorChatView` (30) and `FormattedText` (17), none through `ControlButton` or `TooltipButton` [C]. 25 inline `style=` blocks (5, 19, 1) and 3 colour literals, among them `#059669` and `#d97706` at `TutorChatView.tsx:729-731` [C]. `var(--green)` is used for several labels in the tutor (`:477, 765, 780`, `SmartTutor.tsx:264,270,283`) in a design that bans green accents [C]. `alert()` is used for image errors (`:159,163`) [C].
19. **Tooltips are `title` attributes**, not the shared tooltip. Icon-only controls have mixed labels (`AGENTS.md` asks for `TooltipButton`).
20. **Mini window on phones:** full height, covering the page; the job bar and floating pill are repositioned by `body:has(.smart-tutor.open)` rules in CSS [R]. Not seen on screen [U].
21. **Contrast in dark** was reworked in the 9.1c stopgap (title 12.69, subtitle 6.09 in dark [M]) but the rest of the tutor surface is only on tokens, not rebuilt.

**Tests and safety net [R]**

22. Several tests in `tests/tutor.test.ts` (480 lines) retest copies of regexes written inside the test. The "Tutor API schema" test copies the schema with `max(4000)` where the real one is `max(32000)`. `parseBlocks` isn't exported. Only the parser, suggestions and quiz-submission tests touch real code. There is no browser test of the full tutor, the mini tutor chat or history; `design-9-1c.spec.ts:263` measures the mini tutor header contrast only **[C]**.
23. `tests/learner-copy-leaks.test.ts:44` exempts `TutorChatView.tsx` with the note "tutor rebuilt later". T.3 must remove that exemption.

---

## 6. Keep, change or drop (for the user to decide)

My recommendation per row. "Keep" means the learner-facing behaviour stays; the code can still be rewritten.

| # | Item | Recommend | Why |
|---|---|---|---|
| 1 | One tutor, two forms (mini window, full page), one shared conversation | **Change (make it true)** | The user's own aim. Needs one conversation store |
| 2 | Chat with level and French-only/translate switch | **Keep** | Core. Move level and immersion into a single compact control; same behaviour |
| 3 | Corrections of the learner's French, translation of English input | **Keep, make a choice** | Valuable, but as always-on structured sections it is heavy. Decision for the user: always, on request, or by a "correct me" mode |
| 4 | Reply as model-written text parsed by regexes | **Drop** | Replace with a structured reply (JSON parts) validated by a schema, with plain-text fallback |
| 5 | Rich reply blocks: vocabulary card, example, tip, transformation, formula, trap, quiz, evaluation | **Keep the useful ones** | Vocabulary card, example with audio, and quiz are the strongest. Transformation, formula and trap may reduce to one "rule" block. User to confirm the list |
| 6 | Click any word in a reply | **Change** | Keep the behaviour but use the app's shared word menu and `WordCollectionAction`. Delete the tutor's own menu |
| 7 | Add a word to the lexicon from a reply | **Keep, fix feedback** | Same pattern as the word menu: progress and error |
| 8 | Listen to a reply, a paragraph, a word, an example | **Keep** | Click only. Offer one clear "listen" per reply and per example; drop the per-paragraph control unless the user wants it |
| 9 | Copy reply | **Keep** | |
| 10 | In-chat quiz with "Valider" | **Keep** | Matches the "exam-like formats, no typed answers" rule: it is choices only. Move onto the shared answer rows and quiz results look, but don't merge with the quiz engine |
| 11 | Ideas, categories, "Capacités" drawer, 26 fixed prompts, AI ideas | **Change** | One "starters" surface. Recommend starters built from the learner's plan and the open screen, with the fixed list as fallback, and **no AI call just to open the page** |
| 12 | Three lesson shortcuts | **Change** | Offer "Créer une activité" from the composer with all four skills, using the same event until 12.1 changes it |
| 13 | History: save, restore, search, archive, delete | **Keep, move** | Server-side with a profile ID (decision below), delete with the shared confirmation, no images stored inline |
| 14 | Groups guessed by regex and tags | **Drop** | Titles and search are enough. Auto-groups that are wrong cost trust |
| 15 | Image attach, paste and drop | **Keep only if the connection supports it** | Show the control only when the saved connection accepts images, otherwise explain once. Decision for the user whether images matter at all |
| 16 | Text size control | **Drop from the chat header**, if the app gets one reading-size setting | A per-screen text size is unusual; the rest of the app has none [J] |
| 17 | "Maximiser" and the draft hand-off through `localStorage` | **Change** | Replace with one shared conversation, so expanding keeps it |
| 18 | The nine `ask-tutor` buttons | **Change** | Same buttons, but sending a typed context pack that opens the mini tutor with a visible "attached" chip |
| 19 | "Tuteur complet" links in the word menu and the selection toolbar | **Change** | Open the mini tutor with the selection attached instead of navigating away |
| 20 | `SelectionTutorActions` toolbar | **Keep, rename and hand over** | It's a reading helper. Keep its actions (they are not the tutor); rename file and tests; it belongs with hover work, but its "ask the tutor" action becomes the new open call |
| 21 | Dead pieces: `full-tutor-draft`, `generationTask`, `tabTarget`, 12 dead CSS classes | **Drop** | |
| 22 | Welcome block and the footer hints | **Change** | Short opening line plus starters |
| 23 | Mini tutor "Idées IA" and its extra AI call | **Drop the AI call**, keep the starters | See 11 |
| 24 | Immersion default | **Keep** (user's earlier preference) | |
| 25 | `BotMessageSquare`, `Sparkles` and "IA" badge usage | **Change** | Per 9.1: `AiIcon` on AI actions, chat icon only for the nav entry |
| 26 | Streaming (live replies) | **User's decision** | See questions |

---

## 7. Proposed chunks

All on the existing shared parts: `ControlButton`/`ControlGroup`, `TooltipButton`, `Dialog`/`ConfirmDialog`, `Popover`, `Tooltip`, `Surface`, `Chip`, `Badge`, `AnswerRow`, `Tabs`, `Toggle`, `QuotedText`, `icons.ts`, `skill-appearance.ts`, `tokens.css`/`materials.css`/`motion.css`; and on the gateway (`generate()` with feature names, `AIFeature`, profile ID). Sizes follow the plan's S/M scale. Tiers: Std/Deep as in `PLAN.md`.

### T.2 Design samples · M · Std with a review gate

Direction samples for both forms, light and dark, on the design system, shown as screenshots for the user's pick. Cover: first open (empty, with starters), mid-conversation with each reply kind (plain, short correction, word card, example with audio, quiz, rule, trap, tip, the two buttons and the action buttons), the mini window on a lesson page with the "attached context" chip, a long reply, the wait state, error and no-connection states, history, and a phone view. The user's answers are in section 9. **Done when:** the user approves one direction.

### T.3 Build, split after T.1

| Chunk | What | Size · Tier | Needs |
|---|---|---|---|
| **T.3a** Reply contract, context pack and conversation store | New `lib/tutor/`: typed message parts (text, short correction sent only when there's a mistake, word card, example, quiz with choices only, rule, trap, tip, exercise with its two buttons, action buttons), a schema, the prompt rebuilt to ask for them in the warmer tone, French only by default (one prompt per form, shared pieces), a context-pack type, a study-snapshot read (screen, plan, quiz mistakes, saved words, writing; check the effect on prompt length and reply time), the conversation store (server tables with `profileId = "default"`, migration from `frenchprep:tutor-history-v1`), the `TutorNote` table and its routes, `/api/tutor` on the gateway with the same feature names, typed errors and no error-in-history. Tests on real code. No UI | M · **Deep** | User's answers in section 9 |
| **T.3b** Tutor kit and full page | New components in `components/tutor/`: message list, composer, reply container, attached-context control with removal, the one small level and French-only control, wait state (progress line, elapsed time, cancel), error and empty states, history list. Replaces `TutorChatView` and its `/tutor` page, in direction A · Le fil | M · Std | T.2, T.3a |
| **T.3c** Reply renderer | Renders the typed parts (replacing `FormattedText.tsx`, 2,045 lines and both parsers), using the shared word menu, `WordCollectionAction`, audio and answer rows. Quiz and evaluation as parts. The action buttons (start an activity, open a lesson, add a task to the plan, save a note, open this exercise in Activités, add to my plan): each acts only on the learner's click, and shows its result | M · **Deep** | T.3a |
| **T.3d** Mini form and entry points | One `openTutor(context)` call replaces `ask-tutor`, `tutor-draft` and the "Tuteur complet" links; the mini window, docked to the edge, shares the conversation; the nine senders move; the selection toolbar and word menu use it; a visible attached-context chip. Renames `SelectionTutorActions` to `SelectionToolbar`, `selection-tutor.spec.ts` to `selection-help.spec.ts` and `selection-toolbar.spec.ts` to `selection-toolbar-layout.spec.ts`. Touches `QuizPlayer`, `StudyDesk`, `FullAnalysisView`, `InteractiveText`, `SelectionTutorActions`, `Navbar` | M · Std | T.3a, T.3b |
| **T.3e** Starters, notes, history polish and settings | Starters from plan and screen with the fixed list as fallback and no AI call to open, image control only on connections that accept images, the notes list, shared confirmation for delete, Réglages "Historique du tuteur" for the new store, data-reset catalog and `DataSectionStats`, `TutorConversation`, `TutorMessage` and `TutorNote` added to the portable backup (`api/data/backup`, a new archive version), and the one app-wide reading-size setting in Réglages (sizes in section 9) | S–M · Std | T.3b, T.3a |
| **T.3f** Removal | Delete old tutor code, the 12 dead and all `tutor-*`, `compact-*`, `smart-tutor`, `selection-tutor` rules in `globals.css` (about **590 selector lines in 22 places**, mainly `:3527-3657`, `:6113-6849`, `:7038-9083`, `:13243-13528`, `:36803-38310`, `:39257-40809`) **[C]**, the mini window's dark-mode patches, `tests/tutor.test.ts` rewritten, the `learner-copy-leaks` exemption removed, `check:design` at 0, browser tests for send, error, history, mini open and mobile | S · Std | T.3b–T.3e |
| *(optional)* **T.3g** Streaming | Provider-level streaming for the connections that can, a stream route, a typed stream in the UI, and a plain wait for the rest | M–L · **Deep** | Answer to question 1, Q.1's decision on queue |

Total, without streaming: one design chunk (M) and six build chunks (about four M and two S). The audit's earlier "Later, not sized" line for the tutor becomes this list. This estimate is **[J]**.

**Parts that need the install:** T.3a (Prisma migration and tests that open a database), T.3b to T.3f (browser tests). The T.1 folder has neither.

**Keep working while rebuilding:** until T.3f, leave the old components in place and switch the layout import in T.3d, so the app has one tutor at a time. `.tutor-word-actions` and `.tutor-word-menu` are used by the shared word menu (`InteractiveText.tsx:1918,1949,2275`, `WordOptionsMenu.module.css` 35 `:global(.tutor-word-actions)` selectors, `AnchoredPopover.tsx:60`) and must be renamed to word-menu names in T.3f, not deleted. `ActivityResourcePreview.tsx:43` and the `selection-tutor-action` class in `StudyDesk.tsx:1348` also name tutor classes.

---

## 8. Overlaps with other chunks

| Work | Overlap with the tutor | Handling |
|---|---|---|
| **6.1–6.6 activities (Stage 6, running)** | They don't touch the tutor files **[R, PLAN]**. They share `ai/features.ts`, `generation/config/defaults.ts` (`LEGACY_TASKS`) and `tests/ai-gateway.test.ts`; T.3a adds or renames feature names | Merge one at a time, conflicts are small |
| **Q.1 one job list / Q.2 queue removal** | `/api/tutor` is wrapped by the old queue today. Q.1 changes how that request waits, and Q.2 removes the polling. A streamed reply would not fit a job row | Build T.3a on `generate()` only; keep the wrapper replaceable. Decide with the user whether chat should appear in the job list at all (question 1) |
| **10.8 `QuizPlayer`, 11.x "Analyser mes réponses"** | `QuizPlayer.tsx:409-421` and its button are an "explain this answer" path; 11.3 builds another, on results | Agree one owner: 11.x explains after a quiz, the tutor is for a follow-up conversation seeded by the same typed context |
| **12.4 `StudyDesk`, `FullAnalysisView`; 7.2 lesson parts** | 3 + 5 `ask-tutor` senders live in files that are being rebuilt | Do T.3d's sender move for them inside 12.4 if that comes first, or leave them on the old event until T.3d |
| **12.1 / 6.7 LessonCreator** | The tutor's shortcuts send `frenchprep:create-lesson`, which 12.1 may change | Keep the event in T.3 and update at 12.1 |
| **9.3 graphics, 9.5 leaks** | The tutor's "activez une API" text is on 9.5's left-over list (`PROGRESS.md:907`) and exempted in `learner-copy-leaks.test.ts:44` | T.3 owns it; 9.5 skips it |
| **"Hover" and word features (later list), W.1–W.2** | The shared word menu uses `.tutor-word-actions`; `SelectionTutorActions` is a hover-family component | Rename classes in T.3f; leave the toolbar's behaviour to the hover work, apart from its tutor link |
| **15.1 profiles, per-profile settings** | The conversation store needs an owner | Store with `profileId = "default"` now (`DEFAULT_PROFILE_ID`), moved by 15.1 |
| **Public launch (`PUBLIC-FUTURE.md`)** | Chat text is personal data; the new tables follow the "no owner field" pattern of the existing 44 | Use the same default-owner approach; no extra work now |
| **Réglages (R15)** | "Historique du tuteur" reset and stats | Update in T.3e |

---

## 9. Questions for the user

**All answered by the user on 6 Nov 2026.** The questions stay below for reference.

**Direction chosen from the T.2 samples (user, 6 Nov 2026): A · Le fil, with the mini window docked to the edge as in B.** T.3b builds the one-column conversation; T.3d builds the mini form as a panel docked to the edge, so the lesson stays readable beside it. The sheet of cards and the one-question pages are not built.

| # | Answer | Goes to |
|---|---|---|
| 1 | Better wait state: progress line, elapsed time, cancel. No word-by-word replies for now | T.3b, T.3d; T.3g stays optional |
| 2 | History in the app's database, shared by both forms | T.3a, T.3b, T.3d |
| 3 | By default it sees the current screen, today's plan, quiz mistakes, saved words and writing. What's attached is visible and removable | T.3a (snapshot), T.3b, T.3d (chip) |
| 4 | Short corrections, only when there's a mistake. Nothing when the message is right | T.3a (prompt and part), T.3c |
| 5 | The image control shows only on a connection that accepts images, so not on Codex or Gemini CLI | T.3e |
| 6 | One tutor in two forms, mini window and full page, sharing one conversation | T.3a, T.3b, T.3d |
| 7 | Keep all six parts (word card, example with audio, quiz, rule, trap, tip), plus two new buttons: open this exercise in Activités, add to my plan | T.3a (schema), T.3c |
| 8 | Actions from chat: start an activity, open a lesson, add a task to the plan, save a note. Each is a button the learner clicks; the tutor never acts alone. Save a note needs a home for notes (sized below) | T.3a, T.3c, T.3e |
| 9 | French only by default, warmer tone, no more "tuteur d'élite" | T.3a (prompt) |
| 10 | Starters from the plan and the open screen, fixed list as fallback, no AI call to open | T.3e |
| 11 | Level and French-only in one small control in the chat. Text size leaves the chat for one app-wide reading-size setting in Réglages (sized below) | T.3b, T.3e |
| 12 | Rename `SelectionTutorActions` and its two test files, in T.3 | T.3d |

**Sizes asked for (my estimates, [J]).**
- **Home for notes: S, spread over two chunks.** No notes table exists today **[C]**. T.3a adds one small table (`TutorNote`: text, source conversation, `profileId`, date) and its routes. T.3e adds the list. Recommended home: a "Notes" tab beside "Conversations" in the tutor's history, with no new sidebar entry. T.3e also adds it to the data-reset catalog. Together this adds about half of an S chunk.
- **Reading-size setting: S, smaller than it sounds.** Réglages already has `textSize` (`default` or `large`) in `LearningPreferences.tsx:13` and `html[data-text-size="large"]` in `globals.css:4776`, but it only changes the body size and `small` **[R]**. Rebuilt screens use the fixed `--type-*` pixel tokens **[R]**, so the setting barely reaches them **[J]**. T.3e renames nothing the learner has saved, adds a third step if wanted, and has the setting scale the reading steps of the type tokens; screens rebuilt so far must then be spot-checked at each size. About a quarter of an S chunk, plus the check. How far it reaches on screens not yet rebuilt is **[U]**.

1. **Live replies.** Do you want true word-by-word streaming (extra chunk T.3g, works only on connections that support it, and Codex CLI would need a different mechanism), or a fast, complete reply with a better wait state (progress line, elapsed time, cancel)? Should chat messages show in the job list?
2. **Where history lives.** Browser only (as today), or saved in the app's database so it survives a cleared browser and works on another device, with the profile owner added later?
3. **What the tutor may see.** Which of these should it see by default: the screen you are on, today's plan, your quiz mistakes, your saved words, your writing? And should the learner see and be able to remove what is attached?
4. **Corrections.** Should every French message you send be corrected, or only when you ask, or in a "correct me" mode?
5. **Images.** Is picture upload something you use? If your connection is Codex or Gemini CLI, it fails today. Keep it only for API connections, or drop it?
6. **One window or two.** Keep the floating mini window and the full page, or replace them with one tutor that opens as a side panel and expands? (My recommendation keeps both forms, as you asked.)
7. **Which reply parts to keep:** vocabulary card, example with audio, quiz, rule/transformation, trap, tip. Anything to add (for example "exercise to open in Activités", "add to my plan")?
8. **Actions from chat.** Beyond "create a lesson" and "add a word": should the tutor be able to start an activity, open a lesson, add a task to the plan, or save a note?
9. **Languages and tone.** Keep the default "French only" and the current formal tone ("tuteur d'élite"), or soften?
10. **Starters.** Fixed prompts only, or prompts from your plan and current screen? (Recommended: from plan and screen, no AI call to open.)
11. **Text size and the level selector:** keep in the chat, move into Réglages, or drop?
12. **Selection toolbar naming.** Rename `SelectionTutorActions` and the two selection test files so the tutor isn't claimed by a reading helper?

---

## 10. What I could not check

- **Nothing was run or seen.** All screen behaviour, layout, dark and phone views, and the mini window over `/tutor` are from code **[U]**.
- **Which connection you use** is a server setting, not in the code. The image finding depends on it.
- **Real chat speed and token use**: no chat was ever recorded. The 5–20 s figure is my estimate from other short calls.
- **Whether `localStorage` overflow with images** shows an error or silently stops saving; I read the code only.
- **Whether "Effacer" in the job bar removes tutor prompts and replies** from the saved job rows.
- **The CSS counts.** `VISUAL-AUDIT.md` counts 155 `tutor-*` "rules" by a different method; my count is selector lines (589 across four prefixes), and one rule can have several. Both say the same thing: a lot, scattered.
- **Whether every reply format the parser expects is what the model actually writes** (no sample replies were read; the saved replies are in a database this folder doesn't have).
