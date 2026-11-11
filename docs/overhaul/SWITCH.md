# Weekend switch: step by step

> **Superseded for the in-place switch by [`SWITCH-RUNBOOK.md`](SWITCH-RUNBOOK.md) (11 Nov 2026).** The history sections below stay valid; the step-by-step parts and "way A" (old code on the new database) do not: the old start script's `db push` refuses that database.

Target: **Saturday 7 or Sunday 8 November 2026.** Nothing here switches anything by itself. Every step in "On the day" waits for your explicit go.

The idea: your study app (`E:\Generation\french-prep`, branch `main`) stays **the one app and `prisma/dev.db` the one database**. The overhaul code is merged into it. Your data is never copied between two apps: there is one database, updated in place after a backup, and the way back is tested.

Rehearsal done on 5 Nov 2026 (results in "What the rehearsal showed"). Re-run it on the Friday night or the morning itself, because your data keeps growing.

---

## 1. Who does what, and how long

| # | Step | Who | Time |
|---|---|---|---|
| 0 | Nothing to commit: `main` is at `f9e89410`, with only untracked items (`.claude`, `.tmp-grammar-recovery.ts`, `.tmp-ui`, `exports`), checked 6 Nov. If you commit to `main` before the day, tell Claude: the conflict check has to be repeated. | You | 0 min |
| 1 | Cut-off: **`caffea79`** (`1.7.13+15`), the commit before 7.1. Chosen 6 Nov; see "Before the day". | Done | 0 min |
| 2 | Fresh rehearsal on a copy of the database as it is *now*. | Claude | 15 min |
| 3 | Close the study app (Stop FrenchPrep) and say **go**. | You | 1 min |
| 4 | Backup: database, audio, and a tag on `main` marking where you were. | Claude | 5 min |
| 5 | Merge the branch into `main`. It already contains `main`, so no conflicts are expected (see section 3). | Claude | 5 min |
| 6 | Generate the database client and apply the schema to the real database. | Claude | 3 min |
| 7 | Automated checks on the real data: counts, readers, tests, type check. | Claude | 15 min |
| 8 | Start the app (Start FrenchPrep) and a ten-minute walk through it. | You | 10 min |
| 9 | Go or no-go on the pass/fail list (section 6). | You | 2 min |
| 10 | Trial for a few real study days. | You | days |

Total for you: about 30 minutes of attention. Claude's steps run mostly unattended.

## 2. Before the day (Friday or Saturday morning)

1. **`main` has nothing uncommitted** (step 0). The study folder is yours, so any new commit there is yours too.
2. **Cut-off: `caffea79`.** It leaves out 7.1, which changes the live lesson import, because no real YouTube link has been tried. Results on this commit, 6 Nov: full `npm test` three times, each 1,549 passed, 0 failed, 3 TODO; typecheck, `check:design`, `check-green` and the blocked-AI build all clean. Anything later waits for the next, normal merge. Run these steps from this file on the overhaul branch: the copy that arrives in `main` at the cut-off is older.
3. **Re-run the conflict check** (section 3) if you have changed `main` since `f9e89410`.
4. **Check the free disk space**: the backup needs about 1 GB.

## 3. Conflicts with `main`

**Current state (6 Nov 2026):** the user chose to bring `main` into the overhaul branch before the day, so the switch has nothing left to resolve. `main` at `f9e89410` was merged in through a checked rehearsal (`b22209d0`). There were five conflicts: version lines in `package.json` and `package-lock.json`, `CHANGELOG.md`, and wording only in `ActivityAudioStudio.tsx` and `SpeakingActivityPlayer.tsx`, keeping all of `main`'s behaviour. **If `main` changes, repeat this step in a throwaway folder, with tests, before the day.** Check with `git merge-tree --write-tree --name-only main claude/competences-overhaul`.

**Checked again 6 Nov on the cut-off:** `main` is still `f9e89410` and an ancestor of `caffea79`; `git merge-tree --write-tree --name-only main caffea79` reports no conflict, and its tree equals `caffea79`'s (`a3ccdfac`).

**Older check, obsolete since `main` was committed and merged in; kept for the record:**

