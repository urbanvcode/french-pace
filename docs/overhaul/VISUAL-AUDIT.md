# Visual audit for chunk 9.1

Read-only audit of `src/` on `claude/competences-overhaul` at `2982cfec`, 5 Nov 2026. Nothing was rendered, built or run in a browser; every number comes from scanning source and git history.

Labels on claims: **[C]** counted by script or grep, **[R]** read from code, **[J]** my judgement. The scan scripts are in my scratchpad, not the repo. They are plain Node regex scans over `src/**/*.{ts,tsx,css}` (847 files). `public/` is not scanned.

---

## 0. In plain words

1. **The app has no real colour system.** About 4,960 hard-coded colours (4,643 hex + 312 `rgb/hsl`) sit in 112 of 847 files **[C]**. 1,909 distinct hex values exist, and 1,325 are used exactly once **[C]**. Most are shades of grey, charcoal and pale blue-grey that are nearly the same colour. `globals.css` alone holds 2,849 of them (57%) **[C]**. The good news is that 12,486 `var(--…)` uses exist, and 7,781 are the five basic tokens (`--paper/--ink/--line/--muted/--soft`) **[C]**. A token vocabulary exists; it is just not enforced.
2. **Buttons: roughly 70% are not the shared component.** There are 964 raw `<button>` tags in 152 files, against 196 `ControlButton` and 214 `TooltipButton` uses **[C]**. Another 250 tags use the old global `.button` class **[C]**. 116 differently named button, chip, pill and toggle classes exist in CSS **[C]**.
3. **Icons: one concept, many icons.** 320 distinct Lucide icons are imported across 203 files **[C]**. For AI alone there are **10 different Lucide icons, 3 Lottie animations and a text badge "IA"** (section 3). `Sparkles` is used 153 times and is also used for non-AI things.
4. **Competences: 18 inconsistencies** (8 colour, 6 icon, 4 label) **[J]**, listed in section 4. Colours mostly do flow from `skill-appearance.ts`, but the same six hex values are copied by hand in at least 14 other places **[C]**.
5. **Glass: 68 `backdrop-filter` declarations with 35 different recipes in 28 files, and only 16 uses of the shared `--glass-*` tokens** **[C]**. No frost slider exists today. The word "frost" appears in `src/` only in a comment and one settings label **[C]**.
6. **Screens: 14 keep, 6 uncertain, 15 rebuild** (35 groups, plus the dev-only `/design` previews, which I would delete) **[J]**. Three of the "keep" screens conflict with rebuilds already written into Stage 12, which needs your decision.
7. **9.1 should be a ratchet, not a big bang.** Define tokens and shared components first. Then add a check that freezes today's counts and fails when any file adds a hard-coded colour, a raw button or a loose icon. Convert screens as their stages come up (section 8).

**What I could not see:** anything about how screens actually look. See section 9.

---

## 1. Colours

### 1.1 Totals **[C]**

| Measure | Count |
|---|---|
| Hex colours (3/4/6/8 digit) | 4,643 (CSS 4,223, TS/TSX 420) |
| `rgb()/rgba()/hsl()` | 312 |
| Distinct hex values | 1,909 (used once: 1,325; used ≤2×: 1,618) |
| Distinct `rgb/hsl` strings | 247 |
| Files with any literal colour | 112 of 847 |
| Tailwind palette classes (`bg-emerald-*` etc.) | **0**. Tailwind is imported (`@import "tailwindcss"`) but not used for colour |
| Named colours (`white` etc.) | 210 `white`; 0 `black`; no others in CSS values |
| Gradients | 132 in 47 files |
| `color-mix()` | 877 (these mostly build on tokens, which is good) |
| `var(--…)` uses | 12,486; 5 basic tokens = 7,781; `var(--green)` = 2,701 |
| Custom properties defined | 127 distinct names, 699 definitions, in 42 CSS files |
| `!important` | 2,735 (1,330 in `globals.css`) |

`--green` is the old accent name and is now a charcoal alias; 2,701 uses depend on it **[R]** (`globals.css:19`). Renaming it is a mechanical job for 9.1.

### 1.2 By file (top, literals = hex + rgb/hsl) **[C]**

| File | Literals | Note |
|---|---|---|
| `src/app/globals.css` | 2,849 | 57% of all; 1,364 dark-mode selector lines |
| `settings/AudioSettingsPanel.tsx` | 92 | 153 inline `style={{` too; e.g. `:553` `#d97706` |
| `easy-news/NewsBroadcast.module.css` | 76 | |
| `app/flashcards/revision.css` | 75 | `:5` `#fcfcfc`, `:4` `#fdfdfd`, `:32` `#ffffff` |
| `app/design/word-card/v2/preview.module.css` | 66 | dev preview |
| `daily-french/DailyFrench.module.css` | 65 | |
| `components/Navbar.css` | 64 | |
| `vocabulary/WordCardRefresh.css` | 60 | |
| `app/vocabulary/workspace.css` | 52 | |
| `grammar-lab/StudioViewer.module.css` | 52 | |
| `speaking/VoiceRecorder.tsx` | 52 | inline styles |
| `ui/ConfirmDialog.module.css` | 52 | the "new" shared dialog, still all literals |
| `writing/WritingSuggestionOptions.module.css` | 52 | |
| `vocabulary/EssentialsHub.tsx` | 47 | the colour-teaching map; allowed, see 1.5 |
| `speaking/PronunciationLab.tsx` | 45 | |
| `ui/ControlButton.module.css` | 32 | the shared button itself uses literals plus fallbacks |

In `globals.css`, by the class family that owns the rule (a prefix heuristic) **[J]**: `grammar-*` 613, `lexical-*` (word card) 190, `tutor-*` 155, `writing-*` 124, `series-*` 123, `lesson-*` 94, `speaking-*` 94, `dictionary-*` 88, `connector-*` 84, `essentials-*` 69. PLAN §11 puts a full `globals.css` cleanup out of scope. In practice, the colours go away only when each owning screen is rebuilt or moved onto module CSS (section 6).

Literals in TS/TSX (inline styles, JS maps) are 433 in 31 files **[C]**. The top ones are `AudioSettingsPanel` 92, `VoiceRecorder` 52, `EssentialsHub` 47, `PronunciationLab` 45, `FreeFlowConversation` 38, `ListeningAvatar` 30, `GuidedSpeakingLesson` 27.

### 1.3 Real duplicates: a few shades hide behind thousands of values **[C + J]**

Grouping the 1,909 hex values by hue and lightness **[J]**:

| Family | Distinct values | Uses | Reading |
|---|---|---|---|
| Near-white neutrals (lightness >92%, low saturation) | 83 | 1,083 | e.g. `#fff` ×515 (46 files), `#f9f9f9` ×60, `#fcfcfc` ×44, `#fafafa` ×35, `#fdfdfd` ×27, `#f7f7f7` ×27. These are one "paper" shade in about 80 spellings |
| Mid greys | 202 | 575 | `#e6e6e6` ×39, `#e7e7e7` ×34, `#eaeaea` ×29, `#ececec` ×26, `#e3e3e3` ×24 and similar. One "line" shade in about 20 spellings |
| Near-black / charcoal | 124 | 283 | `#303035` ×17, `#29292e` ×14 (that is `--ink`) |
| Blue and slate-blue-tinted | 794 | 1,551 | the heuristic counts tinted greys here, so it overstates. Real blues: `#6366f1` ×56 (Tailwind indigo-500 default) `globals.css:5931`; `#2563eb` ×55 (Tailwind blue-600) `:10710`; `#1d4ed8` ×29 `:5993`; `#e2e8f0` ×46 and `#f8fafc` ×26 (Tailwind slate-200/50) `:2525,:2406` |
| Orange / amber / yellow | 285 | 440 | `#d97706` ×8, `#92400e` ×8, `#fef3c7` ×7, `#fde68a` ×7: Tailwind amber palette pasted in |
| Red / rose | 214 | 367 | `#b64d45` ×17, `#ef4444` ×15, `#fee2e2` ×9, `#dc2626` ×8 (Tailwind red) |
| Violet / purple / pink | 116 | 205 | grammar purples are spread over `#8273cf` ×38, `#8560bb`, `#9280d2`, `#a18bc6`; see section 4 |
| Teal / cyan | 56 | 88 | reading teal `#398676` ×3; `#257894` ×7 in exam results |
| Green | 35 | 51 | the approved answer-feedback and teaching colours (1.5) |

