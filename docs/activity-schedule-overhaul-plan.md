# Activity and schedule overhaul plan

Created: **26 October 2026**. Status: **stopped at the user’s request on 27 October 2026; restart from Part 1 only when requested**.

**27 October 2026 revision:** after the question-led discovery and a fresh read-only audit, the learner approved a reordered plan that reuses these parts around their priorities (connected days, visible progress, real recall/practice). See [the revision](E:/Generation/french-prep/docs/activity-schedule-overhaul-revision-2026-10-27.md). Its order governs; the part descriptions below remain the detailed reference.

See the [restart handoff](E:/Generation/french-prep/docs/activity-schedule-overhaul-handoff-2026-10-27.md). Partial work remains isolated and is not accepted as complete. **Before any implementation restart, the next agent must ask the learner questions and repeat a fresh read-only audit, discuss the findings, and update this plan as needed.**

This is the implementation roadmap for the [course audit](E:/Generation/french-prep/docs/learning-course-audit-2026-10-26.md) and its [evidence register](E:/Generation/french-prep/docs/audits/2026-10-26-course-evidence.json). The user is continuing their existing schedule and has stopped the overhaul for now. Creating or updating this plan does not alter the saved course or its progress.

## Intended result

Preserve the learner's existing work and replace the weak planning/generation connection with a course that teaches specific skills, practises them with appropriate support, checks independent use, revisits them when useful, and explains progress. Cover reading, listening, grammar, vocabulary, writing and speaking together.

The user should be able to resume after Part 16 passes. Optional additions such as a new audio engine or cosmetic redesign are outside that resumption requirement.

**Reusable product scope:** the scheduler, activity generators, evaluation and progress changes must also support new students creating fresh courses. The existing learner's B1-to-B2 TCF plan is a regression case, not a hardcoded curriculum. Part 15 repairs that saved course; the preceding product changes must work independently of it.

Fresh courses derive their targets and workload from the student's supported level, goal, track, availability and available evidence. A new student has no demonstrated mastery by default: brief diagnostic checks can establish a starting point, while missing history stays unknown. Dates, word lists, weaknesses and assistance history from this audit must not become defaults for other learners.

This roadmap supports separate personal app installations. Hosting several students in one shared service additionally requires account/profile ownership and data isolation across every learner record, generated resource and cache; those capabilities must be assessed and planned separately rather than assumed to exist.

## Rules for every part

- One separately reviewable deliverable per part. Implement and validate it before advancing; split a part further if its changes cannot be reviewed coherently.
- Keep completed work, original responses, evaluations, notes, recordings, drafts and generated versions. A replacement must not reinterpret an old score as evidence for a different task.
- Preserve the distinction between course history and current code. Existing activities remain readable throughout the transition.
- Use isolated databases and media directories for tests and sample generation. Do not run the existing write-capable test suite against the learner's database.
- Read the applicable installed Next.js guides before changing application code, as required by AGENTS.md. Respect existing work in the shared working tree.
- Run meaningful checks for the change being made. Each part records its implementation, validation, remaining limits and status in this document.
- Follow the repository's 1.7.x version and dated changelog rules for user-visible application changes. Planning documents alone do not require an app-version change.
- Reuse functioning players, assistance, audio and exam infrastructure. Extend only where an audited requirement needs it.

## Work order

| Part | Deliverable | Depends on | Audit findings |
| --- | --- | --- | --- |
| 1 | Recoverable baseline and isolated validation environment | — | O2; preservation |
| 2 | Trustworthy results and evidence provenance | 1 | O2, O3, R2, W2 |
| 3 | Versioned activity brief and learning-evidence contract | 2 | S1, S4, Q1 |
| 4 | Connected activity steps with durable progress | 3 | V1, G1, L1 |
| 5 | Shared generation context and quality checks | 3–4 | S4, Q1, L2 |
| 6 | Vocabulary learning sequence | 2–5 | V1 |
| 7 | Grammar learning sequence and support handoff | 2–5 | G1, G2 |
| 8 | Reading practice and targeted follow-up | 2–5 | R1, R2 |
| 9 | Listening practice with separate output demands | 2–5 | L1, L2 |
| 10 | Writing tasks, revision and independent transfer | 2–5 | W1, W2 |
| 11 | Speaking tasks and honest evidence | 2–5 | O1, O3 |
| 12 | Scheduler progression and review capacity | 2–3, 6–11 | S1, S2, Q1 |
| 13 | Connected daily plans and genuine exam milestones | 5, 12 | S3, S4 |
| 14 | Useful progress and bounded adaptation | 2–3, 6–13 | S1, W2, R2 |
| 15 | Preview a repaired course from the actual resume date | 1–14 | preservation; S2–S4 |
| 16 | Validate the complete experience and apply the revision | 15 | all findings |