Checked on 5 Nov 2026 with a read-only comparison: your uncommitted changes (`git diff HEAD` of the study folder, saved as a patch) were test-applied to this branch with `git apply --check`. Nothing in the study folder was touched.

| File | Result |
|---|---|
| `src/lib/vocabulary.ts`, `src/lib/vocabulary-catalog.ts`, `src/components/flashcards/StoryPassage.tsx` | **No conflict.** The branch has not changed them since it was cut from `main`. |
| `package.json`, `package-lock.json` | **Conflict, version line only.** You are at 1.7.10+20; the branch is at 1.7.12+7. Resolution: keep the branch's dependencies and scripts (they differ only by the new `eval:live` script) and set the version to the next one after the branch's, per `AGENTS.md`. |
| `CHANGELOG.md` | **Conflict at the top of the file.** Both sides added entries in the same place. Resolution: keep both sets of entries, newest version first. |
| `next-env.d.ts` | Ignore. It changes whenever the dev server runs and is never committed. |
| Your untracked files (132 outside `.tmp-ui`, 2 of which are `.tmp-grammar-recovery.ts` and `.claude/launch.json`) | **No collision**: none has the same name as a file in the branch. |

If you commit more than those seven files before the weekend, re-run this check:

```bash
git -C E:/Generation/french-prep --no-optional-locks diff HEAD > "$TEMP/main-work.patch"
git -C <overhaul folder> apply --check "$TEMP/main-work.patch"
```

Once your work is committed, the real merge shows the same three files in conflict and nothing else.

## 4. On the day

All commands run from `E:\Generation\french-prep` unless they say otherwise. Claude runs them; you only say go.

### 4.1 Stop and back up

1. You: close the app with `Stop FrenchPrep.cmd`. Confirm nothing is listening on port 3000.
2. Claude: tag where `main` is now: `git tag pre-overhaul-switch main`.
3. Claude: take the database backup with SQLite's own backup routine, the live file opened read-only, into a new dated folder outside any repository:

   ```bash
   python -I E:/Generation/french-prep-competences/scripts/switch/switch-tools.py backup prisma/dev.db "E:/Generation/fp-work/switch-backup-2026-11-07"
   ```

   The tools aren't in the study folder until the merge in 4.3, so until then they run from the overhaul folder, with the study folder as the working directory. Use the date of the day.

   It stops if a journal or write-ahead file is next to the live database, checks `integrity_check`, records every table's row count in `counts-before.json`, and confirms the backup matches the live file. **If it stops or reports anything but `ok`, there is no switch.**
4. Claude: copy `data/audio`, `data/exams`, `data/speaking-notes` and `data/cache` into the same folder (about 630 MB, one to two minutes). The merge never touches `data/` (it is not tracked by git), so this is a belt-and-braces copy.
5. Claude: run the audio reference check on the live data: `python -I E:/Generation/french-prep-competences/scripts/switch/switch-tools.py audio prisma/dev.db data`. It lists every exam audio file the database points at and whether it exists.

### 4.2 Test the way back first, on a copy

Before changing anything real, Claude proves the backup can be restored:

```bash
python -I E:/Generation/french-prep-competences/scripts/switch/switch-tools.py restore-test <backup folder>/backup.db <backup folder>/counts-before.json <backup folder>/restore-scratch.db
```

It restores into a scratch file and compares every row of every table with the backup. Expected: `counts and rows identical to backup: True`. A restore that hasn't been proven is not a way back.

### 4.3 Merge

```bash
git merge --no-ff caffea79 -m "switch: merge the competences overhaul at the cut-off"
```

Merge the cut-off commit, **not** the branch name: the branch tip has 7.1 and later work. No conflicts are expected (section 3). If any appears, stop: it means `main` changed, so go back to the rehearsal. Set the next version in both `package.json` and `package-lock.json` if needed, and commit. Check that `git status` shows only what you expect.

### 4.4 Schema and client

The schema change is additive: one new column with a default (`ScheduledActivityAttempt.schemaVersion`, existing rows get `0`) and two new tables (`GenerationJob`, `GenerationPart`). No existing column or table changes.

```bash
npx prisma generate
npx prisma db push
```

