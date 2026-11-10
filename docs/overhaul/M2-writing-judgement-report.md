# M.2 One writing judgement: report (10 Nov 2026)

Branch `claude/overhaul-m2-writing-judgement`, cut from `cf60d5d2` (1.7.16+1). Method: M.1's, on M.1's pack and sealed key ([M1-writing-marking-method.md](M1-writing-marking-method.md)), nothing in the pack or key changed. Data: `E:\Generation\fp-work\M.2-data` (`results\reads.jsonl`, `results\score.md`).

## In short

**All four writing screens now use one judgement, and a text gets the same level on them 83% of the time (M.1: 64%, target 80%).** Practice no longer bends the level toward the task's target: the A2 and C1 texts that Practice read as B1 and B2 now read A2 and C1. Four of the five targets pass. **One misses: Practice's wrong corrections on learner texts, 5 of 25 (20%) against at most 15%**, by one or two corrections. What would close it is below.

## The five targets, before and after

Before is M.1 (8 Nov, the four separate markers, 260 calls). After is M.2 (10 Nov, the one judgement, 167 calls). Both on Luna (`gpt-6-luna`, reasoning high).

| Target | Marker | Before (M.1) | After (M.2) | |
|---|---|---:|---:|---|
| **Same level when re-marked, 90%** | Practice | 41 of 45 (91%) | 42 of 45 (93%), none 2+ bands off | Pass |
| | Free | 15 of 15 (5 texts) | not re-read | |
| | Exam | 41 of 45 (91%) | not re-read | |
| | Activity | not measured | not re-read | |
| **Faults caught, 90%** | Practice | 45 of 48 (94%) | 23 of 24 (96%) | Pass |
| | Free | 39 of 40 (98%) | 18 of 20 (90%) | Pass |
| | Activity | 31 of 32 (97%) | 15 of 16 (94%) | Pass |
| | Exam | 41 of 48 (85%), quotes only; connectors 1 of 8 | **23 of 24 (96%), real fixes; connectors 3 of 4** | Pass (was a miss) |
| **False errors, at most 15%:** clean reads with a false error | all four | 0 everywhere | 0 everywhere (Practice 0/12, Free 0/6, Activity 0/3, Exam 0/6) | Pass |
| **False errors, at most 15%:** wrong corrections on learner texts | Practice | 0 of 25 (1 by either judge) | **5 of 25 (20%)** | **Miss by 5 points** |
| | Free | 1 of 25 | 0 of 25 | Pass |
| | Activity | 0 of 14 | 1 of 13 (8%) | Pass |
| | Exam | gave no corrections | 1 of 25 (4%) | Pass |
| **Within one level of the reference, 90%** | Practice | 51 of 51 | 48 of 48 | Pass |
| | Free | 41 of 41 | 18 of 18 | Pass |
| | Activity (stored level) | 17 of 20 (85%), **miss** | **15 of 15** | Pass (was a miss) |
| | Exam | 51 of 51 | 18 of 18 | Pass |
| | Published samples, all three | 12 of 12 each | 6 of 6 each | Pass |
| **Same level across screens, 80%** | Practice, Free, Exam | 46 of 72 (64%), **miss** | **60 of 72 (83%)** | Pass (was a miss) |
| | All four, with Activity | | 98 of 117 (84%) | |
| | Within one level | 72 of 72 | 72 of 72 | |

The reference for "within one level" is M.1's AI panel (Fable and Opus) on the invented texts, and the published DELF samples. **Same level as the panel:** Practice 30 of 51 → 43 of 48 (90%), Free 37 of 41 → 14 of 18 (78%), Exam 47 of 51 → 17 of 18 (94%), Activity 13 of 15.

