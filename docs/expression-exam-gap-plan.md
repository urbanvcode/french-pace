# Writing and speaking exam audit and implementation plan

Status: planning only, 5 October 2026. No runtime changes or version bump. This audit inspected the current generators, assessment routes and practice components; it did not run live AI generation or record an exam attempt.

## Official format baseline

| Exam / competency | Complete sequence | Time |
| --- | --- | --- |
| TCF Canada writing | Three tasks: a recipient-specific message (60–120 words); an experience/report with commentary (120–150); comparison of two supplied viewpoints plus the candidate's opinion (120–180) | 60 minutes overall |
| TEF Canada writing | A: continue a supplied news article, at least 80 words. B: defend a viewpoint, at least 200 words | A: 25 minutes; B: 35 minutes |
| TCF Canada speaking | 1: examiner-led personal interview; 2: candidate-led information-seeking interaction; 3: developed opinion | 2 minutes; 2 minutes preparation + 3 minutes 30 interaction; 4 minutes 30 without preparation. Total 12 minutes |
| TEF Canada speaking | A: obtain information about an announcement. B: present an announcement and persuade a friend through interaction | 5 minutes + 10 minutes |

Sources: [TCF Canada](https://www.france-education-international.fr/test/tcf-canada), [TCF candidate manual](https://france-education-international.fr/document/manuelcandidattoutes20dc3a9clinaisonsi), [TEF Canada test procedure](https://www.lefrancaisdesaffaires.fr/candidat/test-evaluation-francais/tef-canada/passation/), [TEF oral examples and assessment](https://www.lefrancaisdesaffaires.fr/wp-content/uploads/2024/10/tef-exemples-epreuve-eo.pdf).

Some FEI pages blocked direct browsing; official search-indexed page/manual content supplied the baseline. Recheck the current candidate instructions before enforcing fine details such as task navigation, word-count conventions, task-3 internal word allocations and non-compliance penalties. Do not copy the different TCF IRN format into Canada.

## Current writing: strengths and gaps

Inspected: `src/lib/generated-content.ts`, `src/app/api/writing/generate/route.ts`, `src/lib/ai/prompts.ts`, `src/lib/writing/evaluation.ts`, `src/lib/schemas.ts`, `src/components/writing/WritingEditor.tsx`, `WritingAssistance.tsx`, `WritingEvaluation.tsx`.

Already useful:

- Correct overall word bounds in `writingBounds`: TCF 60–120 / 120–150 / 120–180; TEF minimum 80 / 200, without invented maximums.
- Autosaved drafts, submission history, revisions, targeted assistance and original-text correction checks.
- Five assessment dimensions: task, register, organisation, vocabulary, grammatical/orthographic control. Requirements and supporting evidence are requested.
- Interactive words already appear in assistance instructions, examples and the corrected rewrite.

Gaps:

1. Generation creates **one exercise**, not a complete three-task TCF or two-section TEF exam. Both level and theme are mandatory API inputs.
2. The generation prompt mostly names exam/task identifiers and word limits. It does not explicitly define each genre, recipient, communicative goal or required source material.
3. The schema contains instruction strings, but no separately validated source documents. TCF task 3 can lack two usable contrasting texts; TEF A can lack an article opening that must be continued. The prompt does not guarantee those materials.
4. Writing generation accepts an unrestricted task string. Invalid exam/task combinations fall back to generic bounds instead of being rejected.
5. The editor is a practice workspace, with no shared full-exam deadline or section progression. Individual submissions and assisted revisions cannot be silently presented as a completed exam.
6. The five scores sum to /100. This is a pedagogical rubric, not TCF's expression /20 scale or TEF's calibrated /699 scale. Evaluation also conditions feedback on the chosen target level, which can anchor an exam estimate.
7. `evaluationSchema` asks the AI directly for an integer NCLC 1–12, without a validated exam-specific scale conversion. It cannot return a range, insufficient evidence or below the supported table range.
8. Word count currently uses a lexical regex. Verify the applicable exam convention, including apostrophes, hyphens, numerals and punctuation, before claiming the displayed count matches exam marking.

## Proposed writing changes

- Keep **Entraînement ciblé** and add **Examen complet** as graphical format cards. Complete exams remove level/task selection and mandatory theme; targeted training keeps optional level/theme and selected task.
- Generate the whole exam blueprint atomically, then validate all tasks before offering a start button. Save an immutable exam set, independent drafts and a distinct attempt record.
- Model each task structurally: exam/task ID, recipient, genre, purpose, instructions, word constraints, source documents, required actions, and assessment metadata.
- TCF task 3 requires exactly two original source texts with meaningfully different positions on the same issue. Assess accurate comparison separately from the learner's own argument. Verify the official sample's internal length instructions before adding sub-counters.
- TEF A requires a plausible article beginning with facts and an unfinished event; assess a coherent continuation rather than a summary or unrelated opinion. TEF B requires a clear claim/context and an argued response.
- Reuse the editor appearance with task progress, visible source cards, word count and an accented-character toolbar. TCF uses one 60-minute deadline; any suggested per-task budget is labelled guidance. TEF uses its distinct section budgets; confirm exact official navigation before locking earlier answers.
- Persist the deadline on the server; autosave every task, restore without resetting time, and snapshot accepted drafts at finish/expiry. Empty or unfinished tasks remain visible in results; failed evaluation must not lose submitted work.
- In simulation, defer corrections and model answers until submission. Preserve word hover/click menus on all rendered French; provide an interactive draft preview so word actions work without breaking editing or inserting clickable spans inside the textarea.
- Reuse the existing practice assistance in training. Full simulations retain the required vocabulary tools, identify assistance context and record additional aid requests if offered. Do not present coached or rewritten text as the learner's unaided original.
- Evaluate the whole required sequence with task-specific evidence and a versioned rubric. Report task compliance and criterion feedback, then an exam-specific estimated score/CEFR/NCLC only when supported by benchmarking. Do not divide /100 by five and call the result an official TCF mark.

## Current speaking: strengths and gaps

Inspected: `src/app/api/speaking/generate/route.ts`, `evaluate/route.ts`, `conversation/route.ts`, `src/components/speaking/SpeakingLessonSession.tsx`, `GuidedSpeakingLesson.tsx`, `FreeFlowConversation.tsx`, `VoiceRecorder.tsx`.

Already useful:

- The generation route explicitly distinguishes TCF interview/information/opinion from TEF information/persuasion. Its requested TCF timings and TEF section durations match the baseline.
- Conversation behaviours already distinguish interview, information-seeking, persuasion and opinion practice. Word interaction is present in conversation text.
- Microphone capture, transcription, preparation timers and live conversational practice provide reusable foundations.

Gaps:

1. Generation produces one task and requires a target level/theme. No complete 12-minute TCF or 15-minute TEF sequence is stored or assessed as one attempt.
2. Generated timings come back from the model and are only range-validated. Enforce the selected exam/task's timing on the server instead of trusting a plausible but incorrect model value. Validate task/exam combinations as well.
3. Built-in `GuidedSpeakingLesson` defaults conflict with the exam baseline: the item labelled TCF task 2 is persuasion with 1-minute preparation/3-minute speaking; TEF A has 1-minute preparation/3-minute speaking; TCF task 3 has 3-minute preparation/4-minute speaking. They are training examples with misleading exam labels.
4. TEF scenarios are prose strings; no required independently rendered announcement/publicity card. The candidate needs the document to discuss, and the interlocutor needs a stable scenario fact sheet.
5. Current speaking timers are optional, local and allow overtime. Recording can pause. This is suitable for practice but does not enforce exam stages or survive refresh as a full simulation deadline.
6. The evaluator receives an editable transcript and duration, not the audio or full interlocutor exchange. It cannot establish pronunciation, pausing, turn-taking, spontaneity or responsiveness from that input alone. WPM is a rough practice metric, not a complete fluency judgment.
7. The evaluator claims to be an officially certified examiner and requests an official grid, but uses a generic /10 score and mandatory single CEFR label. It does not receive an explicit exam/section field or implement the distinct exam scoring scales/NCLC conversions.
8. The opinion conversation behaviour can express disagreement and prompt follow-up discussion. TCF task 3 needs an examiner mode that chiefly lets the candidate develop the opinion, rather than turning every response into a debate.
9. Suggested responses, coach actions and editable transcripts are useful training aids. Full-exam assessment must preserve the actual recorded production and distinguish authored speech from suggested or typed responses.

## Proposed speaking changes

- Add **Entraînement ciblé** and **Examen complet** cards with the same graphical creator summary used by the other competencies. Full exams have no target-level picker or mandatory theme, and show the complete stage timeline before starting.
- TCF controller: interview → task-2 preparation → candidate-led interaction → opinion. TEF controller: announcement A/information → announcement B/persuasion. No invented TEF preparation allocation; verify document presentation/instruction handling against the official tutorial.
- Persist stages, wall-clock deadlines, turns and recordings. Test microphone/speaker readiness before starting. A technical interruption is recorded and offers an appropriate retry; pause, tab switching and refresh must not silently create extra exam time.
- Budget spoken exchange and transitions realistically. AI/network latency is not candidate hesitation; track it separately and define a transparent interruption policy. Repeated long latency cannot count as a faithful timed simulation.
- Build an examiner/interlocutor role separate from coaching: no suggested answers during the timed response; no corrections until the end. Keep vocabulary hover and click menus available, and coordinate word pronunciation with microphone capture to avoid recording tool audio as candidate speech.
- Maintain stable facts across information-seeking answers, realistic varied objections in TEF B, and examiner-led questions in TCF task 1. TCF task 2 lets the learner ask questions; task 3 allows developed speech without constant interruption.
- Render TEF announcements as structured cards with title, details and contact information, with interactive French text throughout. Record which details the learner actually asks about or uses when persuading.
- Save original audio plus timestamped speaker turns. Keep ASR corrections separate from the original transcript; do not overwrite evidence or classify recognition errors automatically as language mistakes.
- Assess interaction against both speakers' turns, and assess pronunciation/fluency only with suitable audio evidence. If audio analysis is unavailable, provide a clearly limited language/content assessment and withhold unsupported overall oral-level claims.
- Replace official-examiner claims and the generic /10 exam presentation with an explicitly formative, task-specific rubric. TCF's /20 and TEF's /699 estimates require separate benchmarked adapters; never multiply the existing /10 by two or 69.9 to invent them.

## Shared results and implementation order

Follow [the exam-specific scoring and NCLC plan](./exam-results-scoring-plan.md). Keep four competency results separate; missing tasks, assistance and recording integrity affect evidence strength. Scores/levels remain estimated for generated exams.

1. Correct genre definitions, default exercise labels/timings and strict exam/task validation; retain existing single-task practice.
2. Add structured complete writing sets, source cards and the timed editor flow.
3. Add complete speaking sets, announcement cards, examiner behaviours and persistent phase control.
4. Add whole-attempt evidence-based assessment and separate TCF/TEF scoring adapters, followed by benchmarked CEFR/NCLC estimates.
5. Connect the four competency results into the common dashboard and targeted follow-up creator.

Implementation verification should cover missing/incorrect source documents, invalid task combinations, fixed timings, word constraints, all-task submission, deadline restoration, audio loss/latency, stable interlocutor facts, source-versus-learner attribution, ASR errors and separate score-scale thresholds. No tests or live attempts were run for this audit.