`prisma/schema.prisma` hard-codes `file:./dev.db` and doesn't read `DATABASE_URL`, so `db push` always hits the `dev.db` beside the schema it is given. On the day that is the study folder's database, which is the point, so run it only from the study folder. A rehearsal on a copy needs a schema copy with another url, plus `--skip-generate`. Prisma prints what it will change and refuses data loss on its own; if it ever asks to reset or drop anything, **stop**, that is a no-go. `package.json` gains no dependencies, so no `npm install` is needed. If `npm ci` is wanted for hygiene, do it only after the checks.

### 4.5 Checks on the real data

```bash
python -I scripts/switch/switch-tools.py compare <backup folder>/counts-before.json prisma/dev.db
```

Then, no AI: the same readers the app uses, on a copy or the restore scratch file because one step writes a throwaway job row (`npx tsx scripts/switch/read-check.mts`, with `FRENCHPREP_TEST_MODE=1`, `FRENCHPREP_TEST_ROOT` and `FRENCHPREP_TEST_DATABASE_URL` pointing at that copy); the full `npm test` (three clean runs); `npx tsc --noEmit` (0 errors); `npm run check:design`; the green check; and `FRENCHPREP_BLOCK_AI=1 npm run build`. The browser suite is **not** run in the study folder, because it rewrites tracked screenshots and `next-env.d.ts` there. It ran on `caffea79` on 6 Nov (section 9) and the merged tree is identical, so check that with `git rev-parse <merge commit>^{tree}` against `a3ccdfac`, using the merge commit itself and not a later version commit. If the tree differs, stop and rerun the suite in a throwaway folder under `fp-work`.

### 4.6 You start the app and look

`Start FrenchPrep.cmd`, then about ten minutes:

1. Dashboard: today's programme and the word of the day show.
2. Planifier: open a past day and a current one.
3. Open one finished activity and one half-done one (Reprendre works).
4. Vocabulary: search a word, open a card, check the count under "Ma collection".
5. Grammar: open a saved lesson.
6. Mes leçons: open the saved exam lesson.
7. Exams and progress pages show your history.
8. Toggle dark mode on two screens.
9. AI et réglages → Tester la connexion once (one tiny real call to your own provider, only if you agree).

## 5. The way back

Two ways, in order of preference:

**A. Code only, keep today's data** (fast, about 2 minutes, loses nothing). Because the schema change is additive, the old code runs on the new database (checked on a copy: an insert written the old way gets `schemaVersion = 0` by default and the old queries ignore the extra column and tables). Close the app, then `git reset --hard pre-overhaul-switch` on `main` (only with your go; it removes the merge commit and nothing else), then start the app.

