# Build brief: speaking activity ("Expression orale") in Activités

Repo: `E:\Generation\french-prep`. This is a Next.js app with Prisma and SQLite where a TCF/TEF Canada learner (B1→B2) prepares for French exams. The app's UI copy is in French.

This brief was written on 2 Nov 2026 for another agent to build from. Read all of it before you start.

---

## 0. Ground rules (read first)

1. **Read `AGENTS.md`. Its rules are binding:**
   - This Next.js version differs from what you know, so check the guides in `node_modules/next/dist/docs/`.
   - Follow the versioning rules (§7).
   - Add a CHANGELOG bullet for each user-visible change.
   - Follow the UI rules (§5).
2. **The working tree has many uncommitted changes from other work** (`git status` shows dozens of modified and untracked files). Do not revert, reformat, stash or commit them. Only touch the files this brief needs, and commit only if the user asks.
3. **No AI judging of speech.** The user wants learners to learn *what to say* and *what it means*, then practise aloud on their own. Real speaking practice is with a human. So:
   - nothing is recorded;
   - nothing is transcribed;
   - there is no AI scoring of the learner's speech;
   - do not use `VoiceRecorder`, `/api/speaking/evaluate` or `/api/audio/transcribe` here.

   AI is used only to *generate* the activity content, the same way every other activity is generated.
4. **No typed answers.** The learner picks from choices and rebuilds from word tiles. There are no text inputs for answers.
5. **Don't start the dev server or preview without asking the user.** Verify with unit tests and Playwright e2e tests, and take screenshots from Playwright.
6. **Match the surrounding code style:** naming, comment density, zod schemas, and French UI strings.

---

## 1. Context: what exists today and why we change it

- Planned speaking items (`Activity.skill === "speaking"`) don't open in Activités. `supportsScheduledPractice()` in `src/lib/schedule/activity-launch.ts` lets through only grammar, vocabulary, listening, reading and writing, so speaking items link out to `/speaking`.
- `/speaking` (`src/app/speaking/page.tsx`) offers two modes, both AI-based:
  - an AI conversation (`?mode=conversation`, `FreeFlowConversation.tsx`);
  - a recorded lesson scored by AI (`?mode=lesson`, `SpeakingLessonSession.tsx` / `GuidedSpeakingLesson.tsx`).
- "Nouvelle pratique" (custom on-demand activities, `src/components/flashcards/OnDemandActivity.tsx`) has no speaking choice.

**Goal:**
- A new activity format, `speaking`, that opens inside Activités like the other skills.
- Its content follows the planner's track (TCF, TEF or general French).
- It can also be made as a custom activity through Nouvelle pratique.
- The same activity is offered as a mode on the Expression orale page.

---

## 2. Decisions already made by the user (do not change them)

| Topic | Decision |
|---|---|
| Building the reply | Choose 1 of 3 full replies, then rebuild the key phrase from word tiles. Every option has a **translate icon** and a **sound icon**, and words show the hover translation. No typing. |
| Content | Based on the learner's planner: TCF, TEF or general. Custom activities can pick any exam and task. |
| Audio | The default voice plays immediately, for free. An **ElevenLabs** version is optional and made through the existing audio studio (quote, generate, cache). |
| Extras (all four) | Shadowing with pauses; a fading script; a phrase bank with connectors; an exam timer with a self-check list. |

---

## 3. Speaking task catalog

**New file:** `src/lib/schedule/speaking-task.ts`

Mirror `src/lib/schedule/writing-task.ts`, which has `WritingExam`, `writingTaskCatalog`, `writingTaskSpec` and `activityWritingTask`.

```ts
export type SpeakingExam = "tcf" | "tef" | "general";
export type SpeakingTask = { exam: SpeakingExam; task: string };
// catalog entry: { id, label, hint, genre, mode: "interaction" | "monologue", prepSec, timeSec }
```

**TCF Canada**

