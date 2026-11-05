# How many Luna calls can run at once (measured 2026-11-05)

## In plain language

I ran 147 real Codex calls on Luna (`gpt-6-luna`), 1 to 6 at the same time, bypassing the app's cap of 2. **There were no errors, no usage-limit messages and no stalls.** Six at once finished as fast per call as one at a time (short replies: about 3.5 s either way; replies of about 450 words plus quiz: 17 s alone, 19 s with six). So six calls at once did roughly six times the work per minute.

The 50 s stalls seen in the earlier baseline (BASELINE.md section 4) did **not** reappear in any of 147 calls, at any level. That earlier result was probably a one-off (queueing on the account at that moment), not a rule about 3 or 4 calls at once.

**Recommendation:** the cap of 2 is much lower than needed. Luna handled 6 at once with no cost to individual call time. I'd raise the cap to **4** now, and to 6 once the 5.5 gateway has the stall backoff below and a real generation has run at 4. Keep a stall-triggered backoff rather than relying on a fixed number alone. This is a decision for the user; I changed no code.

**How sure:** fairly sure that 6 at once is fine *right now* for short replies (no sign of any limit across 147 calls). Less sure for real jobs, because my replies were much shorter than real ones (see limits below). Not measured above 6.

## Method

- `scripts/codex-parallel-test.mts` starts the real Codex CLI directly (same arguments as the app, reasoning `medium`), so the app's cap does not apply. It refuses any model other than Luna. Prompts are made-up text. Replies are not stored.
- Rounds were shuffled across levels so time of day cannot look like a level effect, with a 6 s gap between rounds.
- **Pass 1 (126 calls):** short prompt (about 300 chars, 1 round per level), about 8,000 chars (4 rounds per level), about 39,000 chars (1 round per level). Reply: a tiny JSON.
- **Pass 2 (21 calls, `--long-output`):** 8,000-char prompt, reply of about 450 words plus 5 quiz questions, 1 round per level.
- Stall = a call that took over 3 times the fastest call in its own round **and** over 30 s. Throughput = calls divided by the summed wall time of that level's rounds (gaps excluded).
- Raw data (per call: level, size, first event, total time, outcome, error category): `data/eval-reports/codex-parallel-2026-11-05T11-01-19-623Z.json` and `...T11-04-23-004Z.json` (git-ignored).

## Results (measured)

Times in seconds. "Rounds" = rounds at that level and size. First-event time was about 0.2–0.35 s everywhere (6 at once, long pass: 1.9 s median, one slower start).

| Prompt / reply | At once | Rounds | Calls | P50 | P90 | Max | Stalls | Errors | Calls/min |
|---|---|---|---|---|---|---|---|---|---|
| 300 chars, tiny | 1 | 1 | 1 | 3.7 | 3.7 | 3.7 | 0 | 0 | 16.4 |
| | 2 | 1 | 2 | 3.1 | 5.5 | 5.5 | 0 | 0 | 22.0 |
| | 3 | 1 | 3 | 3.6 | 4.2 | 4.2 | 0 | 0 | 42.5 |
| | 4 | 1 | 4 | 4.4 | 8.5 | 8.5 | 0 | 0 | 28.1 |
| | 5 | 1 | 5 | 3.7 | 4.1 | 4.1 | 0 | 0 | 73.5 |
| | 6 | 1 | 6 | 3.4 | 3.8 | 3.8 | 0 | 0 | 95.6 |
| 8k chars, tiny | 1 | 4 | 4 | 3.8 | 5.2 | 5.2 | 0 | 0 | 13.9 |
| | 2 | 4 | 8 | 3.6 | 4.3 | 4.3 | 0 | 0 | 31.7 |
| | 3 | 4 | 12 | 3.8 | 5.0 | 5.0 | 0 | 0 | 39.1 |
| | 4 | 4 | 16 | 3.9 | 4.7 | 4.9 | 0 | 0 | 53.2 |
| | 5 | 4 | 20 | 3.7 | 4.3 | 7.1 | 0 | 0 | 60.0 |
| | 6 | 4 | 24 | 3.7 | 4.8 | 6.2 | 0 | 0 | 72.4 |
| 39k chars, tiny | 1 | 1 | 1 | 3.6 | 3.6 | 3.6 | 0 | 0 | 16.6 |
| | 2 | 1 | 2 | 3.8 | 4.0 | 4.0 | 0 | 0 | 30.4 |
| | 3 | 1 | 3 | 4.5 | 4.5 | 4.5 | 0 | 0 | 39.8 |
| | 4 | 1 | 4 | 3.4 | 3.8 | 3.8 | 0 | 0 | 63.2 |
| | 5 | 1 | 5 | 4.0 | 4.2 | 4.2 | 0 | 0 | 70.9 |
| | 6 | 1 | 6 | 3.5 | 4.1 | 4.1 | 0 | 0 | 87.4 |
| 8k chars, ~450-word reply | 1 | 1 | 1 | 17.7 | 17.7 | 17.7 | 0 | 0 | 3.4 |
| | 2 | 1 | 2 | 16.5 | 17.5 | 17.5 | 0 | 0 | 6.8 |
| | 3 | 1 | 3 | 17.0 | 17.3 | 17.3 | 0 | 0 | 10.4 |
| | 4 | 1 | 4 | 17.0 | 18.8 | 18.8 | 0 | 0 | 12.8 |
| | 5 | 1 | 5 | 18.3 | 19.0 | 19.0 | 0 | 0 | 15.7 |
| | 6 | 1 | 6 | 18.9 | 20.4 | 20.4 | 0 | 0 | 17.6 |

