# Shared grammar quiz audit and redesign contract

25 October 2026. Audit before connecting Studio exercise generation and history. Keep one shared runner and one family of answer widgets. Existing production lessons, sets and attempts are not migrated or rewritten by this audit.

## Scope and evidence

Inspected `PracticeRunner`, `PracticeQuestionPrompt`, `InteractivePracticeAnswer`, matching, conversation and listening-gap widgets; `interactive-practice`, `practice-presentation`, quiz-quality guidance, the generated grammar question/set schemas, grammar exercise generation route, practice start/resume/answer API, and the Studio content adapter. Inspected the six saved grammar exercise sets (56 questions), plus aggregate counts of six grammar practice sessions. No saved records were changed. This is a code/data/presentation audit, not a claim that every saved French sentence has passed independent linguistic review.

All 56 saved questions pass `validateInteractiveQuestion`. None has explicit instruction/source presentation fields. Nine prompts are not separated by the current prose parser; this includes legitimate bare-gap/English questions as well as unrecognised instructions, so nine is a review count, not nine proven grammatical errors. Ten questions supply accepted written alternatives. None of the 56 supplies `feedbackRules` or per-option diagnostic feedback. One saved ordering question includes its completed sentence in the question itself. No fresh AI generation was needed for this audit.

## Findings

| Priority | Finding and evidence | Required treatment |
| --- | --- | --- |
| P0 | The Studio skin made selected answers violet and erased correct/incorrect distinctions. The answer button's existing grid sends a third child (status icon) to another row. | Correct answer green, chosen incorrect answer red, unused alternatives neutral. Keep a labelled icon beside the answer in the same row; keep the separate audio action aligned. Neutral explanation panels remain neutral. |
| P0 | Instruction and source are one string. Parsing recognises only some French imperatives and assumes a colon near the beginning. The screenshot's Remplacez/Reprenez/Réécrivez instructions therefore become large source sentences, including `. :`. | New content stores instruction and source separately. Keep a compatibility reader for existing questions. Instruction, source, response hint, answer control and feedback have separate presentation roles. |
| P0 | A format label is not an adequate response contract. The Studio Y/EN “gap” requested a complete rewritten sentence without any gap; generic textarea labels did not resolve that mismatch. | Declare whether the response is a word/form, complete sentence, selection, sequence, pairs or spoken confirmation. True gap exercises show an actual gap and ask only for its missing content. Transformations ask for a complete sentence. |
| P1 | Verification is an icon stretched over the width of the page, with no visible action label. Some choices submit immediately, whereas written responses require a separate action. | Show Vérifier ma réponse/Valider la pratique as text. Explain immediate choice feedback explicitly. Disabled state must be paired with a clear response requirement. |
| P1 | Source audio and instruction audio are conflated. `practiceModelAudio` can prepare completed model audio before a written answer; ordering prompts can expose the complete target sentence in text. | Define audio roles: source, assessment stimulus, answer/model, option, instruction. Written-gap model audio must not reveal the missing answer before submission; listening activities intentionally supply their stimulus. Ordering needs context or an intention, not the completed target. |
| P1 | `assessWrittenAnswer("parle", "parlé")` and `("sur", "sûr")` return partial with “Tous les points sont accordés”. `answerPractice` stores every non-incorrect verdict as `correct=true`. | Add target-aware grading policy. A meaning-bearing accent or targeted inflection must not earn full grammar credit as a harmless typo. Retain separate grammatical success, orthographic feedback and completion. Preserve the existing lenient vocabulary policy where appropriate. This requires explicit policy rather than a global silent scoring change. |
| P1 | Wrong endings and missing subjects are correctly rejected in the inspected probes (`préparait`/`préparais`, `noire`/`noires`, `y vais`/`j’y vais`). Studio uses strict shared `gradeInteractiveAnswer`, whereas production uses `assessInteractiveAnswer`, so they do not yet have identical credit policy. | Preserve these regressions and unify policy explicitly before judging learning statistics across systems. |
| P1 | Validators check shape, unique options, format selection, token inventories and novelty more strongly than task meaning. Structural success did not catch a source containing an ordering solution. | Validate presentation/response compatibility, source-to-result consistency, nontrivial task, exact gap reconstruction, genuine repair errors, plausible alternatives and taught objective coverage. |
| P1 | The production grammar generator uses schema/format/count/novelty validation and bounded JSON repair. Prompt instructions to “verify” are not a separate independent pedagogical review. | Reuse the bounded author → validate → independent review → repair → activate approach. Reviewer failures must stop cleanly. Do not connect automatic exercise generation until this gate is in place. |
| P1 | Choice rules force four options across several schemas/prompts, encouraging artificial distractors. Existing structured per-error feedback is optional and absent from all six saved sets. | New authoring should allow two to four meaningful options and require diagnostic feedback tied to each option. Align all validators and repair prompts together; changing only the renderer is insufficient. |
| P1 | A valid sentence with the wrong meaning/quantity can be marked wrong relative to the task. A generic red label can be mistaken for a declaration that the sentence is ungrammatical. | Distinguish wrong construction, different meaning, incomplete response, register mismatch and acceptable alternative. Red/green describe fit to the task; the explanation must identify which kind of mismatch occurred. |
| P1 | Retry removes the local answer, then server `upsert` replaces that question's answer in the same practice session. First-attempt and retry outcomes cannot be recovered as separate events. | Decide and record attempt semantics before history/analytics integration. Retrying a question must not silently erase the evidence needed for first-attempt success. |
| P1 | Browser resume restores session/question/answer/feedback from local storage; the server refresh fetches questions, not the complete authoritative response state. There is no server-side finish operation for this runner; completion derives from answered rows. | Reconcile saved revision, question snapshot, outcomes and position. Distinguish navigating, answering, consulting, retrying and completing. Persist enough data for refresh, another device and retained revisions. |
| P2 | Position bar, answered map, finish state and score can imply different kinds of progress. On the last unanswered question, Next jumps back to the first unanswered one. | Label position vs answered count. Make the final action and unanswered questions explicit. Keep unrestricted question navigation. |
| P2 | Focus-only accents and autocomplete are wired for the current typed gap/transform/repair path, but the listening-gap widget has its own accent toolbar and does not consume the new assistance settings. | Extend the same opt-in assistance adapter to every writing widget, respecting activity restrictions and existing preferences; avoid duplicate toolbars. |
| P2 | Large minimum heights, repeated instructions, source-as-heading styles and generic empty answer controls amplify uncertainty. | Content-sized cards, one task statement, compact response guidance, meaningful source emphasis and a consistent action row. Preserve dictionary, translation, audio, selection, matching and keyboard interactions. |