| id | label | mode | prep | time |
|---|---|---|---|---|
| `task1` | Tâche 1 · Entretien dirigé | interaction (the examiner asks about you) | 0 | 120 |
| `task2` | Tâche 2 · Exercice en interaction | interaction (the learner asks the examiner questions in a role-play) | 120 | 210 |
| `task3` | Tâche 3 · Point de vue | monologue (state an opinion and justify it) | 0 | 270 |

**TEF Canada**

| id | label | mode | prep | time |
|---|---|---|---|---|
| `sectionA` | Section A · Obtenir des informations | interaction (ask about 10 questions about an ad) | 0 | 300 |
| `sectionB` | Section B · Présenter et convaincre | interaction (persuade a friend about an ad, handle their objections) | 0 | 600 |

**Français général**

| id | label | mode | prep | time |
|---|---|---|---|---|
| `presentation` | Se présenter | monologue | 0 | 120 |
| `situation` | Situation du quotidien | interaction (shop, doctor, phone, administration) | 0 | 180 |
| `story` | Raconter et donner son avis | monologue | 0 | 180 |

Each entry has a French `hint` and a `genre` paragraph for the AI prompt, in the same style as `writingTaskCatalog`.

Exports:
- `speakingTaskSpec(task)`
- `activitySpeakingTask(activity)`: uses `activity.speakingTask` first. Otherwise it derives the exam from `activity.lessonDraft?.exam` (`tcf`/`tef`, else `general`) and picks a task from the draft text, the way `activityWritingTask` uses `plannerWritingTask`.
- `speakingFormatReminder(activity)`, modelled on `writingTaskFormatReminder`.

Add `speakingTask?: SpeakingTask` to `Activity` in `src/lib/schedule/planner.ts`, next to `writingTask`.

To find where the planner track and exam come from, see `src/lib/schedule/engine.ts:435` (`config.track === "exam"` with `config.examType` set to `tcf` or `tef`).

---

## 4. Exercise schema, generation, storage and scoring

### 4.1 Schema

**New file:** `src/lib/schedule/speaking-content.ts`, modelled on `src/lib/schedule/listening-content.ts`.

```ts
speakingExerciseSchema = z.object({
  format: z.literal("speaking"),
  title, activityMission, instructions, instructionsEnglish,
  situation: string,                 // the scene / exam prompt, French
  task: { exam, task },              // copy of SpeakingTask
  partner?: { name, gender },        // examiner/partner, for voice + avatar
  turns: [{                          // 6–10 turns
    partnerFrench?, partnerEnglish?, // omitted on monologue steps
    cueEnglish,                      // what the learner must express
    options: [{ french, english }] (exactly 3),
    correctIndex: 0..2,
    why: string,                     // short French explanation (EN allowed in a separate field if the codebase does so)
    keyPhrase: { french, tiles: string[], distractors: string[] },
  }],
  phraseBank: [{ french, english, use }],   // 6–12 connectors / task expressions
  checklist: string[],                      // 4–6 self-check items tied to the task
})
```

`speakingGenerationPrompt(activity)` must cover:
- the CEFR level;
- the task `genre`;
- natural spoken French;
- distractor options that are plausible but wrong in meaning or register (not wrong in grammar only);
- tiles that rebuild exactly `keyPhrase.french`;
- for monologue tasks, turns that form an ordered plan (opening, arguments with connectors, conclusion);
- for interaction tasks, every learner question tied to the situation.

### 4.2 Wiring in `src/lib/schedule/activity-content.ts`

- Add `speakingExerciseSchema` to the `activityExerciseSchema` discriminated union on `format` (around line 12).
- Add a speaking case to `validateActivityExercise` (around line 326) that checks:
  - each turn has exactly 3 options, all different;
  - `correctIndex` is in range;
  - the tiles, joined, normalise to `keyPhrase.french`;
  - the distractors are not in `keyPhrase`;
  - the `checklist` and `phraseBank` sizes are within bounds.
