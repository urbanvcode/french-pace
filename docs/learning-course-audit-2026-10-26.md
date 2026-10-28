# Learning-course audit — 26 October 2026

## Scope and method

Read-only audit of **Objectif TCF Canada B2 — 95 Jours**, schedule ID `cmuuxwlis001yk6rwf6zv3y3v`, 5 October 2026–7 January 2027. Evidence snapshot: **26 October 2026, 18:45 IST** (13:15 UTC). The local app remained in use; later changes may differ from this snapshot.

Inspected the full saved calendar and all activity metadata; inventoried every generated scheduled exercise; examined representative complete texts, listening scripts, questions, responses and feedback; inspected the planner, generation, evaluation and launch code. Also examined writing submissions and separate grammar/exam records so the audit would not mistake missing activity-attempt feedback for missing work.

This is a course-design and implementation audit, not a French proficiency assessment. Individual CEFR labels and scores do not establish an independently measured overall level. Listening scripts were inspected; rendered sound, accent, speed, audio reliability and the live browser experience were not assessed. Semantic examples below establish defects; they are not an exhaustive linguistic certification of every sentence in the programme.

**Changes made:** this report and its compact evidence register only. No schedule, learner record, draft, application code, version, or changelog was changed. No generators, graders, tests or migrations were run.

## Main conclusion

The programme has structural coverage but weak instructional continuity. The six skills each receive exactly 77 slots; the calendar, times and review references are valid. However, rotating scenarios, constraints, stage labels and exam-task numbers often substitute for an explicit sequence from learning to practice, correction, independent reuse and later retrieval.

The schedule must be repaired together with activity generation, assessment and result handoff. Rewording prompts alone cannot fix late reviews, unreliable learning evidence or missing dependencies. Completed work and started drafts remain useful and should be preserved.

## Measured inventory

| Competency | Sessions | Planned time | Checked at snapshot | Generated scheduled exercises |
|---|---:|---:|---:|---|
| Reading | 77 | 44 h 04 | 12 | 13 paired-text quizzes |
| Listening | 77 | 42 h 55 | 4 | 6 listening exercises |
| Grammar | 77 | 34 h 45 | 12 | 7 writing, 1 interactive |
| Vocabulary | 77 | 32 h 38 | 13 | 7 writing, 5 interactive |
| Writing | 77 | 43 h 29 | 7 | Separate writing library; not counted as scheduled quiz attempts |
| Speaking | 77 | 42 h 09 | 3 | Separate speaking tools; no scheduled quiz-attempt records |

Totals: **462 activities, 240 hours, 69 study days, 95 calendar days**. There are **51 checked activities and 5 fully completed days**. Completion checkmarks represent declared practice, not demonstrated mastery or measured time.

The scheduled-attempt snapshot contains **44 records: 39 with generated exercises and 5 without generated content**. The latter are failed attempts, not extra lessons. Writing has **21 saved prompts and 24 submissions**: 14 prompts are targeted grammar/vocabulary writing activities, with 11 submissions; 7 prompts use TCF writing types. These are overlapping storage routes, not 21 additional scheduled writing sessions.

Most study days have seven activities: 61 of 69 days. Two have eight; the five preserved first-week days have three long activities; one later day has four. Seven different 30-minute demands can create fragmentation even where their minutes are valid.

## What works and should be preserved

- Every activity ID is unique; every day’s activity minutes match its saved budget; rest days contain no activities.
- All 64 review references resolve to an earlier activity. Vocabulary recalls retain their referenced word subset.
- All six competencies receive calendar coverage. That is a useful scheduling foundation.
- Recent reading feedback frequently identifies exact textual evidence and concrete mistakes.
- Separate grammar practice already supports varied formats. The six saved legacy grammar sessions include typed responses, repair, transformation, matching, conversation and listening work. The product does not need an entirely new exercise library.
- The latest generated future-anterior activity includes observation and explanation before production, unlike several earlier production-only grammar exercises.
- The generated writing Task 3 **Mieux vivre dans son logement**, created on 26 October, includes two source documents and asks for comparison plus a personal position. This is a good source-based structure to retain.
- The schedule UI explicitly says its cumulative bars measure validated practice time rather than mastery. The missing layer is an outcome-based progress view, not a need to relabel those existing bars as proficiency.