Throughput rose close to linearly with the number at once, and P50 stayed flat. The only visible cost of more parallelism is a slight rise at 6 in the long-reply pass (17 s → 19 s, about 10%); with one round per level that could be noise.

## Inference (not measured)

- No level up to 6 hit a limit, so the best throughput measured is at 6. Whether it keeps scaling above 6 is unknown.
- The old 50 s stalls are not reproduced. The likely cause was account-side queueing at that moment, which a fixed cap cannot prevent and a backoff can handle. **Backoff on stalls beats a fixed number alone:** use a moderate fixed cap (4, later 6) and reduce it by one when a call exceeds roughly 3 times the recent median and 30 s, raising it again after a quiet period. The existing `limitCooldownMs` already covers real usage-limit errors.

## What could have distorted this

- **Replies were short.** Pass 1 replies were a few tokens; pass 2 about 450 words. Real jobs run 1.6k–3.2k output tokens (35–60 s) and analysis 250 s+. Longer calls overlap for longer, so stalls or throttling may only show under sustained load. Treat the result as "no limit found at this load", not "no limit".
- **Short test window.** The whole test ran in about 8 minutes (11:01–11:08 UTC, 2026-11-05), so it says nothing about time-of-day variation. Each level had only 1–4 rounds.
- **Other load.** I could not see whether the user's study app, other sessions or the app's own queue made Codex calls during the test. Other sessions were told to make no real AI calls, and the shuffled order spreads any such load across levels, but I did not verify it.
- **Account limits.** Usage-limit headroom was not tested; no usage-limit error appeared.

## Real-length test at 4 through the merged gateway (measured 2026-11-05, 14:51 UTC)

This is the check the cap of 6 waits for: real-length calls, 4 at once, through the app's own gateway (`generate()` → call limit, stall backoff and limit-error cooldown), not the raw CLI. Script: `scripts/luna-parallel-gateway.mts` (refuses any model other than `gpt-6-luna` on Codex, needs `FRENCHPREP_LIVE_EVAL=1`, sets `FRENCHPREP_BLOCK_AI=0` for itself only, never retries, stops at a usage-limit error or repeated failures). Prompts: about 8,300 characters of made-up text; reply: about 450 words plus 5 quiz questions; reasoning `medium`; Codex's cap was 4. Replies are not stored. Raw data: `data/eval-reports/luna-gateway-2026-11-05T14-51-28-607Z.json` (git-ignored).