## Format contract for all 13 existing formats

| Format | Learner operation | Presentation/validation requirement |
| --- | --- | --- |
| mixed | A selection of the formats below | A series policy, not its own response widget; balance formats and objectives. |
| choice | Select one answer | Context, 2–4 defensible options, clear submission behavior, per-option explanation. |
| sentence_builder | Arrange tokens | Intent/context, unsolved token bank, removable selected tokens, complete reconstruction. |
| typed_gap | Supply the missing form | Visible single gap; answer is gap content, not the whole sentence. |
| repair | Correct a real error | Explicit source and required scope: one form or complete sentence; corrected result differs. |
| transform | Reformulate | Source, exact transformation goal and invariant meaning/quantity; accepted alternatives. |
| matching | Connect pairs | Clear left/right roles, meaningful unique correspondences, no accidental answer-key order. |
| listen_repeat | Listen and repeat | Audio stimulus and optional meaning; confirmation only, never an invented pronunciation score. |
| listen_build | Rebuild heard speech | Audio stimulus, unsolved tokens, no visible full French target before answering. |
| listening_gaps | Fill several heard gaps | Audio/template/blank IDs agree; each field labelled and individually reviewed. |
| translation | Write the French equivalent | English source separated from French task; accepted natural alternatives; target-sensitive grading. |
| dialogue | Complete a constrained reply | Enough conversation context and a stated constraint; do not exact-match an unrestricted reply. |
| conversation_gaps | Choose each missing turn fragment | Stable speaker/turn/gap IDs, local choices, coherent reconstructed conversation. |

## Shared presentation contract