**Off-topic texts.** The telework text answering the volunteering task (`O2`): Practice before **B2, 65 and 68/100**; after **A1, 16 and 17/100**, with « Ce texte ne répond pas à la consigne : il reçoit donc une note basse, comme à l'examen. Sa langue, elle, montre un niveau C1. » Exam: A1 before and after, and now says the language's level. The two texts that only partly miss their task (a lunch invitation that forgets to invite, a comparison that leaves out a document) keep their language's level (A2, B1) and lose marks on the task criterion and requirements, as the rule says.

**Failures and repairs.** 132 of 132 reads saved, none failed. Exam: **0 refused replies** (M.1: 3 of 35), 1 repair in 34 calls. Activity: 11 repairs in 21 reads (M.1: 26 in 32), still the most. Practice 3 in 66, Free 2 in 30.

## What was wrong, what changed

1. **Practice bent the level toward its target.** The target is no longer an input: the prompt is the same word for word at every target (a test checks it), and Practice shows the gap afterwards. A2-2 went from B1 on 3 of 3 reads to A2 on 3 of 3; A2-1 from B1 3 of 3 to A2 2 of 3; the C1 texts from B2 on 9 of 9 reads to C1 on 8 of 9.
2. **Activity stored its mission's level.** The mission is now sent without its level, and the level stored is the judgement's. The C1 texts went from B1 on all 3 to C1, C1 and B2.
3. **Exam missed connectors, changed its labels on every read, and could fail outright.** Each task is now judged alone with the same five fixed criteria (labels fixed in code, the task one named for its task), every connector is checked, corrections and next steps are stored, and a malformed reply gets a repair round instead of an error.
4. **Off-topic texts got opposite answers.** Now A1 and a low score everywhere, with the language's level said plainly.

## Range widening when tasks disagree: decided, built

**Widen only when a candidate's tasks are two or more levels apart; the range then runs from the lowest task's anchor to the highest's.** Why, from these numbers: re-marking one text moved it by at most one level (0 of 45 Practice reads two levels off; 72 of 72 cross-screen pairs within one level), and candidates who wrote all three tasks at one level still came out one level apart on 2 of 7. So a one-level spread can be the marker's own noise, and widening for it would just add noise. Two or more levels can't come from re-marking here: it is the learner's own unevenness, which ±2 around the average hides. Built as `practice-ability-v4`; the centre, level and NCLC never change.

## What changes in a stored or shown score (for the user before merge)

**Nothing already finished changes.** Old corrections open as they were saved, of every shape (tested with stored samples of each); old exam attempts keep their stored estimate and version; old writing results stay out of Analyser and Mes tendances.

New results only:

