# Compréhension écrite: TCF / TEF redesign

Research date: 5 October 2026. The exam-format generator and player have now been implemented. The findings and proposal below document the design decisions.

## Implementation status

- Both reading generator entry points offer passage study or exam format, with 12/20-question mixed sets, targeted practice, and complete TCF Canada (39) / TEF Canada (40) sets.
- Generation uses durable drafts and batches of three units. Automatic providers get structural validation, repair and a second answerability pass. Manual providers exchange one batch at a time with structural validation.
- Structured exam sets use a versioned payload in `PracticeSession`, linked to a reading `Lesson`; existing passage lessons retain their original player. No database migration is required.
- The new player supports shared documents, tables, two-blank texts, four-document comparisons and four numerical graphs. Answers, flags and position persist; simulation deadlines continue across refreshes/tab changes. Blanks are allowed at submission.
- Corrections and source evidence are held on the server until completion in simulation; accompanied practice offers a per-question check. Results include task breakdowns and links to targeted generation.
- User correction to the original proposal: **word hover and the word-click action menu remain available everywhere, including simulations**. This is a deliberate learning feature; simulation defers answer feedback, not lexical interaction.
- Clearing practice history preserves generated exam content; deleting reading content removes its linked exam records. Portable backups already include the existing storage tables.
- Compilation: TypeScript and the Next.js production build passed. The combined npm build command hit a Windows lock during Prisma generation; Next built successfully using the existing generated client. Live AI generation and browser interaction have not been exercised in this implementation turn.

## Recommendation

Keep the existing single-passage experience as **Lecture approfondie**. Add **Entraînement au format examen**, backed by separate TCF and TEF blueprints, structured documents, and an adapted quiz player. Increasing the question count or changing the prompt alone will not produce an authentic exam experience.

Use explicitly named exam variants. This proposal targets **TCF Canada** and **TEF Canada** first. Other TCF variants have different formats and must get their own verified configurations; a generic `tcf` label is insufficient.

Generate original practice material with the document types and task structures found in the examples. Do not copy the supplied questions or imply that generated material is an official exam.

## What the supplied PDFs contain

### TCF sample

Source: a locally supplied TCF sample PDF (kept outside the project repository).

The 29-page mocko.ai booklet contains 40 questions, a stated 60-minute duration, and 40 independent source texts. Questions occupy PDF pages 2-26; the answer grid occupies pages 27-29. Each source has one question in this booklet.

Its answer key groups the questions as follows:

| Questions | Count | Publisher's grouping | Observed content |
| --- | ---: | --- | --- |
| 1-4 | 4 | Documents courts | Short personal notes, times, opening hours, shopping message |
| 5-10 | 6 | Textes fonctionnels | Notices, appointments, advertisements, membership and service information |
| 11-19 | 9 | Textes thématiques | Guarantees, insurance, complaints, administrative information, news |
| 20-29 | 10 | Textes analytiques | Longer arguments, implied conclusions, central ideas |
| 30-40 | 11 | Textes analytiques avancés | Abstract arguments, qualifications, competing interpretations |

These are the publisher's categories, not official mandatory TCF sections. The useful lesson is the progression from very short practical texts to demanding interpretation across many separate documents.

**Count discrepancy:** France Éducation international specifies **39 reading questions, four choices, one correct answer, 60 minutes for TCF Canada**, with progressive difficulty. Use that official count instead of the sample's 40. Source: [TCF Canada](https://www.france-education-international.fr/test/tcf-canada), corroborated by the [candidate manual](https://www.france-education-international.fr/document/manuel-candidat-tcf-en). FEI pages were access-restricted during direct retrieval; the official indexed extracts provided these specifications.

The sample should not be treated as a perfect question-writing standard. For example, Q10 offers both “À la fin de la matinée” and “À partir de la fin de matinée” for a library opening at 11:00. These are insufficiently distinct distractors. Later texts also repeat a similar benefit-versus-drawback argumentative pattern. Our generator needs diversity and ambiguity checks, not literal imitation.

### TEF sample

Source: a locally supplied TEF sample PDF (kept outside the project repository).

The file has 36 pages, but **compréhension écrite is only PDF pages 1-17** (printed pages 155-171). It contains 40 questions in 60 minutes. The subsequent listening, lexique et structure, writing, and speaking material must not be counted as reading questions.

| Questions | Count | Task | Source grouping |
| --- | ---: | --- | --- |
| 1-7 | 7 | Understand everyday documents | Seven documents, one question each |
| 8-13 | 6 | Complete a missing word in a sentence | Six independent sentences |
| 14-17 | 4 | Complete missing words in a text | Two texts, two blanks/questions each |
| 18-21 | 4 | Scan and compare short texts | Four groups of four texts, one question per group |
| 22 | 1 | Match a description to a graph | Four candidate graphs |
| 23-32 | 10 | Understand administrative/professional documents | Five documents, two questions each |
| 33-40 | 8 | Understand press articles | Four articles, two questions each |
| **Total** | **40** | | **29 task units** |

