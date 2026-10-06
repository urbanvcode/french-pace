# Exam overhaul — 1.1.0.0

Implemented 5 October 2026. The preceding audit documents describe the baseline and remain historical plans.

## Delivered

- Separate TCF Canada and TEF Canada generators for reading, listening, writing and speaking. Full exams use varied subjects and progressive comprehension difficulty without a learner level or theme picker. Targeted practice remains available.
- Reading: independent documents, four-choice questions, varied task types, navigation, flags and evidence-based corrections. TCF 39 questions / 60 minutes; TEF 40 / 60 minutes.
- Listening: TCF 39 / 35 minutes, TEF 40 / 40 minutes; independently generated scripts and measured local audio; separate visible and spoken choices; illustrated items; paired reportage questions; preview, playback and response phases. Generated sets are structurally checked and automatic generation includes an independent answer review before audio production.
- RFI: user-selected 1–180 second audio excerpts, transcription of the actual cropped audio, and two questions whose evidence must occur in that excerpt. This is source practice, not a complete exam.
- Writing: all three TCF tasks with two source texts in task 3 and a shared 60-minute deadline; the two TEF sections with their 25/35-minute windows and source documents. Drafts are saved independently; TCF tasks can be revisited.
- Speaking: the three TCF tasks (including preparation for task 2) or two TEF sections, task-specific interlocutor roles, original microphone recordings, transcripts and criteria-based assessment.
- Durable generation drafts and attempts, server deadlines, versioned result snapshots, preserved submissions and technical interruption handling. Refresh does not reset a deadline or replay a consumed listening clip.
- Graphical creator choices and final summaries. The shared results dashboard keeps each exam and competency separate, with attempt dates and history.
- Word hover and click menus remain available in prompts, supports, choices, drafts shown as text, transcripts and corrections. Pronunciation requests wait while an exam clip or microphone capture is active. Simulations visibly disclose lexical assistance.
- Footer version 1.1.0.0, stored as valid package SemVer 1.1.0+0 in both package files.

## Scoring boundaries

Comprehension marks are exact correct-answer counts. CEFR and NCLC ranges are **provisional pedagogical estimates**. The app's ability model uses generated difficulty bands and a guessing allowance; it has not been calibrated against official items or human-rated candidates. Expression projections use formative CEFR rubric anchors, not a conversion of the older /100 or /10 practice scores. The separate official score-to-NCLC tables interpret the resulting indicative intervals; they do not make these intervals official scores.

The current TCF and TEF skill-specific threshold tables and reference link are in `src/lib/exam-scoring.ts`. Result snapshots retain their scoring version. Short sets, missing difficulty coverage, absent tasks and technical interruptions withhold a complete estimate.

Oral assessment requires original audio through Gemini API for a global provisional estimate. Other providers provide limited content/interaction feedback from transcripts, without invented pronunciation or fluency scores. Original audio is retained when ASR fails. Actual calibration, reviewer benchmarks and comprehensive observation of lexical aid use remain future work.

TCF internal listening item distribution and per-item windows are practice choices, not verified mandatory section quotas. Images are generated compositions of fixed SVG icons. This models the task structure but does not reproduce official exam artwork. RFI excerpt boundaries are chosen by the learner; automatic editorial segmentation and word-level timestamps are not claimed.

## Local checks

### Library follow-up — 1.1.0.1

Exam sets now share search, exam, format, scope, level and date/title sorting with ordinary lessons in each competency and Mes leçons. Reading exam entries are deduplicated against their backing lesson. Full exams use a distinct "Niveaux variés" level; a selected CEFR level matches targeted practice only. Full expression exams match every task they contain. The exam dashboard adds searchable attempt history with competency, exam, scope and mode filters. Libraries no longer truncate exam records at 100 before filtering. Both package versions are synchronized at 1.1.0+1.

TypeScript checking and Next production compilation pass. The production compiler retains the existing broad filesystem trace warnings in audio/TTS routes. No automated test suite, live AI generation, real microphone attempt or browser workflow was run for this implementation. Local TTS/ASR services and configured AI providers are required for their respective live workflows.
