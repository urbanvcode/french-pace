# Fixes review — 2026-11-04

Uncommitted changes on `claude/competences-overhaul`, starting at `36285fa8`. Version: `1.7.11+8`. Screenshot approval is pending; nothing staged or committed. Current chunk is unchanged.

The temporary baseline worktree and its dependency junction were removed after verification. Extra `.tmp-ui` captures from the full suite were preserved outside the checkout at `C:/Users/you/AppData/Local/Temp/frenchprep-fixes-extra-browser-captures`; the existing 9.2 review images remain untouched.

## Diagnosis

Grammar-entry at the unchanged starting commit passes 9 tests and fails its regeneration provider assertion (codex-cli expected, gemini received). Earlier browsers in that isolated run initialize the shared server setting to gemini. The failing test writes only localStorage; import-once intentionally preserves the existing server choice. Studio passes 8/8 alone, with its first browser importing codex-cli. These are outdated setups sharing a server setting within a run. Both specs now select codex-cli through `/api/settings/ai-provider` before navigating, keeping all original assertions. Entry also leaves conflicting legacy gemini in the browser, proving lesson regeneration uses the server choice.

Planner at `36285fa8`: 9 passed, 1 timeout waiting for `Préparer cette activité`. The same case, alone on pre-2.5 `c670b839`, times out on the identical click. The relevant ActivityBoard and planner test files are identical between those commits. The UI supplies `Ouvrir l’activité` or `Préparer l’activité`. This predates 2.5 and is left unchanged. No further standalone planner retry was attempted after that repeated failure; it remains included in the requested full suite.

## Changed files

- `src/lib/server/scheduled-activities.ts`: persistently generating attempts do not report stale unreadable content as failed after restart.
- `src/lib/server/prepare-ahead.ts`: documents intentional background replacement of unreadable content.
- `src/app/api/writing/route.ts`, `src/app/api/writing/assist/route.ts`: empty linked activities also pass through the tolerant reader and reject with Recréer guidance.
- `scripts/live-eval-run.mts`: header comment precedes imports.
- `src/components/AIProviderSettings.tsx`, `src/components/AIProviderSettings.module.css`: truthful footer state, one confirmation and readable messages.
- `src/app/flashcards/revision.css`, `src/app/globals.css`, `src/components/vocabulary/WordCardRefresh.css`: dark-only paint changes for flashcards, Essentials rows and word metadata. No layout properties or teaching swatches changed.
- `tests/malformed-activity-actions.test.ts`: 17 new tests, including the empty-writing regression found during this task and intentional background replacement.
- `tests/browser/grammar-entry.spec.ts`, `tests/browser/grammar-studio.spec.ts`: explicit server provider setup, unchanged assertions.
- `tests/browser/planner.spec.ts`: explicit server setup for its provider assertion, discovered during the full-suite comparison; the unrelated button timeout is unchanged.
- `tests/browser/ai-provider-settings.spec.ts`, `tests/browser/green-sweep.spec.ts`: regression assertions and the requested captures.
- `package.json`, `package-lock.json`, `CHANGELOG.md`, `docs/overhaul/PROGRESS.md`, this report: synchronized version, detailed changes and verification record.

## Checks

All executions use the isolated runners, throwaway databases and `FRENCHPREP_BLOCK_AI=1`. No real AI or paid audio requests; authoring callbacks and browser connection responses use fixtures. No installs, preview server, push/merge, study-folder edits or changes to `E:/Generation/frenchprep-9.2-review`. Browser servers are managed by the isolated test runner only.

| Check | Result |
| --- | --- |
| Full `npm test` | 972 total, 969 passed, 0 failed, 3 existing TODOs |
| New malformed/restart/background tests | 17/17 |
| `node scripts/check-green.mjs` | 0 violations; 65 preserved reading/feedback/teaching occurrences |
| `npx --no-install tsc --noEmit` | Exactly 4 known errors: ScheduledActivities.tsx 1518/1519/1523; studio-examples.ts 44 |
| Grammar entry, standalone | 10/10 |
| Grammar Studio, standalone | 8/8 |
| Planner provider case, isolated after full suite | 1/1 |
| AI provider settings | 6/6 |
| Automatic AI | 3/3 |
| Interactive practice | 7/7 |
| Revision layout | 1/1 |
| Green sweep, final | 18/18 |