- Update the display and transform logic around lines 137 and 173. It currently special-cases `listening`, so make sure speaking turns pass through.
- Route `skill === "speaking"` in `activityGenerationPrompt()` (around line 225). Append `speakingFormatReminder` as the last word of the generation prompt and of the repair prompt, the way writing does.
- The repair loop in `src/lib/schedule/activity-generation.ts` (`generateActivityJson`, `activityRepairPrompt`) should work unchanged. Confirm that it does.

### 4.3 Launching

In `src/lib/schedule/activity-launch.ts`, make `supportsScheduledPractice` accept `skill === "speaking"` when the category is not `simulation` or `exam`, the same rule writing uses.

### 4.4 Server

`src/lib/server/scheduled-activities.ts`:
- `generateActivityAttempt` (around line 644, with skill branches around lines 746–924): add the speaking branch.
- `activityAttemptView`: make sure the speaking exercise is shown, with `correctIndex` hidden until the turn is answered, if the other formats hide answers. Follow the listening and interactive approach.
- `saveActivityResponses`: store, per turn, `{ choice, tilesCorrect, revealed }` plus the self-check ticks and the stages done.
- `evaluateActivityAttempt`: **deterministic, with no AI call** for speaking. The score is correct choices plus correct tile rebuilds, out of the total. Store the self-check ticks in `feedbackJson`. The status becomes completed.

Storage stays in the existing Prisma `ScheduledActivityAttempt` JSON columns. **No schema migration is needed.** Check `src/lib/server/granular-data-reset.ts` for a switch on format or skill, and add `speaking` there if it is needed.

### 4.5 Custom activities (Nouvelle pratique)

- `src/lib/schedule/on-demand.ts`: add `speaking` to the `skill` and `format` enums, update the `.refine` rule (around line 46) so speaking pairs with speaking, and add a `speakingExam`/`speakingTask` input like `writingExam`. `onDemandActivity()` sets `activity.speakingTask`.
- `src/components/flashcards/OnDemandActivity.tsx`: add `speaking` to `skillNames` ("Expression orale"), to `skillDescriptions` ("Apprendre quoi dire et s'entraîner à voix haute") and to the icon map (Lucide `Mic`). Add a skill card. Show an exam and task picker, reusing the writing picker's markup and pattern. Custom activities intentionally ignore course rules (see the memory note on custom activities).

### 4.6 New versions (depth)

A new version of a speaking activity should go **deeper** on the same situation: about two thirds harder questions, richer connectors and objections, and one third a new angle. Add a speaking ladder in `src/lib/schedule/depth-ladder.ts`, separate from the other skills' ladders. **Do not change the listening generation.**

---

## 5. Player UI

**New files:** `src/components/flashcards/SpeakingActivityPlayer.tsx` and `.module.css`.

Render it in `src/components/flashcards/ScheduledActivities.tsx` where the other formats choose their UI. The listening branch is around line 1188. Check every `exercise?.format === ...` condition (lines 181, 233, 241, 766, 1301, 1636) and decide whether speaking needs a branch there or should be left out.

### UI rules from AGENTS.md (must follow)

- Use `ControlButton` and `ControlGroup` from `src/components/ui/ControlButton.tsx` and `TooltipButton`.
- Labelled buttons and filters are pill-shaped. Primary actions are charcoal. Standalone icon buttons are circular, with subtle neutral borders.
- Utility icons sit in one rounded capsule.
- Lucide icons: `Languages` for translate, `Volume2` for sound, `Play`/`Pause`, `Eye` for reveal, `Timer`, `RotateCcw` for restart.
- Every icon-only button has an aria-label and a tooltip.
- No green callouts or green borders, and no coloured side borders on cards.
- Cited terms use `QuotedText`/`formatQuotedNodes` (`src/components/ui/QuotedText.tsx`), not visible guillemets.
- Check light and dark themes. Use inset focus rings in scrolling rows.
- Respect `prefers-reduced-motion`.

### Stage pills (in a `ControlGroup`): Construire · Répéter · Simuler