## Shared planning gaps

### S1 — Progression is primarily calendar-driven [P1, confirmed in code]

The engine selects CEFR difficulty from elapsed plan progress; rotates skills by occurrence counts; chooses recurring objectives, situations and constraints; and queues concept reviews at nominal intervals. Planning does not consume the learner’s writing assessments, speaking evidence or question-level difficulties.

Activity regeneration can receive feedback from previous attempts on the **same activity ID**. That does not provide a cross-course learning record for future, different activities. The recent-practice query is also limited to that ID, so it cannot reliably prevent equivalent tasks elsewhere in the day.

Result: changing an activity’s wording or stage can give the appearance of progression without specifying what new ability the next exercise demonstrates.

Sources: [level selection](E:/Generation/french-prep/src/lib/schedule/engine.ts:253), [stage selection](E:/Generation/french-prep/src/lib/schedule/engine.ts:418), [recent attempts](E:/Generation/french-prep/src/lib/server/scheduled-activities.ts:423).

### S2 — Recall capacity and labels disagree with the saved calendar [P1, confirmed]

All **64** designated recalls differ from their nominal interval measured from the referenced scheduled introduction: **33 grammar and 31 vocabulary**. Grammar recalls are 5–56 days later than the nominal due date; vocabulary recalls are 8–57 days later. These are planned-date comparisons, not claims about the learner’s actual last exposure.

Example for *réduire, économiser, durable*:

| Date | Planned operation | Days since referenced 12 October introduction |
|---|---|---:|
| 12 October | Discovery | 0 |
| 15 October | Recognition | 3 |
| 26 October | Recall “after 2 days” | 14 |
| 3 November | Recall “after 7 days” | 22 |
| 9 December | Recall “after 21 days” | 58 |

The current engine shares grammar and vocabulary reviews in one due queue and allows only the first slot of a day to consume a queued recall. New introductions can outpace this capacity. Valid prerequisite ordering does not establish appropriate review timing.

Repair requirement: budget review capacity before allocating introductions, use actual practice evidence when available, make deferred timing truthful, and consolidate overdue checks rather than blindly adding every missed nominal review.

Source: [review allocation](E:/Generation/french-prep/src/lib/schedule/engine.ts:354).

### S3 — Summary phases and milestones do not govern the detailed plan [P1, confirmed]

The overview promises timed work in weeks 3–6, simulations from week 7, and a first full simulation in week 4. The detailed calendar has only four explicitly designated full-section simulations:

- 11 December: writing, 60 minutes.
- 18 December: speaking, 12 minutes.
- 25 December: reading, 60 minutes.
- 1 January: listening, 35 minutes.

The first is in week 10. Separate earlier full-exam records exist, so this does **not** mean the learner has never opened or attempted a full exam. It means the overview and detailed calendar are not a consistent plan.

Some library exam attempts are marked completed with empty writing drafts or almost no listening answers. Their stored “insufficient” result should remain insufficient evidence, rather than enter a mastery baseline.

Repair requirement: derive milestones from the actual calendar and reserve appropriate diagnostic, targeted and exam-practice opportunities explicitly. Do not make every ordinary lesson an exam.

Source: [simulation gate](E:/Generation/french-prep/src/lib/schedule/engine.ts:329).

### S4 — Shared constraints produce repetition without reliable transfer [P2, confirmed examples]

On 26 October, individual-versus-collective comparison recurs across vocabulary, reading, grammar, speaking, writing and listening. The schedule does not identify the particular reading expressions, audio facts or learner response that the next activity will reuse.

The vocabulary assignment itself jumps from requesting municipal information to comparing individual and collective solutions. A common energy theme does not explain why those operations belong in the same message.

The activity type includes review references, but no general source-response, correction-of, or input-to-output dependency. There are **109 correction-stage activities**; some legitimate simulation corrections refer to the immediately preceding section, while many ordinary “correction” tasks merely describe a new scenario. A correction label alone does not guarantee reuse of a learner error.

Repair requirement: define a daily outcome when appropriate; attach actual source documents or previous responses to dependent tasks; keep unrelated due review separate; require every added constraint to serve the task.