The first combined five-spec run was 34 passed / 1 failed: the new word-strip assertion identified a legacy dictionary `.row` rule with higher specificity. After inspecting the matching CSS rules and narrowing the dark override, green-sweep passed 18/18. No assertion was weakened. The full suite was then run once per checkout, with retries disabled; its per-spec results and clean-baseline comparison follow below.

Light flashcard-face and Essentials-row screenshot regions match clean `36285fa8` captures pixel-for-pixel. Word-card light mode was visually compared; its existing canvas aura varies between captures. All three source changes are scoped to dark mode. All before/current image dimensions match.

## Screenshots

Pointer moved to (0,0), hover settled and animations disabled before every capture. Connection replies are mocked; the failed test includes a readable reconnect message and is distinct from the failed settings read.

| State | Light | Dark |
| --- | --- | --- |
| Flipped flashcard | [Light](fixes-revision-flashcard-light.png) | [Dark](fixes-revision-flashcard-dark.png) |
| Essentials colours | [Light](fixes-essentials-colours-light.png) | [Dark](fixes-essentials-colours-dark.png) |
| Word card | [Light](fixes-word-card-light.png) | [Dark](fixes-word-card-dark.png) |
| Connection test result | [Light](fixes-connection-test-result-light.png) | [Dark](fixes-connection-test-result-dark.png) |
| Failed connection test | [Light](fixes-connection-failed-test-light.png) | [Dark](fixes-connection-failed-test-dark.png) |
| Failed settings read | [Light](fixes-connection-failed-read-light.png) | [Dark](fixes-connection-failed-read-dark.png) |

Not tested: real provider connectivity, real study data, paid audio or production build. Screenshots cover desktop; existing revision-layout and provider browser cases also exercise narrower viewports.

The full run also exposed an outdated provider setup in the planner's automatic-provider case. It expected gemini but received the saved codex-cli choice in the fixes run and gemini-cli in the baseline run. After the full run, its localStorage setup was replaced by a server settings POST, retaining the gemini request-body assertion. The case passed alone (1/1). The full suite was not repeated; its counts below include that failure as actually observed before this final test-setup correction. TypeScript was checked again afterwards and still reports exactly the same four known errors. No app code changed after the full run.

## Full browser suite — actual recorded results

Each checkout ran the full suite once, with --retries=0, in its own throwaway database and managed test server. Fixes: **304 passed / 21 failed / 2 skipped**, 327 tests, 19.4 minutes. Clean baseline: **297 passed / 28 failed / 2 skipped**, 327 tests, 19.3 minutes.

All 21 failures in the fixes run also fail in the clean baseline run. No fixes-run-only failure was observed. The planner provider fixture correction and its later isolated 1/1 result are described above; the complete suite was not rerun after that test-only edit.

