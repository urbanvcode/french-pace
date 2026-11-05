<!-- Aggregates only. Produced by: npm run report:usage -- --before <study dev.db> --until 2026-11-05T09:56:28.440Z
     This is the "before" for activity work (Chunk 6.0): the study app's saved requests up to the audit's snapshot,
     read only. Re-run the command after 6.x to compare. The study app's database keeps growing, so without --until
     the totals are larger than the audit's. -->
# Usage and errors report

Generated 2026-11-05T14:36:23.742Z. Aggregates only: no prompt, reply or learner text. Profile column: telemetry carries a profile ID (always `default` for now); queue rows have none, so they are treated as the default profile.

## Before: the study app's saved requests

Imported read only from the study app's database up to 2026-11-05T09:56:28.440Z. 1822 saved requests and 2422 saved replies. No retry history exists in rows saved before 5.6, so failures are undercounted: a retry deleted the error, and « Effacer » overwrote the status. Whether a background run finally worked was never saved.

**1822 requests** from 2026-10-20 to 2026-11-05. 1715 finished, 78 failed (4.3%), 0 stopped, 29 with no known end, 0 still open. 798 rows (43.8%) were single calls with no feature name; they were identified from their prompts.

Retries: 0 requests were retried and kept 0 earlier attempts (0 failed). Rows cleared before 5.6 kept no history, so their end is only known from what they saved: 1745 rows.

### Errors by feature (the audit's grouping)

| Feature | Requests | Errors | Rate |
| --- | ---: | ---: | ---: |
| Activity generation, learner-started | 109 | 36 | 33.0% |
| Grammar Studio, new lesson | 38 | 17 | 44.7% |
| Link analysis (/api/analyze) | 2 | 2 | 100.0% |
| Practice diagnosis | 3 | 2 | 66.7% |
| Word series | 268 | 9 | 3.4% |
| Word card | 310 | 5 | 1.6% |
| Writing help | 28 | 1 | 3.6% |
| Writing correction | 15 | 1 | 6.7% |
| Other named features | 251 | 2 | 0.8% |
| Background rows (per call) | 798 | 3 | 0.4% |

### Errors by type

| Type | Total | Share | Activity generation | Studio lesson | Word series and cards |
| --- | ---: | ---: | ---: | ---: | ---: |
| App rule on the content | 23 | 29.5% | 4 | 10 | 8 |
| AI reviewer rejected and repairs ran out | 17 | 21.8% | 15 | 1 | 0 |
| Provider, connection or limit | 14 | 17.9% | 3 | 4 | 1 |
| Shape check on the reply | 11 | 14.1% | 7 | 2 | 2 |
| App bug | 9 | 11.5% | 5 | 0 | 3 |
| Malformed or incomplete reply | 3 | 3.8% | 1 | 0 | 0 |
| No source found | 1 | 1.3% | 1 | 0 | 0 |

### Every feature

Requests with a route behind them. Wait and duration are in seconds (median, then 90th percentile). Weekly cells are requests/failures.

