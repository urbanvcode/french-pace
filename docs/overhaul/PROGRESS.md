# Overhaul progress

**Current chunk: 1.2 Timing and live eval runner** (M · Deep)
**Plan:** [PLAN.md](PLAN.md). Read only the current chunk there.

## Status
| Stage | Chunk | Status | Commit or note |
|---|---|---|---|
| 0 | 0.1 Create isolated worktree | Done | Setup only, see below |
| 0 | 0.2 Handoff files and flags | Done | Commit titled `0.2:` |
| 1 | 1.1 Recorded-response fixtures | Done | Commit titled `1.1:` |
| 1 | 1.2 Timing and live eval runner | Next | |

Chunks not listed haven't started. Add a row when you start one.

## Setup facts
- **Branch folder:** `E:\Generation\french-prep-competences`, on `claude/competences-overhaul`, created from `main` at `98e354d5`.
- **Study app:** `E:\Generation\french-prep` on `main`. Don't change its code or data.
- **Run this branch:**
  ```bash
  npm --prefix E:/Generation/french-prep-competences run dev -- --port 3001
  ```
  In the Claude desktop app, this is also the preview config `competences-overhaul`, kept in the study folder's untracked `.claude/launch.json`. Don't use `start-frenchprep.ps1` or `Stop FrenchPrep` here; they assume port 3000.
- **Copied on 2026-11-04:**
  - `.env.local`
  - `prisma/dev.db`, using SQLite's backup API; integrity `ok`, with 6 lessons, 112 activity attempts and 4,562 practice sessions
  - `data/audio`, `data/exams`, `data/speaking-notes`, `data/cache`
- **Own install:** `node_modules` is a real folder with its own generated Prisma client. Never replace it with a junction.
- **Not copied:** `data/backups`, and loose files in the `data/` root such as screenshots and `Lexique383.tsv`, which `src` doesn't reference.
- **Linked, not copied:** `data/models` (17 GB) and `data/venvs` (3.8 GB) are junctions to the study folder.
  - Nothing enforces read-only, so don't install or download models from this branch, because that would change the study app's copy.
  - **Before removing this worktree**, run `cmd /c rmdir data\models` and `cmd /c rmdir data\venvs`, confirm the study folder still has them, and only then run `git worktree remove`. See plan Chunk 14.4.

## Working notes
- `next-env.d.ts` changes whenever `next dev` or e2e runs, because it records the active types path. Leave it out of commits.
- Live evals and real audio use the same Codex and ElevenLabs accounts as the study app. Paid audio only runs with the user's approval.
- Sizes in the plan are estimates. Recalibrate them here after Chunk 1.3.
- The unit runner only finds `tests/*.test.ts`, not subfolders. Generation fixtures live in `tests/generation/fixtures.ts`, and their tests in `tests/generation-failures.test.ts`.
- Run one test file with `npm test -- tests/<file>.test.ts`. Tests marked `expectedFailure("<chunk>")` are `todo`: they fail today without failing the run. Remove the marker in the chunk it names.
- Provider-level truncation and empty replies (`stop_reason`, `finish_reason`) aren't in these fixtures, because they need the adapters. Chunk 2.2 adds them as contract tests.
- Part-level repair has no test yet, because the API doesn't exist. Chunk 4.3 adds it.
- `tooManySentences` tests the limit only. Whether real captions exceed 500 sentences is still unconfirmed; check in Chunk 1.3.

## Decisions since the plan
None yet.

## Measured numbers
None yet. Chunk 1.3 writes `BASELINE.md`.

## Known issues
- `npx tsc --noEmit` already fails on `main`'s code, and none of the errors come from overhaul files. They include `ScheduledActivities.tsx:1508-1513`, on the lines of the suspected gap-answer bug (Chunk 5.4), and `grammar-lab/studio-examples.ts:44`. Check only that new work adds no errors, until those chunks fix them.
