# Grammar Studio — seven-pillar lesson specification

Status: promoted with user approval, 26 October 2026. `/grammar` now opens the Studio. `/grammar-lab/studio` remains compatible, and original lessons and attempts remain accessible at `/grammar/legacy` and their existing detail URLs. Explicit recreation links prefill the topic and level without overwriting or automatically regenerating originals. Catalogue/custom creation, refreshed examples, saved practice series and personal-writing review are connected. A real conditionnel lesson has now been recovered from its generation checkpoints, corrected on the final two wording findings, approved by a live review through the configured Codex CLI provider, and opened with worked examples and six questions in the shared quiz on desktop/mobile. This verifies the recovered lesson; fully autonomous reliability across the catalogue still requires broader live sampling.

Revision, 28 October 2026 (implemented in 1.7.6+4 to +6): a focused introduction, Construction by grammar type with lexicon-built conjugation tables for verb-form topics, presentation rules from a screen-by-screen review, generation reliability rules and a fixed set of live test topics. Deferred: a timeline under the Situation dialogue and a mini-timeline per Comparison row, which would add another authored structure per lesson; the relation is drawn once, in the introduction. Lessons generated before this revision keep their original layout.

## Experience

One page, one lesson, seven core pedagogical pillars plus an introduction and a worked-examples section after Construction. Previous/next arrows and labelled section controls provide unrestricted navigation. No separate reference/Fiche complète mode. Preserve position and practice drafts; respect keyboard, mobile, dark mode and both app/OS reduced-motion preferences. Use the shared grammar violet, neutral explanation surfaces, distinct labelled concept colours, restrained transitions and meaningful structured graphics. Reuse word lookup, audio and secondary English translations. Drafts are local to this browser and are not learning statistics.

## Required teaching contract

The lesson starts with a short introduction that precedes the seven pillars. Explanatory French and complete diagram phrases use the shared word interactions; navigation labels, answer-selection controls and morphological fragments remain focused controls.

**Introduction contract (revised 28 October 2026).** The introduction orients; it does not teach the rules again. Each element has one job and no element repeats another or a later pillar:

- **Definition:** one or two plain sentences saying what the notion does, with one anchor example. No formation rules here; formation belongs to Construction.
- **One visual:** the single diagram that best explains the notion: a timeline for tense relations, a replacement arrow for pronouns, an agreement grid for agreement, a sentence frame for structure. Any example the visual refers to is shown inside it.
- **Key ideas:** two to four concepts at most (three is typical at B1), each a short label plus one line. Supporting concepts appear inside the pillars where they are used, not as extra cards.
- **Prerequisites:** previously taught notions (for example the imparfait and passé composé in a plus-que-parfait lesson) are listed as « À revoir » links, never as concept cards.
- **Goals:** two or three learner outcomes. The goals are not repeated as an objective box in Situation.

Exercises use the existing `PracticeRunner`, `PracticeQuestionPrompt`, `InteractivePracticeAnswer`, matching controls and strict grading through an isolated saved-content adapter. It never posts experimental attempts to production `/api/practice`. The existing quiz’s default API path remains unchanged. Accent/completion tools reuse the writing components, with focus-only visibility and no signs row. Personal writing remains a local draft; explicit AI review is saved independently against the exact lesson revision and submitted text, with no numerical mastery grade.

Every catalogue notion (Temps, Modes, Verbes, Pronoms, Accords, Phrases) and custom topic must teach and test all seven pillars. Each pillar has an explicit purpose and objectives. Its visual components adapt to the grammar; no irrelevant content may be invented to fill a template.

1. **Situation:** a natural short dialogue/scenario before technical rules; explain the communication problem and intended outcome.
2. **Construction:** the display matches the grammar type (see « Construction by grammar type » below). Formation details a learner needs (for example which verbs take être) are visible, not hidden in a collapsed panel; collapsed detail is for genuine extensions. Advanced exceptions (for example agreement with a preceding direct object) are introduced only at the level that requires them. Distinguish sound from spelling and explain contextual pronunciation.
3. **Signals:** separate grammatical requirements from contextual clues. A time marker must not be presented as an automatic tense selector. Recover the complete source construction before selecting a pronoun or preposition.
4. **Compare:** minimal contextual contrasts show what changes in meaning/function/register. Valid alternatives must not be labelled grammatical errors. Comparisons should not introduce unsupported prerequisites.
5. **Traps:** useful, explained corrections (normally 2–3). Distinguish grammatical error, changed meaning and register mismatch. Include language-transfer traps only when appropriate for the learner. Avoid false absolutes, identical corrections and arbitrary distractors.
6. **Real usage:** contextual spoken/written/register differences. Avoid implying one universal native usage; identify regional variation when material. Revisit the opening situation in natural use.
7. **Practice:** recognition with feedback specific to each option; manipulation with accepted alternatives; personal production of 1–3 sentences. Every objective is taught and checked. Feedback can link to any earlier section, and navigation is never locked.

### Construction by grammar type

A conjugation table appears only when verb forms are what the lesson teaches. A lesson never shows an irrelevant table, and a verb-form lesson is never without one.

