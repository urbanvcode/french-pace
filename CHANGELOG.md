# Changelog

Published changes, grouped around what they make possible. Expand the development-history link for individual dated fixes and refinements.

## 1.7.1+1 — 2026-10-24

- Remove manual copy-and-paste AI from connection cards, provider selectors and availability status; migrate saved manual choices to an available automatic connection.
- Replace prompt/JSON exchange screens with retry and connection guidance when an automatic request cannot return a usable result; preserve explicit account/API selections during outages.
- Update setup instructions and the README to describe automatic accounts, APIs and desktop MCP connections.

## 1.7.1 — 2026-10-24

### Listening becomes a complete workspace

Create multi-speaker conversations or solo news briefings, factual explanations and argued viewpoints. Combine six listening goals and practise with choices, chronology, classification and other interactive tasks. Factual solo material keeps its source links and dates, with independent factual and editorial review before saving.

The player now pairs animated characters with a waveform, focused replay, timed transcript bubbles, selectable French voices and separate ambience controls. Prepared audio and paused playback position survive navigation and refreshes. Audio Studio retains interpretations so earlier takes remain available for comparison.

### A place to compare voices

Audio Lab brings fixed French scripts, engine availability, saved recordings and human listening reviews together. Compare Edge and installed local engines, inspect scene-motivated performance directions, and explore experimental voice modes. Optional ElevenLabs support includes French voice search and existing previews, credit estimates and ceilings, explicit paid generation, and retained takes without automatic paid retries.

### A more useful home and daily routine

The new dashboard combines recent study totals, a word-of-the-day spotlight, news suggestions and direct routes into the day's programme. Activities connect planned missions, on-demand practice, saved attempts and corrections; generated titles and missions reflect their actual content. Collapsible instructions and clearer progress states keep the work itself in view.

### Your dictionary stays with you

Word cards and sentence explanations open over the current activity, preserving answers and scroll position. Context-aware lookup better resolves conjugated forms and noun/verb ambiguities, and includes previously generated word-family cards. Collection pagination, metadata sizing, word-series previews and French punctuation receive focused improvements.

### Better generated practice and writing feedback

Shared editorial standards and bounded repair flows check coherence, genre, difficulty, evidence and answer support across activity formats. Writing evaluations recover from incomplete or malformed provider output while preserving structured feedback. Generation policies and queue reporting better distinguish waiting work, content checks, rendering and completed results.

### Refreshed documentation and lighter media

The README now covers the current workspaces, AI connections, MCP, audio engines, local storage and setup. New screenshots and a motion-graphics tour with live interface recordings show the updated app, including listening, reading and vocabulary activities, planning, news, the mini-card dictionary, saved-word hover and contextual actions, grammar, comprehension assessments and the writing assistance tabs, with the development indicator excluded. Packaged MP3 ambience loops replace large WAV masters in the release while preserving calibrated playback gain; source masters remain local and ignored.

The finished tour includes an original ElevenLabs instrumental score and two reusable sound effects, with music lowered during the French dialogue and soft transitions at chapter changes. The soundtrack's reported generation cost is 1,057.33 credits, within the authorized 4,000-credit ceiling; its source assets and a credential-free provenance receipt are included with the media.

### Release checks and upgrade notes

API credentials, SQLite databases, downloaded media and private recordings remain excluded from Git. This release checks both existing history and release files for secrets, and matches configured local key values without printing them. Next.js is updated to 16.4.3 alongside patched dependencies; the dependency audit reports no known vulnerabilities. Regression fixtures have been updated for the current listening controls, measured ambience gains and independent editorial review.

Existing users should install updated dependencies, run `npx prisma db push`, and restart the app. Optional local speech models and interpreters need their own setup; a basic install does not download them. Back up the database and `data/` before updating. TCF/TEF results remain independent formative practice estimates.

<details>
<summary>Detailed development notes</summary>

Every dated feature, fix and UI adjustment from the development builds is preserved in the [1.7 development history](docs/development-history/1.7.md), including changes prepared after 1.6.1. Earlier published releases follow below.

</details>

## Earlier releases

<details>
<summary>1.6.1 and earlier — full release history</summary>

## 1.6.1 — 2026-10-21

