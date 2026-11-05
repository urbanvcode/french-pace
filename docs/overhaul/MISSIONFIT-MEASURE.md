# Live missionFit measure (after chunk 5.8)

Measures how often the listening quality check rejects on `missionFit`, with the real planning and generation code. The audit (AUDIT section 4) had 25 missionFit rejections in 34 checks. **Target: under 5 of 34**, scaled by checks/34 for another sample size; raw counts are always reported.

## Run

```
node scripts/missionfit-measure.mjs --dry                          # no AI of any kind; proves the counting
FRENCHPREP_LIVE_EVAL=1 node scripts/missionfit-measure.mjs         # real calls: codex-cli on gpt-6-luna only
```

Options (all optional): `--at-once N` (1 to 4, default 4), `--target-checks N` (34), `--max-activities N` (45), `--max-calls N` (220 listening calls), `--max-minutes N` (120). `--dry --scenario limit` and `--dry --scenario provider --at-once 1` script a usage-limit error and two provider failures to prove the stops.

The launcher copies this folder's own `prisma/dev.db` to a throwaway folder, runs there (the test guard refuses the original), and deletes the copy at the end. Only the report stays: `data/eval-reports/missionfit-measure-<time>.json` (git-ignored), with counts, per-activity outcomes and the reviewers' issue text. Replies and dialogues are never stored.

## What it does

1. **Plan.** Builds the same `meta` as `src/app/api/schedule/generate/route.ts` (the learner's real profile: TCF, B1 mid to B2 full, five weekdays, 3.5 h a day, starting today) and runs `createGeneration` and `advanceGeneration` against codex-cli until the plan is ready, then saves it as the route does. It counts `formatContract.repaired` on the planned activities, by skill and field.
2. **Listening.** Calls `generateActivityAttempt` once per planned listening activity, in date order, at most 4 at once in one process, until at least 34 checks have run. In-flight activities are allowed to finish, so the total can pass 34; it is reported raw. News and any one-voice format needing a web source are left out (the app would fetch a real page); the report lists how many.
3. **Report.** Checks and rejections per key (`missionFit`, `answerSupport`, `levelFit`, `deliveryFit`, `freshSituation`), activities finished and failed, time, stalls, calls by feature, and every missionFit rejection with the issue text.

## How the checks are counted

The unit is a **check**: one reviewer exchange that returned a readable verdict (re-reviews of a repaired draft included, as in the audit). Two independent sides must agree, and the report shows both:

- **Side A, the reviewer's reply.** `generateActivityAttempt` takes an optional generator. The script passes one that sends each prompt to `generate("codex-cli", prompt, { feature, task })` with the same feature and task the app uses itself (draft, repair, review, factual audit), and reads each reply to the prompt starting `CONTRÔLE QUALITÉ INDÉPENDANT D’ÉCOUTE`. Every readable reply is a check, a pass included. A pass is all five keys true and no issue. An unreadable reply (the app asks again) is counted apart, not as a check.
- **Side B, the app's own message.** A rejection is thrown as `Contrôle qualité de l’écoute (<keys>) : <issues>`. Each rejecting check must appear in the repair prompt that follows it (the `DÉFAUT À CORRIGER` line), or, with no repair after it, in the activity's final error (failed) or as a soft remark the activity shipped with (finished; a critical `answerSupport` rejection cannot ship). Any rejection that matches nothing is flagged `unmatched`; any repair citing a rejection no check made is `extraB`.
- **Cross-check.** The telemetry count of `activity-review` calls against the wrapper's review calls.

Replicated, not shared: the route's plan setup. If it changes, `tests/missionfit-measure.test.ts` and the dry run will not notice. The reviewer's schema is the app's own (`reviewSchema`, exported from `listening-quality.ts`).

**Result of the live run of 5 Nov and what followed:** see `docs/overhaul/PROGRESS.md`, "missionFit measure and three listening fixes". The count of 20 of 38 is a lower bound: unreadable reviewer replies (23 of 61) carried verdicts that were thrown away before the fix of 6 Nov.

`--probe` (`scripts/missionfit-probe-run.mts`) is a one-off diagnostic, not part of the measure: one plan batch, up to 3 listening activities and 12 review calls, replies kept in a temp folder outside the repo (`FRENCHPREP_PROBE_DIR`) and printed nowhere.

## What the dry run proves (no AI)

The plan runs through the real `advanceGeneration` with scripted batches (three listening slots with a written deliverable, to exercise `formatContract.repaired`). Three fixture listening activities run through the real `generateActivityAttempt` with scripted reviewer replies: a missionFit rejection then a pass, a pass, and an unreadable reply then a critical answerSupport rejection then a pass. Expected and found: 5 checks, 3 passes, 2 rejections, 1 unreadable reply, both sides consistent, 0 audio starts. The `limit` and `provider` scenarios prove the stops.

## Safety

- Needs `FRENCHPREP_LIVE_EVAL=1`. Refuses unless the provider is codex-cli and the model is `gpt-6-luna` for every task it can use (`liveGuard`, tested).
- **No audio.** `prepareAudio` is passed as a no-op and counted. In `generateActivityAttempt` the parameter is declared but never called (the only audio reference in the file is a type import and the comment "Audio starts only from the explicit player generation action"); the existing test in `tests/listening-activities.test.ts` asserts the same. `.env.local` here has no Gemini or ElevenLabs keys.
- **Stops.** At the first usage-limit error (no new provider call is sent after it); after 2 provider failures in a row or 3 in total; at the call, activity and time budgets. It never retries an activity and adds no retries of its own.
- Reads and writes only this folder and its temporary copy.

## Estimate (not a measurement)

From `USAGE-BEFORE.md`: plan batch median 51 s (P90 155 s); activity median 93 to 157 s. With 13 plan batches and 32 eligible listening activities: about 13 plan calls (11 to 34 min) plus about 68 to 70 listening calls (10 to 15 min), so roughly 80 calls and 25 to 50 minutes. The plan can only reach the 34-check sample if the activities average at least 1.06 checks each; fewer means the raw count stops short of 34 and is reported as it is.