| Spec | Fixes passed / failed / skipped | 36285fa8 passed / failed / skipped |
| --- | ---: | ---: |
| activity-audio-studio.spec.ts | 6 / 0 / 0 | 6 / 0 / 0 |
| activity-support-picker.spec.ts | 1 / 0 / 0 | 1 / 0 / 0 |
| ai-generation-queue.spec.ts | 2 / 1 / 0 | 2 / 1 / 0 |
| ai-job-bar.spec.ts | 1 / 0 / 0 | 1 / 0 / 0 |
| ai-provider-settings.spec.ts | 6 / 0 / 0 | 6 / 0 / 0 |
| app.spec.ts | 4 / 0 / 0 | 4 / 0 / 0 |
| audio-lab.spec.ts | 9 / 0 / 0 | 9 / 0 / 0 |
| automatic-ai.spec.ts | 3 / 0 / 0 | 3 / 0 / 0 |
| collection-pagination.spec.ts | 1 / 0 / 0 | 1 / 0 / 0 |
| confirmation-dialog.spec.ts | 3 / 0 / 0 | 3 / 0 / 0 |
| conversation-workspace.spec.ts | 0 / 2 / 0 | 0 / 2 / 0 |
| daily-french-studio.spec.ts | 5 / 0 / 0 | 4 / 1 / 0 |
| dashboard.spec.ts | 7 / 0 / 0 | 7 / 0 / 0 |
| data-controls.spec.ts | 1 / 0 / 0 | 1 / 0 / 0 |
| easy-news-studio.spec.ts | 5 / 2 / 0 | 5 / 2 / 0 |
| free-writing.spec.ts | 1 / 1 / 0 | 1 / 1 / 0 |
| grammar-compound.spec.ts | 2 / 0 / 0 | 2 / 0 / 0 |
| grammar-entry.spec.ts | 10 / 0 / 0 | 9 / 1 / 0 |
| grammar-lab.spec.ts | 6 / 3 / 0 | 6 / 3 / 0 |
| grammar-lesson-studio.spec.ts | 7 / 0 / 0 | 7 / 0 / 0 |
| grammar-lesson-tabs.spec.ts | 3 / 0 / 0 | 3 / 0 / 0 |
| grammar-quiz-feedback.spec.ts | 4 / 0 / 0 | 4 / 0 / 0 |
| grammar-studio.spec.ts | 8 / 0 / 0 | 3 / 5 / 0 |
| green-sweep.spec.ts | 18 / 0 / 0 | 18 / 0 / 0 |
| interactive-practice.spec.ts | 7 / 0 / 0 | 7 / 0 / 0 |
| learning-help.spec.ts | 1 / 0 / 0 | 1 / 0 / 0 |
| lesson-wizard.spec.ts | 1 / 1 / 0 | 1 / 1 / 0 |
| listening-activities.spec.ts | 3 / 0 / 0 | 3 / 0 / 0 |
| listening-player.spec.ts | 12 / 4 / 0 | 12 / 4 / 0 |
| on-demand-activity.spec.ts | 3 / 0 / 0 | 3 / 0 / 0 |
| on-demand-layout.spec.ts | 1 / 1 / 0 | 1 / 1 / 0 |
| optional-theme.spec.ts | 3 / 0 / 0 | 3 / 0 / 0 |
| planner-creation-recovery.spec.ts | 1 / 0 / 0 | 1 / 0 / 0 |
| planner-resume.spec.ts | 0 / 0 / 1 | 0 / 0 / 1 |
| planner-writing-handoff.spec.ts | 2 / 0 / 0 | 2 / 0 / 0 |
| planner.spec.ts | 8 / 2 / 0 | 8 / 2 / 0 |
| reading-creation.spec.ts | 2 / 0 / 0 | 2 / 0 / 0 |
| revision-layout.spec.ts | 1 / 0 / 0 | 1 / 0 / 0 |
| schedule-overhaul.spec.ts | 9 / 0 / 0 | 9 / 0 / 0 |
| scheduled-activities.spec.ts | 39 / 0 / 0 | 39 / 0 / 0 |
| selection-toolbar.spec.ts | 1 / 0 / 0 | 1 / 0 / 0 |
| selection-tutor.spec.ts | 4 / 0 / 0 | 4 / 0 / 0 |
| sidebar-refresh.spec.ts | 3 / 0 / 0 | 3 / 0 / 0 |
| speaking-activity.spec.ts | 9 / 0 / 0 | 9 / 0 / 0 |
| speaking-suggestions.spec.ts | 1 / 0 / 0 | 1 / 0 / 0 |
| spotlight.spec.ts | 8 / 1 / 0 | 8 / 1 / 0 |
| text-analysis.spec.ts | 3 / 0 / 0 | 3 / 0 / 0 |
| text-studio.spec.ts | 1 / 0 / 0 | 1 / 0 / 0 |
| visual-options.spec.ts | 2 / 0 / 0 | 2 / 0 / 0 |
| vocabulary-card-metadata.spec.ts | 2 / 0 / 0 | 2 / 0 / 0 |
| vocabulary-collection-refresh.spec.ts | 1 / 0 / 0 | 1 / 0 / 0 |
| vocabulary-generation-progress.spec.ts | 1 / 0 / 0 | 1 / 0 / 0 |
| vocabulary-overhaul.spec.ts | 17 / 0 / 0 | 17 / 0 / 0 |
| vocabulary-random.spec.ts | 1 / 0 / 0 | 1 / 0 / 0 |
| vocabulary-search.spec.ts | 1 / 0 / 0 | 1 / 0 / 0 |
| vocabulary-series-library.spec.ts | 0 / 0 / 1 | 0 / 0 / 1 |
| vocabulary-table.spec.ts | 2 / 0 / 0 | 2 / 0 / 0 |
| vocabulary-workspace.spec.ts | 2 / 0 / 0 | 2 / 0 / 0 |
| word-add-feedback.spec.ts | 0 / 1 / 0 | 0 / 1 / 0 |
| word-card-display.spec.ts | 2 / 0 / 0 | 2 / 0 / 0 |
| word-card-refresh.spec.ts | 3 / 0 / 0 | 3 / 0 / 0 |
| word-family.spec.ts | 3 / 0 / 0 | 3 / 0 / 0 |
| word-form-analysis.spec.ts | 2 / 0 / 0 | 2 / 0 / 0 |
| word-hover.spec.ts | 3 / 0 / 0 | 3 / 0 / 0 |
| word-menu-layout.spec.ts | 2 / 0 / 0 | 2 / 0 / 0 |
| word-options-unsaved.spec.ts | 1 / 0 / 0 | 1 / 0 / 0 |
| word-options.spec.ts | 0 / 1 / 0 | 0 / 1 / 0 |
| word-popup.spec.ts | 1 / 0 / 0 | 1 / 0 / 0 |
| writing-suggestion-controls.spec.ts | 4 / 0 / 0 | 4 / 0 / 0 |
| writing-suggestions.spec.ts | 6 / 1 / 0 | 6 / 1 / 0 |
| writing-workspace.spec.ts | 12 / 0 / 0 | 12 / 0 / 0 |

