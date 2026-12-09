# Activity variety plan

9 Dec 2026 · status: approved 9 Dec — A1, B1, C1 chosen; not started.

Based on a full review of the 83 planner activities generated since the 2.0 switch (11 Nov – 9 Dec, 523 questions), Français libre (9 days), the Défi and a Révision session.

## What the review found, and where each problem comes from

| # | Problem | Evidence | Cause in the code |
|---|---|---|---|
| 1 | The same story retold all day | 30 Nov: 11 identical sentences between the reading and the vocab activity | `thread-context.ts` tells every step of the day: « Garde cette seule situation ». `activity-content.ts` adds « fais progresser selon APPROFONDISSEMENT plutôt que de changer de sujet ». |
| 2 | The same mission across days, duplicate chains | "Nouvelle collègue" ≈ 7 times on 30 Nov – 1 Dec; two "reconversion" chains on 30 Nov | `missions.ts` has a fixed list of 4–5 missions per theme; `missionFor` cycles through it. Catch-up and remade days re-use the same list. |
| 3 | A few names reused as different people | Nadia in 17 activities as 6 different people; Samira 12, Lina 10, Léa 9; Camille is the speaking partner in 4 of 7 | No name list anywhere in planner generation; the model falls back on favourites. |
| 4 | The same question wording and layouts | « Complétez la phrase. » ×40, « Choisissez la forme qui convient. » ×52; the same 4-part grammar layout 8 times | `grammar-sections.ts` picks parts from a small set by keyword; nothing rotates wording or layouts. |
| 5 | The right answer is often the longest option | 36 % of 437 choice questions (chance is 25 %) | No length check on options. Position is already fine: `balanceChoiceAnswers` shuffles at display. |
| 6 | Typed answers in listening | 3 "remettez dans l'ordre" questions with `typed_gap` (11 Nov, 1 Dec) | The no-typing guard in `thread-context.ts` covers vocabulary and grammar steps, not listening. |
| 7 | Français libre keeps picking the same video | "Jobs in French" picked on 5 days; InnerFrench E198 on 2 | `free-french.ts` picks the option sharing most words with the theme, from feeds that change every few days; it has no memory of earlier picks. |
| – | Stuck or failed generations | 7 failed, 4 stuck in "generating" (7 of the 11 are listening) | Separate clean-up, not part of variety. |

Not problems: the same words over several days (discover → recall → review), the same grammar point several times (its stages), right answers stored in slot 0 (shuffled at display).

## The plan

### Part A — Variety within a day (problem 1) · **Decision 1**

Keep one theme and one set of words per day, but stop retelling one text.

- **Option A1 (recommended): new situation per step.** The input document (reading or listening) keeps the mission. Vocab, grammar and speaking/writing each get their own short situation on the same theme, using the day's words. A check rejects a step that copies more than one sentence from the day's document.
- Option A2: one story that moves on. Each step is the *next scene* of the same story (same people, new facts), never a retelling. Same copy check.

Files: `thread-context.ts`, `activity-content.ts` (the APPROFONDISSEMENT line), `grammar-sections.ts` (récit and message parts), a new copy check next to `validateBriefExercise`.

### Part B — Variety across days (problem 2) · **Decision 2**

- **Option B1 (recommended): a fresh mission per day.** The fixed list becomes a set of seeds. Each day the planner asks for a new mission on the theme, in a different setting from the last 14 days (home, school, health, housing, shops, leisure, local services, work…), with the same request / inform / recount / argue purpose so exam alignment stays.
- Option B2: a bigger hand-written list, about 12 missions per theme, still cycled.

Both: catch-up and remade days never repeat a mission used in the last 14 days, and one day never holds two chains of the same mission.

Files: `missions.ts`, `engine.ts`, `generation.ts` (history already passed as « Earlier assignments »).

### Part C — Names (problem 3) · **Decision 3**

A shared list of about 150 French first names and surnames (varied origins, genders, ages) in one module, used by every generator. Each activity gets 2–4 names drawn at random, excluding names used in the last 14 days.

- **Option C1 (recommended): fresh names every time.** A person never reappears as someone else.
- Option C2: a small recurring cast (5–6 people with fixed jobs and lives) who appear across days, plus fresh names for everyone else.

### Part D — Question wording and layouts (problems 4, 5)

- Rotate grammar part layouts: no layout twice in a row, and none used more than twice in 7 days.
- Ask for varied, situation-specific question wording; reject a quiz where more than half the questions share one wording.
- Option length check: reject or repair a question when the right answer is clearly longer than every distractor.
- More matching, sentence-building and listen-and-build in vocab steps (grammar keeps choice, as approved).

### Part E — Typed answers in listening (problem 6) · not needed

Checked 9 Dec: the 3 questions are drag-to-order chronology tasks (`typed_gap` with a `task`), not typing. Nothing to change.

~~
Extend the no-typing guard to listening; ordering questions become "choose the right order" with four options, as the exam does. Convert the 3 saved typed questions.~~

### Part F — Français libre (problem 7)

Remember the last 14 picks and skip them; prefer something new over the closest theme match. Check the non-French filter still holds (the Kazakh items appeared on 30 Nov only).

### Part G — Refresh the missions of upcoming days (needed for B)

Each planned day stores its mission when the plan is made, so the 55 upcoming days (from 10 Dec) still carry the old fixed list. After B is built, run a one-off refresh:

- Only days that are in the future and whose activities were never opened.
- Replace only the mission (topic, input document, situation, task) and the titles that name it. Dates, skills, minutes, words, grammar points, stages, completed days and progress stay exactly as they are.
- Back up the database first, show a before/after list of the changed days, and run it on the real database only after the learner says yes.

### Part H — Failed and stuck generations · checked, no change needed

Checked 9 Dec:
- The 4 "generating" rows are abandoned jobs. `isAbandonedAttempt` already treats an expired lease as abandoned, so opening the activity starts it again.
- The 7 failures are quality gates rejecting bad drafts after 6 tries: answers not supported by the audio, missing oral markers, a recall quiz that showed its answer, too few formats. Five of those activities later got a good version. The two without one are an old schedule (13 Nov) and the 7 Dec listening, which generates again when opened.
- One failure was a malformed listening plan (`speakerGoals` as text), once, on the older listening path.

### Order and checks

1. E, F and H (small, separate). 2. C (names). 3. A and B together (the core), then G. 4. D.

Each part: unit tests, then generate a sample week in a test copy of the database (never your real one), re-run the review script, and compare the numbers above. Nothing spends ElevenLabs credits; listening samples stay text-only.

## Decisions (9 Dec)

1. Within a day: **A1**, a new situation per step.
2. Across days: **B1**, a fresh mission per day, no setting repeated within 14 days.
3. Names: **C1**, always fresh names from a large list.


## Build notes (9 Dec)

- B: a mission's subject never returns within 14 days, its setting within 7 (15 settings cannot cover 14 days).
- D: the answer-length check refuses a right answer at least 1.5× and 15 characters longer than every distractor, in planner quizzes only.
- G: applied 9 Dec to 53 days (11 Dec to 2 Feb) by copying the reviewed preview; backup `data/backups/dev-before-mission-refresh-2026-12-09T18-37-59.db`, list `data/backups/mission-refresh-applied-2026-12-09.txt`. 10 Dec was left: its activities are started catch-up work.