| Feature | Requests | Failed | Rate | Stopped | No end | Retried | Wait P50 | Wait P90 | Time P50 | Time P90 | Hours | 2026-10-19 | 2026-10-26 | 2026-11-02 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| word-card | 310 | 5 | 1.6% | 0 | 1 | 0 | 0.6 | 23.2 | 21 | 39 | 2.24 | 138/3 | 135/2 | 37/0 |
| word-series | 268 | 9 | 3.4% | 0 | 1 | 0 | 0.5 | 21.9 | 10 | 30 | 0.93 | 100/0 | 102/8 | 66/1 |
| activity-generation | 109 | 36 | 33.0% | 0 | 8 | 0 | 88.0 | 369.5 | 115 | 401 | 4.76 | 41/10 | 53/21 | 15/5 |
| activity-help | 75 | 0 | 0.0% | 0 | 0 | 0 | – | – | 0 | 0 | 0.00 | 48/0 | 18/0 | 9/0 |
| activity-marking | 48 | 0 | 0.0% | 0 | 0 | 0 | 0.0 | 0.1 | 12 | 19 | 0.18 | 7/0 | 27/0 | 14/0 |
| word-context-help | 40 | 0 | 0.0% | 0 | 0 | 0 | 0.0 | 5.2 | 4 | 10 | 0.06 | 12/0 | 24/0 | 4/0 |
| studio-lesson | 38 | 17 | 44.7% | 0 | 2 | 0 | 169.7 | 1049.0 | 216 | 1094 | 6.54 | – | 36/17 | 2/0 |
| writing-help | 28 | 1 | 3.6% | 0 | 0 | 0 | 0.0 | 15.8 | 12 | 27 | 0.16 | 25/1 | 2/0 | 1/0 |
| news | 25 | 1 | 4.0% | 0 | 0 | 0 | 0.0 | 0.0 | 7 | 21 | 0.05 | 4/0 | 20/1 | 1/0 |
| writing-correction | 15 | 1 | 6.7% | 0 | 0 | 0 | 0.0 | 20.1 | 25 | 38 | 0.12 | 14/1 | – | 1/0 |
| course-plan | 12 | 0 | 0.0% | 0 | 0 | 0 | 20.6 | 117.1 | 63 | 155 | 0.29 | – | 12/0 | – |
| learning-help | 11 | 0 | 0.0% | 0 | 0 | 0 | 0.0 | 0.0 | 5 | 8 | 0.02 | 1/0 | 9/0 | 1/0 |
| tutor | 10 | 0 | 0.0% | 0 | 0 | 0 | 0.0 | 0.0 | 8 | 15 | 0.03 | 2/0 | 8/0 | – |
| writing-other | 7 | 0 | 0.0% | 0 | 0 | 0 | 0.0 | 0.0 | 8 | 12 | 0.01 | 3/0 | 4/0 | – |
| word-translation | 5 | 0 | 0.0% | 0 | 0 | 0 | 0.0 | 3.0 | 4 | 8 | 0.01 | 2/0 | 3/0 | – |
| vocabulary-other | 4 | 0 | 0.0% | 0 | 0 | 0 | 0.0 | 0.0 | 0 | 4 | 0.00 | 1/0 | 2/0 | 1/0 |
| grammar-lab | 4 | 0 | 0.0% | 0 | 0 | 0 | 131.0 | 222.5 | 165 | 243 | 0.17 | 4/0 | – | – |
| studio-exercises | 4 | 0 | 0.0% | 0 | 0 | 0 | 298.2 | 578.4 | 837 | 1122 | 0.81 | – | 4/0 | – |
| practice-diagnosis | 3 | 2 | 66.7% | 0 | 0 | 0 | 0.0 | 0.0 | 9 | 10 | 0.01 | 3/2 | – | – |
| grammar-lesson | 2 | 0 | 0.0% | 0 | 0 | 0 | 39.6 | 44.7 | 74 | 82 | 0.04 | 2/0 | – | – |
| link-analysis | 2 | 2 | 100.0% | 0 | 0 | 0 | 2.4 | 4.3 | 279 | 296 | 0.15 | 1/1 | – | 1/1 |
| studio-examples | 2 | 1 | 50.0% | 0 | 1 | 0 | 45.3 | 59.6 | 103 | 103 | 0.03 | – | 2/1 | – |
| studio-writing | 1 | 0 | 0.0% | 0 | 0 | 0 | 0.0 | 0.0 | 9 | 9 | 0.00 | – | 1/0 | – |
| daily-french | 1 | 0 | 0.0% | 0 | 0 | 0 | 0.1 | 0.1 | 27 | 27 | 0.01 | – | 1/0 | – |

### Heavy use and many errors

At least 20 requests and at least 10% failing, worst first: **activity-generation**, **studio-lesson**.

### Error types per feature

| Feature | Failed | App rule on the content | AI reviewer rejected and repairs ran out | Provider, connection or limit | Shape check on the reply | App bug | Malformed or incomplete reply | No source found |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| word-card | 5 | 0 | 0 | 1 | 2 | 2 | 0 | 0 |
| word-series | 9 | 8 | 0 | 0 | 0 | 1 | 0 | 0 |
| activity-generation | 36 | 4 | 15 | 3 | 7 | 5 | 1 | 1 |
| studio-lesson | 17 | 10 | 1 | 4 | 2 | 0 | 0 | 0 |
| writing-help | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| news | 1 | 0 | 0 | 1 | 0 | 0 | 0 | 0 |
| writing-correction | 1 | 0 | 0 | 0 | 0 | 0 | 1 | 0 |
| practice-diagnosis | 2 | 0 | 0 | 2 | 0 | 0 | 0 | 0 |
| link-analysis | 2 | 0 | 0 | 0 | 0 | 1 | 1 | 0 |
| studio-examples | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 |

### Week by week

| Week starting | Requests | Failed | Rate | Hours |
| --- | ---: | ---: | ---: | ---: |
| 2026-10-19 | 427 | 19 | 4.4% | 3.66 |
| 2026-10-26 | 1053 | 50 | 4.7% | 14.44 |
| 2026-11-02 | 342 | 9 | 2.6% | 3.27 |

