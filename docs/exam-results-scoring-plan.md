# Exam results, CEFR and NCLC estimates

Status: planned, 5 October 2026. Apply this shared results model as each competency's exam generator and player are updated. This document does not implement scoring changes.

## Product decisions

- Full TCF Canada and TEF Canada simulations cover progressive difficulty without asking the learner to select a CEFR level. No mandatory theme picker; use varied topics.
- Show marks, estimated CEFR and NCLC results for the assessed competency, strengths, difficulties and recommended follow-up practice. Use separate TCF Canada and TEF Canada scoring adapters and skill-specific equivalency tables. French results use NCLC; explain it as the French counterpart of CLB in English-facing UI.
- Preserve word hover and word click menus everywhere. Identify simulations with learning assistance available; record aid use where observable without claiming the absence of recorded use proves unaided performance.
- Keep ordinary lessons, short sets and targeted training. These provide local feedback; a single source or narrow difficulty band is insufficient for a full exam level estimate.
- Keep separate results for reading, listening, writing and speaking. A combined dashboard shows the four results and dates, without averaging CEFR labels into an unsupported overall level.

## Official scoring and the app's estimate

TEF Canada awards one raw point per correct comprehension answer and zero for incorrect or unanswered items. Its official 0–699 score is calibrated for question difficulty; the number correct is not that score. TCF comprehension scoring also accounts for question difficulty when producing its official 100–699 scale. Generated questions have no official calibration parameters.

Therefore display exact raw marks for comprehension and a clearly labelled **Niveau CECR estimé**. Do not manufacture an official scaled score from a percentage, or invent fixed point weights based on question position. Published official score-to-level tables can interpret genuine official scaled scores; they cannot turn generated-question accuracy into such a score.

Sources:

- [TEF Canada: results and assessment](https://www.lefrancaisdesaffaires.fr/candidat/test-evaluation-francais/tef-canada/resultats/)
- [TCF candidate manual](https://france-education-international.fr/document/manuelcandidattoutes20dc3a9clinaisonsi)

## Separate exam scales and Canadian equivalencies

Never reuse a TEF scoring adapter for TCF, or use one skill's thresholds for another. CEFR bands alone do not uniquely determine NCLC: estimate on the appropriate exam/skill scale when supported, then apply that scale's official table. If a score interval crosses thresholds, report an NCLC range. Generated-exam scale scores and NCLC results remain practice estimates, requiring benchmarking before activation.

### TCF Canada

Comprehension uses the 100–699 scale; expression uses 0–20. The following IRCC table groups the highest results as NCLC 10 or higher. Do not claim it distinguishes 11 from 12.

| NCLC | Reading | Listening | Writing | Speaking |
| --- | --- | --- | --- | --- |
| 4 | 342–374 | 331–368 | 4–5 | 4–5 |
| 5 | 375–405 | 369–397 | 6 | 6 |
| 6 | 406–452 | 398–457 | 7–9 | 7–9 |
| 7 | 453–498 | 458–502 | 10–11 | 10–11 |
| 8 | 499–523 | 503–522 | 12–13 | 12–13 |
| 9 | 524–548 | 523–548 | 14–15 | 14–15 |
| 10+ | 549–699 | 549–699 | 16–20 | 16–20 |

Source: [IRCC language-test equivalencies](https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/caregivers/home-care-worker-immigration-pilots/child-care-home-support/eligibility/language-test.html). Lower scores fall below NCLC 4 in this table; do not extrapolate lower levels.

### TEF Canada, current score /699

Use the provider's table effective from 11 December 2023. Reading and listening share thresholds; writing and speaking each have separate thresholds.

| NCLC | Reading / listening | Writing | Speaking |
| --- | --- | --- | --- |
| <4 | 0–305 | 0–267 | 0–327 |
| 4 | 306–351 | 268–329 | 328–386 |
| 5 | 352–392 | 330–378 | 387–421 |
| 6 | 393–433 | 379–427 | 422–455 |
| 7 | 434–461 | 428–471 | 456–493 |
| 8 | 462–502 | 472–511 | 494–517 |
| 9 | 503–545 | 512–557 | 518–555 |
| 10 | 546–572 | 558–576 | 556–591 |
| 11 | 573–614 | 577–618 | 592–641 |
| 12 | 615–699 | 619–699 | 642–699 |

Source: [TEF provider score-to-NCLC table](https://www.lefrancaisdesaffaires.fr/wp-content/uploads/2024/10/correspondance-tef-nclc.pdf).

Keep TEF **Score /699** distinct from **Équivalence ancien score**. Express Entry currently requests the latter, with different ranges and skill maxima. Do not apply the /699 table to ancien scores, silently convert between them, or identify a practice estimate as a submission-ready score. If official-result interpretation is added, select score scale, test date and intended context explicitly; historical tables require their own versions. Source: [IRCC Express Entry language results](https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/express-entry/documents/language-test.html).

## Assessment evidence by competency

| Competency | Marks and evidence | Level estimation |
| --- | --- | --- |
| Compréhension écrite | Correct / total, unanswered, time, document and question-type breakdown | Reviewed item difficulty and performance across the full difficulty range |
| Compréhension orale | Correct / total, unanswered, time, audio-task breakdown, playback integrity | Reviewed item difficulty and performance across the full difficulty range, with interrupted audio identified |
| Expression écrite | Completion of every required task; criterion scores and excerpts supporting feedback | Exam-specific task achievement, register, organisation, vocabulary and grammatical control aligned with CEFR descriptors |
| Expression orale | Completion of every required task; recorded evidence and criterion feedback | Exam-specific interaction, task achievement, fluency, pronunciation, organisation, vocabulary and grammatical control aligned with CEFR descriptors |

Writing and speaking must evaluate actual productions. Multiple-choice grammar questions cannot establish an expression level. Transcripts alone cannot support pronunciation or audio fluency judgments. Missing recordings or failed transcription must reduce the available assessment, not produce invented evidence. AI assessment remains an estimate; it does not reproduce official independent human marking.

## Estimation work required

1. Store difficulty metadata privately on each comprehension question: estimated CEFR band, skill, difficulty rationale, review status, ambiguity checks and assessment version. A level assigned by the generator alone is provisional.
2. Create reviewed anchor items and benchmark responses spanning levels. Compare estimates with qualified human assessment before displaying a single confident level. Do not hardcode percentage thresholds without supporting evaluation.
3. Evaluate the pattern of performance across difficulty bands, accounting for limited samples and four-choice guessing. Specify and version the estimation method before implementation; these notes do not define a validated psychometric model.
4. Return a supported level or range, confidence/evidence strength and explanation. When evidence is inadequate, show **Estimation insuffisante** rather than force a level. A range such as B1–B2 is preferable when uncertainty spans adjacent levels.
5. Restrict full-exam estimates to completed, structurally valid sets with sufficient difficulty coverage. Blank answers at a normal finish count as incorrect; interrupted or abandoned attempts remain partial results. Invalid questions are excluded with an explicit adjusted denominator, and can invalidate the full estimate.
6. For expression, review exam-specific rubrics against CEFR descriptors, benchmark complete responses and verify consistency across tasks. Keep criterion scores distinct from official exam scales.

## Result screen

Use the existing quiz appearance, with a compact results header:

- **Résultat**: exact raw marks for comprehension, or criterion-based practice assessment for expression.
- **Niveau CECR estimé**: level/range and evidence strength; concise label identifying a practice estimate.
- **NCLC estimé**: skill-specific level/range from the selected exam adapter, with the exam and score scale identified. Show insufficient evidence if the estimate cannot support a Canadian benchmark.
- **Conditions**: exam variant, complete/partial set, elapsed time, assistance context and relevant technical interruptions.
- **Vos points forts / À travailler**: concrete evidence grouped by task and skill.
- **Revoir les réponses**: corrections with source evidence, transcripts and replay after listening completion; word hover and menus remain available.
- **S'entraîner**: generate a targeted follow-up from weak skills.

Do not display fictional precision, a guaranteed immigration equivalence, or a certificate-like official result. NCLC estimation is included in scope, with exam-specific benchmarking; official conversions apply only to the matching score scale.

## Shared persistence and delivery

Writing and speaking generator/player gaps and the proposed complete-exam flows are detailed in [the expression exam audit](./expression-exam-gap-plan.md).

Persist exam variant, competency, score scale, equivalency-table version/effective date/source, blueprint version, scoring version, item review metadata, submitted responses/productions, completion status, timing/playback integrity, raw marks or criterion scores, estimated scale-score interval where supported, CEFR and NCLC estimates/ranges, evidence strength and rationale. Retain the originally reported result when methods later change; recalculation must be explicit and versioned.

Delivery order:

1. Reading: retain raw marking; add private difficulty metadata, reviewed anchors and the shared report, then enable supported CEFR estimates.
2. Listening: implement the audio exam controller and valid complete blueprints, then integrate the same report and estimation approach.
3. Writing and speaking: adapt each exam's full task sequence and rubric, then integrate evidence-based estimated levels.
4. Combined dashboard: show the four competency results and progress across comparable attempts.

Future implementation needs explicit verification of marking, unanswered items, invalid items, estimate eligibility, assistance context and rubric consistency. No runtime code or version bump is part of this planning update.