### Part 1 — Protect the baseline and isolate validation

- [ ] Capture a recoverable application-data backup, including linked drafts, feedback and media references. Verify recovery using a separate database; the audit JSON is not a full backup.
- [ ] Record the active schedule, its current revision/hash, checked activities and every started attempt. Capture the current working-tree state without mixing unrelated changes into the overhaul.
- [ ] Make test runners and test fixtures fail closed if an isolated test database is not configured. Give browser tests and generated samples separate databases, ports and media storage where needed.
- [ ] Register the learning-break start as 26 October 2026 in the implementation context. Leave the actual resume date unset until the course is ready.

**Done when:** a restore rehearsal preserves the sample course's linked work, and a deliberately misconfigured write-capable test cannot access the learner database. Do not start broad testing before this gate.

### Part 2 — Make existing results safe to interpret

- [ ] Identify fixture records by verified provenance and the exact audited signature. Exclude/quarantine confirmed fixtures reversibly; preserve the originals and a record of the classification.
- [ ] Calculate displayed correct-answer counts from authoritative question verdicts. Handle the audited 6/8 versus 7/8 conflict with a versioned correction rather than rewriting responses.
- [ ] Separate completion, supported revision, help-assisted practice, independent response and insufficient evidence. Mark legacy uncertainty as unknown; do not invent assistance history.
- [ ] Remove unsupported pronunciation/fluency and oral-CEFR claims from transcript-only word matching. Keep its useful completion/alignment information, with an accurate description.

**Done when:** fixture records and empty attempts do not affect the learner baseline; counts agree across views; supported revisions retain their value without becoming independent mastery evidence; text matching makes no acoustic claims.

### Part 3 — Define a precise teaching brief and evidence contract

- [ ] Specify a versioned brief containing the primary competency, a small number of identifiable learning targets, intended operation, readiness assumptions, available minutes and success evidence.
- [ ] Define typed references for source documents, previous learner responses, review evidence and inputs reused by another activity. Keep the input version stable after attempts begin.
- [ ] Distinguish ordinary teaching, a targeted exam drill and a full simulation. Define task purpose, source and timing requirements for each relevant exam task.
- [ ] Define target-level observations: what was tested, the operation, result, support used, attempt/source identity and actual event date. Missing evidence remains unknown.
- [ ] Provide backward-compatible readers for existing activities and an explicit mapping for replacements. Do not infer new mastery states from old completion flags.

**Done when:** all six competencies can express a clear brief; a correction can identify what is being corrected; old activities still open; invalid or missing source dependencies are detectable.

### Part 4 — Support a connected activity with several steps

- [ ] Let one activity contain appropriate teaching, choice, retrieval, correction and short application steps without forcing every activity through every step.
- [ ] Reuse current input controls and preserve useful translation, word interaction and accessibility features. Keep target words, hints and answers hidden when the operation requires independent retrieval.
- [ ] Save step position, drafts, answers, assistance and feedback durably. Refresh or an interruption must preserve the same generated version and responses.
- [ ] Add a short diagnostic/branching mechanism so already-demonstrated material can receive a brief check while a weak target gets focused practice. Avoid generation on every click when a prepared branch is sufficient.

**Done when:** a mixed-format activity resumes correctly; previous attempts remain readable; a correct recognition answer is distinguishable from successful retrieval; an error leads to a relevant next step.

### Part 5 — Give every generator the right context