The existing `InteractiveQuestion` now supports optional `instruction`, `sourceText` and `answerMode` fields, including schema/public transport. Existing `question` remains for backwards compatibility. New authoring should always fill the explicit fields; the compatibility parser must not become the generator's authoring format. A common `quizPresentation` adapter derives the operation label, instruction, source, response hint and input label for the existing runner.

Example transformation:

```json
{
  "practiceFormat": "transform",
  "responseType": "text",
  "instruction": "Reprenez les pommes avec EN en conservant leur nombre.",
  "sourceText": "J’achète trois pommes.",
  "answerMode": "sentence",
  "expectedAnswer": "J’en achète trois.",
  "acceptedAnswers": ["J’en achète 3."]
}
```

Before new generation is activated, extend this with stable objective/concept links, answer-grading policy, per-option diagnostics and semantic validity categories. Private expected answers and diagnostics stay off the public unanswered payload. Model answer audio must follow the audio-role policy, not be inferred from a generic question string.

## Work sequence and current boundary

### Visual hierarchy and results

The task instruction is a short reading layer. The original sentence is a separate, more prominent source layer with audio aligned beside it. An explicit hint names the required interaction and response size. A written answer is never shown the same generic label for a one-word gap and a complete reformulation. The check action has a visible label. Correctness colours are semantic green/red, distinct from the violet grammar identity and neutral explanation surfaces.

Feedback must show, in order: fit to the task, the learner's actual response, the smallest relevant correction, the decisive rule/evidence, and a route to retry or revisit the explanation. A different meaning or omitted requested quantity is not described as universally ungrammatical. Results need a per-question review with the actual submitted sentence, specific explanation, partial/correct/needs-review state and a direct route back to that question. A percentage alone is not a diagnosis or a mastery claim. This pass adds that per-question review to the existing results screen.

### AI diagnosis, grounded in the submitted answer

Use a hybrid feedback architecture. Deterministic grading handles validated answers and known variants quickly. An AI tutor can explain the particular response after grading, rather than merely repeating a static answer key. Reuse the configured AI connection, queue, retry handling and contextual help presentation; do not create a second quiz or let a free-form model silently assign or alter the score.

The request must bind the exact question/revision/attempt and include the task, original source, submitted answer, validated alternatives, target grammar, relevant lesson explanation and deterministic outcome. Its schema should return: what the learner did, the decisive contextual evidence, the minimum correction, why it matters, an appropriate short comparison/example, and an actionable next step. Keep correct aspects of the learner's answer; do not rewrite their whole sentence gratuitously. If the response is a defensible alternative or the key appears ambiguous, flag the question for review and explain the uncertainty instead of confidently inventing a fault.

Retain an immediate validated explanation as a fallback when AI is unavailable. Default the deeper AI diagnosis to an explicit “Comprendre mon erreur” action to avoid a model call on every click; automatic explanation for wrong answers can be a later preference. Cache by immutable question revision + submitted answer + grading/review version, not just question ID. Editing/retrying invalidates stale explanations. Opening history must not regenerate feedback. Show queued/loading/retry states and label AI-generated explanation. No inert AI-diagnosis button is added before this service is connected.

1. **Audit + presentation repair (this pass):** separate task/source/hint, label verification, show correctness colours and aligned status/audio icons, repair the prepared Y/EN gap, retain the shared engine, document the remaining risks.
2. **Quiz integrity gate:** reconcile grammar-sensitive credit, format validators, 2–4 options, answer-key leakage, objective links, diagnostic feedback and independent review. Extend assistance/keyboard checks across the widget family. Keep historical content readable.
3. **Exercise generation and history:** connect explicit Generate new series controls to the existing exercise-generation capabilities through isolated revision-bound storage. Finishing a quiz never silently generates a new one. List dated sets and attempts with format/focus/revision, score policy, resume/replay/review and clear deletion scope. Retain the previous usable set on failure.

No new parallel quiz engine, attempt system or production learning-statistics path is introduced by the Studio preview. Its prepared adapter remains local until stages 2–3 are complete. Do not display inert generation/history controls as working features.

The updated prepared questions use Studio quiz snapshot v2. Both local storage and session identifiers include this revision; the new grader does not accept v1 session identifiers. Old browser snapshots are retained rather than rewritten, and personal writing drafts use their existing independent key. This prevents a previously saved full-sentence question from being resumed against the new one-word Y/EN answer key.