### Calls by feature

A call is one provider request. Seconds exclude waiting. Failures are the provider's error category on telemetry, or the error type on imported rows.

| Feature | Calls | Seconds | P50 | P90 | Failures | Failure kinds | Replayed | Wait total | Wait P50 | Wait P90 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| studio-lesson | 185 | 20415 | 29.4 | 76.1 | 0 | – | 0 | 0 | – | – |
| activity-repair | 352 | 10353 | 28.8 | 47.8 | 0 | – | 0 | 238 | 0.0 | 0.0 |
| activity-draft | 325 | 8722 | 15.1 | 46.5 | 2 | provider 2 | 0 | 371 | 0.0 | 0.1 |
| word-card | 388 | 7348 | 15.8 | 26.2 | 0 | – | 0 | 0 | – | – |
| activity-review | 416 | 6160 | 13.3 | 23.5 | 0 | – | 0 | 38 | 0.0 | 0.0 |
| grammar-activity | 218 | 4577 | 18.9 | 30.5 | 0 | – | 0 | 2 | 0.0 | 0.0 |
| word-series | 179 | 3299 | 17.3 | 27.3 | 0 | – | 0 | 0 | – | – |
| studio-exercises | 17 | 1350 | 23.2 | 206.9 | 0 | – | 0 | 0 | – | – |
| course-plan | 12 | 1059 | 51.4 | 154.9 | 0 | – | 0 | 0 | – | – |
| grammar-lesson | 16 | 733 | 39.3 | 56.4 | 0 | – | 0 | 0 | 0.0 | 0.0 |
| listening-quality | 35 | 686 | 15.1 | 34.6 | 0 | – | 0 | 189 | 0.0 | 0.0 |
| activity-marking | 48 | 643 | 12.2 | 19.4 | 0 | – | 0 | 0 | – | – |
| grammar-lab | 14 | 625 | 29.2 | 78.8 | 0 | – | 0 | 0 | – | – |
| voice-director | 31 | 531 | 15.8 | 24.6 | 1 | provider 1 | 0 | 51 | 0.0 | 0.0 |
| studio-review | 21 | 429 | 20.9 | 28.7 | 0 | – | 0 | 0 | 0.0 | 0.0 |
| writing-correction | 19 | 425 | 22.5 | 29.0 | 0 | – | 0 | 0 | – | – |
| writing-help | 34 | 414 | 11.0 | 15.6 | 0 | – | 0 | 0 | – | – |
| link-analysis | 2 | 258 | 128.9 | 228.3 | 0 | – | 0 | 0 | – | – |
| quiz-repair | 14 | 256 | 17.4 | 30.3 | 0 | – | 0 | 0 | 0.0 | 0.0 |
| quiz-review | 13 | 226 | 17.0 | 28.7 | 0 | – | 0 | 0 | 0.0 | 0.0 |
| word-context-help | 34 | 220 | 4.8 | 9.8 | 0 | – | 0 | 0 | – | – |
| news | 14 | 189 | 10.1 | 25.5 | 0 | – | 0 | 0 | – | – |
| studio-examples | 4 | 131 | 33.7 | 40.8 | 0 | – | 0 | 0 | – | – |
| tutor | 9 | 94 | 8.8 | 15.4 | 0 | – | 0 | 0 | – | – |
| learning-help | 11 | 59 | 4.7 | 8.0 | 0 | – | 0 | 0 | – | – |
| writing-other | 6 | 53 | 8.2 | 12.7 | 0 | – | 0 | 0 | – | – |
| lesson-deep-analysis | 4 | 43 | 10.9 | 15.9 | 0 | – | 0 | 0 | 0.0 | 0.0 |
| speaking-notes | 5 | 40 | 7.3 | 11.1 | 0 | – | 0 | 0 | 0.0 | 0.0 |
| activity-generation | 2 | 28 | 13.8 | 20.9 | 0 | – | 0 | 0 | – | – |
| daily-french | 1 | 27 | 27.4 | 27.4 | 0 | – | 0 | 0 | – | – |
| word-translation | 5 | 24 | 3.9 | 7.6 | 0 | – | 0 | 0 | – | – |
| studio-repair | 3 | 18 | 7.1 | 7.2 | 0 | – | 0 | 0 | 0.0 | 0.0 |
| studio-writing | 1 | 9 | 9.4 | 9.4 | 0 | – | 0 | 0 | – | – |
| practice-diagnosis | 1 | 8 | 7.8 | 7.8 | 0 | – | 0 | 0 | – | – |
| vocabulary-other | 1 | 5 | 5.1 | 5.1 | 0 | – | 0 | 0 | – | – |