| What | Before | After | Example |
|---|---|---|---|
| Practice level | told the task's target | the text's own level | A2 text at target B2: B1 → A2; C1 text: B2 → C1 |
| Practice header line | « Une évaluation pédagogique… » | the gap to the target | « Objectif du sujet : B2. Votre texte : A2, 2 niveaux en dessous. » |
| Off-topic text (Practice, Exam) | Practice kept the language's level and score | A1, every criterion at most 4/20 (so at most 20/100), a line naming the language's level | O2: B2 65/100 → A1 16/100, « …niveau C1 » |
| Activity's stored level (history list, tutor) | the mission's level | the text's level | C1 text on a B1 mission: B1 → C1 |
| Writing NCLC (stored, shown nowhere) | asked of the model | read from the level through the TCF writing table | A1 3, A2 4, B1 6, B2 8, C1 10, C2 10 |
| Exam criteria | 5 to 8 labels invented per read | 5 fixed labels | TCF tâche 3: « Comparaison des documents et opinion » |
| Exam corrections and next steps | none | stored per task (the exam screen doesn't show them yet: 13.8) | |
| **Exam range, tasks 2+ levels apart** | ±2 /20 (±70 /699) around the centre | lowest task's anchor to highest's | TCF A1, B1: 2–6 → 1–8 (NCLC <4 to 6); A2, B2: 6–10 → 4–12; TEF A1, B2: 230–370 → 150–450. 200 of the 338 pinned cases change, all of them range only |
| Analyser | no writing | a writing result opens with each mistake, its sentence and fix | |
| Mes tendances | no writing | writing categories, « Dans 2 textes sur 5 »; summary line adds « N fautes d'écriture » | |

## What would close the miss

Practice's 5 wrong of 25: two are a comma between two linked clauses called an error (`punctuation`), one is « que nous avons trouvé » after « la quantité de plastique » (both agreements are accepted), one swaps « étudiant » for « élève », one fix is itself wrong. The core's prompt names `punctuation` as a category, which seems to invite comma flags as errors. **What would close it:** say in the prompt that a punctuation choice is a `suggestion` unless it changes or blocks the meaning, and that where usage accepts two forms the original stands. That is a general rule (M.1 also found Free calling a comma an error), not one tuned to these texts, but it is **not built and not measured**: it would need a re-read of the learner texts, about 40 Luna calls. The 5 are 5 different corrections. « trouvé » → « trouvée » is also the one wrong correction in Activity's and Exam's samples: the same judgement on the same text, as it should be now, and a disputed point of usage. All were ruled by one judge (Opus) where M.1 required two, so the bar here is lower than M.1's "both judges".

## What a learner will notice

- The level on a practice task is the level of what you wrote, whatever level the task was set at, with a line saying how far that is from the task's level.
- A text that doesn't answer the question gets a low mark and says so, and still tells you what level your French shows.
- The same text gets the same level in Practice, free writing, activities and exams far more often.
- Exam writing results always have the same five criteria, and keep corrections for each task.
- Your recurring writing mistakes now show in Analyser and Mes tendances.

## Not verified

- **Re-marking was measured on Practice only** (3 reads of 15 texts). Free, Activity and Exam were read once each to keep to about 150 calls; they share the prompt, but their own repeat stability is not measured.
- **The oral exam** was checked by its route test (same prompt, same single call, same refusals), not on Luna or with real audio.
- **No real screen was looked at.** The browser specs for writing, exams, Analyser and Mes tendances pass, but no spec renders a writing mistake in Analyser or Mes tendances, and the new header lines (target gap, off-topic) were not seen in a browser.
- **The level reference is still thin and AI.** No TCFLE-8 corpus was found in `fp-work\m1-data`, so the level check ran without it. Published samples: 6 texts, read once per screen; all three screens rate them on average half a level below the samples' own exam level (same level 3, 3 and 2 of 6), which M.1 also saw and which may not be wrong (each sample is a paper from that level's exam).
- **New corrections had one judge.** 54 corrections M.1's panel never saw were ruled by Opus alone, blind, from one file.
- **Free's prompt gained four words** (« sans sujet imposé ») after the run had loaded it, to keep an existing test's check; the measured Free reads used the wording without them.
- The re-measure called `judgeExamTask` and the estimate directly, as the route does, rather than through the route's database plumbing, which the route test covers.
- TEF writing wasn't in the pack. The study app's real writing wasn't read.

## How it ran

- 132 reads, 167 Luna calls (150 planned plus 17 repairs), 2 batches at 6 at once under the Luna lock, released after each. All `gpt-6-luna`, reasoning high, confirmed from the calls. No paid credits.
- Pack: M.1's texts and job ids, a subset of the jobs (`M.2-data\pack\pack.json`, same texts as M.1's pack `e257554d…`; key copied unchanged, `2c3d567f…`). Practice: 15 level texts × 3, planted, simple and samples × 1, off-task × 2. Free: level, planted, simple, samples × 1. Activity: level and planted × 1, on M.1's mission. Exam: every candidate × 1. M.1's target-pull reads weren't repeated: the prompt is now the same at every target.
- Scored by M.1's scorer, extended only so Exam's new corrections count and a one-judge ruling can be added; on M.1's own data it gives M.1's numbers, plus two empty Exam rows.