Sources: [activity fields](E:/Generation/french-prep/src/lib/schedule/planner.ts:12), [rotating constraints](E:/Generation/french-prep/src/lib/schedule/engine.ts:488).

## Competency findings

### Vocabulary — V1 [P1]

Confirmed detailed gaps:

- 77 sessions target 27 explicit three-word sets: 81 distinct scheduled target strings. This excludes incidental words and independently generated vocabulary collections.
- 15 sets have no designated recall in this plan; 11 appear only once. Late introductions explain some limited runway, but several November sets also have no follow-up despite substantial time before the deadline.
- On 12 October, three vocabulary sessions consume **98 minutes for nine explicit target words**, with all three tending toward written explanation, advice or argument.
- Stage and objective can conflict: discovery already asks for reuse; recognition asks for a defended proposal; correction asks for new advice without naming the earlier error.
- The 12 generated vocabulary exercises consist of seven writing activities and five quizzes containing **30 MCQs**, with no typed retrieval questions in those quizzes.
- Some MCQ distractors are eliminated by word class or implausible meaning: *économiser / réduire / durable / budget*, or *réserver un quartier / réserver une personne*.
- The 18 December vocabulary slot targets *une exposition, un spectacle, le patrimoine* but teaches participles/adjectives in **-ant** through a mobility story. Category, targets and content disagree.

Repair requirement: teach meanings and useful combinations, use a short diagnostic, distinguish recognition from retrieval and application, and update expression-level evidence across practice routes. Keep production short and proportionate to the vocabulary goal.

### Grammar — G1 [P1]

Seven of eight generated scheduled grammar exercises use writing; the remaining exercise is six MCQs. This does not describe all grammar work: the separate legacy drill records demonstrate richer formats already exist.

Within the schedule, there are 34 discovery slots and 33 recalls, but only five ordinary recognition/application/correction slots combined. Among 39 tracked concepts, including the five preserved historical introductions, **23 have no designated recall**. The sequence is heavily introduction-plus-delayed-recall rather than a clear concept-specific practice ladder.

Examples:

- Pronoun recall asks for six expressions in an 80-word association report. This adds genre and content planning to the pronoun-reference problem.
- A subjunctive recall says to write six proposals, while the generated interaction only asks the learner to select verb forms. The instructions and response operation disagree.
- The first 23 October past-tense exercise penalizes the absence of three individual sentences combining the two tenses, even while acknowledging the narrative uses the tenses correctly. This risks measuring an artificial counting requirement more than the intended contrast.
- Feedback identifies specific problems such as plural subjunctive endings and unclear antecedents for *en*, but future scheduling does not explicitly allocate the corresponding short practice.
- Auxiliary selection is scheduled as discovery after work on compound past and future tenses. This is a prerequisite-readiness risk to diagnose, not proof the learner lacks those foundations.
- Literary tense topics also receive planned discovery without an explicit justification linking recognition versus productive use to the learner’s current priorities.

The latest future-anterior exercise has a useful observation step. Preserve that improvement while limiting the additional 120-word note to what the grammar goal needs.

Repair requirement: one clear construction at a time; short contrasts and retrieval before longer use; targeted follow-up from actual errors; skill-appropriate criteria; explicit readiness checks.

### Grammar support handoff — G2 [P2, static code finding]

Planner support links pass `topic`, `stage` and `practiceFocus` to `/grammar`. In the current working tree, that route opens StudioViewer, whose lesson-selection logic reads `lesson`, while the prior parameter-handling implementation lives under the legacy route.

This can drop the planned context when opening a support lesson. It is a current code compatibility finding; the live deployed/runtime path was not tested, and scheduled grammar exercises also have their own flashcard-activity route.

Repair requirement: verify and preserve topic, stage and focus through the actual support entry point before relying on it in revised plans.

Sources: [support link](E:/Generation/french-prep/src/lib/schedule/lesson-draft.ts:112), [current route](E:/Generation/french-prep/src/app/grammar/page.tsx:1), [Studio selection](E:/Generation/french-prep/src/components/grammar-lab/StudioViewer.tsx:911).

### Reading — R1 [P2]

