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
