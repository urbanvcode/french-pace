# Compréhension orale: audit and implementation plan

Reviewed 5 October 2026. Scope: TCF Canada and TEF Canada. This turn changes documentation only; no generation requests, database writes, or application changes were made during the audit.

## Recommendation

Keep the existing imported-source experience as **Écoute approfondie**. Add a separate **Format examen** for mixed sets and complete simulations. Listening needs its own media timeline; the reading exam player cannot simply be reused with an audio control attached.

The highest priority is reliable audio segmentation and synchronized audio/question delivery. Generating 39 or 40 questions on one news bulletin would still be the wrong structure.

## Verified examination rules

| Variant | Questions | Duration | Important behavior |
| --- | ---: | --- | --- |
| TCF Canada | 39 | 35 minutes | Four answer choices; one correct answer; progressive difficulty; recordings played once; question follows the sound document |
| TEF Canada | 40 | 40 minutes | Four choices; one correct answer; automatic audio after preview time; timed response period; no return to preceding questions |

Sources: [TCF Canada](https://www.france-education-international.fr/test/tcf-canada), [FEI candidate manual, April 2026](https://www.france-education-international.fr/document/manuelcandidattoutes20dc3a9clinaisonsi), [TEF Canada administration guide](https://www.lefrancaisdesaffaires.fr/candidat/test-evaluation-francais/tef-canada/passation/). FEI's directly opened page was access restricted; the official indexed page/manual supplied the specifications.

TEF's 46 screens include instructions and transitions; there are still 40 questions. Correct answers receive one point; wrong or unanswered questions receive zero. Do not turn the screen count into a question count.

TCF examples include an image with spoken A-D propositions, a spoken question with spoken answers, and a dialogue/document followed by an oral question and written choices. This requires separate fields for what is visible and what is heard. Do not reveal an oral-only question/choice as written text before its scheduled presentation. Source: [official TCF examples](https://www.france-education-international.fr/test/exemples-epreuves-tcf).

The official TEF examples give these four bands:

| Questions | Count | Content |
| --- | ---: | --- |
| 1-4 | 4 | Conversations matched to drawings |
| 5-20 | 16 | Public announcements, voicemail messages, street interviews |
| 21-30 | 10 | Radio chronicles, interviews, reportage |
| 31-40 | 10 | Miscellaneous everyday audio documents |

TEF samples also demonstrate shared audio with two questions and differing preview/response windows: illustrated conversations use 5/10 seconds, announcements 10/10, and interviews 20/30 for a two-question group. These are type-specific example timings, not a universal timer for every question. Source: [official TEF listening examples](https://www.lefrancaisdesaffaires.fr/wp-content/uploads/2024/10/tef-exemples-epreuves-co.pdf).

Do not hardcode a finer distribution from the [older TEF preparation article](https://www.lefrancaisdesaffaires.fr/se-preparer-a-lepreuve-de-comprehension-orale-du-tef/): its listed subcounts total 33 despite announcing 40 questions, and it does not separately list voicemail questions. Use the complete official bands above and label any finer allocation as an internal practice blueprint until confirmed.

TCF's exact computer navigation and per-item timing should be confirmed from the relevant current delivery specification before claiming an exact simulator. The verified facts here support single playback and progressive audio presentation; they do not justify copying every TEF navigation rule into TCF. Do not invent mandatory TCF section counts from the few published examples.

## Audit of the supplied RFI episode

[RFI episode, 2 October 2026](https://francaisfacile.rfi.fr/fr/podcasts/journal-en-fran%C3%A7ais-facile/20261002-ukraine-kiev-dans-une-situation-dramatique-france-col%C3%A8re-des-lyc%C3%A9ens-espagne-crise-du-logement).

The browsing tool was blocked, but the app's `fetchRfi` importer successfully retrieved the page in a read-only call. It returned:

- The matching episode title and an RFI Akamai MP3 URL.
- Approximately 1,540 words in 41 transcript paragraphs.
- `timingSource: "none"` and no `durationSeconds` value.

The publisher's [episode listing](https://podcasts.apple.com/au/podcast/ukraine-kiev-dans-une-situation-dramatique-france-col%C3%A8re/id1573764973?i=1000792883960) lists a ten-minute programme and advertises synchronized transcription. The importer currently returns plain paragraph text; synchronized playback data were not obtained by this importer. The audio itself was not listened to or compared word for word in this audit.

The transcript contains headlines, presenter/correspondent exchanges, reported speech and interview excerpts across several news subjects. Proposed practice units are the Spanish housing discussion, the French student/parent/teacher reportage, and a later international-news item. These are editorial groupings of the transcript, not verified audio cut points.

A useful first experience would be a small set of questions attached to each coherent excerpt, followed by replay, speaker identification, evidence and vocabulary review. It remains news/reportage practice: this single episode cannot supply the everyday dialogues, voicemail and illustrated tasks needed for a balanced complete exam.

Source validation must distinguish a headline from its later developed story. A fact appearing elsewhere in the full transcript must not be accepted as evidence for a clip that never contains it. Preserve quotations as speaker claims and infer only what that speaker actually supports.

## Current implementation: strengths and gaps

| Area | Current behavior | Gap |
| --- | --- | --- |
| Creator | Listening imports RFI, YouTube or uploaded audio | No mixed exam-set generator or original dialogue/audio pipeline |
| Analysis prompt | Already distinguishes TCF/TEF, preserves the source genre, demands audible evidence and calls it source-limited practice | Still one full transcript with text-based questions |
| Question count | Automatic count follows transcript word count; explicit choices are 5/15; schema/API maximum is 30 | Cannot generate a complete 39/40-question set; actual clip duration is not used |
| RFI import | Finds transcript and MP3 | No verified timing, duration missing on this example, no story/clip units |
| StudyDesk | Transcript initially hidden for listening; available on request; replay, seeking, looping and speed changes support study | These controls do not implement single-playback exam delivery |
| Study page | Audio/transcript desk appears above a separate QuizPlayer | Audio phase and active question are not linked |
| Quiz player | Flags, answer persistence, elapsed clock and immediate per-answer correction | No preview/audio/response phases; no section-specific presentation; correction can influence later answers |
| Grading | Final submission requires every answer | An expired or skipped item cannot be finalized normally as unanswered |
| Question shape | Written French question plus four written French options | No picture choices, oral-only prompt/choices or shared-audio group |
| Evidence | Quote stored inside explanation text | No stable clip/source ID, speaker reference or replay range |
| New quiz generation | Reuses whole transcript and a generic TCF/TEF prompt | Does not retain an explicit exam blueprint or clipping rules |

Code references:

- `src/lib/ai/prompts.ts:6`: analysis prompt and word-count-based question target.
- `src/app/api/analyze/route.ts:22` and `src/lib/schemas.ts:87`: maximum 30 questions.
- `src/lib/ingestion/rfi.ts:68`: transcript parsing; the importer ends with timing provenance `none`.
- `src/components/study/StudyDesk.tsx:100`: hidden transcript default; `:391` seeking/repeat; `:715` native audio controls.
- `src/components/quiz/QuizPlayer.tsx:137`: elapsed clock; `:152` automatic correction requests.
- `src/app/api/quiz/route.ts:69`: all-answered submission requirement.
- `src/app/api/quiz/generate/route.ts`: regeneration from full lesson text.

Existing audio alignment uses Gemini and marks its output `ai-estimated`. Timestamp ordering and transcript preservation are checked, but those checks do not prove an accurately cut excerpt. Estimated boundaries need audio verification before being used in a simulation.

## Proposed product flow

### Écoute approfondie

Keep RFI/YouTube/upload imports, replay, speed control, optional transcript, translation, word actions and corrections. Offer practice by story/excerpt once reliable timing is available. Level means the difficulty of the questions/support; it does not change the imported broadcaster's actual speech level.

### Format examen

- Select TCF Canada or TEF Canada.
- Select a short mixed set, targeted task practice, or a complete exam.
- Complete exams show the fixed count/duration, progressive difficulty and varied themes. No target-level or theme picker.
- Short/targeted practice may use a training level and an optional theme.
- Summary cards show exam, scope, question count, audio source and readiness; generated scripts alone must not be presented as playable audio.

Keep word hover and the word-click menu as requested. They operate on visible question/option text and review transcripts. Audio-only items should not gain premature written transcripts merely to create hover targets. Call the session an assisted simulation when learning aids remain available; do not claim identical exam conditions.

Word pronunciation must not overlap or pause a once-only exam clip. Plan a shared audio coordinator that queues word speech until the current clip ends while keeping the menu available. The exam clock and sequencing must continue consistently.

## Required data and player architecture

Use a separate listening-set payload with:

```text
ListeningSet
  examVariant, blueprintVersion, scope, questionCount
  sections -> units
    source kind: conversation / announcement / voicemail / radio / interview
    audio asset, measured duration, source URL, timing provenance
    speaker turns, script/transcript, verified clip boundaries
    image assets when required
    questions -> IDs, skill, visible prompt/options, spoken prompt/options
    presentation and preview/answer timings
    private key, distractor notes, clip/speaker-linked evidence

Attempt
  active unit and phase: instructions / preview / listening / response / finished
  phase deadlines, consumed audio IDs, answers, playback/interruption state
```

Keep the existing quiz appearance and InteractiveText. Build a dedicated listening controller; reuse the reading exam's answer map, result UI and saving mechanisms where their semantics fit. In particular, TEF must not inherit reading's free back-navigation.

Before starting, run a sound check and obtain the browser's audio-playback permission through an explicit Start action. Preload the upcoming media; verify missing audio, unsupported assets and duration before the session clock begins.

Persist phase deadlines and consumed clips. Refresh or tab changes must not restart an already played clip. If buffering, device loss or browser failure interrupts the audio, identify a technical interruption and offer an unscored retry/new attempt; do not silently continue as if a complete once-only playback occurred. An excerpt should never be cut mid-word or before the evidence required for its questions.

After completion, unlock corrections, transcript review and clip replay. Show the speaker and the exact evidence range, plus performance by task type. Report raw marks and, when a valid complete set provides reviewed difficulty coverage and benchmarking, estimated CEFR and NCLC levels or ranges using the exam-specific adapters and skill-specific tables in [the shared scoring plan](./exam-results-scoring-plan.md). Audio interruptions affect estimate eligibility. Generated-exam scale scores remain estimates.

## Generation and validation

1. Choose a verified blueprint and presentation rules before generating content.
2. Import/align original audio, or generate original scripts with stable speaker turns and appropriately distinct voices.
3. Render and measure actual audio assets. Preserve the distinction between script generation, speech synthesis and natural recorded speech.
4. Generate questions only from their assigned audible unit. Check distractors through an independent answerability pass.
5. Validate visuals, source IDs, unique options, shared-audio grouping and presentation visibility.
6. Compute the complete timeline from actual audio durations, instructions and preview/response windows. The nominal 35/40-minute label alone is insufficient.
7. Publish the set only after all media and required evidence are ready. Batch generation, retries and manual exchange should retain progress as in reading.

Synthetic audio needs checks for names, numbers, dates, pronunciation, speaker separation and natural phrasing. A fluent monologue read by one voice is not a substitute for a realistic two-speaker conversation. Image-dependent tasks require meaningful, reviewed illustrations rather than decorative icons.

## Implementation order

1. **RFI excerpt practice first:** recover available timing or align the episode; verify cut points; add clip-linked questions and replayable evidence. If timing cannot be verified, keep whole-episode guided practice rather than invent offsets.
2. **Short listening sets:** introduce the listening schema/player, several source genres, spoken-prompt support and illustrated tasks. TEF grouped questions and TCF oral-only presentations should be included early.
3. **Complete exam sequencing:** verified counts, media-ready generation, type-specific phases, durable timeline, TEF forward-only navigation, blanks as zero and deferred corrections. Confirm unresolved TCF delivery details before claiming exact reproduction.
4. **Review and targeted follow-up:** replay evidence, speaker-specific reasoning, task analytics, new original practice sets.

First milestone acceptance: a learner listens to a coherent RFI excerpt, answers questions requiring only that excerpt, and can replay the verified evidence afterwards. Complete-exam acceptance additionally requires varied genres, appropriate oral/visual presentation, correct counts, measured media, reliable single-playback sequencing and interruption handling.