**Result: 6 rounds of 4 calls (24 calls), no errors, no usage-limit message, no stall, and the backoff never fired** (the gateway's call limit read 4 before and after every round).

| Round | Wall time (s) | Each call's run time (s) | Queue wait (max, s) | Stalls | Backoff fired | Errors |
|---|---|---|---|---|---|---|
| 1 | 19.3 | 17.4, 18.4, 18.7, 19.3 | 0.1 | 0 | no | 0 |
| 2 | 19.9 | 17.3, 18.0, 19.5, 19.8 | 0.0 | 0 | no | 0 |
| 3 | 19.5 | 16.1, 17.4, 19.2, 19.5 | 0.1 | 0 | no | 0 |
| 4 | 24.1 | 16.6, 17.4, 18.6, 24.1 | 0.1 | 0 | no | 0 |
| 5 | 19.3 | 17.9, 17.9, 18.2, 19.1 | 0.1 | 0 | no | 0 |
| 6 | 17.8 | 16.8, 17.4, 17.4, 17.7 | 0.1 | 0 | no | 0 |

- All 24 calls: P50 18.0 s, P90 19.5 s, max 24.1 s, fastest 16.1 s. For comparison, the earlier raw-CLI pass measured 17.0 s at 4 at once and 17.7 s alone.
- A stall, by the backoff's own definition (`call-limits.ts`): a call over 30 s and over 3 times the median of recent calls, once 5 calls have been seen. The slowest call (24.1 s) is under the 30 s floor, so none counted. The script judged this itself with that definition and also read the gateway's real call limit after each round.
- Rounds were 6 s apart and the whole run took about 2.5 minutes.
- Replies: every call finished with an answer. In 2 of 24 the answer's JSON could not be read (round 4 and round 6, one call each); I did not look into why, and these are not counted as errors by the gateway.

**How sure:** this shows no stall or limit at 4 at real reply length (about 18 s calls) in a 2.5-minute window. It does not cover the 35–60 s generations or 250 s analyses mentioned above, a longer window, or other load on the account at the same time. The run was alone on my side; I could not see other sessions' calls. Whether to raise the cap to 6 is the manager's decision from these numbers; the cap was not changed.

**A scripting slip, in the open:** the first two runs of this script (24 calls each, same result: no errors, no stalls) matched telemetry records to calls by prompt length, which was the same for all four calls, so their per-call times repeated within a round. I fixed it (each prompt has its own length) and discarded those two runs' data. The table above is from the corrected third run. Total real calls made: 72.

## Decision: Codex cap raised to 6 (2026-11-05)

The user's rule was to go from 4 to 6 once a real-length test at 4 showed no stalls. The run above showed none, so `maxParallelCalls` for Codex is now **6** (`src/lib/generation/config/defaults.ts`). Gemini CLI stays at 2, and the stall backoff and limit-error cooldown are unchanged (a stall takes one off, a limit error halves, and the limit comes back gradually).

**Limits of the evidence:** the real-length run was 24 calls at 4 at once over about 2.5 minutes, with calls of about 18 s. It did not cover 35–60 s generations or 250 s analyses, a longer window, or 5 and 6 at once at that reply length (the earlier raw-CLI pass did try 5 and 6 once each with no stall). The backoff is the safeguard if 6 stalls in real use. The overall queue setting (`maxConcurrent`, default 3, 5 in the copy used for the test) still caps how many jobs run, so 6 Codex calls at once only happens when that setting allows it.

### The 2 unreadable replies out of 24 (checked later the same day)

Telemetry keeps sizes only, so the earlier replies could not be inspected. I reran 20 more real calls on Luna (5 rounds of 4, same settings, cap 6, no errors) and caught one unreadable reply's shape: it was a complete, correct object followed by two stray characters (`...]}"}`), so strict `JSON.parse` failed at the end. The app's own `parseGeneratedJson` (stray-closer recovery) reads that shape fine. **The cause is the test, not something real generation would hit:** the script used a plain `JSON.parse` on a free-text reply. The script now uses `parseGeneratedJson`. The model does sometimes add trailing junk (about 3 in 44 calls here), which the app already handles. No parser was changed. The rerun's raw data was not saved.
