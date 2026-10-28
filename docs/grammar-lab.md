# Grammar Lab — isolated preview

Implemented on 25 October 2026. The existing grammar routes, content and practice records remain the production system. The experiment has no navigation, planner or search entry. Replacing the production grammar system requires a later user decision.

## Audit evidence

The audit inspected the existing generator, API handlers, schemas, renderers, exercises, 13 saved lessons and six saved exercise sets, plus the desktop and mobile lesson interface.

- All 13 saved lessons passed the readable-content schema; seven failed the newer annotation requirements.
- Five lacked structured formula patterns. Three non-verb lessons contained legacy conjugation rows. Twelve example sentences had no stored teaching annotations.
- The passé composé/imparfait formula was demonstrably parsed into one chain containing `participe passé. Imparfait : radical de nous sans -ons`.
- In-memory regressions showed that duplicate paradigm subjects, usage highlights absent from their text and identical erroneous/corrected sentences were accepted.
- The DONT quiz rejected a valid nominal-complement construction; Y/EN questions omitted the subject of their completed sentence; future-tense explanations treated distance as an absolute rule.
- All six exercise sets lacked per-error feedback rules requested by the old prompt. Some quiz questions evaluated material absent from the explanation.
- The existing 13 targeted grammar tests passed despite these defects.

## Architecture

`src/lib/grammar-lab/schema.ts` defines the versioned teaching contract. A plan owns objectives, concepts, prerequisites and a sequenced set of core/detail steps. Content blocks are explanation, comparison, construction, transformation, replacement, agreement, timeline or table. Checks are choice, gap, order, transform, repair or matching.

Annotations retain their exact source phrase, concept identity and an explicit occurrence index. Occurrences include substrings within words; the renderer resolves them to source ranges without replacing or reconstructing the text. Discontinuous structures use multiple non-overlapping ranges. Formula components concatenate exactly, including spaces and apostrophes. Verb paradigms declare their lemma, mood and tense; imperatives have three persons, finite personal paradigms six, and non-personal paradigms one form. Inventories do not pretend to be full paradigms.

The AI pipeline has bounded attempts: two for the plan, three for complete teaching content, and two for each independent review verdict. A content defect can trigger a targeted complete-draft repair. A reviewer that cannot produce a valid verdict terminates the enclosing generation instead of repeatedly regenerating the lesson. Deterministic checks cover source references, annotated spans, objective coverage, gap reconstruction, table structure, duplicate identifiers, common missing elisions and several audited regressions. Independent review is probabilistic and is supplemented by curated fixtures, regression tests and human inspection.

Only validated lessons become active. `GrammarLabLesson`, `GrammarLabRevision` and `GrammarLabSession` isolate content, immutable revisions, question snapshots and outcomes. Optimistic revision checks reject stale updates. Existing sessions continue to reference their original revision. Reference lessons are code-backed and require no AI or database writes to open; their first progress action materializes their reference revision idempotently.

The public lesson contract omits answers, accepted alternatives, completed gap solutions and distractor explanations. Answers are graded server-side against the stored question snapshot. Case, typographic apostrophes and final sentence punctuation can normalize; accents, endings, word order and hyphens remain significant. Revealed solutions cannot become first-attempt successes.

## Interfaces

The separate `/grammar-lab/studio` is the next visual prototype: a single-page seven-section viewer with three prepared lessons. It preserves this implementation and does not use its generator or database records. See [the staged Studio specification](grammar-studio-spec.md). AI production review remains a later integration step; prototype writing is saved locally as an ungraded draft.

- `/grammar-lab`: compact topic/level/context creator beside the full 99-topic catalogue, with category icons, semantic tags and level filters. A separate generated-lesson history provides server-side search, category/level/tag filters, sorting and eight-row pagination. Code-backed demonstration lessons live in a collapsed shelf. The workspace uses the shared grammar violet with neutral surfaces and reduced-motion-aware transitions.
- `/api/grammar-lab`: metadata-only paginated generated-lesson history; reference revisions are excluded.
- `/grammar-lab/[id]`: guided, reference and practice modes; `revision` selects a retained revision, `view` selects reference/practice, and the hash identifies the teaching step.
- `/api/grammar-lab/generate`: queued plan, authoring, review and initial save.
- `/api/grammar-lab/[id]`: public lesson data; DELETE removes an experimental root and its dependent revisions/sessions only when its active revision matches the request. Unchanged reference fixtures cannot be deleted.
- `/api/grammar-lab/[id]/revision`: revision listing and queued full/example revisions.
- `/api/grammar-lab/[id]/progress`: saved guided position, reading completion and submitted outcomes.
- `/api/grammar-lab/[id]/practice`: revision-bound responses, solution reveals and saved series.
- `/api/grammar-lab/[id]/practice/generate`: additional reviewed questions with saved snapshots.
- `/api/grammar-lab/[id]/ask`: contextual help using the actual stored block.

Portable backup version 5 adds the three isolated tables. Older complete backups restore with empty Lab tables. A full learning-content reset deletes Lab content, and a full practice-history reset deletes Lab sessions. Existing grammar-specific resets retain their production scope. No migration of existing grammar lessons is performed.

## Validation

The reference corpus covers every supported grammar family, all eight block operations and A1–C2. Tests cover the audit defects, independent review failures, bounded repair, strict grading, hidden solutions, revision immutability, stale activation, session binding, legacy backup upgrade, browser interaction, refresh/resume, mobile sizing, dark mode and reduced motion. Browser fixtures have their own temporary identifiers and are removed after the suite; legacy lesson JSON is compared before and after.

Real generation was exercised through the configured Gemini connection for Y/EN and passé composé/imparfait, including a complete revision and a saved additional practice series. The first run exposed missing apostrophes; that lesson was regenerated as a new revision after the validator was strengthened. The original experimental revision remains available for history. Practice inspection also exposed populated fields from unrelated response formats; the public adapter now drops those fields and deterministically shuffles ordering tasks that arrive in solution order. Model review is an additional quality check, not a guarantee of correctness.

The final browser suite covers all 23 reference lessons at desktop and mobile widths, plus dark mode, reduced motion, dictionary actions, English translation, submitted-answer persistence and deep links to retained practice sessions. The production Next.js build and TypeScript checks are part of delivery verification. Existing dynamic audio-file tracing warnings are outside the Lab implementation.

## Promotion

Keep this preview isolated until the user approves its teaching and presentation. Promotion should explicitly decide how to retain revision links and attempts, migrate or regenerate old lessons, connect search/planner entry points and retire the temporary preview route. Nothing in this implementation automatically replaces the production grammar page.