**B. Full restore** (use if the database itself looks wrong). Close the app, rename the current `prisma/dev.db` to `dev.db.after-switch` (don't delete it), copy `backup.db` from the backup folder to `prisma/dev.db` (the app is closed and the backup is one complete file, so a plain file copy is safe), then run `compare` against `counts-before.json`: every count must match. Anything you did after the backup is lost, which is why the first trial day shouldn't start before the checks pass. Audio created after the backup stays on disk and isn't affected.

The restore routine (the restore-test command) has been run on a copy on 5 Nov: counts and the content of every row matched the backup exactly.

## 6. Go or no-go

**Go only if every line passes:**

| Check | Pass |
|---|---|
| Backup | `integrity ok`; every table count equals the live database; restore test identical |
| Merge | no conflict on the day, or only ones allowed by the conflict rule below |
| Schema step | no data-loss prompt; `compare` shows no table with fewer rows, only the two new tables |
| Readers | every saved activity attempt readable except the failed ones that never had content (6 on 5 Nov); all lessons and practice sessions parse |
| Unit tests | three full runs, all passing |
| Type check | 0 errors |
| Design, green check, build | all clean |
| Browser suite | on `caffea79`, no failure beyond on-demand at 390 px, any flaky test named; merged tree equals `a3ccdfac` |
| Audio | every referenced exam audio file exists; file counts in `data/` are the same as before |
| Your walk | all nine points work, no error page, your data visible |

**Conflict rule (user, 6 Nov 2026).** A conflict in code is acceptable only if all of these hold: it was resolved and committed on a rehearsal branch before the day; both sides' behaviour is kept and checked; typecheck, tests, build and the browser specs for the touched screens pass; and the user has seen before and after shots of each touched screen. It stays a no-go if it touches the schema, the data layer or saving, or if a resolution drops one side's behaviour. Files git merges silently can still be wrong, so the full test run is part of the merge.

**No-go (back out with way A) if:** the backup or integrity check fails, a conflict breaks the rule above, Prisma asks to drop or reset anything, a count falls, a saved lesson or exam doesn't open, or you see an error page on any main screen.


## 7. The trial: one app, one database, no copying

- You study in `E:\Generation\french-prep` as always, at `http://127.0.0.1:3000`. That is the **only** app that opens `prisma/dev.db`.
- Do not start the overhaul folder (`E:\Generation\french-prep-competences`) against real study. Its `prisma/dev.db` is a copy from 4 Nov and is already out of date. At the switch, Claude renames it to `dev.db.old-copy-4-nov`, so it can't be opened by mistake; nothing is deleted.
- Nothing is synced or copied during the trial. New work from the overhaul folder reaches the study app the same way as this switch: one merge, after a fresh backup, with your go.
- **The overhaul folder stays until the trial ends**, unlike plan 14.4 says. Its junctions to `data/models` and `data/venvs` stay too. Only when you decide the trial is over does Claude remove them with `cmd /c rmdir data\models` and `cmd /c rmdir data\venvs` (never a recursive delete), confirm the study folder still has them, and then remove the worktree. Release notes and changelog consolidation only if you ask.
- During the trial, the first day uses the backup folder as a safety net; keep it at least until the trial ends.
- If something looks wrong, say what you saw; the first move is way A, with the database kept.

## 8. What still runs the old way that weekend

Everything that creates content still uses the existing paths. All ten generation recipes (`flags.ts`, now including `word-card`) are on `legacy` and the new engine isn't connected to any screen (`src/lib/generation/flags.ts`):

| Still old | Notes |
|---|---|
| Listening, reading, writing, speaking activities and their generation | Old pipeline, old players |
| Link lessons, quizzes, answer analysis | Old |
| Exam generation and the exam players (comprehension and expression) | Old; stage 13 hasn't started |
| Planifier creation, vocabulary activities, custom activities | Old paths and rules |
| Old players and results screens (stages 6 to 13) | Not started, nothing removed (14.2 not run) |

What **is** new on that weekend, and so what your trial exercises:

- Every AI call runs through the new provider code, with central limits, retries and time limits (Codex and Gemini CLI run at most two calls at once; usage limits slow the queue down and then recover). **This could not be tested with real AI in the rehearsal**, so the one real connection test on the day matters.
- Saved activities open through a tolerant reader; unreadable ones offer "Recréer".
- The generations bar shows staged jobs; AI connection choice is saved on the server.
- The green clean-up: neutral light and dark surfaces, flashcards, Essentials.
- The new look on the kept screens (9.1c, the rounds you approved): sidebar, dashboard, Activités, Planifier, grammar lessons, Daily French, Actualités, Analyse de texte, Search, audio pill, job bar, word card, help panels, speaking home. The audio studio and speaking player wait until after Saturday.
- Some technical wording still shows, on purpose, until those screens are rebuilt: `AIJobBar`'s model line, "Erreur serveur" in free conversation and recorder screens, Chatterbox and RTX wording, raw source codes on listening and reading landings, "Gemini API" in exam players, "fournisseur IA" in writing help. The full list is under "Leaks left" in PROGRESS.md (9.5).
- The corrected gap-filling dialogue table.
- The job bar reopens by itself after a reload when work is running or a job has failed, which `main` doesn't do. Open, it covers the first word-save button in a lesson at 1280 and 1440 px until you collapse it with « Réduire la file », and the collapse isn't remembered across reloads. Collapsed, it's a pill that only overlaps those buttons as you scroll past. Measured 6 Nov (`fp-work\rehearsal-6-nov\screens-jobbar`); not a no-go, because one click clears it.
- Quiet additions: two empty job tables, and a `data/generation-settings.json` file that may appear.

## 9. What the rehearsals showed

### Fresh rehearsal on the cut-off (6 Nov 2026, `caffea79`, in `E:\Generation\fp-work\rehearsal-6-nov`)

Backup: integrity `ok`, 43 tables, 7,841 rows, matches the live file; restore test identical. Schema on the copy: 43 to 45 tables, no data-loss prompt, no table with fewer rows. Readers: 6 lessons; 113 of 119 attempts readable, and the same 6 failed-with-no-content; 4,861 of 4,861 practice sessions; 923 words. Old-style insert gets `schemaVersion = 0`. Restore over the migrated copy matched. Exam audio 39 of 39. Files: `data/audio` 1,721, `exams` 147, `speaking-notes` 2, `cache` 4. Growth since 5 Nov is your own study. 22 of 22 screen shots with real data and no error page (`/progress` redirects to the dashboard, so two of them show the same page).

Browser suite: run 1 with retries, 362 passed, 1 failed, 1 flaky. Run 2 without retries, 363 passed, 1 failed. The failure is on-demand at 390 px, expected. The flaky test is new: `scheduled-activities:1641` (matching drag and drop), which passes 20 of 20 alone, cause unknown. The four earlier flaky tests didn't fail in either run, so their cause is still unknown too.

Known flaky unit test, also in the cut-off: `word-card-recipe.test.ts:347`, "family: each missing card gets its own call at the same time" (1 !== 2). It didn't fail in the cut-off's three runs, but it failed twice on later code while six sessions were running, and it measures overlap with a fixed delay. If it's the only failure in a run on the day, name it, rerun and count three clean runs in a row; the target stays three clean runs. Word card generation stays on `legacy` at the cut-off, so a learner doesn't reach this recipe.

A second one, seen once on later code with many sessions running: `generation-api.test.ts:109`, "a failure shows a fixed sentence, then Retry keeps finished stages and completes", timed out waiting for the job to complete. The rerun of the full suite and 8 of 8 runs of that file alone passed; cause unknown. Treat it the same way on the day.

Not run: the real merge, schema push, walk and before-and-after file counts, real AI, a real YouTube link, the `data/` folder copy.

### First rehearsal (5 Nov 2026)

A backup of your live `prisma/dev.db` taken with SQLite's backup routine, source read-only, into a temp folder outside any repository: integrity `ok`, 43 tables, 7,647 rows, identical to the live file at the moment of the backup (the app was running and idle; there was no journal or write-ahead file). The schema was applied to the copy only.

| | Before | After the schema |
|---|---|---|
| Tables | 43 | 45 (`GenerationJob`, `GenerationPart` added) |
| Lessons | 6 | 6 |
| Scheduled activity attempts | 119 | 119 (all `schemaVersion = 0`) |
| Practice sessions | 4,731 | 4,731 |
| Vocabulary items | 895 | 895 |
| Grammar lab lessons | 25 | 25 |
| Schedules / days | 5 / 97 | 5 / 97 |
| Every other table | unchanged | unchanged |

Read through this branch's code: all 6 lessons parse; 113 of 119 activity attempts read as valid exercises, and the other 6 are failed generations that never had content (`status = failed`, empty `generatedJson`; the reader reports "empty" and the app shows "Recréer"); all 4,731 practice sessions parse. A throwaway job with a part was written, read back and deleted. Old-style inserts still work on the migrated database. A restore of the backup over the migrated copy matched the backup row for row.

Audio: nothing copied. All 39 exam audio files the database points at exist in `data/exams`. The other audio (listening, speaking) is not stored in the database: it's looked up by content hash at play time, so file counts are the check. The overhaul folder's copy (taken 4 Nov) has 1,677 audio files; the study app now has 1,689, because it keeps creating audio. That is expected, and it is why audio is never copied between the two.

Browser run against the copy with `FRENCHPREP_BLOCK_AI=1`, using the existing isolated-test mechanism (dev server on a free port inside the test run, no preview server): 11 screens in light and dark, 22 of 22 loaded with real data and no errors. Screens: dashboard, Planifier, vocabulary, grammar library, a saved grammar lesson, Mes leçons, a saved exam lesson, exams, progress, revision, settings. Screenshots stay outside the repository; their paths are in PROGRESS.md.