**Tailwind default colours are in the code even though Tailwind palette classes are not used** (`#6366f1`, `#2563eb`, `#e2e8f0`, `#ef4444`, `#dc2626`, `#d97706`, `#fee2e2`, `#fef3c7`). They are pasted hex from an earlier generation of screens. They are the first things to retire **[J]**.

My judgement is that the app visually needs about **six neutrals (page, surface, sunken surface, line, strong line, text levels), one charcoal action colour, six competence colours, four state colours (correct, incorrect, partial, warning), and two or three tints** — roughly 30 tokens in all **[J]**.

### 1.4 What already goes through tokens **[R/C]**

- Light and dark base tokens live in `globals.css:3-36` and `:4996-5022` (`--bg --paper --ink --muted --line --green --soft --soft-strong --orange --violet --blue --danger --shadow-* --glass-*`). Dark mode is one `html[data-theme="dark"]` block, with no `prefers-color-scheme` use in CSS (0 matches) **[C]**.
- 62 CSS files honour `prefers-reduced-motion` **[C]**.
- Skill colours: `skillColors` in `src/lib/skill-appearance.ts` is imported by 17 files **[C]**, and 43 `var(--skill-color…)` uses exist **[C]**.
- The newer screens mostly use `color-mix(in srgb, var(--x) N%, var(--paper))`, which works in both themes. Examples are Activities, Planner, Daily French, speaking workshop.
- Quiz correct/incorrect/partial tokens do not exist yet (PLAN 9.1 adds them). Today correctness is coloured through ~65 allowlisted green literals in `scripts/check-green.mjs` plus `#16a34a` etc. in `QuizPlayer.tsx:590`.

### 1.5 Dark-mode gaps caused by hard-coding **[C + R]**

- Dark mode works by overrides: `globals.css` contains 1,364 lines with a dark-theme selector. It also has blanket attribute selectors such as `html[data-theme="dark"] [class*="-card"] small` (`:5115-5117`) that reach into components. The 1.7.10+13/+14 changelog entries describe repeated "boxes behind titles in dark mode" fixes caused by these blanket rules.
- 19 files with 8 or more literal colours have **no dark rule at all** **[C]**. The worst are `AudioSettingsPanel.tsx` (92), `VoiceRecorder.tsx` (52), `EssentialsHub.tsx` (47), `PronunciationLab.tsx` (45), `FreeFlowConversation.tsx` (38), `WritingAssistance.module.css` (33), `ListeningAvatar.tsx` (30), `GuidedSpeakingLesson.tsx` (27), `ActivityListeningPlayer.module.css` (19), `ActivitySeriesPreview.module.css` (19), `CorpusBrowser.tsx` (18). Some of those inherit dark colours through variables, so this is a candidate list, not proof of breakage **[J]**.
- 32 CSS files have literal colours and zero dark rules (183 literals) **[C]**.
- Known open dark problems, from `docs/overhaul/REVIEW/9.2-REPORT.md`, left unchanged by 9.2: pale text on a light flipped flashcard, and pale labels on the Essentials colour rows.
- Borders: 2,840 border declarations, of which 1,082 (38%) carry no `var()` colour **[C]**.

### 1.6 Allowed colours (these must survive any token change)

`scripts/check-green.mjs` already encodes them: reading teal `#398676`, the answer-feedback greens (~65 occurrences), and the Essentials teaching colours (`vert`, `noir`, `gris`, `turquoise`, `olive`, `jade`, `cyan`) **[R]**. Note that `check-green` is **not** in `package.json` scripts **[C]**; it runs by hand and from a browser spec.

---

## 2. Buttons and controls

### 2.1 What the shared set is **[R]**

`src/components/ui/`: `ControlButton` (variants `primary | secondary | quiet | icon`, optional tooltip), `ControlGroup` (the capsule), `TooltipButton`, `ConfirmDialog`, `ChoiceCards`, `VisualOptions`, `VisualSelect`, `QuotedText`. Each of those is a CSS module of its own. The shared button is dated 3 Nov (`6a8743c3`).

### 2.2 Usage **[C]**

| Item | Count |
|---|---|
| Raw `<button` tags | 964 in 152 files |
| `<ControlButton` | 196 (in 25 files) |
| `<TooltipButton` | 214 (in 58 files, 15 use `ControlGroup`) |
| `<ControlGroup` | 27 |
| Buttons with no `className` | 334 |
| Raw-button files with no shared control at all | 108 files, 809 buttons |
| Raw-button files that mix shared and raw | 44 files, 155 buttons |
| Shared share of all buttons | ≈ 30% (410 of 1,374) |
| Tags using the old global `.button` class | 250 (`className="button…"`); 334 including `button` as one of several classes |
| `.button` class used on `<button>` tags | 230 across 51 files; `.small` 95, `.primary` 72, `.ghost` 23, `.danger` 9 |
| Hand-made tooltip trigger class `app-tooltip-trigger` | 60 raw buttons in 12 files (not through `TooltipButton`) |

Raw button counts by area: `vocabulary` 220, `flashcards` 93, `grammar-lab` 84, `speaking` 78, `study` 60, `tutor` 47, `settings` 45. Largest single files: `WordCard.tsx` 56, `RevisionStudio.tsx` 44, `StudyDesk.tsx` 38, `FreeFlowConversation.tsx` 36, `EssentialsHub.tsx` 34, `TutorChatView.tsx` 30.

### 2.3 Look-alike groups **[C/J]**

CSS class names defined that look like a control: **116** button/btn, **58** pill, **56** chip, **59** toggle/switch, **47** tab, **59** filter, **4** segment **[C]**. Main look-alike families **[J]**:

1. **Legacy `.button` family** (`globals.css:323…`: `.button`, `.primary`, `.small`, `.ghost`, `.danger`, `.icon-button`): the oldest look, about 250 tags.
2. **`ControlButton` pill family**: the intended standard.
3. **Per-screen text buttons**: `revision-text-button`, `pl-text-button`, `pl-primary`, `pl-secondary`, `s.textButton` (9), `s.secondary` (8), `s.primary` (11). Each screen redefines its own pill.
4. **Per-screen round icon buttons**: `study-icon-button`, `word-popover-close`, `analysis-detail-icon-button`, `global-audio-action-btn`, `s.iconButton`, `word-audio-btn` (8), `series-delete-button`.
5. **Filter and category chips**: `filter-chip-btn`, `relation-chip-btn`, `styles.filterChip`, `--category-filter-*` (defined 14×).
6. **Toggles**: `PreferenceToggle` (6 uses in 4 files); `role="switch"` ×3; checkbox inputs 26; plus many class-based toggles (`generation-toggle` ×5, `speaking-timer-toggle`, `series-view-toggle`, `grammar-context-toggle`, `s.switch` ×3, `study-karaoke-toggle`, `revision-translation-toggle`).
7. **Tabs**: `role="tab"` ×15 in 12 files (each a separate implementation: `SettingsTabsView`, `DataControls`, `GrammarLessonNav`, `SideCard`, `WordCard`, `WritingAssistance`, `WritingEditor`, `WritingEvaluation`, `TextAnalysisWorkspace`, `ActivityListeningPlayer`), plus `practice-mode-tab`.

### 2.4 Other controls **[C]**