### Failures observed in both runs

- **ai-generation-queue.spec.ts:3 — queue keeps its layout and controls inside nested generation dialogs**. Error: expect(received).toEqual(expected) // deep equality - Expected  - 1 + Received  + 1 Object { -   "display": "inline-flex", +   "display": "flex", "fits": true, Baseline: failed. Left unchanged.
- **conversation-workspace.spec.ts:11 — conversation workspace: light, responsive controls and message flow**. Test timeout of 60000ms exceeded. Baseline: timedOut. Left unchanged.
- **conversation-workspace.spec.ts:11 — conversation workspace: dark, responsive controls and message flow**. Test timeout of 60000ms exceeded. Baseline: timedOut. Left unchanged.
- **easy-news-studio.spec.ts:202 — news edition has a featured story, searchable progress filters, categories, pagination and list controls**. Error: expect(locator).toHaveCount(expected) failed Locator:  getByRole('article') Expected: 13 Received: 10 Timeout:  5000ms Call log: - Expect "toHaveCount" getByRole('article') with timeout 5000ms Baseline: failed. Left unchanged.
- **easy-news-studio.spec.ts:1004 — broadcast recordings follow timestamps, switch presenter gender, seek and preserve playback when returning to text**. Error: expect(locator).toBeVisible() failed Locator: getByRole('region', { name: 'Journal télévisé', exact: true }).getByRole('button', { name: 'Revoir le journal', exact: true }) Expected: visible Error: strict mode violation: getByRole('region', { name: 'Journal télévisé', exact: true }).getByRole('button', { name: 'Revoir le journal', exact: true }) resolved to 2 elements: 1) <button type="button" class="ControlButton-module__-Vlddq__control ControlButton-module__-Vlddq__primary ">…</button> aka getByText('Revoir le journal') 2) <button type="button" aria-label="Revoir le journal" class="Co Baseline: failed. Left unchanged.
- **free-writing.spec.ts:23 — free writing preserves drafts, inserts accents and shows tailored feedback and history**. Error: expect(received).toBe(expected) // Object.is equality Expected: "codex-cli" Received: "gemini" 37 /       return route.fulfill({ json: { items: entries } }); 38 /     const body = route.request().postDataJSON(); > 39 /     expect(body.provider).toBe("codex-cli"); /                           ^ Baseline: failed. Left unchanged.
- **grammar-lab.spec.ts:69 — saved lesson actions preserve content on failure and allow cancelling deletion**. Test timeout of 60000ms exceeded. Baseline: timedOut. Left unchanged.
- **grammar-lab.spec.ts:209 — separate concept highlights, exact formulas and optional checks survive reload**. Error: expect(received).toEqual(expected) // deep equality - Expected  -   1 + Received  + 140 - Array [] + Array [ +   "Hydration failed because the server rendered HTML didn't match the client. As a result this tree will be regenerated on the client. This can happen if a SSR-ed Client Component used: + Baseline: failed. Left unchanged.
- **grammar-lab.spec.ts:365 — reference corpus renders every family on desktop and mobile without losing word interactions**. Error: expect(received).toEqual(expected) // deep equality - Expected  -    1 + Received  + 2381 - Array [] + Array [ +   "Hydration failed because the server rendered HTML didn't match the client. As a result this tree will be regenerated on the client. This can happen if a SSR-ed Client Component used: + Baseline: failed. Left unchanged.
- **lesson-wizard.spec.ts:103 — planner oral and listening settings preserve their objective through generation**. Test timeout of 60000ms exceeded. Baseline: timedOut. Left unchanged.
- **listening-player.spec.ts:309 — speaker gender controls avatars in the stage, transcript and settings regardless of position**. Error: expect(received).toEqual(expected) // deep equality Expected: "M19 95c1-23 13-34 31-34s30 11 31 34" Received: "M43 58h14v10c-4 5-10 5-14 0z" 322 /     nodes.map((svg) => svg.querySelectorAll("path")[1]?.getAttribute("d")), 323 /   ); > 324 /   expect(hairstyles[0]).toEqual(hairstyles[1]); /                         ^ Baseline: failed. Left unchanged.
- **listening-player.spec.ts:347 — audio is fully prepared before play and one recording drives both speakers without further requests**. Error: expect(received).toBe(expected) // Object.is equality Expected: 1 Received: 2 360 /   }); 361 /   await expect(play).toBeEnabled(); > 362 /   expect(state.assets).toBe(1); /                        ^ Baseline: failed. Left unchanged.
- **listening-player.spec.ts:579 — focused replay loops cached replies, selects a loop range and reveals only the current line**. Error: expect(received).toBe(expected) // Object.is equality Expected: 1 Received: 2 629 /   await expect(transcript.locator("article")).toHaveAttribute("data-turn", "0"); 630 /   expect(state.requests).toHaveLength(0); > 631 /   expect(state.assets).toBe(1); /                        ^ Baseline: failed. Left unchanged.
- **listening-player.spec.ts:1107 — activity preparation popup follows content checks and real audio progress on the same generation**. Error: expect(locator).toContainText(expected) failed Locator: getByRole('dialog', { name: 'Préparation de votre activité', exact: true }).getByRole('status') Expected substring: "Votre activité est prête" Received string:    "UN INSTANT POUR APPRENDREExercice prêt · préparation des voixUne pratique à votre niveau, des consignes claires et des réponses vérifiées." Timeout: 5000ms Call log: - Expect "toContainText" getByRole('dialog', { name: 'Préparation de votre activité', exact: true }).getByRole('status') with timeout 5000ms Baseline: failed. Left unchanged.
- **on-demand-layout.spec.ts:7 — activity creation fits both steps and preserves choices at 390px**. Error: expect(received).toBe(expected) // Object.is equality Expected: true Received: false Call Log: - Timeout 5000ms exceeded while waiting on the predicate 41 /           }), 42 /         ) Baseline: failed. Left unchanged.
- **planner.spec.ts:194 — specific assignments open the matching creator and new skill progress starts empty**. Test timeout of 60000ms exceeded. Baseline: timedOut. Left unchanged.
- **planner.spec.ts:721 — automatic provider UI uses the same planning request and responsive review**. Error: expect(received).toBe(expected) // Object.is equality Expected: "gemini" Received: "codex-cli" Call Log: - Timeout 5000ms exceeded while waiting on the predicate 758 /     .getByRole("button", { name: "Créer mon programme", exact: true }) 759 /     .click(); Baseline: failed. Provider setup subsequently corrected; isolated follow-up passed 1/1.
- **spotlight.spec.ts:257 — grammar, series and activity suggestions review their parameters before using existing creators**. Error: expect(received).toMatchObject(expected) - Expected  - 1 + Received  + 1 Object { "concept": "conditionnel", "level": "A2", -   "provider": "gemini", Baseline: failed. Left unchanged.
- **word-add-feedback.spec.ts:3 — adding multiple words leaves reading free and exposes queue status, retry, cancellation and dismissal**. Test timeout of 60000ms exceeded. Baseline: timedOut. Left unchanged.
- **word-options.spec.ts:4 — word options use coloured action rows, animate from the word and keep small viewports scrollable**. Error: locator.click: Error: strict mode violation: getByRole('dialog', { name: 'Actions pour billetterie', exact: true }).getByRole('button', { name: 'Dans cette phrase' }) resolved to 2 elements: 1) <button type="button" data-word-action="verify" class="WordContextHelp-module__fHlJEq__contextAction" title="Demander à l’IA une nouvelle vérification du mot et de son sens dans cette phrase">…</button> aka getByRole('button', { name: 'Vérifier le sens dans cette' }) 2) <button type="button" aria-expanded="false" data-word-action="context" class="WordContextHelp-module__fHlJEq__contextAction">…</ Baseline: failed. Left unchanged.
- **writing-suggestions.spec.ts:14 — paragraph ideas and grammar formulas insert only on explicit selection**. Error: expect(locator).toHaveValue(expected) failed Locator:  getByRole('textbox', { name: 'Votre texte libre en français' }) Expected: "Le festival était intéressant, mais son organisation pourrait être améliorée" Received: "Le festival était intéressant, mais " Timeout:  5000ms Call log: - Expect "toHaveValue" getByRole('textbox', { name: 'Votre texte libre en français' }) with timeout 5000ms Baseline: failed. Left unchanged.