All 13 generated scheduled reading exercises contain two short texts. Their 26 passages range from **69 to 124 whitespace-delimited words**, averaging approximately 98 words each. Across them are **82 MCQs and two older typed questions**. Paired texts are useful, but this generated sample supplies limited document-format and task-operation variety for a programme also promising broader reading development.

The 10 completed exercises provide concrete recurring needs:

- Comparing place, time and condition details.
- Separating facts from judgments.
- Drawing an inference supported by the right document.
- Distinguishing recommendations from requirements.

For example, 14 October feedback identifies confusion over the location of bicycles and what their redistribution implies. Later feedback again identifies unsupported inferences and mistaken comparisons. The notes are often useful; the planner does not convert them into a defined follow-up skill sequence.

The first low-scoring record includes a typed answer “test”; it should not be treated as a clean diagnostic of ability. Scores across different texts, question versions and assistance conditions are not directly comparable.

Repair requirement: vary genres and information structures, retain evidence-based MCQs, schedule focused repair of observed error types, and verify transfer on a new text. Source-marking can support justification without turning every reading into writing.

### Reading result inconsistency — R2 [P1]

For **Deux façons d’habiter**, 26 October, the saved feedback summary says **7/8**, but its per-question verdicts show two incorrect answers and six correct answers. The linked PracticeSession score is **6/8**.

Attempt: `cmvp2v5cc000zk6vc95tl41de`. Session: `cmvp2x3ju0010k6vcj5zf4x21`.

Repair requirement: calculate summary counts from the authoritative question results. Preserve historical responses and any existing report revisions when correcting presentation. The current listening evaluation validates exact MCQ verdicts; that alone does not validate a free-form summary count.

### Listening — L1 [P1]

The six generated exercises have 11–14 dialogue turns and approximately 223–319 words. There is real response-format variety: **23 choice questions and eight text-labelled questions**, including chronology/classification controls. It would be inaccurate to describe current listening as MCQ-only.

The difficulty is the extra output burden. Several exercises require a written synthesis after comprehension questions.

On 23 October, the completed guitar-choice activity records **four correct comprehension responses out of five**, including an objection and supporting evidence. The unsuccessful final written synthesis is then the next requested step. The overall result does not distinguish comprehension already shown from the additional synthesis operation.

Repair requirement: store listening subskills and productive synthesis separately. Require substantial writing only where the integrated skill is intentional. Accept short evidence selection, ordering or brief meaning-preserving responses when those better isolate the listening target.

Attempt: `cmvkrxpc7000zk698tyyiox0s`.

### Listening naturalness and information recovery — L2 [P2]

The 22 October chronology dialogue ends by reciting the full order with “first, next, then, finally”; the question asks for the order “as recapitulated.” This tests recovery of the concluding list more directly than reconstructing distributed events.

Other older scripts similarly finish by restating both viewpoints or the full timetable. In the refund dialogue, the shopkeeper summarizes the entire negotiation back to the customer after agreement, creating a classroom-like ending.

Recent scripts include better concrete cause-and-effect discussions; this is not a blanket failure of every dialogue. Current editorial guidance already prohibits mechanical summaries, so existing saved content and the enforcement of that rule need attention.

Repair requirement: derive questions from a natural conversation, distribute necessary clues appropriately, and verify genre before adding questions. Keep ordinary teaching playback separate from clearly specified exam conditions.

Acoustic quality and whether the learner used transcription, translation or repeat playback cannot be established from these records alone.

### Writing — W1 [P1]

Some planned and generated task purposes conflict with TCF labels.

The clearest generated example is **Un projet de théâtre à relancer**, 21 October, saved as Task 2. It asks for advice to a discouraged friend about time, cost and recruiting actors. It does not request an experience report or narrative. The correct 120–150 word range does not resolve that task-purpose mismatch.

Several scheduled Task 3 entries ask for a formal request, group message or revision without specifying the two source viewpoints. The latest 26 October generated Task 3 supplies appropriate source documents, showing generation can repair an underspecified brief in some cases. That should be made an explicit contract rather than left to chance.

A 20 October “revise a draft” assignment generated a new writing prompt without supplying the original draft. Feedback then refers to solutions supposedly proposed in that missing source. This gives the learner an unclear standard.