Examples include a TV timetable, food label, email, charity webpage, cookie and visa policies, bank offers, career accounts, film reviews, university admission guide, project report, union leaflet, and press articles. These sources need distinct layouts, not one universal paragraph card.

The graph question compares four temperature charts. Visual inspection matters: text extraction does not capture the numerical curves reliably. Its description combines the month of the maximum, the month of the minimum, and their difference; a generated equivalent must have numerically consistent charts and distractors.

The [official TEF reading examples](https://www.lefrancaisdesaffaires.fr/wp-content/uploads/2024/10/tef-exemples-epreuves-ce.pdf) corroborate the five aggregate bands: 1-7 everyday documents, 8-17 missing words, 18-22 rapid reading, 23-32 administrative/professional documents, and 33-40 press. The official booklet contains selected examples rather than a complete test.

The [TEF Canada administration guide](https://www.lefrancaisdesaffaires.fr/candidat/test-evaluation-francais/tef-canada/passation/) specifies 40 questions in 60 minutes, four choices with one correct answer, and free navigation during reading. It awards one point for a correct answer and zero for a wrong or unanswered one. Its 51 screens include instructions/transitions: they are not 51 questions.

## What currently prevents this

| Current component | Finding | Required change |
| --- | --- | --- |
| `src/lib/generated-content.ts` | Reading schema and prompt require one long `passage`, with translations, vocabulary and quiz analysis | Separate exam-set schema and blueprint-driven prompt |
| `src/app/api/reading/generate/route.ts` | Question count capped at 30; minimum passage word counts; expansion prompt explicitly asks for five questions | Dedicated exam generation path without long-passage minimums or five-question repair |
| `src/lib/schemas.ts` | Quiz capped at 30; every answer needs a quotation from one passage | Exam-specific validation, source-linked evidence, cloze/graph evidence |
| `src/components/lesson-creator/LessonCreator.tsx` | Compact/full choices send 5/15 questions; length remains the main reading control | Explicit format, scope and session behavior controls |
| `src/components/reading/ReadingGenerator.tsx` | Another entry point calls the same route | Share configuration and offer the same new option here |
| `src/app/study/[id]/page.tsx` | Study passage appears above the quiz | Exam player showing the active source with its questions |
| `src/components/quiz/QuizPlayer.tsx` | Automatically fetches correction after an answer; answer is locked until modified; timer measures visible elapsed time | Defer corrections in simulation, freely editable answers, durable countdown |
| `src/app/api/quiz/route.ts` | Final submission requires every answer | Simulation permits blanks and grades them as zero |
| `src/lib/lessons.ts` | Evidence is appended to explanation text | Store structured evidence for reliable review highlighting |
| `prisma/schema.prisma` | Lesson is one raw-text source; question has no source/unit/type/order fields | Preserve existing lessons and add an exam-set representation |

An exam label on the existing prompt does not currently change its fundamental structure. This explains why TCF and TEF feel like ordinary passage lessons.

## Generator controls

1. **Format:** Lecture approfondie / Format examen.
2. **Exam variant:** TCF Canada / TEF Canada. Additional variants require separate specifications.
3. **Scope:** Série courte / Entraînement ciblé / Examen complet.
4. **Session:** Entraînement accompagné / Simulation chronométrée.

For a complete simulation, show the fixed count and duration: TCF Canada 39 questions / 60 min; TEF Canada 40 questions / 60 min. Replace passage-length controls with scope controls. A 15-question quiz must not be labelled a complete exam.

For short practice, offer 12 or 20 questions. For targeted practice, select task types such as missing words, scanning four texts, graphs, or inference. These are practice configurations, not official shortened exams.

For example, a balanced 12-question TEF practice set can contain 2 everyday-document questions, 2 sentence blanks, 2 questions on one cloze text, 1 four-text comparison, 1 graph, 2 administrative questions and 2 press questions. A proposed 20-question mix is 4 + 3 + 2 + 2 + 1 + 4 + 4 respectively.

Level selection remains useful for targeted training. Complete simulations should span progressively varied difficulty, rather than making all 39/40 questions B2 because the learner selected B2. Any internal CEFR labels are estimates, not calibrated official item levels. Avoid claiming a fixed official TCF quota for each CEFR level.

Themes should default to varied topics in a complete test. A chosen theme can guide short practice without forcing every document in a full test to discuss the same subject.

## Reading page and quiz experience

Preserve the current typography, colors, answer buttons, selected states, flags and correction styling. Change the content layout and session behavior.

```text
TEF Canada                 Question 18 / 40             42:15
Lecture rapide             13 answered · 2 flagged

+--------------------------------+----------------------------+
| Active source                  | Question                   |
|                                |                            |
| Email / timetable / label      | Existing A-D option cards  |
| or                             |                            |
| Four short documents A-D       | Flag for review            |
| or                             |                            |
| Four charts A-D                |                            |
+--------------------------------+----------------------------+

Previous       Question map: answered / blank / flagged       Next
```

Keep shared documents visible while moving between their associated questions. Render four-text tasks as four individually labelled panels and graph tasks as four comparable charts. For cloze tasks, preserve blank identifiers and the shared text while moving between questions.

On mobile, stack the source and question or offer Document / Question tabs, preserving answers and document position. Avoid a whole test's sources appearing in one enormous scroll area.

During accompanied practice, allow optional per-question corrections and review tools. During simulation, withhold answer corrections until completion. Word hover, translation and the word-click action menu remain available in both modes, as requested by the user. Hide skill/level labels that could cue an answer. Navigation and flags remain available, and answers can be changed freely.

Use a saved session start/deadline, not an interval that pauses when the tab is hidden. Refreshing or switching tabs must not reset the timer. Simulation has no pause; practice may pause. Submission shows the number of blanks and permits finishing anyway. Expiry finalizes the saved answers automatically, including blanks.

After submission, show evidence highlighted in the correct document, the completed phrase for cloze items, and numerical reasoning for graph items. Report performance by task type, with targeted practice suggestions. Word interaction remains active throughout.

## Data and generation architecture

Recommended initial architecture: add a `ReadingExamSet` linked to the existing `Lesson`, holding a versioned, Zod-validated structured payload. Keep old passage lessons on their current path. Store session attempts separately with durable timing and answer state; existing `PracticeSession` can be extended for this purpose instead of creating an unrelated quiz subsystem.

```text
ReadingExamSet
  schemaVersion, examVariant, blueprintVersion, scope
  sections[]
    id, order, title
    units[]
      id, order, taskType
      documents[]  -> structured content, stable source IDs
      charts[]     -> labels, axes, numeric series
      questions[]  -> stable ID, order, four options, source/blank refs
  private answer data
    correct option, explanation, distractor notes, structured evidence

Exam attempt
  set ID, mode, startedAt, deadlineAt, status
  answers, flags, current question, submittedAt, result
```

Task type and reasoning skill are different concepts: a four-document comparison can test detail or inference. Preserve both. Do not concatenate every source into `Lesson.rawText` and rely on string matching to recover its ownership.

Only public source/question data reaches the active simulation. Answers and explanations stay on the server until completion; disabling the visible feedback alone is insufficient.

Use trusted renderers for emails, notices, labels, timetables, article text and structured SVG charts. Do not accept arbitrary model-generated HTML or scripts. Quotation evidence should identify its document and range; cloze and graph questions need different evidence shapes.

Generation sequence:

1. Select a deterministic blueprint with exact task counts and stable IDs.
2. Generate original sources and their associated questions in small unit/section batches.
3. Validate each batch, repair only rejected units, and persist progress.
4. Assemble and validate the complete set before marking it ready.
5. Generate expensive translations/vocabulary on demand during review rather than attaching full passage analysis to every source up front.

A single request for 40 sources, questions, translations, explanations and vocabulary risks truncated or inconsistent output. Batch generation also supports retrying a failed unit without regenerating the whole exam. The manual-provider flow needs the same chunked schema and assembly process.

## Quality gates

- Exact configured question count and TEF distribution; no duplicate or missing IDs.
- Exactly four distinct options and one supported correct answer per question.
- Every question belongs to the correct source/unit; shared sources preserve question order.
- Missing-word blanks exist exactly where referenced; completed text is grammatical and natural.
- Graph data satisfy the answer conditions; only one candidate matches all conditions.
- Independent answerability review: solve the question from the source without seeing the intended key. Reject ambiguity or unsupported inference.
- Distractors fail for specific source-based reasons, rather than being obviously silly or nearly synonymous.
- No repeated source or formulaic argument across most of a set; varied topics, purposes and reasoning tasks.
- Layout supports the task: dates, prices, headings, labels and chart axes remain legible.
- Resume preserves answers/flags/deadline; simulation withholds correction; blanks can be submitted.
- Show practice raw marks (/39 or /40), task breakdown and, when supported by reviewed difficulty coverage and benchmarking, estimated CEFR and NCLC levels or ranges. Follow the separate TCF/TEF adapters and skill-specific tables in [the shared scoring plan](./exam-results-scoring-plan.md). A percentage alone does not establish a CEFR or NCLC level; generated-exam scale scores remain estimates.

AI answerability review is a quality screen, not proof of official exam equivalence. Human review of representative generated sets remains necessary, especially for inference questions.

## Suggested implementation order

1. **Structure first:** shared exam configuration, separate validated payload, backwards-compatible storage, batched generator, 12-question mixed training sets for both exams. Include a representative TEF cloze, four-text task and graph from the beginning.
2. **Player:** source/question layout, shared-source navigation, document renderers, answer map, mobile layout, structured post-answer review in practice mode.
3. **Complete simulation:** official counts, full TEF blueprint, progressive TCF set, server-side answers and deadline, blank submission, refresh/resume, automatic finish.
4. **Learning follow-up:** task-level analytics, targeted new sets, optional document vocabulary/translation in review.

First milestone acceptance: a generated mixed TEF set must include genuinely different sources and task types, and a mixed TCF set must move between independent sources of increasing complexity. Neither should be a long passage with extra questions. Full-exam release additionally requires the exact counts, timing, deferred correction and scoring behavior above.