- [ ] Build the prompt from the brief, required source material, relevant reliable evidence, and the surrounding daily sequence.
- [ ] Include recent activities across competencies and activity IDs. Judge useful repetition by its target and operation, rather than treating a changed scenario as sufficient variety.
- [ ] Validate structure deterministically and review semantic properties: task purpose, instruction coherence, source availability, answer support, plausible distractors, workload and compatibility with the primary target.
- [ ] Reject accidental answer clues and missing documents. Keep teaching examples where they belong; allow intentionally supported practice and record its support.
- [ ] Repair only the failed step or field where possible. Persist generation versions and provide a recoverable failure state without silently substituting an unrelated activity.

**Done when:** the screenshot assignment's disconnected comparison and information request are detected; missing-source revisions fail clearly; valid connected tasks pass; regeneration preserves started content.

### Part 6 — Rebuild vocabulary practice

- [ ] Teach useful expressions and collocations, with a short recall check before deciding how much explanation is needed.
- [ ] Connect meaning/usage distinctions, contextual choices, retrieval without options and a brief application. Select steps according to evidence rather than rotating formats mechanically.
- [ ] Use distractors that reveal a real lexical distinction. Avoid word-class giveaways and obviously impossible combinations.
- [ ] Feed results from scheduled work, word cards, the exercise studio and flashcard review into compatible expression-level observations, while retaining each route's purpose.

**Done when:** the energy vocabulary example becomes a focused sequence with a coherent short application; demonstrated words are not repeatedly retaught; recognition, recall and use are reported separately.

### Part 7 — Rebuild grammar practice and its lesson connection

- [ ] Introduce a construction through clear examples and contrasts, then use targeted recognition, retrieval, repair or transformation before proportionate production.
- [ ] Use actual errors for correction work. Assess the intended construction without artificial sentence-count or genre requirements unrelated to the target.
- [ ] Carry topic, stage and practice focus into the current grammar support destination. Resolve the Studio/legacy parameter mismatch without discarding existing lessons.
- [ ] Check foundational readiness before allocating dependent structures. Distinguish recognizing a structure in reading from needing to produce it.

**Done when:** the audited subjunctive and pronoun difficulties generate appropriate short follow-ups; grammar does not routinely become another long writing assignment; support links open the intended material.

### Part 8 — Rebuild reading practice

- [ ] Match document genre, length and information structure to the target. Use paired documents when comparison is useful; include other appropriate forms for other targets.
- [ ] Preserve evidence-based questions and meaningful inference. Support identifying the relevant passage where useful without requiring substantial written output for every reading skill.
- [ ] Tag errors such as unsupported inference, reversed comparison, fact/opinion confusion and missed conditions.
- [ ] Follow an observed difficulty with a focused check on a new text, then verify transfer. Derive report counts from verdicts.

**Done when:** the repeated reading error types lead to distinct follow-ups; examples cover varied useful documents; reports agree with answers and keys.

### Part 9 — Rebuild listening practice

- [ ] Generate natural scripts with distributed evidence. Remove artificial recap lists when they defeat the intended chronology or inference task.
- [ ] Assess comprehension through suitable choice, ordering, classification or short responses. Mark substantial written synthesis as a separate intended target when present.
- [ ] Preserve the audio, transcript and question version used for an attempt. Record available playback/translation assistance and distinguish learning practice from exam conditions.
- [ ] Verify representative rendered audio, playback, evidence timing and question usability through the existing audio system. Fix defects found in those checks; a new audio engine is not a prerequisite.

**Done when:** the learner's four correct comprehension responses remain visible even when synthesis needs work; chronology cannot be solved merely by copying an artificial final list; audio matches the exercise version.

### Part 10 — Rebuild writing practice and revision

- [ ] Align each exam-labelled brief with its actual communicative task, audience, sources and bounds. Ordinary learning tasks remain free to use other useful genres.
- [ ] Supply the original text for revision tasks or link the learner's actual draft. Supply source viewpoints where the task needs them.
- [ ] Keep original production, supported revision and later independent transfer as separate evidence events.
- [ ] Carry a small number of recurring needs into later practice, with feedback that identifies concrete successes and corrections instead of treating each revised score as a level increase.

**Done when:** the theatre-advice mismatch is rejected or explicitly classified as another learning task; no revision requires an absent draft; a delayed independent check follows supported improvement.