Repair requirement: check task purpose, source materials, audience and evaluation together. Revision must identify a real previous response or provide the draft to edit.

### Writing evidence and follow-up — W2 [P1]

There are useful local improvements in the saved revisions, but they cannot all establish independent transfer.

Five of seven within-prompt follow-up submissions reproduce the preceding supplied rewrite exactly after whitespace normalization. These are supported revision events. The app needs to record that condition, then check the target skill independently in a later, different task.

First-response feedback repeatedly identifies practical needs: stable *tu/vous*, noun/adjective agreement, verb constructions, complete coverage of requested points, and comparing the exact options supplied. The next schedule entry is chosen from the existing rotation rather than explicitly addressing these needs.

Some older feedback uses discouraging global judgments or gives a large CEFR swing between an original and the supplied rewrite. More recent feedback is generally more specific and formative. Preserve the newer approach; avoid using these swings as a daily level trend.

Repair requirement: distinguish original production, supported revision and delayed independent transfer; carry a small number of recurring priorities into later grammar and writing tasks.

### Speaking task alignment — O1 [P1]

Representative confirmed mismatches:

- **12 October, Task 1:** argue about a bicycle purchase with a shopkeeper.
- **15 October, Task 1:** call a service to obtain information about bicycle assistance.
- **15 October, Task 2:** explain a decision and persuade a skeptical manager.
- **26 October, Task 1:** present an association experience, then negotiate a housing solution.
- Several Task 3 slots request a negotiation script or interaction rather than a sustained viewpoint.

These are semantic mismatches even when the task number in the prose agrees with the stored task number. A number-consistency check would miss them. Two-minute practice can be a useful partial drill, but should be labelled as such rather than silently standing in for a complete task.

The 18 December “complete simulation” instructions describe one negotiation scenario, leaving the actual three-part structure to downstream generation.

Repair requirement: distinguish personal interview, candidate-led information seeking and sustained viewpoint; specify roles and turn ownership; ensure actual recorded speech, feedback and a focused second attempt where appropriate. Scripts can be preparation evidence, but should not stand in for evidence of spontaneous speech.

### Speaking evidence contamination — O2 [P1]

All **53** saved SpeakingSubmission records have the same four-second transcript, the same score of 82, no prompt link, and the pronunciation-test kind. They exactly match the fixture in `tests/speaking.test.ts`.

That test invokes a production handler which persists a submission; this fixture-producing test does not remove that persisted pronunciation submission. The matches and code strongly identify test contamination. These records were excluded from learner-proficiency conclusions. No guided speaking submissions were available in the snapshot. This is insufficient stored evidence, not a claim that the learner has done no speaking elsewhere.

Repair requirement: isolate test databases and provenance, quarantine confirmed fixtures through a separately reviewed cleanup, and require reliable learner/session links before using records for adaptation. **No records were deleted in this audit.**

Sources: [fixture](E:/Generation/french-prep/tests/speaking.test.ts:6), [persistence](E:/Generation/french-prep/src/app/api/speaking/pronounce/route.ts:155).

### Pronunciation evidence overclaim — O3 [P1]

The pronunciation endpoint receives reference text and a transcript, aligns their words using string edit distance, and derives an overall score. It then assigns CEFR labels and comments about phonetic accuracy, articulation and fluency.

This endpoint performs no acoustic analysis. Text matching cannot substantiate those particular sound-level conclusions. The separate guided-speaking evaluator correctly acknowledges transcript limitations; the pronunciation endpoint should follow the same evidence boundary.

Repair requirement: present text-completion/alignment evidence truthfully. Use suitable audio analysis before making pronunciation claims, and do not derive an oral CEFR estimate from a short repetition-match percentage.

Source: [alignment score and feedback](E:/Generation/french-prep/src/app/api/speaking/pronounce/route.ts:130).

## Exam reference used for alignment

France Éducation international describes TCF Canada oral tasks as a personal interview, information-seeking interaction, and sustained viewpoint. Written Task 2 involves recounting/reporting an experience; Task 3 compares viewpoints in two documents and adds a personal position. These distinctions support the specific mismatches above; contextual drills can deliberately practise only part of a task if labelled accordingly.