### Baseline failures that passed in the fixes run

- **daily-french-studio.spec.ts:540 — Daily French message audio animates the persona and a failed send preserves the draft**. PrismaClientValidationError: Invalid `db.dailyConversationAttempt.findUniqueOrThrow()` invocation in E:\Generation\frenchprep-fixes-baseline\tests\browser\daily-french-studio.spec.ts:621:41 618   .click(); 619 expect( 620   ( → 621     await db.dailyConversationAttempt.findUniqueOrThrow({ No fix claimed; this case passed in the fixes run.
- **grammar-entry.spec.ts:125 — saved lesson actions regenerate through the new pipeline and require confirmation before deleting**. Error: expect(received).toMatchObject(expected) - Expected  - 1 + Received  + 1 Object { "level": "A2", -   "provider": "codex-cli", +   "provider": "gemini-cli", Explicit server-provider setup fixes this case.
- **grammar-studio.spec.ts:46 — worked examples keep their highlights, refresh atomically and preserve content on failure**. Error: expect(received).toBe(expected) // Object.is equality Expected: "codex-cli" Received: "gemini-cli" 57 /   ); 58 /   await page.route("**/api/grammar-lab/studio/examples", (r) => { > 59 /     expect(r.request().postDataJSON().provider).toBe("codex-cli"); /                                                 ^ Explicit server-provider setup fixes this case.
- **grammar-studio.spec.ts:150 — catalogue/custom lessons open in the Studio and refresh without regeneration**. Error: expect(received).toBe(expected) // Object.is equality Expected: "codex-cli" Received: "gemini-cli" 164 /       const body = route.request().postDataJSON(); 165 /       expect(body.topic).toBe("Les mots utiles pour mon projet"); > 166 /       expect(body.provider).toBe("codex-cli"); /                             ^ Explicit server-provider setup fixes this case.
- **grammar-studio.spec.ts:219 — personal writing review is explicit and invalidates when the submitted text changes**. Error: expect(received).toBe(expected) // Object.is equality Expected: "codex-cli" Received: "gemini-cli" 223 /   await page.route("**/api/grammar-lab/studio/writing", async (route) => { 224 /     const body = route.request().postDataJSON(); > 225 /     expect(body.provider).toBe("codex-cli"); /                           ^ Explicit server-provider setup fixes this case.
- **grammar-studio.spec.ts:273 — AI diagnosis binds the submitted answer, recovers from failure and resets on retry**. Error: expect(received).toBe(expected) // Object.is equality Expected: "codex-cli" Received: "gemini-cli" 279 /     const body = route.request().postDataJSON(); 280 /     expect(body.answer).toBe(0); > 281 /     expect(body.provider).toBe("codex-cli"); /                           ^ Explicit server-provider setup fixes this case.
- **grammar-studio.spec.ts:330 — new-series failure preserves the quiz; saved series support replay, history and scoped deletion**. Error: expect(received).toBe(expected) // Object.is equality Expected: "codex-cli" Received: "gemini-cli" 339 /       const request = route.request().postDataJSON(); 340 /       expect(request.format).toBe("choice,typed_gap"); > 341 /       expect(request.provider).toBe("codex-cli"); /                                ^ Explicit server-provider setup fixes this case.

### Skipped in both runs

- **planner-resume.spec.ts:4 — planner replaces Play with Resume and reopens a saved lesson after refresh**. A displayed planner is needed for this read-only check.
- **vocabulary-series-library.spec.ts:4 — series names and contained words are searchable, and names can be edited**. An existing series is needed for this read-only check.