| Control | Count | Notes |
|---|---|---|
| Text inputs | 140 `<input>` | no shared input component |
| `<textarea>` | 33 | no shared component |
| `<select>` native | 12 in 5 files | `VisualSelect` is used 33× in 19 files, so most selects are already shared |
| Range sliders | 10 in 7 files | `NewsAudioStudio`, `NewsBroadcast` ×2, `ActivityListeningPlayer`, `AmbienceVolumeControl`, `AudioLab`, `AudioSettingsPanel` ×3, `StudyDesk`. No shared slider; the frost slider will be the first shared one |
| Dialogs | 10 `<dialog>` elements, 27 `role="dialog"`, 13 `aria-modal`, 14 files with their own backdrop, 46 `createPortal` | `ConfirmDialog` is used through a `confirm()` hook in ~32 places; there are 20+ other hand-made dialogs, each with its own `::backdrop` blur (3 to 12px) |
| Inline styles | 599 `style={{` in 74 files | `AudioSettingsPanel` 153, `FreeFlowConversation` 81, `VoiceRecorder` 53, `PronunciationLab` 51, `GuidedSpeakingLesson` 49 |

---

## 3. Icons

### 3.1 Sources **[C]**

- `lucide-react` is the only icon library, with **320 distinct icons** imported in **203 files**. It is installed as `"latest"`, which is unpinned **[C]**; icon names can change on an update (the code already imports both `CheckCircle2`/`CircleCheck`, `AlertTriangle`/`TriangleAlert`/`CircleAlert`, `HelpCircle`/`CircleHelp`, `Loader2`/`LoaderCircle`, `Home`/`House`, `Wand2`/`WandSparkles` — pairs that are renames of each other).
- `lottie-web`: 4 JSON files in `public/animations/` (`generation-gradient`, `generation-sparkles`, `queue-loading`, `voice-orb`). `GenerationSparkles.tsx` loads `generation-gradient` (task) or `queue-loading` (queue); `VoiceOrb.tsx` loads `voice-orb`. I found no reference to `generation-sparkles.json` in `src/` **[C]**.
- Inline `<svg>` in 9 files: `ListeningAvatar`, `QuizResults` (flashcards), `speaking/SceneStage`, `ReadingExamPlayer`, `ScheduleDayDetail`, `ScheduleView` (rings and charts), `GenerationSparkles`, `VoiceOrb`, `lib/server/exam-audio.ts`.
- Sizes are free-form: 16 (378), 15 (369), 14 (341), 17 (234), 18 (210), 13 (184)… with 14 different sizes and 8 `strokeWidth` values (1.2 to 1.7) **[C]**.

### 3.2 Icons per common action **[C]** (JSX use counts, with files)

| Action | Icons used (JSX uses / files) | Verdict **[J]** |
|---|---|---|
| Add | `Plus` 40/27, `BookPlus` 9/5, `FolderPlus` 2/3, `BookmarkPlus` 3/2, `CopyPlus` 2/1, `MessageSquarePlus` 1/1 | `Plus` plus one noun-specific icon (add-to-vocabulary) is fine |
| Delete | `Trash2` 45/33, `Eraser` 1/2, `Delete` 1/1, `FolderMinus` 1/1, `Minus` 3/4, `Archive` 3/3 | mostly consistent |
| Refresh / redo | `RotateCcw` 61/47, `RefreshCw` 35/27, `RotateCw` 3/3, `Repeat` 1, `Repeat2` 1, `ListRestart` 1, `Shuffle`, `Dices` 3, `Dice5` 1 | **clear split**: restart vs refresh is not applied consistently |
| Loading spinner | `LoaderCircle` 69/40, `Loader2` 34/13 (the same icon under two names) | one icon, two names |
| Settings | `SlidersHorizontal` 10/11, `Settings2` 7/7, `Sliders` 2/2, `Settings` 1/1 | 4 icons for options |
| History | `History` 24/17, `Clock3` 37/35, `Clock` 3/5, `Timer` 5/7, `ArchiveRestore` 2, `CalendarClock`, `Hourglass` | `Clock3` mixes history with duration |
| Copy | `Copy` 15/13, `ClipboardCopy` 1, `CopyPlus` 2 (means duplicate), `Files` | mostly consistent |
| Close | `X` 99/58, `XCircle` 20/9 (wrong-answer marker), `CircleX` 1, `PanelLeftClose`/`PanelRightClose`/`PanelBottomClose` | mostly consistent; `XCircle` is "wrong" |
| Check | `Check` 133/77, `CheckCircle2` 75/43, `CircleCheck` 2, `CheckCheck` 11, `CheckSquare` 2 | two styles for "correct" |
| Play / pause / stop | `Play` 40/30, `Pause` 23/17, `Square` 15/9, `PlayCircle` 2, `PauseCircle` 1, `StepForward` 1, `TvMinimalPlay` 1 | mostly consistent |
| Audio / listen | `Volume2` 66/40, `VolumeX` 13/7, `Volume1` 1, `AudioLines` 16/10, `Headphones` 26/29, `Radio` 6/7, `FileAudio` 2, `Music2`, `Mic` 25/24, `Mic2` | `Headphones` is both "listen" and the listening competence |
| Search | `Search` 51/32, `ScanSearch`, `ScanText` | consistent |
| Info / hint | `Lightbulb` 45/31, `Info` 10/9, `CircleHelp`/`HelpCircle`/`CircleQuestion`-style, `ShieldQuestion` | 4 for "help" |
| Warning | `AlertTriangle` 7/9, `TriangleAlert`, `AlertCircle`, `CircleAlert` | 4 names |

### 3.3 Every icon used for AI **[C + R]**, with where

Counts are JSX uses. "Sparkles" has 153 uses in 79 files; I judge about 120 of them to be AI actions or indicators and about 30 to be decorative or non-AI **[J]** (examples in the last row).

| # | Icon | Count | Where (examples) |
|---|---|---|---|
| 1 | `Sparkles` | 153 / 79 files | Generate and analyse buttons: `LessonCreator.tsx:210` "Créer une leçon", `SkillLibrary.tsx:503`, `speaking/page.tsx:294`; `GrammarGenerator.tsx:317,353` "Cadrer avec l'IA"; `QuizPlayer.tsx:726,740` "IA Automatique", "Analyse IA approfondie", `:1087`; `RevisionStudio.tsx:1530` "Générer…"; `WritingEvaluation.tsx:449` "Évaluer"; `StudyDesk.tsx:1057` "Analyse"; `FullAnalysisView.tsx:95` badge "IA", `:171` "Approfondir avec le Tuteur IA"; `FreeFlowConversation.tsx:1401,2055,2466…` ×9; `SmartTutor.tsx:312` badge "IA", `:386`; `TutorChatView.tsx:899,979`; `EasyNewsStudy.tsx:870,948,1017`; `ActivityListeningPlayer.tsx:999,1015`; `DailyWords.tsx:1336,1597,1657`; `WordCard.tsx:1787,2694,2735,2754,3261`; `ConfirmDialog` uses a separate `Sparkle`. Colour overrides include `#2563eb` (`SmartTutor.tsx:386`), `#a5b4fc` (`GlobalAudioControl.tsx:155`), `#bfdbfe` (`FullAnalysisView.tsx:74`) |
| 2 | `WandSparkles` | 14 / 10 | `vocabulary/page.tsx:959`; `DailyFrenchConversation.tsx:489`; `DailyFrenchHome.tsx:368,637,920`; `GrammarGenerator.tsx:485`; `GrammarPracticeStudio.tsx:347,835`; `StudioPractice.tsx:623`; `LessonCreator.tsx:1972`; `FreeFlowConversation.tsx:1401,1430`; `PronunciationLab.tsx:365`; `DailyWords.tsx:1322` |
| 3 | `Wand2` | 1 | `WordCard.tsx:3402` (the old name of `WandSparkles`) |
| 4 | `Sparkle` (single star) | 1 | `ui/ConfirmDialog.tsx:107` |
| 5 | `Bot` | 1 (+2 refs) | `SmartTutor.tsx:162` tutor window; `AIProviderSettings.tsx:28,51` provider cards |
| 6 | `BotMessageSquare` | 5 / 6 files | `Navbar.tsx:261` "Tuteur IA" nav item; `QuizPlayer.tsx:753`; `SelectionTutorActions.tsx:281`; `TutorChatView.tsx:497,690,868`; `DataControls.tsx:63` |
| 7 | `BrainCircuit` | 4 / 5 files | `grammar/[id]/page.tsx:312,634` ("AI" sections); feature cards on `listening/page.tsx:104` "Correction expliquée" and `reading/page.tsx:98` "Quiz fiable" |
| 8 | `Brain` | 1 (+4 refs) | `SettingsTabsView.tsx:61` (Apprentissage, not AI); `OnDemandActivity.tsx:25`; `WritingFormulas.tsx:234` |
| 9 | `Cpu` | 6 / 7 files | "AI is working / engine": `ActivityListeningPlayer.tsx:794,1007`; `ListeningPreparationProgress.tsx:31`; `ActivityAudioStudio.tsx:58,65`; `AudioLab.tsx:631`; `SpeakingAudioMenu.tsx:302`; `SpeechHardwareStatus.tsx:13`; and **the settings tab "IA et connexions"** (`SettingsTabsView.tsx:68`) |
| 10 | `Zap` | 2 | `NewLessonStudio.tsx:14`; `AudioSettingsPanel.tsx:553` |
| 11 | Lottie `generation-gradient.json` | 9 call sites | `GenerationSparkles variant="task"`: `ActivityPreparationProgress`, `ActivityProcessingProgress`, `schedule/GenerationProgress`, `ActivitySeriesPreview` ×2, `DailyWords` ×2, `VocabularyProgress`, `VocabularyProgressDialog`. Falls back to `Sparkles` size 22 while loading (`GenerationSparkles.tsx:71`) |
| 12 | Lottie `queue-loading.json` | 2 | `WordQueuePanel.tsx:248,369` |
| 13 | Lottie `voice-orb.json` | 3 | `GlobalAudioControl.tsx:117,152,192` ("Analyse vocale en cours") |
| 14 | Text badge "IA" / "IA Automatique" | 19 text matches | beside `Sparkles` size 8-11 in `SmartTutor`, `TutorChatView`, `QuizPlayer`, `FullAnalysisView` |

