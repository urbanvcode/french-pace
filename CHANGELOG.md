# Changelog

Record every user-visible change here, newest first, under the version shown in the app footer. Give each fix or feature its own concise bullet so development builds have useful patch notes. Copy the relevant entries into GitHub release notes when publishing a release.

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
