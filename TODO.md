# FrenchPrep — next work

## Local writing suggestions — discussion saved 2026-10-21

User constraint (2026-10-21): improve grammar-aware phrase continuations and optional learning explanations, but **do not add a grammar-checking layer**. Version 1.6.1+6 adds verified conjugated phrase continuations, personal collocation reuse and a remembered explanation toggle.

Status: user authorised implementation on 2026-10-21. The deterministic local foundation is implemented in 1.6.1+3: dictionary/phrase/saved-vocabulary ranking, basic agreement/register cues, global and editor controls, caret suggestions, bounded typo recovery and resettable local acceptance/dismissal preferences. The notes below retain the original direction. Version 1.6.1+4 deepens grammatical constructions, agreement, topic/register ranking and personal vocabulary metadata, adds saved-verb forms and collocations, removes the saved-card cap and adds a representative ranking benchmark. Full semantic modelling and a small local language model remain future possibilities, not completed features.

- Start with local word and multiword phrase completion using the existing LEFFF dictionary, a richer curated French phrase/collocation collection, grammar cues and saved expressions. A larger dictionary alone is insufficient; rank suggestions using nearby words and appropriate register.
- Offer up to five useful suggestions near the cursor, from individual words to short phrases. Support accents, apostrophes and keyboard/click selection; Escape dismisses suggestions. Never insert or replace text automatically.
- Provide a universal default in Settings → Writing assistance and an individual icon toggle at the right end of each editor's accent toolbar, separated with appropriate spacing/divider. Use the app's tooltip component, accessible labels and a visible pressed state; do not place the icon alone. Proposed tooltips: “Activer les suggestions” / “Désactiver les suggestions”.
- Editors follow the global default unless locally overridden; local changes affect only that editor. Remember preferences. Cover free writing, writing exercises and activity responses; proposed exam behavior is assistance disabled.
- Deepen contextual ranking first: meaningful constructions, suitable conjugations, gender/number cues and everyday versus formal register. Grammar-aware ranking should not promise grammatical correctness.
- Then personalise locally using accepted/dismissed suggestions and vocabulary being practised, with resettable learning history.
- Consider optional short explanations of constructions, followed by gentle recovery from typos, missing accents and incomplete expressions, without silent corrections.
- Only later assess a small local language model for more flexible continuations, based on measured usefulness and the computer's resources. It is an optional future exploration, not a dependency or a committed implementation.

## Highest priority

- Finish the shared vocabulary experience in every context: use the compact hover preview and full lexical modal in lesson transcripts, grammar lessons, writing feedback, quiz explanations, and tutor replies.
- Add true active-production exercises: write a sentence with a target word, receive precise corrections, rewrite it, and track successful use separately from recognition.
- Expand vocabulary quiz feedback with one explanation per option, evidence from the example sentence, the trap type, and a retry-with-a-new-context action.
- Redesign the dictionary toolbar with sorting, recent searches, favorites, learned status, part-of-speech filters, and keyboard navigation.
- Add a dedicated “Work with this word” workspace for sentence generation, personal sentence correction, word comparisons, conjugation drills, and review scheduling.

## Screen redesigns

- Listening: simplify the top controls, make the audio/transcript relationship clearer, add an explicit source-to-quiz creation flow, and test mobile playback.
- Reading: create a focused exam layout for long passages, keep text visible beside questions, and add paragraph navigation and evidence highlighting.
- Writing: redesign the editor and evaluation result into planning, drafting, correction, and rewrite stages; improve rubric visualization.
- Grammar: replace long static text blocks with rule cards, contrast tables, expandable examples, diagnostics, and targeted drills.
- Review: add session setup, mistake-only review, confidence capture, clearer completion results, and a future-review preview.
- Progress: add time ranges, trends, CEFR/NCLC evidence, skill history, error categories, and actionable recommendations.
- Lessons library: add tags, saved views, rename, duplicate, archive, and stronger bulk actions.
- Dashboard: let users pin/reorder widgets through a clearer customization panel and use real weekly activity data.
- Speaking: keep marked as work in progress until recording, transcription, and scoring are designed together.

## Generation and topics

- Apply the shared topic picker and “Surprise me” option to grammar, vocabulary packs, listening creation, and any remaining generator.
- Add topic history and avoid repeating recently generated themes.
- Add generation previews with editable settings before spending an AI request.
- Support regenerating one part of a lesson instead of regenerating everything.

## Smart tutor

- Give the tutor optional context from the current lesson, selected text, quiz question, or word.
- Add tutor actions: explain more simply, give another example, quiz me, compare two words, and save the result.
- Add conversation reset, stop-generation, compact/full view, and local history controls.
- Improve manual-mode tutor flow without implying that a direct response is available.

## AI, accounts, and performance

- Finish end-to-end tests for Codex, Gemini CLI, Claude Desktop, and Antigravity MCP setup on clean machines.
- Show the chosen local model, elapsed time, and cancel state consistently on every generated request.
- Add request deduplication and a queue so repeated clicks cannot start duplicate work.
- Cache reusable lexical and grammar explanations.
- Audit local-account polling frequency and reduce unnecessary status requests.

## Quality and accessibility

- Add Playwright coverage for import → analysis → quiz, dictionary lookup, word modal, writing generation, cancellation, and data reset.
- Test keyboard navigation, focus trapping in modals, screen-reader labels, contrast, reduced motion, and small screens.
- Translate remaining accidental English strings in learner-facing screens while keeping Settings fully bilingual.
- Add empty, loading, partial-data, offline, provider-error, and cancelled states to every generator.
- Run a final visual consistency pass for spacing, typography, button hierarchy, and responsive behavior.
