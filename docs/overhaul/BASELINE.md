# Baseline (Chunk 1.3, measured 2026-11-04)

Codex CLI, model gpt-6-luna, Node 24.19, throwaway database. Sources: `data/eval-reports/2026-11-04T09-40-37-922Z` (8 cells), `2026-11-04T10-11-33`, `10-16-17`, `10-16-19` (real links), and `codex-spike-2026-11-04T09-49-59-095Z.json`.

## What the sample can and can't show
Eight activity cells plus three link tests, one run each. It shows rough size and the kinds of failure. It does **not** show rates: "7 of 8 usable" could be anywhere from about 50% to 99%. Times vary by a factor of 2 on the same task. "Usable" here means no validator-detectable critical defect. A wrong answer key, or a quality warning such as "too simple for C1", is not counted yet; a person must read the JSON. Treat every percentage below as a direction, not a measurement.

## 1. Activity generation (8 cells)
| Cell | Result | Complete | Calls | Repairs |
|---|---|---|---|---|
| listening/custom/A2 | usable | 154s | 3 | 1 |
| listening/planned/C1 | usable | 331s | 8 | 3 |
| listening/link/B2 | usable | 85s | 1 | 0 |
| reading/planned/B1 | usable | 128s | 5 | 1 |
| reading/link/A2 | usable | 80s | 1 | 0 |
| writing/custom/C1 | usable | 28s | 2 | 0 |
| writing/new-version/B2 | usable | 30s | 2 | 0 |
| speaking/planned/B1 | **failed** | n/a | 6 | gave up |

- Usable 7/8. Complete time P50 85s, P90 331s. About 3.5 calls and 0.7 repairs per cell. No call failed or came back empty.
- First content equals complete time today (nothing shows until the whole result is saved).
- Time by task: `assessment` (high) was 20 calls and 804s, the largest share of the time. `activity-content` (high) was 6 calls and 319s. `study-content` (medium) was 2 calls and 165s.
- The one failure: speaking/planned/B1 failed after 6 rounds on "Moment 6 : keyPhrase.french doit être un extrait de la première façon naturelle de le dire". Retrying the whole activity does not fix a one-field mismatch (Chunk 4.3 part-level repair).
- Planned and higher-level cells are the slow and repair-heavy ones (C1 planned: 8 calls, 331s).

**That 6-round failure, call by call** (`data/eval-reports/2026-11-04T09-40-37-922Z.json`; model `gpt-6-luna`, all at `high`, all `ok`, queue wait 2-3 ms):

| Round | Task | Prompt chars | Reply chars | Time |
|---|---|---:|---:|---:|
| 1 | `activity-content` (draft) | 17,508 | 17,960 | 95.0s |
| 2 | `assessment` (repair) | 28,930 | 14,358 | 75.8s |
| 3 | `assessment` (repair) | 25,131 | 14,355 | 69.4s |
| 4 | `assessment` (repair) | 25,220 | 14,352 | 70.3s |
| 5 | `assessment` (repair) | 25,309 | 14,349 | 69.0s |
| 6 | `assessment` (repair) | 25,398 | 14,438 | 72.2s |

Total 451.7s. Every round resent and rewrote the whole 14,000-character document at `high` to fix one field, and the fifth repair still failed on it. No time was lost queueing, so all of it was model time. This is what part-level repair in Chunk 4.3 replaces.

## 2. Real links through `/api/ingest` then `/api/analyze`
| Source | Ingest | Analysis | Result |
|---|---|---|---|
| RFI (the link saved in the branch database) | 1.1s, 30 sentences | 2 calls, **256s** (second call 248s) | usable |
| French Wikipedia article (`Bibliothèque municipale`) | fetched fine | 2 calls, 280s (longest 276s) | **failed**: "L’analyse générée était incomplète" |
| YouTube | not tested | n/a | `yt-dlp` and FFmpeg are not installed: the app says "YouTube import needs yt-dlp and FFmpeg" |