| Category | Construction shows | Conjugation table |
|---|---|---|
| Temps | Formulas with examples first, then the full table that applies them | Required |
| Modes | Formulas and what triggers the mood (*il faut que…*, *si…*), then the full table | Required; the imperative shows only *tu/nous/vous* |
| Verbes | A table for an irregular verb's forms; verb + construction patterns (*penser à*, *parler de*) for valency topics | Only when the topic is the verb's forms |
| Pronoms | Replacement diagram (replaced group → pronoun), placement in the sentence, order when combined | Never |
| Accords | Agreement grid: masculine/feminine × singular/plural, sound vs spelling | Never |
| Phrases | Sentence frame: ordered parts, with spoken and written variants | Never |

A custom topic picks the display that matches what it actually teaches, not its wording.

**Conjugation tables.** A required table lists every applicable person in order: *je, tu, il/elle/on, nous, vous, ils/elles*. Simple tenses show stem and ending; compound tenses show an auxiliary column and a participle column instead of a stem/ending split, with one *avoir* verb and one *être* verb side by side and agreement marked (*parti·e·s*). Add a pronominal verb when the tense uses one differently (*je m'étais levé·e*). Mark forms that sound the same and liaisons (*nous‿avions*), and use the shared audio. Every form is checked against the application's conjugation lexicon before the revision activates; a mismatch is corrected deterministically or blocks activation, never shown.

Annotations identify concepts and exact source spans, including repeated and discontinuous words. Structured formulas store separate alternatives and ordered parts, never prose split on separators. Distinct concept colours remain stable across diagrams, examples and feedback; correctness and formation roles have separate visual meanings. Prerequisites, exceptions and additional detail expand within the relevant section.

## Presentation rules (revised 28 October 2026)

These come from a screen-by-screen review of a generated plus-que-parfait lesson.

- **Colour has one visible meaning.** A highlight colour marks a concept, and each screen that uses colour shows a small legend naming it. The same form keeps the same colour across every screen of a lesson. Where tense contrast is the point (Comparison, Situation of a tense lesson), colour by tense. Never give two different tenses the same colour in one sentence without a legend that explains why.
- **Show relations visually.** Tense relations use a timeline; pronouns use a replacement arrow; agreement uses a grid. The relation is drawn at least in the introduction, the Situation and the Comparison.
- **Consistent labels.** Worked-example breakdown roles use a fixed vocabulary per lesson (for example Repère, Fait antérieur, Forme); the same role never gets a new name in another example, and a fragment is explained once.
- **Look-alike forms.** A form that looks like the target but is not (*était fermée*, imparfait of *être* + adjective, in a plus-que-parfait lesson) is either avoided or explicitly taught as a trap. It never appears unexplained.
- **One form of address.** The lesson addresses the learner with *vous* throughout, including instructions and checklists.
- **Layout.** Lists use a stacked layout or a full table rather than a card grid that leaves a lone card on its last row. Comparisons of the same sentence are one table with one row per variant. No large empty areas.

### Per-pillar requirements

- **Situation:** a scene of at least four or five lines with a narrative frame, the relation drawn under the dialogue, and observations at readable size and contrast. No objective box.
- **Signals:** one list with a consistent `kind` for every item.
- **Compare:** the same base sentence varied in one table, each row with its meaning and a mini-timeline or equivalent visual.
- **Traps:** each « before » is a real learner sentence containing an error; never an instruction or a correct sentence. The explanation covers every change between before and after (wrong auxiliary *and* infinitive in *a déjà partir* → *était déjà parti*). Before/after diffs are checked in code: every changed word must be accounted for in the explanation, and a « before » that is grammatical or is an instruction blocks activation.
- **Real usage:** three or four uses, including the notion's most frequent real contexts. For the plus-que-parfait these include reported speech (*il m'a dit qu'il avait fini*) and regret or hypothesis with *si* (*si j'avais su*). Spoken versus written differences are shown with concrete examples, not only asserted.
- **Practice:** the recognition question (with option-specific feedback) and the manipulation are shown inline in the lesson, in exam-like selection formats, before the personal writing. The full quiz remains a separate link.

## Level and context

Track learner level, prerequisite knowledge and scope separately. A1–A2 uses concrete language and frequent patterns without false simplifications. B1–B2 adds interpretation, constructions and register. C1–C2 develops precision, flexibility and stylistic effects; literary language is not mandatory. A custom topic is not restricted to one grammar family.

Use the custom need throughout the situation, worked examples and practice, while preserving naturalness and grammatical accuracy. Include optional transfer to a new setting. Personal production may use an invented situation rather than require personal disclosure.

## Assessment and generation (stage 3)

Plan → author → deterministic validation → independent pedagogical review → bounded repair → activate a complete immutable revision. Opening a lesson must not regenerate it. Failed generation preserves the usable revision. Isolate all experimental records from production.

### Generation reliability (revised 28 October 2026)

A learner must not see a failed generation for a lesson that could reasonably be completed.