## Focused verification budget

Keep representative checks rather than a full-suite repeat: explicit and legacy prompt separation; true gap vs complete sentence; wrong/correct option colours and same-row icons; strict grammar regressions; all format widgets still readable; audio not exposing a written-gap answer; refresh/resume and production isolation. Type-check the shared interfaces. Add generator failure/review/history tests when those paths are actually integrated, rather than pretending static fixtures test AI accuracy.

## Implementation update — 2026-10-26: stages 1–3

The current agreed sequence is (1) presentation, (2) integrity, (3) grounded AI diagnosis, then (4–5) isolated generation and history. Stages 1–3 now use the existing PracticeRunner and response widgets. No additional quiz engine was introduced.

- Grammar practice uses strict, accent-sensitive grading with explicit accepted alternatives. New revision snapshots declare this policy; older revision outcomes retain their saved policy. Vocabulary tolerance is unchanged.
- Practice retries append immutable events to existing PracticeSession.metaJson, retaining question snapshots, original responses, verdicts and grading versions. Latest-answer rows remain compatible with existing views. Studio v3 retains attempts locally and stays outside production statistics.
- Fresh grammar exercise authoring requires separated task/source/response mode, objective and grammar targets, genuine corrections, no ordering-answer leakage, and diagnostics for every option. A separate reviewer must approve the complete set after at most one content repair; invalid reviews get at most two format attempts. Nothing is saved on failure. Legacy sets stay readable.
- The shared Comprendre ma réponse action requests AI diagnosis only after grading. Production requests bind to a stored attempt and exact snapshot; Studio requests resolve an authoritative prepared snapshot. An answer mismatch or stale revision is rejected.
- Explanations show actual-answer diagnosis, contextual evidence, the useful rule, an exact quoted minimal change and next step. Valid alternatives or ambiguous keys are flagged for review, never silently regraded. Immediate validated feedback remains available on AI failure.
- Diagnosis results reuse existing contextual-help storage and are cached by revision, response, outcome, lesson context, provider and diagnosis version. Concurrent equivalent requests deduplicate. Reopening or expanding a cached explanation does not regenerate it.

Focused verification covers strict accents/endings and alternatives, all shared widget contracts, event preservation, reviewer rejection/repair limits, exact diagnosis quotations, cache deduplication, browser failure/retry/stale-view behavior, and desktop/mobile presentation. A representative real configured-AI response is inspected separately; this does not certify every possible model output.

Historical saved content has not been rewritten or certified by these authoring gates.

## Implementation update — 2026-10-26: stages 4–5

Studio now exposes explicit new-series generation and persistent exercise/attempt history. It uses the same grammarExercisePrompt, output schema, response-format normalization, integrity checks, novelty checks, bounded pedagogical review, PracticeRunner, answer widgets and AI-diagnosis service as the shared quiz system. Generation is available for all existing quiz formats, with 4–10 questions and optional contextual focus. Finishing or opening a saved quiz never generates questions.

Storage reuses GrammarLabLesson/Revision/Session with an explicit `studio:` root namespace and `studio-quiz-set`/`studio-quiz-attempt` modes. These roots are excluded from the older Lab catalogue and reader. Revision hashes bind the exact Studio teaching source. Series checksJson holds the immutable question set and generation/review metadata; attempt checksJson copies that set, and answersJson retains append-only response events, a separately mutable cursor/draft and review flags. No PracticeSession/PracticeAnswer or production grammar rows are created for Studio attempts. Existing backup tables already include all these records; no schema migration or archive-version change is needed.

History pages contain ten series or ten attempts. Users can search, resume, inspect completed results, explicitly start another attempt using the same questions, and delete a generated series (including only its attempts) or one attempt. First-attempt results remain distinct from current corrected results. A failed generation leaves the current series and attempts available. Generation request IDs make completed retries idempotent; an existing usable set is never overwritten. The discovery series remains available separately.

The shared runner’s adapter now supports authoritative saved-session restoration and debounced cursor writes. Attempt counts reject stale draft writes that would otherwise hide newer graded feedback; local drafts can be recovered only when the same server session and recorded answers still match. AI diagnosis binds to the stored Studio attempt and revision, with ambiguity flags retained in experimental storage.