### Unnamed background calls, by kind

798 rows, 0 not recognised.

| Kind | Rows |
| --- | ---: |
| Planned activity draft | 214 |
| Grammar part edit-and-check | 208 |
| Activity editorial review | 121 |
| Activity repair | 93 |
| All other kinds | 43 |
| Listening quality check | 35 |
| Voice Director | 31 |
| Studio lesson review | 21 |
| Quiz review | 13 |
| Grammar lesson writing | 12 |
| Custom listening draft | 7 |

### The reviewer loop

| Reviewer | Rows | Verdict read | Rejected | Rate |
| --- | ---: | ---: | ---: | ---: |
| Activity editorial, first look and later looks | 121 | 119 | 95 | 79.8% |
| Listening quality check | 35 | 34 | 30 | 88.2% |
| Grammar quiz review | 13 | 13 | 10 | 76.9% |
| Studio lesson review | 21 | 21 | 15 | 71.4% |

- Editorial reviews of a first draft: 58 of 72 rejected. Of a repaired draft (the prompt says so): 37 of 47. Listening reviews don't say in their prompt which look they are, so they are not split.
- Repair rounds: 93, of which 72 were started by an AI reviewer's finding.
- Editorial rejections: 95. 21 said critical, 28 said not critical, 46 gave no value.
- Listening checks that failed: missionFit 25, answerSupport 15, levelFit 7, deliveryFit 2.

### Where time goes

| Group | Rows | Hours | Share |
| --- | ---: | ---: | ---: |
| Grammar Studio and Lab | 91 | 7.89 | 36.9% |
| Activity generation, learner-started | 109 | 4.76 | 22.3% |
| Activity generation, background | 850 | 4.46 | 20.8% |
| Vocabulary (cards, series, context) | 627 | 3.24 | 15.2% |
| Everything else | 145 | 1.02 | 4.8% |

Total 21.4 hours (rows with an end time only).

### Learner-started activities

109 requests. When they succeed: median 93s, 90th percentile 306s. When they fail: median 157s, longest 522s. About 6.0 calls per request (5.3 on success).

| Step | Calls | Seconds | Average |
| --- | ---: | ---: | ---: |
| activity-draft | 97 | 4643 | 47.9 |
| activity-review | 295 | 4497 | 15.2 |
| activity-repair | 259 | 7325 | 28.3 |

Steps are guessed from the shape of each saved reply (a verdict is a review, the first document a draft, later documents repairs), and times are the gaps between saved replies.

### Waiting for a turn

1317 rows recorded when their last call started. Total wait 2280s, average 1.73s, longest 233s.

### Check against the audit