- **Blocking versus advisory findings.** Only defects that would teach something wrong block activation: an incorrect rule, form or conjugation; an ambiguous or wrong answer key; a trap whose « before » is not an error; a broken concept reference or span. Reviewer suggestions (add an exercise, extend coverage, rephrase) are advisory. The review verdict distinguishes the two. When the repair budget is exhausted and only advisory findings remain, the lesson activates and the remarks are stored with the revision (`review.residualIssues`, in place since 28 October). Blocking findings that survive repair fail the generation.
- **Deterministic normalisation before validation.** Slips the code can resolve safely never cost an AI round: a concept cited by its plan label instead of its ID (in place), duplicate annotations, whitespace and apostrophe variants, an occurrence index recoverable from a unique span. Malformed JSON is retried with a request for the complete object, never a partial patch with nothing to merge into (in place).
- **Deterministic checks of facts.** Conjugation tables are checked against the lexicon; trap diffs and answer keys are checked in code. The AI reviewer is not the only safeguard.
- **Resume, do not restart.** Every accepted stage is checkpointed. A retry resumes from the last accepted stage; only the rejected stage's draft is discarded. A retry never repeats a completed plan or an approved draft.
- **Failure messages.** A failure names the stage and the reason in learner language, with a single retry action; the technical detail stays available but secondary.
- **Provider and queue.** Learner-initiated generations take priority over background preparation (in place). A provider failure reports the provider's actual reason, and transient reconnect notices do not fail a completed answer (in place).

### Required test topics

Every change to the generator, its prompts or its validation is checked by generating these lessons live, at their stated level, before it is considered done: le plus-que-parfait (B1), y et en (B1), le subjonctif présent (B1), l'accord du participe passé (B1), les pronoms relatifs qui/que/dont/où (B1), la négation (A2). Each must activate without manual retry, contain no blocking defect, and display correctly on desktop and mobile. Record the outcome and any residual review remarks.

AI production feedback evaluates demonstration of target grammar, intended meaning, construction and register. Separate unrelated errors, accept valid alternatives and offer a minimal correction with an explanation. Avoiding the target requests another attempt rather than an invented failure. Represent uncertainty and unavailable review explicitly; allow edits/retries and never claim an unreviewed draft is correct. Prototype stage 2 saves a draft only, with no simulated AI grade.

## Staged delivery and verification budget

- Stage 1: this specification and typed prototype content model.
- Stage 2: three prepared lessons (past-tense contrast, Y/EN, adjective agreement), the seven-section viewer and local practice interactions. Review visual design before stage 3.
- Stage 3: connect catalogue/custom generation and real production review to the approved design.
- Stage 4: focused refinement, recovery/resume and final smoke check.

Use targeted content invariants, focused browser walkthroughs, TypeScript and a production build at the stage boundary. Avoid repeating the full repository suite and exhaustive catalogue runs. Never omit checks for malformed content, strict grammatical grading, revision preservation or production isolation when integrating the generator.

Generated Studio content uses a dedicated schema matching the seven-section viewer, the shared Lab planning/review contracts and shared quiz integrity rules. Concept references, exact repeated-word spans, corrections, paradigms and answer contracts are checked before a complete revision can activate. Generic structured flow graphics adapt to replacement, agreement, construction and decision topics without forcing the prepared lessons’ tense-specific graphics on custom content.

The creator offers the existing catalogue across six categories and custom topic text, visible level chips, optional context and saved-lesson reopening. New records use the existing isolated `studio:` namespace. Opening or refreshing a saved lesson never calls generation. The legacy Lab catalogue omits these Studio records, while backup/restore includes the existing experimental tables.

Personal-writing review is explicit, uses the configured connection/queue, and caches by lesson revision, text, provider and review version. Cache lookup does not call AI. Before/evidence quotes must exist in the submitted text; contradictory successful verdicts are rejected. Edited text clears the displayed verdict until a matching cached or newly requested review is available. A stopped or failed generation/review never replaces usable content.

Three worked examples are present before any refresh: curated source examples for prepared lessons and embedded generated examples for new lessons. Each has a natural context, an annotated French sentence, secondary English translation and 2–4 exact source fragments with role/explanation labels. Only genuine grammar concepts receive concept colours. Refresh explicitly creates and independently reviews a complete new set; schema/quotation/coverage failure preserves the old set. Refreshed sets follow the same presentation rules as the lesson: its fixed breakdown-role vocabulary, its concept colours, no unexplained look-alike forms and *vous* address. Refreshed sets use `studio-example-set` records against the exact lesson revision and inherit experimental backup coverage. The extra visual section has a stable internal slide id, so existing writing and navigation drafts retain their meaning.

Studio review uses its own pedagogical prompt with the shared review-verdict schema. It must respect Studio’s role-label formulas instead of demanding the older Lab block `parts.text` contract. Example refresh reviews only the proposed examples, taking the unchanged teaching content as context.

All Studio AI actions wait for and forward the selected application provider. Read-only cache lookup and opening saved content must not generate. Verification calls must not substitute another configured provider for the user’s saved choice.