**1. Construire (learn what to say)**
- For each turn:
  - Show the partner line with avatar (`ListeningAvatar`) and text, with translate and sound.
  - Show the English cue.
  - Show 3 option cards. Each card has its French text, word hover, and a translate icon (toggles the English) and a sound icon (plays the French).
  - The whole card is clickable to choose it.
- After the choice, show correct or incorrect in neutral styling, plus `why`.
- Then **word tiles**: rebuild `keyPhrase.french` from the shuffled `tiles` plus `distractors`, with tap to place and tap to remove. Show a check. If the learner is stuck, a reveal is allowed and is recorded as `revealed`.
- The learner's script is the correct option for each turn.

**2. Répéter (practise aloud, no recording)**
- The full script is listed line by line, partner and learner lines together.
- Each line has play and translate buttons.
- **Auto-play with shadowing:** play the partner line, then the learner line, then a **silent gap** of about 1.2× the measured playback time of that line so the learner repeats it out loud, then move to the next line. Controls: play/pause, previous/next line, speed 0.75× or 1×, and a gap multiplier if it is simple to add.
- **Fading script**, three levels in a `ControlGroup`:
  1. full text;
  2. key words only (the other words blurred or replaced by dots);
  3. the English cue only.

  A per-line reveal (`Eye`) lets the learner check themself.
- A **phrase bank** panel (collapsible) shows each expression with `use`, translate and sound.

**3. Simuler (exam conditions)**
- The task's preparation countdown, if `prepSec > 0`, then the speaking countdown (`timeSec`), with start, pause and reset.
- Partner lines can be played one at a time as prompts.
- **Self-check list** from `checklist`: the learner ticks the items and the ticks are saved.
- Nothing is recorded or scored. A "Terminer" primary action submits the activity, which triggers the deterministic evaluation.

### Components to reuse

- `ConversationText`, `FrenchWords`, `ConversationContext` and `useConversationAudio(people)`, all exported from `src/components/daily-french/ConversationText.tsx` (the hook is at line 32). They give translate and play per passage and a voice by speaker gender.
- `InteractiveText` (`src/components/vocabulary/InteractiveText.tsx`) for word hover. It already respects the Épuré (`focus`) and `classic` styles through `useWordHoverStyle()`.
- `playFrenchAudio(text, { onStart, onEnded, onStop, onError, customSettings })` and `stopFrenchAudio` from `src/lib/audioSettings.ts`. Use `onStart` and `onEnded` to time the shadowing gap.
- `PracticeAudioButton` (`src/components/PracticeAudioButton.tsx`).
- `ListeningAvatar` (`src/components/flashcards/ListeningAvatar.tsx`).
- Look at `src/components/daily-french/DailyFrenchConversation.tsx` to see how a line-by-line conversation with options is already done. Don't copy the component as a whole, because it is tied to `/api/daily-french/*`.

---

## 6. Audio

- **Default (always available):** live TTS through `playFrenchAudio`, using the learner's audio settings. It costs nothing. The partner and "you" voices are picked by gender, the way `useConversationAudio` does it.
- **Optional ElevenLabs:**
  - Existing pieces: `src/lib/activity-audio-versions.ts` (provider choices `elevenlabs | local-natural | local-design | standard`), `src/lib/server/activity-audio-versions.ts` (`quoteActivityAudio`, `startActivityAudio`, `listActivityAudio`, `deleteActivityAudio`, and `dialogueBlocks(inputs: {text, voiceId}[])` at line 121), and the UI `src/components/flashcards/ActivityAudioStudio.tsx` (`attemptId`, `exercise`, `onSelect`).
  - Find where the inputs for `dialogueBlocks` are built from a listening exercise, and add a speaking path that gives the partner lines the partner's voice and the learner lines a "you" voice from `src/lib/activity-voice-cast.ts`.
  - Show `ActivityAudioStudio` in the Répéter stage. When a version is selected, play its per-line clips instead of live TTS, keeping shadowing gaps and speed.
  - API routes already exist under `src/app/api/scheduled-activities/audio/`.
  - The ElevenLabs key is `ELEVENLABS_API_KEY`, set up through the existing settings. Never hard-code keys.
