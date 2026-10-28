# Course overhaul — merged audit and revised plan (27 Oct 2026)

## Context

The learner says activities across skills feel disconnected and repetitive, and they see no daily progress, so motivation drops within the day. A fresh read-only audit (27 Oct) was compared with the original audit (`docs/learning-course-audit-2026-10-26.md`, IDs from `docs/audits/2026-10-26-course-evidence.json`) and the 16-part roadmap (`docs/activity-schedule-overhaul-plan.md`). Nothing in the app or live DB has been changed. Learner's priorities: **1. connected days, 2. visible progress, 3. real recall/practice.** Writing/speaking linkage is secondary. Listening (ElevenLabs API + local generation, first iteration) needs its own improvement pass.

Active course: `cmuuxwlis001yk6rwf6zv3y3v`, TCF Canada B1→B2, 5 Oct 2026–7 Jan 2027, Mon–Fri 3.5 h.

## Original findings re-checked today

| ID | Original finding | Status 27 Oct |
|---|---|---|
| S1 | Progression is calendar-driven; generator only sees the same activity ID | **Still true** (`scheduled-activities.ts` ~L423) |
| S2 | Recall labels/intervals disagree with calendar | **Still true** ("après 2 jours" recalls 7+ days later) |
| S3 | Milestones not reflected in calendar (first simulation wk 10) | Not re-checked; plan unchanged, so assumed still true |
| S4 | Shared rotating constraints → repetition, no transfer | **Still true**; cause pinned down below |
| V1 | Vocab thin sequence, 30/30 MCQ, conflicting stage/objective | **Still true**, same counts |
| G1 | Grammar = discovery + recall, almost no practice ladder | **Still true** (34/33 vs 5) |
| G2 | Grammar support link drops topic/stage | Not re-checked |
| R1 | Reading always 2 short texts + MCQ; errors not followed up | **Still true** |
| R2 | 26 Oct reading says 7/8, verdicts 6/8 | Still in data (I quoted the wrong 7/8 summary earlier) |
| L1/L2 | Listening: written synthesis burden, artificial recaps | Not re-checked; listening is being reworked anyway |
| W1/W2 | Writing task purpose vs TCF label; copied rewrites counted | Not re-checked |
| O1 | Speaking task purpose mismatches | Not re-checked |
| O2 | 53 SpeakingSubmission rows are test fixtures | **Still true**: 53 rows, 1 distinct transcript, so no real speaking evidence |
| O3 | Pronunciation endpoint claims phonetic/CEFR from text matching | Not re-checked |
| Q1 | Validators check structure, not pedagogy | Still true by code |

## New or sharper findings today

- **N1 — Mechanism of incoherent tasks.** `engine.ts` picks skill, objective (`occurrence % n`), stage (`occurrence % 3`), situation (12), angle (8), constraint (12, changes every 7 slots) and theme independently. That explains the two-paragraph vocab task, titles like "Correction · Demander et préciser", and the same constraint across ~7 consecutive activities.
- **N2 — Daily goal is unreachable, so days always look failed.** 7 activities/day planned. Checked per day since 12 Oct: 0–6 (typically 3–5). No day marked complete since week 1 (`completed` = 0 for every day from 12 Oct), even on 6/7 days. This links directly to the motivation complaint.
- **N3 — Writing/speaking slots are generic links.** Their `appLink` is just `/writing` or `/speaking`. The planned mission isn't passed on, and the slot is ticked by hand.
- **N4 — Theme labels and word sets drift apart** (e.g. a "Culture et loisirs" recall using mobility words).

Corrections to what I said earlier: day completion is based on checks, not attempts (52 checked so far). The 7/8 reading feedback I quoted is the inconsistent R2 record. Speaking counts are fixtures, not practice.

## Revised plan

Reuses the 16-part roadmap but reorders it around the learner's priorities. Each part ends with the learner reviewing it before the next. Part numbers in brackets refer to the old roadmap.