**Counts:** 10 Lucide icons + 3 Lottie animations (+ 1 unreferenced Lottie file) = **13 distinct AI marks, plus the "IA" text badge**. Borderline icons I did not count: `Lightbulb` (45 uses, hints), `FlaskConical` (labels "Expérimental"), `Network` and `Workflow` (7 and 6 uses).

**Non-AI uses of `Sparkles`** (these have to get another icon when the AI icon is fixed) **[R]**: `DailyWordSpotlight.tsx:46` "LE MOT DU JOUR"; `RevisionStudio.tsx:910,1288` "Révision", "Aléatoire"; `StageLabel.tsx:15` (learning stage "discovery"); `GrammarLessonNav.tsx:27` "S'entraîner"; `TutorChatView.tsx:104` filter "Toutes"; `StudioViewer.tsx:1386` "Comprendre · Pratiquer · Progresser"; `StudyDesk.tsx:1572` "Dans ce document"; `LearningShortcuts.tsx:10`; `WordCard.tsx:2843` "subjonctif"; `daily-french/scenes.ts:142`; `design/word-card` previews.

---

## 4. Competences: colour, icon, label per screen

Source of colour today: `src/lib/skill-appearance.ts` **[R]**: listening `#497bd0`, speaking `#ab64bb`, reading `#398676`, writing `#bc793c`, grammar `#7973ca`, vocabulary `#bd607f`, daily-french `#484850`. There is no icon or label in that file; each screen carries its own.

### 4.1 Per-screen table **[R]** (Colour = what the screen uses; Icon = Lucide name)