- Audio cache: existing behaviour (`dataPath("audio", …)`, `src/lib/audioCacheManager.ts`). Nothing goes in `public/`.

---

## 7. Expression orale mode (Compétences)

- `src/app/speaking/page.tsx`: add `?mode=script` with the label "Préparer ce que je dis", next to `conversation` and `lesson`, and add its entry on the Expression orale landing page.
- The mode shows an exam and task picker built from `speakingTaskCatalog`, with the planner's exam selected by default. It creates an on-demand speaking activity with `POST /api/scheduled-activities/on-demand`, then shows `SpeakingActivityPlayer` inline on that page, or sends the user to `/flashcards?tab=activities&schedule=…&activity=…`. Pick whichever needs less duplicated code. Generation, storage and the player must stay shared.
- The sidebar entry already exists (`src/components/Navbar.tsx:103`, `competenceLinks`, "Expression orale" → `/speaking`), so no nav change is expected.

---

## 8. Versioning and changelog (AGENTS.md)

- The current version is `1.7.8+9` in `package.json`. Check the date of the latest `CHANGELOG.md` entry:
  - if it is the same day, use `1.7.8+10`;
  - if it is a new day, use `1.7.9+1`.
- Keep `package.json` and the root entry of `package-lock.json` in sync. Stay in the `1.7.x` series.
- Add dated `CHANGELOG.md` bullets under the current development version, one per distinct change:
  - the speaking activity in Activités;
  - the custom speaking choice in Nouvelle pratique;
  - shadowing and the fading script;
  - the phrase bank;
  - the exam timer and self-check;
  - ElevenLabs audio for speaking;
  - the Expression orale "Préparer ce que je dis" mode.

---

## 9. Tests and verification

### Unit tests

Run them with `npm test`, which runs `scripts/run-isolated-tests.mjs unit`. Tests use `node:test` and `node:assert/strict`.

- Add `tests/fixtures/speaking-activity.ts` with a valid TCF task 2 exercise and a TEF section A exercise.
- Add `tests/speaking-activities.test.ts` covering:
  - schema and validation: a valid fixture passes; it fails on a bad `correctIndex`, on duplicate options, and on tiles that don't rebuild the phrase;
  - `generateActivityJson` with a stubbed generator (copy `tests/activity-generation.test.ts`), including one repair round;
  - `speakingTaskSpec` and `activitySpeakingTask` for each exam, and for older activities that only have `lessonDraft`;
  - `supportsScheduledPractice` for speaking, and that simulation or exam categories are still excluded;
  - `onDemandSchema` accepting speaking;
  - deterministic scoring;
  - speaking output from the audio dialogue-block builder.

### Playwright

Run with `npm run test:e2e -- speaking-activity`.

- Add `tests/browser/speaking-activity.spec.ts`. Import `test`/`expect` from `tests/browser/fixtures.ts`. Mock APIs with `page.route` the way `on-demand-activity.spec.ts` and `listening-activities.spec.ts` do.
- Cover:
  1. creating a custom speaking activity from Nouvelle pratique;
  2. choosing a reply, using the translate and sound buttons (found by accessible name), and the tile rebuild;
  3. Répéter: fading levels and per-line reveal;
  4. Simuler: timer start and self-check ticks, then Terminer;
  5. `/speaking?mode=script` opening the picker and player.
- Run once with `test.use({ readingStyle: "focus" })` (Épuré).
- Save screenshots in light and dark mode for the user.

### Static checks

`npx tsc --noEmit` and the project lint must pass for the files you touched.

### Done means

- A planned speaking activity opens and finishes inside Activités.
- A custom speaking activity can be made and played.
- The Expression orale mode works.
- Unit and e2e tests pass.
- The CHANGELOG and version are updated.
- No unrelated files were changed.