1. **Safety baseline [1].** Fresh backup of `prisma/dev.db`, `data/audio`, `data/exams` with a verified restore to a separate folder. Isolated test DB/runner ported selectively from the old worktree (`scripts/run-isolated-tests.mjs`, `scripts/test-environment.mjs`, `src/lib/db.ts` guard). Fix the 4 known failing tests. No live data touched.
2. **Trustworthy evidence, minimal [2].** Reversibly quarantine the 53 speaking fixtures, derive counts from verdicts (R2), and stop text-match CEFR claims (O3). Preview, rehearse on a copy, then apply only with the learner's OK.
3. **Activity brief contract [3].** One brief per activity: target items, operation, inputs/source refs (including earlier activity or learner response), success evidence, minutes. Situation and constraint must serve one communicative task (fixes N1). Old activities stay readable.
4. **Connected day planner [13 + 12].** Fewer, longer blocks (≈4 for 3.5 h): input → focused practice on items from that input → short output → retry of errors, plus a separate due-review block. Review capacity budgeted before new introductions, with truthful interval labels (S2, S4, G1).
5. **Shared generation context [5].** Prompts get the day's materialized source texts, target items and recent errors across activities. Recalls get the source activity's content. Plausibility checks on distractors (`src/lib/quiz-quality.ts`).
6. **Real recall and practice [4 + 6 + 7].** Stage-to-format mapping: MCQ only for recognition. Retrieval is typed with targets hidden. Practice uses gap/transform/repair. Short, proportionate production. Reuse the existing interactive formats (`src/lib/interactive-practice.ts`, `InteractivePracticeAnswer.tsx`).
7. **Visible progress [14].** A daily goal that is achievable and counts real work. Day auto-completes when its core blocks are done. Each session ends with "what you practised / what's next and why"; misses roll into a capped catch-up, not stacked duplicates.
8. **Reading follow-up [8].** Error-type tags lead to a targeted check on a new text, plus genre variety.
9. **Repair the existing course [15 + 16].** Preview-then-apply replanning of future days from the actual date, keeping 7 Jan and 3.5 h. All completed and started work preserved, with rollback.
10. **Later tracks:** listening iteration 2 [9] (ElevenLabs + local; natural scripts, separate synthesis), writing/speaking mission linkage and TCF task alignment [10, 11, N3], grammar support link [G2], milestones [S3].

Every change also applies to fresh courses for other students. Learner-specific repair stays separate. Version/CHANGELOG per AGENTS.md (1.7.x patch + build counter).

## Verification

- Planner unit tests on the 95-day regression profile plus synthetic profiles: connected handoffs, stage/format agreement, no contradictory titles, review capacity fits, achievable daily goals.
- Generate a sample week in an isolated DB. The learner reviews concrete content for every block before any live course change.
- Fresh backup restore verified before any live write; preview/rollback tested on a copy first.

## Execution record

| Step | Status | Result |
|---|---|---|
| 1a — Fresh backup | Done 27 Oct 2026, 07:53 UTC | `data/backups/course-overhaul-20261027` (git-ignored): 43 tables, 46 scheduled attempts, active schedule `cmuuxwlis001yk6rwf6zv3y3v`, 1,641 media files (570,299,102 bytes), integrity `ok`, restore rehearsal verified. Script: `scripts/course-safety-backup.py` (ported from the old worktree). |
| 1b — Isolated test runner and guards | Done | `npm test` / `npm run test:e2e` use `scripts/run-isolated-tests.mjs`; `db.ts` fails closed (`src/lib/test-guard.ts`); data paths and `.env.local` redirect under the test root; no test reads `prisma/dev.db` or calls port 3000. Full unit suite 554/554 at this point. |
| 2 — Trustworthy evidence | Done in code; live quarantine not applied | Verified counts on read and save; transcript-only pronunciation wording; fixture-excluding speaking counts. `scripts/repair-learning-evidence.ts` (preview default) rehearsed on a backup copy: 53 rows, idempotent, rollback OK. |
| 3–4 — Brief contract and connected day planner | Done | `ActivityBrief` on every new activity; `src/lib/schedule/missions.ts` mission bank; one thread per day (input → vocabulary/grammar → output → exit), max six blocks and 60 minutes; grammar ladder; consolidated, honestly labelled reviews; exam task follows the mission's purpose. |
| 5–6 — Shared context and real recall | Done | Prompts carry earlier steps' documents and recent errors (`src/lib/schedule/thread-context.ts`); format rules and deterministic checks per operation. |
| 7 — Visible progress | Done | `dailyGoal`; day view "Fil du jour" and goal line; calendar marker; optional extras excluded from catch-up. |
| 8 — Reading follow-up | Partly | Single genre-true text unless the mission compares positions; recent reading errors feed later prompts. A dedicated error-type follow-up sequence is not built. |
| 9 — Repair the existing course | Preview only | `scripts/preview-course-repair.ts` on a read-only copy (28 Oct): 43 days kept, 52 future study days rebuilt (363 → 302 activities), no in-progress work on replaced days. Apply through the app's Regenerate preview after merging. |
