# Discovery notes — 27 October 2026

Running notes from the question-led discovery that comes before the fresh audit (see `docs/activity-schedule-overhaul-handoff-2026-10-27.md`). Nothing in the app or the live database has been changed.

## Learner's overall complaint

- Activities across writing, vocabulary, listening, reading, grammar and assignments feel disconnected and repetitive.
- No sense of daily learning or progress, so motivation drops within the same day.
- Unsure whether the cause is the schedule generator, the activity generator (which follows the schedule), or both.

## Assignment 1 — "Demander des solutions pour économiser" (Vocabulaire · B1 · 15 min · Rappel espacé · Série de vocabulaire 2)

Instructions as shown: ~60 words, no notes; write to the commune's environment service asking for information on energy savings; briefly compare one individual and one collective solution; use *réduire*, *économiser*, *durable*; end with two precise questions; address the recipient politely.

Confirmed by the learner:

1. **Vocabulary label, writing task.** Most effort goes into composing a letter, not into the words.
2. **Shallow lexical target.** Three common words just have to appear; no meaning, collocation, form or near-synonym contrast (*réduire* vs *économiser*).
3. **"Spaced recall" is not recall.** The target words appear in the instructions and as chips, despite "Sans notes".
4. **No cohesive link between the first two paragraphs** (raised by the learner). Paragraph 1 asks for information; paragraph 2 compares solutions the writer would supposedly be asking about. They share a theme but not a communicative purpose, and nothing explains how they form one message.
5. **Too many constraints for the length.** Five demands in ~60 words / 15 minutes, so it becomes box-ticking.
6. **Invented content.** No source material or link to earlier work that day.
7. **No success criteria.** "Précise", the expected politeness conventions and good word use are undefined.
8. **Progression not visible.** "Série 2" has no visible part 1 or next step.
9. **Draft-then-revise workflow vs time limit.** Little room for real revision in 15 minutes.

Worth keeping: realistic B1 topic; draft-then-improve idea; accent bar, timer, side panel.

Cause of issue 4 (confirmed in code): `src/lib/schedule/engine.ts` builds each activity's guidance from independent rotating lists: `situations` (12, by slot), `angles` (8) and `constraints` (12, changing every 7 slots). The saved plan for this activity reads: "Sans notes, demandez des renseignements à un service local. Comparez une solution individuelle et collective. Utilisez : réduire, économiser, durable." The situation and constraint were combined mechanically, and the AI then wrote a letter around both. The theme label ("Vie quotidienne") also differs from the word set's theme (mobility/environment).

## Vocabulary practice in the active course (read-only, schedule `cmuuxwlis001yk6rwf6zv3y3v`, "Objectif TCF Canada B2 — 95 Jours")

Code: vocabulary activities are generated as either `writing` (free production) or `interactive` (questions). The interactive prompt allows choice, typed_gap, repair, transform, translation and dialogue, but does not tie a format to the learning stage.

Saved data, vocabulary attempts on the active schedule: 7 writing (6 completed), 5 interactive (all completed), 2 failed generations. **All 30 interactive questions are `choice` (MCQ).** No typed recall, gap-fill, translation or transformation was actually used.

Observations:

1. **In practice, MCQ or free writing only.** No middle step where the learner produces the word from memory in a controlled sentence.
2. **Distractors can be eliminated by logic.** E.g. 15 Oct (réduire/économiser/durable): wrong options like "réduire l'argent en diminuant les déchets" or "augmenter les déchets" are absurd, so the answer can be found without knowing the words.
3. **Questions test reasoning, not the words.** 22 Oct "recall" (un trajet, les émissions, une piste cyclable): most questions are about opening hours and obligation vs recommendation (the rotating constraint), not the target words. Theme label "Culture et loisirs" with mobility words.
4. **Recall shows the words.** Both recall activities list the target words in the instructions.
5. **Stage labels don't match content.** 15 Oct is "Repérage · Réutiliser les expressions": a recognition MCQ labelled as reuse.
6. **Thin sequence before recall.** réduire/économiser/durable: one MCQ recognition activity on 15 Oct, then a free-writing "recall" on 26 Oct. No discovery, controlled retrieval or guided use in between.

Still to check (read-only): same-day neighbouring activities, the feedback actually given, what Série 1 / the recall step built on and the last exposure to these words.