| Screen / file | Listening | Reading | Writing | Speaking | Grammar | Vocabulary |
|---|---|---|---|---|---|---|
| Navbar `Navbar.tsx:104-107,267` | `#497bd0` (via skillColors) · Headphones · "Compréhension orale" | `#398676` · BookOpen · "Compréhension écrite" | `#bc793c` · PenLine · "Expression écrite" | `#ab64bb` · Mic · "Expression orale" | `#7973ca` · SpellCheck · "Grammaire" | `#bd607f` · Languages · "Vocabulaire" |
| Planifier `PlannerPrimitives.tsx:24-37` | same colours · Headphones · **"Écoute"** | BookOpen · **"Lecture"** | PenLine · **"Écrit"** | Mic · **"Oral"** | SpellCheck | Languages |
| Planifier skill bars `globals.css:42974-42995` | `#497bd0` literal | `#398676` literal | `#bc793c` literal | `#ab64bb` literal | `#7973ca` literal | `#bd607f` literal. **Colour chosen by matching the text of the progress bar's `aria-label`** ("Oral", "Lecture"…) |
| `.skill-*` classes `globals.css:36159-36177` | duplicate | duplicate | duplicate | duplicate | duplicate | duplicate |
| Activity collection `ActivityCollection.tsx:94-99,644-653` | Headphones · **"Écoute"** | **BookOpenText** · "Lecture" | PenLine · **"Écriture"** | Mic · "Expression orale" | SpellCheck; also **GraduationCap** at `:556,567` | Languages |
| On-demand activity `OnDemandActivity.tsx:111-116` | Headphones | BookOpenText | PenLine | Mic | SpellCheck | Languages |
| Scheduled activities `ScheduledActivities.tsx:823` | via `skillColorFor` but it **overwrites `--green`, `--green-strong`, `--soft`, `--soft-strong`** of the subtree with the skill colour | | | | | |
| Lesson library `LessonLibrary.tsx:64-71` | Headphones · "Compréhension orale" | BookOpen | **FilePenLine** · "Expression écrite" | **Mic2** · "Expression orale" | SpellCheck | |
| Skill library `SkillLibrary.tsx:67-73` | Headphones | BookOpen | **FilePenLine** | Mic | | |
| Writing landing `app/writing/page.tsx:59,63` | | | **FilePenLine** + PenLine on one page | | | |
| Dashboard `Dashboard.tsx:20-34` | | BookOpen for "quiz" | **FilePenLine** | Mic | | |
| New activity `NewLessonStudio.tsx:8` | Headphones | BookOpen | PenLine | Mic | SpellCheck | Languages |
| Lesson creator `LessonCreator.tsx:170-190,1738` | Headphones | BookOpen | PenLine | Mic | **GraduationCap** at `:1738` | |
| Search `search/appearance.ts:20-36` | Headphones | BookOpen | PenLine | Mic | **two maps: SpellCheck (kind) and GraduationCap (skill)** | Languages (both) |
| Settings data `DataControls.tsx:52-58` | Headphones | BookOpen | PenLine | Mic | SpellCheck | Languages |
| Smart tutor `SmartTutor.tsx:213-241` | Headphones labelled **"Oral"** | BookOpen "Lecture" | PenLine "Écrit" | none | | |
| Exam player `CompetencyExamPlayer.tsx:83,968,996,1120` | Headphones | | | Mic (also "record") | | |
| Quiz header `QuizPlayer.tsx:437`; `ReadingExamPlayer.tsx:836` | | BookOpen "Compréhension écrite" | | | | |
| Grammar headings `FullAnalysisView.tsx:137`; `StudioViewer.tsx:1390` | | | | | **BookOpen "Grammaire"** | |
| Speaking home `speaking/page.tsx:363,372,381` | | | | **`#9c6caa`** Mic; **`#5b63c9`** MessageSquare; **`#bc793c`** Award (writing's colour) | | |
| Grammar Lab `GrammarLab.module.css:3`; `StudioExercises.module.css:22` | | | | | `--lab-violet #8560bb`; `#8273cf` ×38; `#9280d2`; `#a18bc6` (writing assistance) vs canonical `#7973ca` | |
| Vocabulary page `vocabulary/page.tsx:647-652` | sets `--skill-reading` to **`#484850`** | | | | | uses `skillColors.vocabulary` |
| Listening player `ActivityListeningPlayer.module.css:2,338,602-619` | `--listen: #497bd0` and 14 more literal copies | | | | | |
| Series creator/preview `ActivitySeriesCreator/Preview.module.css` | | | | | | `#bd607f` literal ×37 |
| Practice formats `PracticeFormatIcon.tsx:40-52` | Headphones ×6 formats | BookOpen | PenLine | | | Languages |

### 4.2 The inconsistency list **[J]** (18)

Colour (8): (1) `speaking/page.tsx:363` `#9c6caa` is not the speaking colour; (2) `:372` a new indigo `#5b63c9`; (3) `:381` writing's `#bc793c` on a speaking card; (4) grammar purple has at least four other values in Grammar Lab and writing assistance; (5) `vocabulary/page.tsx:649` turns reading charcoal locally; (6) the six canonical hex values are hand-copied in `globals.css` (2 blocks), `ActivityListeningPlayer.module.css`, `ListeningTaskAnswer.module.css`, `AudioLab.module.css`, `ConversationPracticeAnswer.module.css`, `Speaking.module.css`, `LabWorkspace.module.css`, `ActivitySeriesCreator/Preview.module.css` (the plan names three of these); (7) the planner skill bars pick the colour from aria-label text; (8) `ScheduledActivities.tsx:823` re-skins `--green` instead of using a skill variable.

Icon (6): (9) listening is only consistent in Headphones, but it is also the "listen to this" icon; (10) reading BookOpen vs BookOpenText; (11) writing PenLine vs FilePenLine vs PencilLine/Pencil; (12) speaking Mic vs Mic2 vs MessageSquare/Award, and Mic doubles as "record"; (13) grammar SpellCheck vs GraduationCap vs BookOpen vs BrainCircuit; (14) BookOpen is also used for grammar and generic "lesson" in 70 files.

Label (4): (15) listening is "Compréhension orale" / "Écoute" / "Oral" (SmartTutor, with a Headphones icon); (16) reading is "Compréhension écrite" / "Lecture"; (17) writing is "Expression écrite" / "Écrit" / "Écriture"; (18) speaking is "Expression orale" / "Oral". The Planner's "Oral" means speaking while SmartTutor's "Oral" means listening.

### 4.3 Where the single source should live **[J]**

One module, e.g. `src/lib/skill-appearance.ts` extended with `{ id, label, shortLabel, colour, softColour }` for each of the six skills (data only, so server code can import it). A sibling client file maps id → icon. A generated or hand-synced block in `tokens.css` defines `--skill-listening … --skill-vocabulary` once, and a unit test asserts the CSS values equal the TS values. Everything else reads the variable or the helper. I do not propose new colours or icons here.

---

## 5. Glass and surfaces

### 5.1 Blur and frosted styles **[C]**

- 68 `backdrop-filter` declarations (17 more `-webkit-` duplicates on top), in 28 files; 7 `filter: blur(...)`.
- **35 distinct recipes**: `blur(4px)` ×7 (scrims), `blur(12px)` ×4, `blur(20px)` ×4, `blur(3px)` ×4, `var(--glass-blur)` ×4, and one-offs `blur(8px) saturate(0.7)`, `blur(28px) saturate(1.6)`, `blur(48px) saturate(1.3)`, `blur(12px) saturate(0.65)`, `blur(44px) saturate(1.35)`, `blur(34px) saturate(170%)`, etc.
- Of the 68, about 24 are page scrims (`::backdrop` and `*-backdrop`) with blur 3-12px, and about 40 are glass panels with blur 12-48px. `globals.css` has 20 and `Navbar.css` 5.
- Shared tokens `--glass-fill/-blur/-border/-shadow` exist at `globals.css:4-9` and `:4997-4998`, with an override at `:48571-48572`. They are used by only 4 files (16 uses): `globals.css`, `LearningHelp.module.css:267`, `SelectionTutorActions.module.css:168`, `WordOptionsMenu.module.css:398` **[C]**. The "Épuré" word card, hover and selection toolbar are the only parts on the shared tokens.
- A user choice "Épuré" vs classic word help exists in Réglages (`AppearanceSettings.tsx:44`). There is **no frost slider**.

All glass panels (file:line of the `backdrop-filter`) **[R]**:

| Piece | Where | Blur |
|---|---|---|
| Sidebar (two variants) | `Navbar.css:25, :603`; scrim `:398`; edge grip `:907` | 36px+sat1.5; 44px+sat1.35; 4px; 20px |
| Word card | `WordCardRefresh.css:1491, :1536` | 34px+sat170%; 22px |
| Confirm dialog | `ui/ConfirmDialog.module.css:31, :40` | 32px+sat1.35; backdrop 6px |
| Global audio pill | `GlobalAudioControl.module.css:19` | 28px+sat1.5 |
| AI job bar | `globals.css:91` | 12px |
| Word queue dock | `WordQueuePanel.module.css:15` | 28px |
| Audio studio panels | `ActivityAudioStudio.module.css:79, :946` | 28px+sat1.6; 20px |
| On-demand dialog, launch bar | `OnDemandActivity.module.css:24, :28, :357` | 48px+sat1.3; 12px; 24px |
| Lesson studio | `LessonStudio.module.css:4, :26` | 12px; 40px |
| Dashboard home panel, creation menu | `Dashboard.module.css:45`; `CreationMenu.module.css:38` | 24px; 30px |
| Easy news dialog, panels, presenter, badges | `EasyNews.module.css:313, :622, :630, :1707`; `NewsAudioStudio.module.css:50`; `NewsBroadcast.module.css:44, :464, :937` | 14-28px |
| Daily French | `DailyFrench.module.css:125, :191` | 12px; 20px |
| Spotlight | `Spotlight.module.css:55, :62` | 32px; 7px |
| Writing suggestion options | `WritingSuggestionOptions.module.css:24` | 28px |
| Word hover / selection / help panel / menu | `globals.css:15511`; `SelectionTutorActions.module.css:168`; `LearningHelp.module.css:267`; `WordOptionsMenu.module.css:398` | shared token |
| Grammar TOC, quiz footer, karaoke buttons | `globals.css:20480, :2724, :15914, :15958` | 8-12px |
| ~20 dialog scrims | `globals.css` ×12, `schedule/workspace.css:730`, `EasyNews`, `ConversationWorkspace.module.css:356`, `TextAnalysisWorkspace.module.css:1336`, `DictionaryLookup.module.css:19`, `ActivityResourcePreview.module.css:9` | 3-8px |

### 5.2 Shadows, radii, borders **[C]**

| Measure | Count |
|---|---|
| `box-shadow` declarations | 762 (448 distinct values); `var(--shadow-sm/-md/-glass)` is used in only 44 of them (6%); `none`/empty ≈ 196 |
| `border-radius` declarations | 2,920 with **197 distinct values**. Top: 12px ×288, 10px ×267, 8px ×248, 9px ×242, 50% ×158, 14px ×156, 11px ×155, 999px ×130, 6px ×124, 7px ×121, 13px ×99, 16px ×95, 18px ×69, 20px ×46, 99px ×51 |
| Border declarations | 2,840; 1,082 (38%) use a literal colour rather than a token |

Nine of the top radii (6, 7, 8, 9, 10, 11, 12, 13, 14) are one-pixel apart: the same intent written nine ways **[J]**. A radius scale of about five steps plus pill and circle would cover the app.

### 5.3 Text on glass **[R/J]**

Text sits directly on blurred backgrounds in: the sidebar (labels), word card (the whole entry), `LessonStudio` (a whole glass studio, 40px), `Dashboard` home panel, `DailyFrench .creator`, `EasyNews .dialog`, `NewsAudioStudio`/`ActivityAudioStudio` panels (lists, settings text), `OnDemandActivity` dialog, `Spotlight`, `ConfirmDialog` (centred text), `ai-job-bar`, `SelectionTutorActions`/`LearningHelp` panels, `WritingSuggestionOptions`, `NewsBroadcast soundSettings`. These need a minimum fill (my suggestion: ≥ 70% paper) because a transparent setting will reduce contrast. Rendering is needed to check contrast; I did not.

### 5.4 Best liquid-glass candidates **[J]**

Criteria: floating, small, mostly icons or very short text, over varying content, already blurred.

1. **Global audio pill** (`GlobalAudioControl`): floats over everything, short text, an orb. Best single candidate.
2. **Selection toolbar capsule** (`SelectionTutorActions`): icons above labels, floats over reading text, already on `--glass-*`.
3. **`ControlGroup` utility capsule** (`ui/ControlButton.module.css:78`): currently an opaque `--paper` capsule. It is on most refreshed screens, so one change makes the effect visible everywhere. Also covers the audio studio trigger capsule.
4. **Sidebar hide/show grip** (`Navbar.css:907`) and, if you want it larger, the sidebar itself.
5. **Word queue dock** / **launch bar** (`OnDemandActivity .launchBar`) as floating bars with short content.

Not recommended: word card, dialogs and panels with long text, because text on a bending background hurts legibility.

---

## 6. Keep list and rebuild list

### 6.1 How I judged **[J]**

- **Git:** for each screen group I summed lines changed (additions + deletions) in commits since 29 Oct on `main`, excluding the overhaul-only commits (`main..HEAD`, 43 commits, none of them visual redesigns except the 9.2 colour sweep `36285fa8`). I compared that churn with the group's current line count. All visual work landed in a few big squashed commits: `f5c1951a` (1 Nov, 1.7.8 WIP refresh), `6a8743c3` (3 Nov, speaking workshop, audio studio, shared UI, news, Daily French, text analysis), `98e354d5` (3 Nov), `8366a460` (29 Oct, Épuré word help). So **dates are coarse; the commit message and CHANGELOG are the real evidence**.
- **A real redesign** means: the CHANGELOG says "Rebuilt/Redesigned/Replaced <screen>" **and** the churn is at least about 50% of the group's lines. **A small fix** means churn under ~25% and fix-style wording.
- Planifier and the grammar lesson pages were redesigned on 28 Oct and have little churn since. I treat them as keep because PLAN calls them approved, not because of git.
- Not individually assessed (small or shared): `AnalysisPanel` (PLAN removes it), `Resources`, `TopicPicker`, `ModeSelector`, `AccountConnections`, `AccentKeyboard`, `ExplainableText`, `app/import`, `app/progress`, `app/lessons` (a 438-line page, in the library group), `not-found`, `error`.

### 6.2 What PLAN approves today **[R]**

PLAN §2 says "Deliberately not rebuilt: approved grammar lesson pages, word card and Planifier" (green sweep only; the grammar quiz dialog moves to the shared quiz), and "Dashboard, vocabulary, Réglages and other pages outside Compétences" (green sweep only, apart from the new connection and diagnostic sections). §11 lists Grammar Studio as out of scope except for the gateway.

**Your new direction (rebuild old UI, keep refreshed UI) conflicts with PLAN in these places:** vocabulary and Réglages (PLAN: sweep only; direction: rebuild if old), and Grammar Studio (PLAN: out of scope). Section 6.5 asks you to decide.

### 6.3 Proposed KEEP: refreshed since 29 Oct, move onto the new system only (14)

| # | Screen / group | Evidence | Churn / lines (since 29 Oct) |
|---|---|---|---|
| K1 | Dashboard (`/`, `components/dashboard`) | 1.7.8 "Rebuilt the dashboard…" `f5c1951a` 1 Nov | 1,508 / 1,920 |
| K2 | Shell: sidebar, header, footer (`Navbar`, `layout`) | 1.7.8 glass sidebar rebuilt, 1 Nov | 994 / 1,584 |
| K3 | Activités: collection, on-demand, scheduled | 1.7.8 "Rebuilt Activities", glass studio | 3,524 / 6,676 |
| K4 | Audio studio (`ActivityAudioStudio`) | 1.7.10+5 redesigned, 3 Nov | 2,616 / 2,634 |
| K5 | Speaking activity workshop (`flashcards/speaking/*`, `SpeakingActivityPlayer`) | 1.7.10+1 "Rebuilt … from scratch" | 4,655 / 4,543 |
| K6 | Expression orale home (`app/speaking/page.tsx`) | 1.7.10+18 redesigned | 710 / 679 |
| K7 | Daily French | 1.7.8+9 rebuilt, 3 Nov | 5,604 / 5,559 |
| K8 | Actualités faciles (Easy news) | 1.7.8+9 rebuilt as editorial space | 8,282 / 9,320 |
| K9 | Analyse de texte | 1.7.8+9 rebuilt, 3 Nov | 3,003 / 4,725 |
| K10 | Shared dialog and UI (`ConfirmDialog`, `ControlButton`, `Tooltip`) | rebuilt 3 Nov | 628 / 1,395 |
| K11 | Word card + Épuré hover / panels | approved; 28-29 Oct glass work | 579 / 6,657 (card), 372 / 1,561 (help) |
| K12 | Learning help and selection tools | 1.7.7+5/+6 Épuré | see K11 |
| K13 | Planifier | approved (28 Oct redesign, 1.7.6+5) | 11 / 5,957 |
| K14 | Grammar lesson pages and generator | approved | 7 / 6,524 |

### 6.4 Proposed REBUILD: old design (15)

| # | Screen / group | Evidence | Churn / lines | PLAN today |
|---|---|---|---|---|
| R1 | Landings: listening, reading, writing | last touched 14 Oct | 0 / 393 | 12.2 rebuild |
| R2 | Bibliothèque: `LessonLibrary`, `SkillLibrary`, `/lessons` | 21 Oct | 0 / 1,714 | 12.2 rebuild |
| R3 | Study desk, `FullAnalysisView`, lookups | 28 Oct, no visual change | 0 / 2,791 (60 raw buttons, 31 inline styles) | 12.4 rebuild |
| R4 | `FreeFlowConversation` | 21 Oct | 0 / 4,560 (81 inline styles) | 12.7 rebuild |
| R5 | `VoiceRecorder`, `PronunciationLab`, `GuidedSpeakingLesson`, `SpeakingLessonSession`, `SpeakingScriptMode` | only a 704-line tabs edit on 3 Nov | 704 / 4,071 (153 inline styles) | 12.6 / 12.8 rebuild |
| R6 | Listening activity player (`ActivityListeningPlayer`) | tiny edits | 59 / 3,271 | 12.3 rebuild |
| R7 | `QuizPlayer` | 21 Oct | 0 / 1,251 | 10.8 |
| R8 | Quiz results (`flashcards/QuizResults`) | 21 Oct | 0 / 500 | 10.4 |
| R9 | `PracticeRunner` and answer renderers | only 29 Oct logic edit | 260 / 4,153 | 10.7 |
| R10 | Exams: library, `CompetencyExamPlayer`, results, history | 21 Oct | 0 / 3,191 | Stage 13 |
| R11 | Reading exam player | 14 Oct | 0 / 2,328 | Stage 13 |
| R12 | Vocabulary page and its workspace css | 28 Oct, logic only | 0 / 1,679 | sweep only (conflict) |
| R13 | `DailyWords`, `EssentialsHub`, dictionary, custom lists, exercise studio | 28 Oct, logic only | 0 / 7,735 (117 raw buttons) | 10.9 mounts only |
| R14 | Tutor (`SmartTutor`, `TutorChatView`, `/tutor`) | 24 Oct | 0 / 3,581 (59 raw buttons) | not listed |
| R15 | Réglages (`AudioSettingsPanel` etc.) | 29 Oct, 7 lines | 7 / 6,919 (162 inline styles) | sweep + new sections only (conflict) |

### 6.5 UNCERTAIN: user decides (6)

| # | Screen | Why uncertain |
|---|---|---|
| U1 | Lesson creator (`LessonCreator`, `LessonStudio`) | 1.7.8 says "Rebuilt the lesson generator as a neutral glass studio" (churn 2,126 / 3,835), but PLAN 12.1 rebuilds it into per-skill `SkillSetup`. Rebuild twice or keep? |
| U2 | Révision (`RevisionStudio`, `revision.css`) | setup and history refreshed 1 Nov, but the player and questions are old (churn 281 / 2,800, 75 literals). Stage 10.6 replaces the question UI anyway |
| U3 | Grammar Studio / Lab (25 files, 16,862 lines, 182 literals, own blue/violet/gold/rose palette) | out of scope in PLAN §11, looks old by evidence (churn 9 lines), and is the biggest block |
| U4 | Search / Spotlight | glass dialog, last touched 28 Oct, no churn after |
| U5 | Global audio pill, AI job bar, word queue dock | glass-styled and floating, last 28 Oct; also touched by 9.5 |
| U6 | Writing editor / assistance / evaluation | suggestion panel rebuilt (3 Nov, 875 lines) and evaluation redesigned per changelog, but the editor and assistance (2,500-line CSS each) look old; PLAN 12.5 rebuilds |

Plus: **Dev-only `/design/word-card*` previews** (4,604 lines, 87 literals) should be deleted or excluded from the checks **[J]**.

### 6.6 Totals

14 keep, 15 rebuild, 6 uncertain = 35 groups (+1 dev-only group) **[J]**.

---

## 7. Proposal for 9.1

### 7.1 Token set **[J]**

`src/styles/tokens.css` (does not exist today **[C]**; PLAN says nothing is added to `globals.css`):

- **Surfaces:** `--surface-page`, `--surface`, `--surface-sunken`, `--surface-raised`. Dark values in one block. Map the old `--bg/--paper/--soft` to them, then retire the old names screen by screen. `--green*` stays as a charcoal alias, as PLAN says.
- **Lines:** `--line`, `--line-strong`.
- **Text:** `--ink`, `--ink-muted`, `--ink-faint`, `--on-accent`.
- **Action:** `--action` (charcoal), `--action-hover`.
- **State:** `--quiz-correct`, `--quiz-incorrect`, `--quiz-partial`, `--warn` (each with `-soft` and `-ink`).
- **Competences:** `--skill-listening … --skill-vocabulary` (+ `-soft`), from section 4.3.
- **Scales:** radii `--r-xs 6, --r-sm 10, --r-md 14, --r-lg 20, --r-pill`; shadows `--shadow-1/2/3`; icon sizes 14/16/20; icon stroke 1.7; motion durations.

Target: fewer than 40 colour tokens. The migration is mechanical: a codemod maps the top 100 duplicate hex values (1.3) to tokens by nearest match, run once per screen as it is converted.

### 7.2 Component set **[J]**

Extend `src/components/ui/`:

| Component | Replaces | Notes |
|---|---|---|
| `ControlButton` (primary, secondary, quiet, icon, plus `danger`) | `.button/.primary/.small/.ghost/.danger`, `*-text-button`, `*-icon-button` | 964 raw buttons; keep the AGENTS.md style |
| `ControlGroup` | utility capsules | gets the liquid-glass option |
| `Toggle` (switch) and `Checkbox` | `PreferenceToggle`, ~15 class-based toggles, 26 checkboxes | one switch look |
| `Tabs` (segmented and underline variants) | the 12 hand-made `role="tab"` bars | roving focus and arrow keys built in |
| `Chip` / `FilterChip` | `filter-chip-btn`, `relation-chip-btn`, `--category-filter-*` | whole surface clickable, as AGENTS.md requires |
| `Field` (`Input`, `Textarea`, `Select`), `Slider` | 140 inputs, 33 textareas, 10 ranges | `VisualSelect` stays inside `Field`. The frost slider is the first `Slider` |
| `Dialog` (modal, popover, sheet) | ~20 hand-made modals, `ConfirmDialog` becomes a preset | one `::backdrop` recipe; uses the glass levels |
| `AiIcon` and `icons.ts` | scattered Lucide imports | see 7.3 |

### 7.3 One icon rule per action **[J]** (needs your confirmation)

Create `src/components/ui/icons.ts` exporting named action icons; screens import from it, not from `lucide-react`, for the actions below. Pin `lucide-react` to an exact version.

| Action | Proposed icon | Notes |
|---|---|---|
| Add | `Plus` | noun-specific variants only through a prop |
| Delete | `Trash2` | |
| Restart / try again | `RotateCcw` | |
| Refresh / reload data | `RefreshCw` | |
| Regenerate with AI | the AI icon | not a refresh icon |
| Options (per screen) | `SlidersHorizontal` | |
| Settings (Réglages) | `Settings` | |
| History | `History` | `Clock3` only for duration |
| Copy | `Copy` | |
| Close | `X` | `XCircle` reserved for "wrong" |
| Correct / wrong | `Check` / `X` in state-coloured badges | retire `CheckCircle2` vs `CircleCheck` pairs |
| Play / pause / stop | `Play` / `Pause` / `Square` | |
| Listen to this | `Volume2` (mute `VolumeX`) | `Headphones` reserved for the listening competence only |
| Record | `Mic` | decision: speaking competence also uses `Mic` |
| Loading | `LoaderCircle` | `Loader2` removed |
| Hint | `Lightbulb` | |
| Warning | `TriangleAlert` | |

**The single AI icon: `Sparkles`** (recommendation). It is already the main one (153 uses), the Lottie fallback is a sparkle, and it reads as AI to most users. Consequences **[J]**:

- All 14 marks in section 3.3 become one `AiIcon` component, including `WandSparkles`, `Wand2`, `Sparkle`, `Bot`, `BotMessageSquare`, `BrainCircuit`, `Zap`. `Cpu` stays only in Réglages › Diagnostic for hardware.
- The ~30 non-AI `Sparkles` uses get other icons first.
- Lottie stays for the generating state only (PLAN 9.3); on a button the static icon is shown. The "IA" text badge uses `AiIcon` plus the word "IA" in one `AiBadge`.
- **Decisions for you:** (a) Sparkles vs another mark; (b) whether the tutor chat (`Bot`, `BotMessageSquare`, "Tuteur IA" in the nav) is an AI button, given that it is also a place you talk to; I propose `AiIcon` on the actions inside it and one chat icon only for the nav entry; (c) `Mic` as both speaking competence and record.

### 7.4 One competence identity source **[J]**

As in 4.3: `skill-appearance.ts` (id, label, short label, colour) + `skill-icons.ts` (id → icon) + `--skill-*` variables in `tokens.css` + a test comparing the two. Pick one label per skill. Proposed: the full names in navigation and headings, and the short names only in tight spaces, never "Oral" or "Écrit". **Decision for you:** the final colours and icons (I propose none), and the labels.

### 7.5 Glass levels and the frost slider **[J]**

`src/styles/materials.css` defines three materials and nothing else may use `backdrop-filter`:

| Level | Use | Recipe |
|---|---|---|
| **0 Surface** | cards, panels, anything with long text | opaque `--surface`, a line, `--shadow-1` |
| **1 Frost** | sidebar, dialogs, popovers, dock, audio studio panels, scrims | blur, saturate, translucent fill, hairline border. Driven by `--frost` |
| **2 Liquid** | at most 5 floating pieces (5.4) | Frost plus a thin bright rim (inset highlight and an angled gradient edge) and a clear centre with a lower fill |

Frost slider (Réglages › Apparence): a `Slider` that sets `--frost` (0 to 1) on `<html>`, saved like the theme. The tokens derive from it: for example `--glass-blur: blur(calc(6px + 34px * var(--frost)))` and `--glass-fill: color-mix(in srgb, var(--surface) calc(60% + 35% * var(--frost)), transparent)`. The extreme "clear" end keeps a floor (≥ 55% fill on text-bearing pieces) so text stays readable. Add `@supports not (backdrop-filter)` and `prefers-reduced-transparency` fallbacks (opaque surface). The 35 existing recipes collapse into levels 0 and 1; the liquid effect is level 2 only.

**Caution:** a true refraction ("background bends at the rim") in CSS needs an SVG `feDisplacementMap` filter applied through `backdrop-filter: url(#…)`, which works in Chromium only. I would build the rim with CSS highlights first and treat the displacement as an optional enhancement. **Decision for you:** which browsers matter. I could not test any of this.

### 7.6 Automated check **[J]**

Extend the approach of `scripts/check-green.mjs` (context-keyed allowlist) and `scripts/check-colour-only.mjs` (postcss) into `scripts/check-design.mjs`, wired as `npm run check:design` (it is not wired today for `check-green` either). It fails on:

1. a hex / `rgb` / `hsl` literal outside `tokens.css`, `materials.css`, `skill-appearance.ts` and an explicit allowlist (answer feedback, Essentials teaching colours, reading teal);
2. a Tailwind palette class;
3. `backdrop-filter` outside `materials.css`;
4. a raw `<button>` (not `ControlButton`, `TooltipButton`, `Tabs`, `Chip`, `Toggle`) in a file not on the frozen list;
5. a direct Lucide import of an action icon that `icons.ts` owns, or any AI-ish icon not `AiIcon`;
6. an inline `style` with a colour literal;
7. a skill hex repeated outside the source.

**Ratchet:** today's per-file counts are stored in `scripts/design-baseline.json` (about 4,960 colours, 964 buttons). A file may only go down; a new file starts at zero; `--update` lowers the baseline. This lets 9.1 land without converting 4,600 colours first, and rebuilt screens drop to zero as they are finished. Include `--self-test` assertions as `check-green` does. Add a browser or unit test that reads the CSS to confirm the dark block defines every token.

### 7.7 Order of conversion **[J]**

1. **9.1a** tokens + materials + `icons.ts` + competence source + `check:design` baseline (no screen changes). Pin `lucide-react`.
2. **9.1b** shared components (`Toggle`, `Tabs`, `Chip`, `Field`, `Slider`, `Dialog`, `AiIcon`) and the direction samples (PLAN review gate). Frost slider ships here.
3. **9.1c** one mechanical pass over the **keep** screens (14): swap colours to tokens, buttons to the shared set, AI icons, glass recipes. Order by size of payoff: Shell and Dashboard, Activités and audio studio, Easy news, Daily French, Text analysis, speaking home and workshop, then word card, help panels, Planifier, grammar lessons (these last three are the approved ones, so token swaps only, and they need screenshot diffs).
4. **Rebuild screens are not converted in 9.** They are rebuilt on the new system in Stages 10, 12 and 13, so they come out at zero in the baseline.
5. `globals.css` shrinks as owning screens are rebuilt; the leftover is a later cleanup (PLAN §11 leaves it out).

### 7.8 Overlap with Stages 9.5, 10, 12, 13 **[J]**

So nothing is rebuilt twice:

| Conflict | What overlaps | Suggested resolution |
|---|---|---|
| **9.4 vs 12.2 / 12.6** | `SkillLanding`, `SkillSetup`, `HistoryList` are the landing/setup/history pieces that 12.2 builds | Make 9.4 only the shared pieces (based on `SpeakingHome`) and use them in 12.2; do not rebuild the landings twice |
| **9.5 copy edits in rebuild files** | `VoiceRecorder.tsx` (12.8), `LessonCreator.tsx` (12.1), `FreeFlowConversation.tsx` (12.7), `ReadingExamPlayer.tsx` (13), `WritingAssistance.tsx` (12.5), `SentenceLookup.tsx` (12.4), `listening/page.tsx` and `reading/page.tsx` (12.2), `SpeakingActivityPlayer.tsx` (K5) | In 9.5 do only the files **not** rebuilt later (`service-error.ts`, `ui.tsx`, `AIJobBar`, `WordQueuePanel`, `SpeechHardwareStatus`, `FullAnalysisView` unless R3 goes first) and leave the other lines as items in their rebuild chunk |
| **10.x vs keep list** | `ScheduledActivities` (K3), `EssentialsHub`/`ExerciseStudio` (R13), `LabPractice` (U3), `EasyNewsStudy` (K8), `DailyFrenchConversation` (K7), `WordCard` quiz (K11) mount the new quiz shell | These are kept screens that only swap their question UI, so no full rebuild; their token swap should happen in the same chunk as the mount, not in 9.1c, to avoid touching them twice |
| **10.5 / 10.6 vs U2** | `.revision-*` global CSS and `RevisionStudio` | Do U2's visual work inside 10.6; skip it in 9.1c |
| **10.4 / 10.7 / 10.8 vs R7-R9** | `QuizPlayer`, `PracticeRunner`, `QuizResults` | Rebuilt once in Stage 10; exclude from 9.1c |
| **12.1 vs U1** | `LessonCreator` was rebuilt on 1 Nov, 12.1 splits it per skill | Decide U1; if 12.1 stays, skip U1 in 9.1c |
| **12.3 vs K4 / K5 / R6** | PLAN 12.3 lists `ActivityAudioStudio` learner view, but it was redesigned 3 Nov (2,616 lines churn) | Remove the audio studio from 12.3's rebuild scope unless you disagree |
| **12.6 vs K5 / K6** | PLAN 12.6 lists the speaking landing and `SpeakingActivityPlayer`, both redesigned 3 Nov | Narrow 12.6 to `SpeakingScriptMode` and the stages that are old |
| **12.4 vs R3** | `StudyDesk`, `FullAnalysisView` rebuilt in 12.4; their `Sparkles` and buttons are many | Rebuild in 12.4, skip in 9.1c |
| **13 vs R10 / R11** | exam players move to the shell in Stage 13 | exclude from 9.1c |

### 7.9 Items needing your decision

1. The single AI icon (`Sparkles` recommended) and the tutor chat exception.
2. Competence final labels, and whether `Mic` and `Headphones` double as action icons.
3. The keep/rebuild/uncertain lists in section 6, especially U1-U6 and the PLAN conflicts: vocabulary and Réglages (sweep only vs rebuild), Grammar Studio (out of scope vs old), audio studio and speaking home inside 12.3/12.6.
4. Whether `globals.css` cleanup stays out of scope, since 2,849 of the colours live there.
5. Which browsers matter for the liquid-glass refraction effect.
6. Whether to delete the `/design` previews.
7. Frost slider minimum: how clear may text-bearing glass get?

---

## 8. What was already done on this branch

`36285fa8` (9.2) already removed decorative greens and added `scripts/check-green.mjs`; all counts above are taken after it. In PLAN the order is 9.1 then 9.2, so the green sweep has effectively landed before the tokens.

---

## 9. What static scanning can't show

- **How anything looks.** Contrast on glass, whether two near-identical greys are visibly different, clipping, spacing, dark-mode legibility, and whether an effect works in your browser all need screenshots. The 18 before/after pairs in `docs/overhaul/REVIEW/` were not reviewed.
- **Dynamic styling.** Colours built in code (`color-mix` with variables, template strings, `style={{ "--x": … }}`) and class names built at runtime are only partly visible to regex. The icon counts count `<Icon` JSX and import names; icons chosen from maps (`icon: Sparkles`) are counted as references but not as JSX uses.
- **Which rules win.** With 2,735 `!important` and a 48,593-line `globals.css`, I cannot tell from source which declaration is actually shown on a given element.
- **Hex counts** include any `#xxx` text that is not a colour (rare); the hue families in 1.3 are a lightness/hue heuristic. "Distinct" counts treat `#fff` and `#ffffff` as different values.
- **Usage versus dead code.** I did not check which files are reachable. One Lottie file and some dev previews may be unused.
- **Keep/rebuild is a proposal.** Git dates are coarse because the work landed in a handful of large squashed commits. The commit and CHANGELOG wording is my main evidence. The `ratio` of churn to size is a signal, not proof.
- **Not covered:** `public/` assets, e2e specs, `docs/`, and anything outside `src/`.