- Restore Pistes, Étapes, Formules and Exemple to their pre-overhaul interface, generation and saved-aide behavior; retain the earlier autocomplete, settings and vocabulary metadata-size changes.
- Prevent the shared writing workspace typography from enlarging vocabulary-series metadata; verify word-count and CEFR sizing inside the activity writing panel in both reading sizes.
- Keep vocabulary-series word counts and CEFR levels visually secondary to series titles, including when larger reading text is enabled.
- Add global and per-editor controls for words, expressions, and grammar/conjugation suggestions; preserve individual choices, inherit untouched defaults, and restore general settings on request.
- Filter suggestion types before selecting results, include conjugated word forms in grammar controls, and pause requests when all types are off.
- Add a compact tooltip-labelled options button beside each writing suggestions toggle, with keyboard-accessible switches and a responsive menu.
- Redesign study, writing-assistance and accessibility panels with app-colour switches, visual CEFR and text-size choices, neutral surfaces and full-surface controls instead of checkboxes.
- Clarify the two suggestion reset actions with separate explanations and a shorter preferences note.
- Suggest local paragraph continuations for contrast, reasons, examples and next steps when a typed connector and nearby topic provide a clear cue; preserve explicit acceptance and the existing editor controls.
- Lower nearby repeated phrases and repeated content words, favour paired discourse markers, and withhold low-scoring candidates instead of filling the popup.
- Add selectable relative-clause, hypothesis, subjunctive and polite-request formulas with short explanations in the existing suggestion categories.
- Support verified conditional-present conjugations for activities targeting the conditional, while retaining local infinitive and subjunctive precedence.
- Use writing exercise instructions and target vocabulary to rank local completions, including user-saved vocabulary and explicit activity phrases.
- Offer verified imperfect and future verb continuations when an exercise specifies that tense; respect local time cues, infinitive and subjunctive constructions without checking or automatically changing completed text.
- Render paired French guillemets and double-angle term markers as semantic inline emphasis in shared interactive learning text, including saved writing ideas, plans, feedback and vocabulary explanations, while preserving dictionary interactions and source data.
- Replace literal quote wrappers in learning layouts across vocabulary cards, dictionary previews, activity feedback, news, study, speaking and revision views with the shared formatting; format quoted terms in app tooltips, alerts and confirmation dialogs.
- Format quoted terms in tutor replies as emphasis and remove redundant guillemets around example and transformation blocks that already have dedicated layouts.
- Balance autocomplete across words, expressions and constructions, reduce automatic saved-vocabulary boosts, limit repeated verb families and personal-source saturation, and favour discourse connectors after punctuation.
- Stop inventing unconstrained present-tense scenarios after an unfinished subject; keep personal phrase continuations tied to a typed prefix or an explicit grammatical construction.
- Compact the popup into category groups with bookmark indicators for saved words, replacing repeated Votre vocabulaire labels; show one optional explanation for the hovered or keyboard-selected suggestion and remove guillemets from explanation text.
- Add selectable grammar-aware phrase continuations using verified local verb forms for present indicative, subjunctive and infinitive constructions; reuse saved collocations and saved headwords through known expressions, with topic, register and learned-preference ranking.
- Add a tooltip lightbulb control inside the suggestions panel to show or hide concise construction explanations, remembering the choice across editors and reloads while preserving writing focus.
- Include required je/ne elision in explicitly chosen continuations and leave completed sentences untouched; no grammar-checking layer is introduced.
- Keep the writing-suggestions toggle directly beside the accent keys with a divider, instead of pushing it to the far edge; verify tooltip, toggle state and suggestions in grammar, vocabulary and writing activities.
- Rank writing completions using verb constructions, infinitive and subjunctive triggers, auxiliaries, subject pronouns across negation/clitics, and agreement beyond the immediately preceding word; prevent familiar phrases from overriding stronger grammatical evidence.
- Expand useful constructions and collocations, rank formal/everyday expressions and topic-related vocabulary, and check representative writing examples in a repeatable benchmark.
- Include all saved vocabulary without the previous 5,000-card cap, including manually added words without generated details, saved collocations, noun plurals and conjugated forms of saved verbs; retain the Votre vocabulaire source label.
- Use saved vocabulary topic tags, register, favourites and learning status to refine relevant suggestions while retaining grammatical ranking.
- Refresh personal writing vocabulary on editor entry and vocabulary-change events, use a short shared cache, and avoid older in-flight reads overwriting refreshed data.
- Add local French word and multiword completion using LEFFF, curated constructions, common-word priorities and saved vocabulary, with basic pronoun, gender/number and register ranking.
- Add a global writing-assistance default in Learning & accessibility settings and individual tooltip icon toggles at the right of accent toolbars; remember overrides and provide a reset to the global default.
- Show up to five suggestions beside the caret in free writing, text analysis, writing lessons, activity writing and rewriting; support click, arrow keys, Tab, deliberate Enter selection and Escape without automatic text replacement. Exam players remain unassisted.
- Remember accepted and explicitly dismissed suggestions locally to adjust ranking, with a reset for learned choices in Settings.
- Support accent/apostrophe matching, bounded dictionary typo suggestions, selected-text and composition protection, cancellation of stale results and mobile popup positioning.
- Move the French accent buttons below the text box in both text-analysis modes, with clear spacing between the keyboard and editor.
- Replace grey AI queue action trays with bordered, individually clickable controls on neutral surfaces, for both whole-queue and per-generation options.
- Add Écriture libre to Analyse de texte with open-ended writing feedback, three language scores, a qualified CECR estimate, exact-source corrections, optional improvements, rewriting, saved evaluations and a local draft; support direct AI and manual exchanges.
- Add the shared French accent keyboard to both text-analysis and free-writing editors.
- Rename Révision du jour to Activités & révision, open daily activities by default, and group revision sessions and their history within Révision while preserving targeted revision links.
- Remove self-references from generated synonym and antonym lists, adding an explanatory note if that leaves a list empty so family-card generation can continue.
- Group AI generations by status, sort newest requests first within each group and keep completed items in a separate section.
- Make vocabulary generation repair lemma/category mismatches with exact lexicon candidates and the source sentence, including ambiguous forms such as « anime ».
- Make queue initialization compatible with retained workers after development hot reload so new requests do not fail on missing maps.
- Compact the queue to one primary action and an overflow menu per request, move whole-queue controls into one header menu, and remove the repeated footer.
- Extend the persistent AI queue across lesson creation, vocabulary series, quizzes, activity generation, tutor help, writing, speaking, reading, news and other shared AI requests; keep pending work independent of the originating page.
- Add individual and whole-queue Stop, Pause/Resume and Remove controls; stop cancels the active provider call and prevents subsequent repair calls, while removing queue entries preserves saved learning content.
- Persist pause state and an icon toggle for automatic closing after successful completion; keep failed, stopped and waiting-input requests visible and reopen the panel for new work.
- Save completed provider responses as checkpoints so paused or explicitly retried operations can reuse matching steps; retain queued requests through server restarts and expose interrupted active work for explicit retry.
- Consolidate status into one polling endpoint, avoid overlapping or hidden-tab polling, and warm the local French lexicon before the first word hover.
- Integrate the AI model, elapsed time and icon stop control into the active vocabulary queue row; use the same compact panel for other active generations and remove the separate Moteur IA footer.
- Reuse hover lookups and the loaded French lexicon, briefly share saved-word reads and invalidate hover data after card completion without refreshing the whole activity.
- Add a persistent background queue for standard word-menu card additions so menus close immediately and reading, quizzes and further additions remain usable during generation.
- Integrate queued, processing, completed, failed and manual-response jobs into the bottom-right generation area, with minimisation, card links, retry, waiting-job cancellation and dismissal without deleting saved cards.
- Deduplicate repeated submissions, process queued cards sequentially, retain jobs across navigation and refresh, and expose interrupted work for explicit retry.
- Make numbers and unit expressions use the existing word hover and click menu with no underline; show French readings and an Écouter action without creating vocabulary cards or calling AI.
- Recognize hours with minutes, euro amounts and decimals, currency symbols/codes, percentages, common measurements, durations and counts while preserving displayed text.
- Redesign completed activity quizzes with a visual score ring, correct/partial/review statistics, feedback and next-step cards, and a clickable question-by-question review list; remove redundant progress and instruction panels from the results view.
- Format quoted phrases in Pourquoi explanations with inline emphasis and word interactions instead of guillemets.
- Open contextual word explanations in an animated side popover that selects the available left or right space, stays within the viewport and uses an overlay on narrow screens; add close and Escape controls with reduced-motion support.
- Render quotation-marked terms in saved contextual explanations with emphasis instead of guillemets, reusing existing explanations without regeneration.
- Integrate Dans cette phrase into the shared word action layout as a full-width button with aligned icon, label and disclosure chevron; place its explanation below the action grid.
- Add Dans cette phrase to French word menus with construction, grammatical role, contextual English meaning and a concise French explanation; support direct AI and manual responses.
- Persist contextual explanations in the database by word and sentence, reuse them across reloads and provider changes, and share concurrent requests to avoid repeated generation without creating vocabulary cards.
- Identify gérondif forms from en plus a verified present participle in the full hover sentence, including negation and intervening pronouns; explain the construction in hover help.
- Provide built-in hover meanings and grammatical roles for common pronouns, determiners, contractions, function words and frequent short verb forms without saving cards or calling AI.
- Strengthen shared activity, grammar/practice and reading/listening quiz generation with plausible parallel distractors, context-specific single answers, varied reasoning tasks and explanations of each distractor.
- Reject fresh activity questions whose correct option alone contains the target verb or required word combination, using verified French verb inflections, and reject duplicate stems or equivalent options.
- Include asynchronous quality validation in the generation repair cycle so rejected questions are repaired before saving while existing attempts remain accessible.
- Remove inherited page padding above and below the activity series creator; add vocabulary-coloured icons, word chips, selection and generation controls.
- Format multi-part quiz options as separate term/category rows, replacing guillemets with clear term emphasis while preserving answer values and word interactions.
- Simplify the activity series creator into a compact dialog with its existing theme, required-word chips, a collapsible objective and series size controls; remove the general topic browser and duplicate page heading.
- Use neutral surfaces and keep the generation action alongside the activity-specific controls.
- Start the example sentence on a new line after an activity quiz instruction’s colon, retaining inline emphasis within ordinary questions.
- Keep emphasized quiz question fragments inline by overriding the shared block text rule, preventing forced line breaks before terms and punctuation.
- Display quoted terms and example sentences in activity quiz headings with inline emphasis instead of bulky guillemets, preserving word interactions and sentence punctuation.
- Ask activity generation to use direct questions and avoid repeated decorative quotation marks.
- Integrate a compact, collapsible series list into the activity’s vocabulary support row, with an icon to create another series and search/pagination for longer lists.
- Show only series containing activity words, or matching the activity theme when no target words are specified; hide unrelated series even if previously selected.
- Show saved vocabulary series in a searchable, paginated list inside activities, with a dialog to create another series directly.
- Require activity words in activity-created series, reuse existing word cards across series, and generate only missing cards without duplicate dictionary entries.
- Only reuse a series automatically from a programme link when it contains every requested activity word.
- Deduplicate synonym and antonym entries during card validation so repeated AI relations do not interrupt vocabulary preparation; retain checks for self-relations and contradictory relations.
- Use matching thin status borders for corrected activity quiz options, removing the extra selection outline on incorrect answers.
- Fill the correct answer’s letter badge green with white text to match the incorrect answer’s filled badge.
- Replace activity quiz answer labels with accessible check and cross icons in a separate trailing column, keeping status indicators clear of answer text.
- Normalize AI word-family relation labels, retaining unfamiliar relation types as generic related words so vocabulary lookups do not fail on an unsupported label.
- Spell out French euro amounts before speech synthesis, so values such as 125 euros retain “cent” in pronunciation; use the expanded speech text for fresh audio cache entries while preserving displayed text.
- Add passage audio beside each reading translation icon, using the same icon-button style and existing playback controls.
- Replace the custom card label with a compact icon left of the status on the same row; remove the list label while keeping row shading.
- Place the custom activity badge beside the card’s status in the existing header space, keeping titles aligned with scheduled activity cards.
- Distinguish custom activities with a neutral “À la demande” badge in cards and lists, a lightly shaded surface, and a dashed card outline.
- Keep explicit AI connection choices, including Codex CLI and Gemini CLI, across reloads and temporary unavailability; synchronize changes across browser tabs and prevent startup detection from overriding a new selection.
- Redesign the default AI connection selector with account and API cards, separate availability labels, clear selection marks and a neutral saved-preference footer.
- Give the on-demand create button a neutral default surface and a black fill only on hover.
- Offer a single text or two texts for on-demand reading, with passage-count validation during generation.
- Make the on-demand topic optional, pick and save a random topic when blank, and enable creation without topic entry.
- Add deletion of custom activities and their practice history in both card and list views, with confirmation and protection for scheduled activities.
- Keep competency colours on skill choices while using neutral styling for formats, levels, durations and the create button.
- Place the on-demand plus button next to the programme calendar icon.
- Redesign on-demand creation with coloured skill icons, selectable format cards, level and duration buttons instead of dropdowns.
- Add a plus button and popup to create today’s on-demand grammar, vocabulary or reading activity with a chosen format, topic, CEFR level and duration, then open it for generation and practice.
- Move question audio into the metadata row beside the question counter, leaving the heading full width.
- Add French audio buttons beside activity quiz questions and each answer choice, with independent playback controls that do not select an answer.
- Use the shared quiz layout for grammar and vocabulary activities: one question at a time, lettered answer cards, progress, question navigation, saved position and detailed correction review.
- Keep activity header controls and save status within the screen width on mobile.
- Accept complete AI writing assistance inside Markdown or introductory text, and automatically retry malformed or incomplete help with validation feedback before saving it.
- Recognize “avoir beau” as one expression for vocabulary hover and click actions, with a short explanation of its concessive meaning.
- Enable vocabulary hover previews and click actions on activity focus expression tags, using the exercise instructions as context.
- Recognize “tel que”, “telle que”, “tels que” and “telles que” as whole expressions for vocabulary hover and click actions.
- Add an elapsed practice timer with pause and resume in the activity header, save time per attempt on this browser, resume return visits paused, and stop timing after evaluation.
- Enable vocabulary hover and click throughout writing evaluation summaries, evidence, explanations, priorities and unhighlighted source text while preserving correction highlight actions.
- Restore activity skill, level and duration in the original header row and retain the stage badge below the title.
- Group skill, CEFR level and learning stage as separate aligned badges above the activity title, with duration alongside.
- Display the activity stage beneath the title as a compact neutral badge with its icon, background and border.
- Merge the activity heading and brief into one card and redesign expanded help as numbered, aligned tips with a clear disclosure arrow.
- Present scheduled activity preparation and correction in a centered popup with descriptive status, animated loading and a dismissible error result.
- Require saved English translations for both passages during new reading activity generation, while keeping older activities compatible with translation on demand.
- Add corner translation icons and anchored English popups to both scheduled reading texts; include translations in newly generated passages and translate older passages on demand with cached results and retry feedback.
- Enable vocabulary hover and click actions in scheduled reading passage titles and supply the complete passage as context for title and paragraph lookups.
- Keep the activity filter reset button in a fixed toolbar position, disabled when unused, so selecting filters no longer changes the search field width.
- Limit the default activity collection to today's unfinished activities; keep unfinished earlier days exclusively in the missed-activities filter.
- Show unfinished planner activities first, followed by muted grey completed cards below a faint divider, while retaining their original activity numbers and controls.
- Repair missing notes and relations in generated word-family previews in a bounded batch while preserving their valid definitions, examples and conjugations.
- Keep the word popup visible while adding vocabulary, including validation and saving, so outside clicks cannot hide failures or interrupt feedback; show errors with a retryable Add action and open the saved card on success.
- Repair omitted word-family cards when adding a word from text, preserving valid generated content and requesting only missing relatives.
- Give vocabulary series distinct automatic names based on their words, and allow names to be edited without changing their theme.
- Search saved series by name, theme, French word or English meaning, with accent-insensitive matching and word previews.
- Redesign activity support selection with responsive cards, dates, levels, word previews, search and pagination; allow changing an already selected support.
- Center the vocabulary progress popup in the viewport on desktop and mobile instead of letting the global margin reset place it in the top-left corner.
- Keep valid vocabulary words when an AI batch contains duplicates and request only the missing replacements, with bounded retries and resumable checkpoints.
- Show vocabulary-series generation in a dismissible popup with progress across word preparation and completed cards, accurate paused/error labels, and a resume action.
- Reuse matching unfinished vocabulary preparations after refresh instead of starting another series from zero.
- Align planner activity-detail badges and method rows, give the CEFR level its own badge, remove nested badge padding, and use a neutral outcome panel.
- Replace the planner Play button with a labelled Resume action for started activities and reopen their saved attempt or generated lesson.
- Keep reading question position and answers across refreshes, recover recent writing edits automatically, and retain unsent speaking text and exam writing drafts before server autosave finishes.
- Save planner lesson-creation settings per activity so interrupted preparation can be resumed.
- Use French-only Microsoft Henri (or Denise for Vivienne) for French words and phrases up to four words, avoiding multilingual language guessing; keep Rémy for longer text and declare French in speech requests.
- Make Microsoft Rémy Studio the default and recommended speech voice, with Google TTS used automatically if Microsoft synthesis fails.
- Normalize copied speech text across all voices: preserve French accents, apostrophes and paragraph breaks while cleaning non-breaking spaces, decomposed accents and invisible layout characters.
- Fix French speech saying copyright in place of accented letters by decoding speech-worker input as UTF-8 on Windows; regenerate affected cached audio.
- Stop browser caching of fallback speech so repaired voices are retried instead of continuing to play Google TTS.
- Fix voice switching by giving each speech engine a separate worker and supporting dedicated Chatterbox and Microsoft Edge Python environments from local configuration.
- Restore Microsoft Vivienne speech on this installation by updating edge-tts to 7.3.1 after the previous version received HTTP 403 responses.
- Restore the previous Gemini model defaults and fallback order, with the latest Flash alias tried last instead of first.
- Default Gemini API connections to gemini-flash-latest, followed by Gemini 3.5 Flash and 3.1 Flash-Lite when generation encounters availability or quota errors; retain explicit model overrides.