| Number | Audit | This report |  |
| --- | ---: | ---: | ---: |
| Saved requests | 1822 | 1822 | same |
| Rows with no feature name | 798 | 798 | same |
| Errors saved | 78 | 78 | same |
| Activity generation, learner-started: requests | 109 | 109 | same |
| Activity generation, learner-started: errors | 36 | 36 | same |
| Grammar Studio, new lesson: requests | 38 | 38 | same |
| Grammar Studio, new lesson: errors | 17 | 17 | same |
| Link analysis (/api/analyze): requests | 2 | 2 | same |
| Link analysis (/api/analyze): errors | 2 | 2 | same |
| Practice diagnosis: requests | 3 | 3 | same |
| Practice diagnosis: errors | 2 | 2 | same |
| Word series: requests | 268 | 268 | same |
| Word series: errors | 9 | 9 | same |
| Word card: requests | 310 | 310 | same |
| Word card: errors | 5 | 5 | same |
| Writing help: requests | 28 | 28 | same |
| Writing help: errors | 1 | 1 | same |
| Writing correction: requests | 15 | 15 | same |
| Writing correction: errors | 1 | 1 | same |
| Other named features: requests | 251 | 251 | same |
| Other named features: errors | 2 | 2 | same |
| Background rows (per call): requests | 798 | 798 | same |
| Background rows (per call): errors | 3 | 3 | same |
| Type rule, total | 23 | 23 | same |
| Type rule, activity generation | 4 | 4 | same |
| Type rule, Studio | 10 | 10 | same |
| Type rule, word series and cards | 8 | 8 | same |
| Type reviewer, total | 17 | 17 | same |
| Type reviewer, activity generation | 15 | 15 | same |
| Type reviewer, Studio | 1 | 1 | same |
| Type reviewer, word series and cards | 0 | 0 | same |
| Type provider, total | 14 | 14 | same |
| Type provider, activity generation | 3 | 3 | same |
| Type provider, Studio | 4 | 4 | same |
| Type provider, word series and cards | 1 | 1 | same |
| Type shape, total | 11 | 11 | same |
| Type shape, activity generation | 7 | 7 | same |
| Type shape, Studio | 2 | 2 | same |
| Type shape, word series and cards | 2 | 2 | same |
| Type bug, total | 9 | 9 | same |
| Type bug, activity generation | 5 | 5 | same |
| Type bug, Studio | 0 | 0 | same |
| Type bug, word series and cards | 3 | 3 | same |
| Type malformed, total | 3 | 3 | same |
| Type malformed, activity generation | 1 | 1 | same |
| Type malformed, Studio | 0 | 0 | same |
| Type malformed, word series and cards | 0 | 0 | same |
| Type nosource, total | 1 | 1 | same |
| Type nosource, activity generation | 1 | 1 | same |
| Type nosource, Studio | 0 | 0 | same |
| Type nosource, word series and cards | 0 | 0 | same |
| Activity editorial, first look and later looks: saw | 119 | 119 | same |
| Activity editorial, first look and later looks: rejected | 95 | 95 | same |
| Listening quality check: saw | 34 | 34 | same |
| Listening quality check: rejected | 30 | 30 | same |
| Grammar quiz review: saw | 13 | 13 | same |
| Grammar quiz review: rejected | 10 | 10 | same |
| Studio lesson review: saw | 21 | 21 | same |
| Studio lesson review: rejected | 15 | 15 | same |
| First looks (all reviewers): saw | 100 | 106 | **differs** |
| Repair rounds | 93 | 93 | same |
| Repair rounds started by an AI reviewer | 72 | 72 | same |
| Editorial rejections | 95 | 95 | same |
| … said critical | 21 | 21 | same |
| … said not critical | 28 | 28 | same |
| … gave no value | 46 | 46 | same |
| Background kind: Planned activity draft | 214 | 214 | same |
| Background kind: Grammar part edit-and-check | 208 | 208 | same |
| Background kind: Activity editorial review | 121 | 121 | same |
| Background kind: Activity repair | 93 | 93 | same |
| Background kind: Listening quality check | 35 | 35 | same |
| Background kind: Voice Director | 31 | 31 | same |
| Background kind: Studio lesson review | 21 | 21 | same |
| Background kind: Quiz review | 13 | 13 | same |
| Background kind: Grammar lesson writing | 12 | 12 | same |
| Background kind: Custom listening draft | 7 | 7 | same |
| Background kind: All other kinds | 43 | 43 | same |
| Total AI hours | 21.4 | 21.4 | same |
| Hours: Grammar Studio and Lab | 7.88 | 7.89 | **differs** |
| Hours: Activity generation, learner-started | 4.76 | 4.76 | same |
| Hours: Activity generation, background | 4.28 | 4.46 | **differs** |
| Hours: Vocabulary (cards, series, context) | 3.24 | 3.24 | same |
| Hours: Everything else | 1.21 | 1.02 | **differs** |
| Learner activities: P50 when they succeed (s) | 93 | 93 | same |
| Learner activities: P90 when they succeed (s) | 310 | 306 | **differs** |
| Learner activities: P50 when they fail (s) | 157 | 157 | same |
| Learner activities: longest failure (s) | 522 | 522 | same |
| Calls per learner request | 6 | 6.0 | same |
| Step activity-draft: calls | 97 | 97 | same |
| Step activity-draft: seconds | 4643 | 4643 | same |
| Step activity-review: calls | 295 | 295 | same |
| Step activity-review: seconds | 4497 | 4497 | same |
| Step activity-repair: calls | 254 | 259 | **differs** |
| Step activity-repair: seconds | 7213 | 7325 | **differs** |
| Queue wait: rows | 1303 | 1317 | **differs** |
| Queue wait: total seconds | 2280 | 2280 | same |

## Now: this checkout's gateway telemetry

E:\Generation\fp-work\6.0-report\data\telemetry\generation-calls.jsonl and its rotated copy. The log is capped at 5 MB per file and keeps one rotated copy, so older calls drop out of it; each run of this report saves its aggregates, which is where longer history lives.

_Nothing recorded for this source yet._