### Part 11 — Rebuild speaking practice and evaluation boundaries

- [ ] Align interview, information-seeking interaction and sustained viewpoint tasks with their labels, interlocutor roles and appropriate turn ownership.
- [ ] Label partial drills clearly. Use scripts as optional preparation; preserve actual recorded/transcribed performance as a separate event.
- [ ] Reuse existing recording and evaluation capabilities. Offer acoustic conclusions only when supported by the available audio assessment; transcript-only evaluation stays within its evidence.
- [ ] Save reliable prompt, task and activity links, plus focused feedback and a meaningful second attempt where useful. Leave the learner's initial speaking baseline unknown until genuine evidence exists.

**Done when:** the audited task-purpose mismatches fail validation; a candidate-led information exchange works; actual speech attempts survive interruption; fixture or transcript-alignment scores cannot become an oral proficiency baseline.

### Part 12 — Repair the scheduler's progression and review allocation

- [ ] Allocate learning targets and review capacity before filling time with new introductions. Do not insist on equal activity counts for every skill or all six skills every day.
- [ ] Use concept-specific readiness and reliable observations to choose recognition, retrieval, application or correction. Retain calendar planning while avoiding automatic claims of mastery from elapsed time.
- [ ] Resolve the shared review-queue bottleneck. Review several targets in a coherent short block where appropriate; consolidate overdue nominal reviews instead of stacking duplicate catch-up tasks.
- [ ] Base review decisions on actual learning events where available. Display intended due dates, actual dates and deferred status truthfully. Make interval rules configurable rather than promising exact timings the plan cannot support.
- [ ] Preserve selected weekdays and daily limits, and report insufficient capacity explicitly.
- [ ] Apply the same progression and capacity rules to fresh course creation and saved-course repair. Keep learner-specific inputs separate from reusable curriculum rules, with explicit cold-start behavior when no history exists.

**Done when:** the 95-day regression data no longer produces the audited misleading recall labels; review demand fits allocated capacity; new targets have a plausible consolidation path; weak evidence affects a subsequent assignment.

### Part 13 — Connect daily work and make milestones real

- [ ] Plan a clear daily outcome with selected linked activities. For example, reading provides an idea and expressions that vocabulary develops and writing later uses.
- [ ] Materialize source activities before dependent generation and carry their exact versions forward. Do not independently invent six scenarios that merely share a theme.
- [ ] Include independent due review where needed. Group meaningful work into understandable blocks rather than mechanically creating seven near-equal demands.
- [ ] Generate overview phases and milestones from the detailed calendar. Reserve diagnostic, targeted and full-section opportunities that fit the actual remaining programme.

**Done when:** a representative day has a visible language/content handoff and useful variety; the overview's first simulation corresponds to a real slot; a changed source cannot silently invalidate a dependent attempt.

### Part 14 — Show useful progress and adapt within bounds

- [ ] Keep completion/time bars and add evidence-based outcomes: what was recognised, retrieved, applied or improved, with support conditions visible.
- [ ] Give each session a clear endpoint, a concise outcome and the reason for its next relevant practice.
- [ ] Turn recurring difficulties into a bounded practice recommendation that can update eligible future work. Avoid rewriting the whole course after every answer or changing a started task.
- [ ] Preserve original scores and feedback versions. Separate review of a correction from evidence that the learner later retained it.

**Done when:** the learner can explain what improved today, what still needs practice and why it appears next; adaptation demonstrably uses reliable evidence without invalidating work in progress.

### Part 15 — Prepare the repaired saved course

- [ ] Take a fresh recoverable snapshot and enumerate completed, started, missed and future work. Do not treat unchecked historical work as automatically required catch-up.
- [ ] Use the actual resume date. Record the learning break without manufacturing completions, erasing past dates or generating a task for every paused day.
- [ ] Keep the existing **7 January 2027** endpoint and configured **3.5-hour weekday limit** as planning constraints unless the user later changes them. Recalculate feasibility after the break; if the desired scope does not fit, show a concrete tradeoff between scope, time and deadline instead of silently compressing work or extending dates.
- [ ] Produce a comparison listing retained, repaired, replaced, combined and dropped future assignments, with reasons and where essential learning moves.
- [ ] Protect all started exercises and drafts. For a defective started activity, preserve its original version and offer a linked replacement; keep the old attempt accessible without requiring completion of both.
- [ ] Reuse the existing preview/apply and stale-snapshot protections, extending them for attempt/draft locks and a durable revision/rollback record.
- [ ] Generate a complete representative five-study-day preview with substantive content for all six competencies and actual source handoffs. Check the remainder of the proposed calendar for coverage, consolidation and milestone feasibility.