## 1.5.7 — 2026-10-14

- Clarify the public-release checklist: GitHub private vulnerability reporting must be enabled immediately after changing repository visibility because GitHub does not offer it while the repository is private.

## 1.5.6 — 2026-10-14

- Seed the sample lesson in CI before API tests so clean installations exercise the same connector-saving workflow as a prepared local app.

## 1.5.5 — 2026-10-14

- Fix fresh-install type checking by importing component model types from the generated FrenchPrep Prisma client, and guard a nullable hovered word in the study view.

## 1.5.4 — 2026-10-14

- Update Next.js, the MCP SDK, Sharp, and source-map-js to patched dependency versions; the lockfile now passes `npm audit` with no known vulnerabilities.
- Add read-only continuous integration for dependency auditing, type checking, building, and the unit/API test suite.
- Clarify that a public source repository does not make the local, single-user server safe to host publicly.
- Exclude local demo logs from future commits and audit tracked history for credentials before publication.

## 1.5.3+3 — 2026-10-14

- Add a repository security policy with a private reporting path and a public-release security checklist.

## 1.5.3+2 — 2026-10-14

- Backfill the changes bundled between the `1.1.1` and `1.5.3` Git tags from project notes and the code diff; clarify that no intermediate releases were tagged.

## 1.5.3+1 — 2026-10-14

