# Schedule generator v4

The planner uses six competencies: listening, reading, grammar, vocabulary,
speaking and writing. Everyday French and immersion are classified within them.
Competency bars measure checked practice minutes, not mastery.

## Planning and content

`src/lib/schedule/engine.ts` owns dates, learning objectives, activity stages,
budgets, competency rotation, progressive CEFR levels and review references.
Short sessions rotate skills across seven study sessions; priority skills receive
additional allocation without excluding other competencies. Thirty-minute
sessions use two shortened activities. Longer sessions use 20–40 minute work
periods and 5–15 minute recall/correction periods, capped at 210 minutes daily.

Grammar and vocabulary concepts have one planned introduction. Recall is queued
for J+2, J+7 and J+21 on an available study day; overflow is deferred. Exam plans
include timed sections when their actual module duration fits the session, with
correction afterwards. DELF uses contextual preparation rather than a TCF/TEF
simulator. Grammar practice carries the assignment and selects the appropriate
exercise format; other creators receive explicit level, task and scope settings.

The engine creates reference assignments, not a finished AI programme. Content
generation replaces every eligible slot in batches containing at most fourteen
calendar days and thirty-two assignments. Validation preserves the engine's
metadata and vocabulary subsets, checks complete coverage, and rejects duplicate
titles and instructions. Automatic providers repair an invalid batch once;
manual imports return actionable validation errors. A complete programme passes
its final audit before it replaces any saved work.

## API exchange

POST `/api/schedule/generate` with setup settings and `provider` starts a draft.
Responses contain `draftId`, `completedDays`, `totalDays` and, for manual mode,
`prompt`. Submit subsequent requests with `draftId`, `provider`, and the manual
`response` when applicable. Automatic clients repeat requests until an `id` is
returned. The final transaction creates the programme and consumes its draft.

POST `/api/schedule/:id/regenerate` uses the same batch exchange. Its default
mode is `preview`; once ready, it returns replacement activities, a `draftId`
and a snapshot `token`. POST with `mode: "apply"`, that draft and token applies
the preview. Changed schedules or a changed local date require a new preview.
Past sessions, checked activities, original checked IDs and date-based notes
are retained. Partially completed days use only their remaining minute budget.

Adjustment moves existing assignments while preserving review order. Deadline
plans retain their deadline and save work that does not fit as an explicit
backlog; pace plans extend as needed. Activities that fit remain intact. A shorter daily budget can separate the
response and correction stages while preserving the assignment, original first
ID and total minutes. Timed sections remain intact. Legacy oversized blocks
become distinct recognition/application/correction stages.

Profiles use version 4 and existing SQLite tables; no schema migration is
required. Older schedules remain readable and are upgraded only through the
regeneration preview. AI result-based adaptation is outside this implementation.

## Verification

- `tests/schedule-engine.test.ts`: settings/level/exam matrix, whole-programme
  quality, the read-only 95-day regression fixture, reviews, exact budgets,
  partial preservation, deadline backlog and provider repair behavior.
- `tests/browser/schedule-overhaul.spec.ts`, `planner.spec.ts` and
  `planner-writing-handoff.spec.ts`: manual/automatic batches, preview/apply,
  stale snapshots, notes/completion, responsive layout and practice handoffs.
- Browser fixtures require a separate `FRENCHPREP_TEST_DATABASE_URL` and run on
  port 3004 with `playwright.schedule.config.ts`. The explicit test database
  override also works when Next sets NODE_ENV to development. The test build
  directory is separate from the user's running application. Keep the test
  database outside Playwright's cleaned `test-results` directory.

The regular unit suite also contains an existing MCP startup failure when its
subprocess runs outside the repository: an `@/lib/lesson-theme` import cannot be
resolved. On Windows, `prisma generate` can fail while a running app holds its
engine DLL; with an unchanged schema, the direct Next production build validates
the app using the existing generated client.
