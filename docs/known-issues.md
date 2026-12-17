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