- Establish per-update patch notes and a release checklist so future changes remain visible between major releases.

## 1.5.3 — 2026-10-14

The work below was delivered together in `v1.5.3`. Git has no separate release tags or commits for versions `1.2`, `1.3`, or `1.4`, so the changes cannot be attributed to those versions reliably.

### Revision and activity practice

- Redesign revision activity cards and list rows with consistent card sizing, compact rows, and newest activity first.
- Show activity attempt and completion dates, missed-activity counts, and a shortcut to the latest correction report.
- Save writing attempts separately so learners can retry the same activity without losing an earlier response; add a compact attempt-history popup.
- Give writing evaluations a clearer report layout, highlighted corrections, and stronger checks against unsupported AI feedback.
- Add reading activities to revision with six to eight multiple-choice questions in the app's one-question-at-a-time quiz layout.
- Improve reading quiz correction feedback, answer variation, and word actions inside options while preserving whole-option selection.

### Planning and lesson creation

- Rebuild schedule generation around six competencies, timed activities, progressive levels, and spaced grammar and vocabulary recall.
- Generate schedules in validated batches, show progress, and preview regeneration before applying it while preserving completed work and notes.
- Improve activity handoff into practice and the lesson creator, including clearer options for writing and reading tasks.

### Grammar, vocabulary, and text study

