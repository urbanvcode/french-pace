# Main comparison of the browser failures — 2026-11-04

Question: did the overhaul branch cause any of its failing browser tests? Diagnosis only; no app code or test changed.

## Runs

Both runs used the isolated runner (throwaway database, `FRENCHPREP_BLOCK_AI=1`, managed test server), one after the other, retries off:

```
node scripts/run-isolated-tests.mjs browser --retries=0 --reporter=list
```

| Checkout | Passed | Failed | Skipped | Tests | Time |
| --- | ---: | ---: | ---: | ---: | ---: |
| `main` `98e354d5` (temporary detached checkout) | 289 | 15 | 2 | 306 | 15.7 min |
| branch `b94bc78b` | 305 | 20 | 2 | 327 | 17.4 min |

The branch has 20 failures, not the 21 in `fixes-REPORT.md`: the planner provider case was fixed afterwards. Tests were matched by spec file plus name.

## Groups

**Fail on both (15, existing before the overhaul):** ai-generation-queue (nested dialogs layout); conversation-workspace light and dark (timeout); easy-news-studio ×2 (article count, duplicate "Revoir le journal" button); lesson-wizard (timeout); listening-player ×4 (avatar hairstyle, asset count ×2, preparation popup text); on-demand-layout (390px); planner "specific assignments" (timeout); word-add-feedback (timeout); word-options (strict-mode violation); writing-suggestions (value mismatch).

**Fail on the branch only (5):**

| Test | Rerun alone: `main` / branch | Spec changed on branch? |
| --- | --- | --- |
| grammar-lab:209 concept highlights survive reload | pass / **fail** | no |
| grammar-lab:365 reference corpus renders every family | pass / **fail** | no |
| grammar-lab:69 saved lesson actions on failure | pass / **fail** | no |
| free-writing:23 drafts, accents, feedback | pass / **fail** | no |
| daily-french-studio:540 message audio | pass / pass | no |

**Fail on `main` only:** 0.
**Exist on only one side (27):** 24 only on the branch (6 new `ai-provider-settings` and 18 `green-sweep` tests) and 3 only on `main` (older `ai-provider-settings` tests the branch rewrote). All pass. (`grammar-lab:69` looked one-sided in the raw logs only because its log name carries a duration suffix; it is a real branch-only failure, in the table above.)

## Details of the branch-only failures

- **grammar-lab:209 and :365 — overhaul regression, fairly sure.** Both fail with a React hydration mismatch: the "Créer une nouvelle version" `TooltipButton` renders `disabled=""` on the server and `disabled={false}` on the client, so the page logs hydration errors and the test, which expects none, fails. They pass on `main` and fail again alone on the branch. The spec is unchanged. The button's state depends on something (most likely the server-side AI-provider connection from the overhaul) that differs between server render and client.
- **grammar-lab:69 — same cause, fairly sure.** Timeout: the "Régénérer…" button stays disabled so the click never becomes actionable. It passes on `main`, fails alone on the branch, and the spec is unchanged. It shares the disabled-by-provider state with the two above.
- **free-writing:23 — outdated test, caused by the overhaul's design.** The request carries `provider: "gemini"` where the test expects `codex-cli`. The test sets the provider only in localStorage; on the branch the server setting wins (import-once). Same pattern `fixes-REPORT.md` already corrected in grammar-entry, grammar-studio and planner. Fairly sure; the fix is explicit server setup in the test, not an app fix.
- **daily-french-studio:540 — flaky, not caused by the overhaul.** Failed in the full run with a Prisma validation error in the test's own DB lookup (`id` undefined), passes alone on both `main` and the branch, and also failed in the clean baseline of the fixes review. Timing/ordering.

## Setup differences

The temporary checkout had no `.env.local` and none of the branch's `data/` copies; nothing was copied in. `scripts/run-isolated-tests.mjs` exists on `main`, so nothing was borrowed from the branch. `npm ci` was run there once, and `prisma generate` afterwards; no junctions or symlinks. No failure on `main` looked caused by missing data (all 15 are the same failures the branch shows). Not checked: whether missing data could hide a regression in a test that passes on both sides.

## Verdict

The overhaul caused **three** failures (the grammar-lab hydration pair and the disabled Régénérer button), which all fail on the branch at `36285fa8` and later and pass on `main`. It also made **free-writing:23** fail by making the server provider setting authoritative: a stale test, not a defect. `daily-french-studio:540` is flaky. The other 15 failures exist on `main` and are not the overhaul's.

Before Chunk 4.3: find why the grammar-lab "new version" and "Régénérer" buttons are disabled on the server render but enabled on the client (an app fix), and give free-writing:23 explicit server provider setup like the other specs. The 15 pre-existing failures can be handled separately.

## Cleanup

The temporary checkout was removed with `git worktree remove`; the folder and its registration are gone, and it held no junctions. `node_modules/node-lefff` in this branch still has its files. Extra `.tmp-ui` captures from the runs were moved to the session scratchpad; the untracked review PNGs were left alone.