**Done when:** the preview is concrete and reviewable, its capacity calculation is honest, preservation checks pass, and the learner is not handed a learning-break backlog.

### Part 16 — Validate, apply and mark the course ready to resume

- [ ] Exercise audited failure examples and valid counterexamples in isolation: incoherent constraints, missing sources, mismatched exam purposes, delayed reviews, result-count conflicts, assisted revisions and fixture records.
- [ ] Test one complete sequence per competency and a connected study day, including real source dependencies, interruption/resume, assistance tracking, feedback and next-practice allocation.
- [ ] Inspect the representative week's actual generated content and representative rendered listening audio. Check normal user flows, accessibility and existing word interactions.
- [ ] Validate fresh course creation using distinct synthetic student profiles across supported general/exam tracks, starting/target levels, priorities, daily budgets and study weekdays. Include no-history learners, shorter schedules and constrained deadlines. Inspect representative generated content as well as structural checks; ensure no student receives this learner's private targets, weaknesses or history.
- [ ] Verify every audit finding is addressed by a tested change, a selective saved-course repair or an explicitly recorded limitation compatible with resuming. Do not mark the whole overhaul complete merely because code compiles.
- [ ] Review the concrete course preview with the user; after the revision is settled, apply it atomically with stale-state checks and a recoverable rollback. Recheck counts, preserved attempts and the first resumed day's links against the saved result.
- [ ] Record the actual resume date and a concise explanation of the new flow, preserved work and remaining evidence gaps.

**Done when:** the resumption checklist below passes and the revised course is saved and verified.

## Resumption checklist

All are required before describing the overhaul as ready:

- [ ] All six competencies generate appropriate activities, accept responses, evaluate the intended skill and preserve progress.
- [ ] The scheduler, generated activities and feedback use the same learning targets and source versions.
- [ ] Review timing is feasible and truthfully displayed; milestone dates match the calendar.
- [ ] Missing speaking evidence and supported revisions are represented honestly; tests cannot enter learner progress.
- [ ] The repaired course preserves existing work and accounts for the learning break within an explicit, feasible timetable.
- [ ] A representative week has been inspected, the saved revision verified, and rollback remains available.
- [ ] Fresh schedule generation passes the profile matrix and content review, without relying on this saved course or importing its learner-specific evidence.

## Work deliberately outside the critical path

These should not prolong the learning break unless a core acceptance check proves them necessary:

- A new TTS/ASR provider, voice engine, or phoneme-level pronunciation system.
- A full visual redesign or replacement of functioning editors and players.
- Calibrated official CEFR/NCLC predictions or claims of guaranteed exam readiness.
- Rewriting all historical activities or regenerating every exercise in the entire remaining course in advance.
- A mandatory new language-level test before access to learning. Unknown targets can receive short checks inside the first resumed activities.

## Execution record

Update these rows only when implementation is authorized again. No part is accepted as complete; restart from Part 1 with a fresh baseline.

| Part | Status | Verification / result |
| --- | --- | --- |
| 1 | Stopped; partial work | Historical backup verified; test-isolation work unmerged and not fully passing. Restart with fresh data. |
| 2 | Stopped; partial work | Repairs rehearsed and rolled back on a copy only; no live data repair applied. |
| 3 | Planned | — |
| 4 | Planned | — |
| 5 | Planned | — |
| 6 | Planned | — |
| 7 | Planned | — |
| 8 | Planned | — |
| 9 | Planned | — |
| 10 | Planned | — |
| 11 | Planned | — |
| 12 | Planned | — |
| 13 | Planned | — |
| 14 | Planned | — |
| 15 | Planned | — |
| 16 | Planned | — |