- Refine grammar lesson dialogs with a compact header and app-styled scrolling.
- Open vocabulary series and word cards in a cleaner flow, without stacked dialog windows.
- Expand vocabulary cards with synonyms, antonyms, word-family previews, and explicit saving of derived words.
- Add resumable vocabulary-card refresh, versioned content, and progress feedback without replacing saved learning status.
- Improve vocabulary search, collection filters, table browsing, and word-form analysis.
- Add a text-analysis workspace for working through passages, word lookups, and saved vocabulary.

### Reliability and controls

- Apply feature-specific AI reasoning settings and validate more generated content before saving or grading it.
- Expand data controls and fix reliability and accessibility issues across the app.

## 1.1.1+88 — 2026-10-06

- Rewrite the GitHub overview around learner workflows and add a screenshot-based feature tour video.
- Replace the exam-hub image with screenshots of grammar, dictionary lookup, quiz feedback, Daily French, one-to-one speaking, Easy News, and a saved TCF lesson.

## 1.1.1+86 — 2026-10-06

- Replace machine-specific speech-tool paths with configurable paths or `PATH` lookup.
- Add project setup and update-history documentation, and exclude temporary review files from Git.
- Create the private GitHub backup from a sanitized snapshot without the previous commit history.

## 1.1.1+85 — 2026-10-06

- Baseline app version at the start of the GitHub backup.

</details>