- The built-in short text in the baseline took 80–85s with 1 call. Real pages are 3× slower and need a repair call.
- Both real analyses used 2 calls at medium reasoning, with a longest call of about 250–275s. **That is just under the 300s headers timeout**, so a slightly longer page would hit it on any retried or restarted queue job.
- Captions over 500 sentences: **unconfirmed**. No video could be fetched. Keep `tooManySentences` as a tested limit, and check once `yt-dlp` exists. Not installed here because installing an executable should be the user's decision.
- The Wikipedia sentence count wasn't recorded because the cell failed before the note was saved. The RFI page had 30.

## 3. Timeout reproduction
A plain Node `fetch` against a server silent for 330s failed at 305.5s with `UND_ERR_HEADERS_TIMEOUT` while the route kept working and finished at 330s. It applies to `request-queue.ts:618` (queue jobs after a retry or restart). A job over 5 minutes is marked failed while its route carries on. Real link analyses at 250–280s are close to this. Fixed in Chunk 2.4.

## 4. Codex spike (21 calls)
- **Process startup is small.** First event after about 0.2s, turn start about 0.45s. A trivial call takes 2.7–4.1s. Time is model output, not the CLI.
- **Reasoning level, same 14k-character reading prompt, 2 runs each:** low 41.8s and 40.9s; medium 40.6s and 35.3s; high 55.1s and 61.5s. Output was 1.6k–3.2k tokens. `high` spent 0.9–1.3k reasoning tokens and ran 40–60% longer, with no visible quality gain. `low` produced one invalid exercise out of two ("exactly 1 text"), the others validated. Sample is too small to rank quality.
- **`--json`:** gives events `thread.started`, `turn.started`, `item.completed`, `turn.completed` and `error`/`turn.failed`. `turn.completed` carries token usage (input, cached input, output, reasoning). There are **no deltas**: output arrives as one item at the end. So Codex can't stream partial content; "first content" must come from splitting the work into several calls.
- **`--output-schema`:** works for a small strict schema (3.9s). The app's real schemas were rejected: "every key in properties must be in required" (missing `activityMission`), and the union schema must be a plain `type: object`. Usable only after generating a strict, flat schema per format (Chunk 2.2/4). Keep post-validation anyway.
- **Parallel processes (medium, short prompt):** 1 process 7.9s. 2 processes: one took 8.0s, one 50.3s. 3 processes: all 8.4–10.5s. 4 processes: two took ~10s, three took ~50s. A stall of about 50s appeared in 2 of the 4 parallel groups, consistent with account throttling or queueing, not CPU. Safe default is 2 at once with backoff; more helps only sometimes.

## 5. Starting per-stage Codex settings
| Stage | Reasoning | Notes |
|---|---|---|
| Source analysis (`study-content`) | medium | Split into smaller calls; keep each well under 150s |
| Activity draft | medium | `high` costs 40–60% more time for no measured gain |
| Assessment / validation | low for mechanical checks, medium otherwise | Currently `high`, and it was the biggest time share (804s in 20 calls). Covers checks on generated content only; grading the learner's answers stays `high` until measured (user's decision, 2026-11-04) |
| Repair | medium, one part at a time | Fixes one field, not the whole activity |
| Parallelism | 2 | Back off when a call stalls; do not assume 4 |
| Per-call timeout | 240s soft, with the 300s fetch limit removed | Chunk 2.4 |

Re-measure these after Chunk 2.2; the sample is small.

## 6. Recalibrated targets
The plan's targets assumed one-pass generation. From the numbers above:
- **Reliability gate, for each generator (decided by the user on 2026-11-04):** on 20+ cells, at least 98% usable with zero critical defects, and also at least 90% when quality warnings such as "too simple for C1" count as failures. Today 7/8 on a weak definition.
- **Time to complete:** custom and link activities P50 under 90s, P90 under 180s. Planned/C1 under 240s. Today P50 85s, P90 331s.
- **First content:** under 30s once the engine streams per part. Today equal to complete time.
- **Calls per activity:** at most 4 on average; at most 2 repairs. Today 3.5 and 0.7, with outliers of 8 and 6.
- **Real-page analysis:** P90 under 150s and never over 240s. Today 256–280s.
- **Size estimates:** chunks that touch repair and analysis (4.3, 2.4) should stay M. Treat any chunk that adds new Codex measurements as one session longer than planned, because a single real run takes 4–6 minutes.