Official sources consulted on 26 October 2026: [TCF Canada specification](https://www.france-education-international.fr/test/tcf-canada?source=google-sempage%2F4%2Fpage%2F3%2F), [2026 candidate manual](https://france-education-international.fr/document/manuelcandidattoutes20dc3a9clinaisonsi). Some direct opens were blocked by the site; the official search-indexed specification and manual extracts were available. No third-party exam-preparation claims were used.

## Why existing checks let these issues through — Q1 [P1]

The programme validator verifies budgets, skills, unique IDs, duplicate normalized instructions, one introduction per concept, and review ordering. Batch validation preserves engine metadata and vocabulary subsets. These are useful integrity checks.

They do not establish:

- That the intended review date is appropriate or honestly labelled.
- That an operation matches its learning stage and exam purpose.
- That every required source or prior learner response exists.
- That correction addresses a demonstrated weakness.
- That different wording represents a meaningfully different learning operation.
- That success evidence is independent, reliable and available to future planning.

Ordinary generated activities have editorial and quiz checks, and listening has additional grounding checks. Those safeguards should be retained. They cannot compensate fully for a contradictory mission or missing course-level dependencies, and they do not retroactively repair saved activities.

Sources: [programme audit](E:/Generation/french-prep/src/lib/schedule/engine.ts:627), [batch validation](E:/Generation/french-prep/src/lib/schedule/generation.ts:129), [activity editorial review](E:/Generation/french-prep/src/lib/schedule/activity-editorial.ts:23).

## Repair priorities and preservation requirements

### First: make evidence trustworthy

- Exclude test fixtures and empty or insufficient exam attempts from learner baselines.
- Separate supported revisions, help-assisted practice and independent responses.
- Compute counts from stored verdicts; retain source responses and versions.
- Connect grammar/vocabulary assessment targets and reading/listening error types to an evidence record.
- Record missing speaking evidence as unknown.

### Second: repair the planning contract

For each future activity, require a precise learning target, operation, necessary input, expected evidence, realistic workload, and any source-response or cross-skill dependency. Align exam labels with the communicative act. Reserve review capacity and align milestones with the calendar.

Do not force every task into one theme. A connected reading-to-vocabulary-to-writing sequence and an unrelated due recall can coexist.

### Third: revise remaining activities selectively

Prepare a comparison of the current plan and proposed replacements, keeping the 7 January endpoint and configured time budget. Preserve completed activities, original attempts, notes, feedback and started drafts. Keep identities for unchanged work; use a new linked identity where a replacement materially changes the task. Do not silently invalidate generated exercises.

Review a representative week across all six competencies, including concrete activity briefs, before applying the wider revision. Snapshot the saved course before any later migration. An evidence snapshot is not a substitute for that recoverable backup.

### Acceptance criteria for the later implementation

1. No historical work or started draft is lost or reinterpreted.
2. Every correction has a valid source response or supplied item to correct.
3. Every exam-labelled activity matches the intended task or clearly declares its partial focus.
4. Review dates, deferred status and displayed intervals agree.
5. Each selected learning target has proportionate learning, practice and later verification opportunities.
6. Cross-skill dependencies identify the actual content being carried forward.
7. Future practice demonstrably reacts to selected observed difficulties.
8. Results distinguish completion, assisted revision and independent evidence.
9. A day has understandable progress and a useful endpoint rather than a chain of loosely related constraints.
10. Validation retains calendar integrity while checking these pedagogical properties.

## Limits and outstanding verification

- Reading and writing provide usable local evidence, but no calibrated cross-task proficiency trend was established.
- Speaking ability cannot be inferred from the fixture records; a real baseline is still needed.
- Audio rendering and live handoffs need verification during implementation.
- The Studio handoff finding concerns the current working tree, which includes ongoing uncommitted changes; it does not retroactively explain older exercises.
- The exact historical generator version responsible for each saved defect was not reconstructed.
- This audit proposes repair requirements. It does not apply a revised timetable or implement the generators.

Compact machine-readable evidence: [2026-10-26-course-evidence.json](E:/Generation/french-prep/docs/audits/2026-10-26-course-evidence.json).
