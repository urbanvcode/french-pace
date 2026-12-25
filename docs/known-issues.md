# Known issues

## AI queue tests time out on GitHub's runners

**What:** tests that go through the AI queue time out on GitHub Actions (Linux and Windows runners
alike) and pass on a developer's machine. Skipping the four worst files wasn't enough: other files that
use the queue (answer analysis, for one) hang the same way. CI therefore runs only the checks and the
build for now; run the full suite locally before a release:

```
npm test
```
node scripts/run-isolated-tests.mjs unit tests/ai-request-queue.test.ts tests/ai-job-list.test.ts tests/ai-gateway.test.ts tests/activity-cutover.test.ts
```

**What is known (17 Dec 2026):**

- On the runner, a job's database write (`generationJob.create` from `createRequestJob`) waits the full
  30 s and fails with Prisma `P1008`, while other writes go through. In the universal-queue test this is
  the first word's request job, made right after « Stop all », delete and resume.
- Not the connection pool (passes locally with `connection_limit=1`), not WAL (fails with WAL on too),
  not a second server (fails without one), not the operating system (fails on both runners).
- One cause found and fixed: a test held a write lock through `node:sqlite` in the same process as
  Prisma, which on Linux breaks Prisma's file locks (« disk I/O error »). The lock now comes from a
  child process.

**Does it affect learners?** Not seen in use: the installed app runs these paths every day without
the hang. It looks tied to the tests' timing on slower machines, but that is not proven yet.

**Next step:** reproduce on a slow machine (or with CPU limited) with the request queue's waits traced,
and find which connection keeps its write transaction open.

## Browser tests still written for the screens before 2.0.14

**What:** in the full browser run for 2.0.14 (23 Dec 2026), 56 tests failed on both tries. Each was read before the release and none pointed to a fault that a learner on a computer would meet:

- **The old look:** popups that are now a band instead of a centred window, the old row at the foot and its queue and sound panels, old wording, and windows whose height now follows their content (`activites`, `lesson-creator`, `planner`, `schedule-overhaul`, `motion-runs`, `listening-player`, `word-add-feedback`, `lesson-voice`, `speaking-activity`, `text-studio`, `design-dock`, `vocabulary-generation-progress` and others).
- **Phone width only:** something wider than 390 px, or 16 px of margin. The app is made for a computer first.
- **Timing:** `word-hover` passes alone. `planner-resume` counts the Planifier's background preparation. Two contrast readings (`planifier`, `ma-serie`) are probably taken while the item is still fading in.
- **Small and real:** the news summary's window sits about 12 px off centre in a window under 600 px high.

**In the full run for 2.0.16 (25 Dec 2026)** 1,684 passed and 116 different tests failed. The doubtful ones were run again alone: two real faults were found and fixed (the dictionary's address, « Retour » from an analysis), and the contrast tests measured text partly under the row at the foot. What remains is of the kinds above, most of all the old search window of Vocabulaire (« Mot à chercher »), the old word card and the lesson creator's old « Continuer ».

**Next step:** bring these tests to the new screens in the next patch.
