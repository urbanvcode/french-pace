# M.2 One writing judgement: report (10 Nov 2026)

Branch `claude/overhaul-m2-writing-judgement`, cut from `cf60d5d2` (1.7.16+1), with the overhaul tip `cd7eed34` (1.7.16+5) merged in. Method: M.1's, on M.1's pack and sealed key ([M1-writing-marking-method.md](M1-writing-marking-method.md)); nothing in the pack or key changed. Data: `E:\Generation\fp-work\M.2-data` (run 1) and `M.2-data\run2` (run 2, the final code), each with `results\reads.jsonl` and `results\score.md`.

## In short

**All four writing screens now use one judgement, and all five targets are met on the final code.** A text gets the same level on Practice, Free and Exam 83% of the time (M.1: 64%, target 80%). Practice no longer bends the level toward the task's target: the A2 and C1 texts it read as B1 and B2 now read A2 and C1. **Wrong corrections on Practice, the one miss in run 1, are 1 of 25 (4%) after the fix**, against at most 15%.

## The five targets

Before is M.1 (the four separate markers). Run 1 is the one judgement, `writing-judgement-v1`. Run 2 is the final code, `writing-judgement-v2`, with the fix for wrong corrections. All on Luna (`gpt-6-luna`, reasoning high), same pack, same jobs in runs 1 and 2.

| Target | Marker | Before (M.1) | Run 1 | **Run 2, final** | |
|---|---|---:|---:|---:|---|
| **1. Same level when re-marked, 90%** | Practice | 41 of 45 (91%) | 42 of 45 (93%) | **43 of 45 (96%)**, none 2+ levels off | Pass |
| | Free, Exam | 15 of 15; 41 of 45 (91%) | read once | read once | not re-measured |
| **2. Faults caught, 90%** | Practice | 45 of 48 (94%) | 23 of 24 (96%) | **24 of 24 (100%)** | Pass |
| | Free | 39 of 40 (98%) | 18 of 20 (90%) | **19 of 20 (95%)** | Pass |
| | Activity | 31 of 32 (97%) | 15 of 16 (94%) | **16 of 16 (100%)** | Pass |
| | Exam | 41 of 48 (85%), quotes only, **miss** | 23 of 24 (96%) | **23 of 24 (96%)**, real fixes | Pass |
| **3a. False errors on clean texts, at most 15%** | all four | 0 | 0 | **0** (Practice 0/12, Free 0/6, Activity 0/3, Exam 0/6) | Pass |
| **3b. Wrong corrections on learner texts, at most 15%** (both judges) | Practice | 0 of 25 | 3 of 25 (12%); 6 by either judge | **1 of 25 (4%)**; 1 by either | Pass |
| | Free | 1 of 25 | 0 of 25 | **1 of 25 (4%)** | Pass |
| | Activity | 0 of 14 | 0 of 13 | **0 of 12** | Pass |
| | Exam | gave no corrections | 0 of 25; 5 by either | **1 of 25 (4%)**; 2 by either | Pass |
| **4. Within one level of the reference, 90%** | all four | all pass but **Activity 85%** | 100% | **100%** (Practice 48/48, Free 18/18, Activity 15/15, Exam 18/18; samples 6/6 each) | Pass |
| **5. Same level across screens, 80%** | Practice, Free, Exam | 46 of 72 (64%), **miss** | 60 of 72 (83%) | **60 of 72 (83%)**; within one level 72 of 72 | Pass |
| | all four, with Activity | | 98 of 117 (84%) | **98 of 117 (84%)** | |

**Judges.** "Wrong" means both judges ruled the original correct or the fix wrong, as in M.1. M.1's panel (Fable and Opus) ruled on corrections it had seen. The 90 corrections from runs 1 and 2 it never saw were ruled by **Opus and Sonnet**, blind, each reading one file. Sonnet replaced Fable because Fable needs the user's yes. Run 1 is shown here on the same two judges; in my first report it had Opus alone, which gave Practice 5 of 25 (20%).

**Same level as the panel:** Practice 30 of 51 → 44 of 48 (92%), Free 37 of 41 → 14 of 18 (78%), Exam 47 of 51 → 16 of 18 (89%), Activity 13 of 15.

**Off-topic.** The telework text answering the volunteering task (`O2`): Practice before **B2, 65 and 68/100**, now **A1** with the task criterion at 2/20, and « Ce texte ne répond pas à la consigne : il reçoit donc une note basse, comme à l'examen. Sa langue, elle, montre un niveau C1. » Exam: A1 before and after, now naming the language's level. Texts that only partly miss their task keep their language's level (A2, B1) and lose marks on the task.

**Failures and repairs, run 2.** 0 refused exam replies (M.1: 3 of 35). 2 reads failed on a connection error from the provider (« Codex failed. Check its sign-in and account limits. ») when the account's limit was reached; both re-read once, kept apart in `failed-provider.jsonl`. Repairs: Practice 3 in 66 reads, Free 3 in 30, Exam 3 in 15 candidates, **Activity 16 in 21**, the most, up from 11 in run 1 because of the new round for a quote found twice.

## What changed

1. **Practice bent the level toward its target.** The target is no longer an input: the prompt is the same word for word at every target (a test checks it), and the gap is worked out afterwards. A2-2: B1 on 3 of 3 → A2 on 3 of 3; C1 texts: B2 on 9 of 9 → C1 on 8 of 9.
2. **Activity stored its mission's level.** The mission goes without its level; the level stored is the text's. C1 texts: B1 on all 3 → C1, C1, B2.
3. **Exam missed connectors, changed its labels every read, and could fail.** Each task is judged alone, with five fixed criteria, every connector checked, corrections and next steps stored, and a repair round.
4. **Off-topic texts got opposite answers.** Now A1 and a low score everywhere, with the language's level said plainly.
5. **Wrong corrections (the fix, v2).** Punctuation is always stored as a suggestion, never an error. Where usage accepts two forms (such as agreement after « la quantité de » + noun), the learner's form stands. A more precise word is a suggestion. Each fault is one correction, quoting its whole word group (« le meilleur saison », not « le » then « meilleur »); a quote found twice in the text is sent back once so the right place is marked.

**Why Free fell from 98% to 90% in run 1, and what the fix did.** M.1 read 40 planted faults over 2 reads; run 1 read 20 over 1. Of run 1's 2 misses, one (« parce qu'un ») M.1 missed too. The other was caught but split into « le » → « la » and « meilleur » → « meilleure », which the scoring rule can't count; the lone « le » also highlighted the wrong place in the text. The whole-group rule fixed that one: 19 of 20 (95%) in run 2. « parce qu'un » is still missed.

## Range widening when tasks disagree: decided, built

**Widen only when a candidate's tasks are two or more levels apart; the range then runs from the lowest task's anchor to the highest's.** Re-marking moved a text by at most one level (0 of 45 Practice reads two levels off, in both runs; all cross-screen pairs within one level), and candidates who wrote all three tasks at one level still came out one level apart on 2 of 7. So one level apart can be the marker's own noise; two or more is the learner's own unevenness, which ±2 around the average hides. Built as `practice-ability-v4`; the centre, level and NCLC never change.

## What changes in a stored or shown score (for the user before merge)

**Nothing already finished changes.** Old corrections open as saved, of every shape (tested with stored samples of each); old exam attempts keep their stored estimate and version; old writing results stay out of Analyser and Mes tendances.

New results only:

| What | Before | After | Example |
|---|---|---|---|
| Practice level | told the task's target | the text's own level | A2 text at target B2: B1 → A2; C1 text: B2 → C1 |
| Practice header line | « Une évaluation pédagogique… » | the gap to the target | « Objectif du sujet : B2. Votre texte : A2, 2 niveaux en dessous. » |
| Off-topic text (Practice, Exam) | Practice kept the language's level and score | A1, every criterion at most 4/20 (at most 20/100), a line naming the language's level | O2: B2 65/100 → A1 |
| Activity's stored level (history list, tutor) | the mission's level | the text's level | C1 text on a B1 mission: B1 → C1 |
| Punctuation corrections | could be errors | always suggestions, so they don't count as mistakes | |
| Writing NCLC (stored, shown nowhere) | asked of the model | read from the level through the TCF writing table | A1 3, A2 4, B1 6, B2 8, C1 10, C2 10 |
| Exam criteria | 5 to 8 labels invented per read | 5 fixed labels | TCF tâche 3: « Comparaison des documents et opinion » |
| Exam corrections and next steps | none | stored per task (not shown on the exam screen yet: 13.8) | |
| **Exam range, tasks 2+ levels apart** | ±2 /20 (±70 /699) around the centre | lowest task's anchor to highest's | TCF A1, B1: 2–6 → 1–8 (NCLC <4 to 6); A2, B2: 6–10 → 4–12; TEF A1, B2: 230–370 → 150–450. 200 of the 338 pinned cases, range only |
| Analyser | no writing | a writing result opens with each mistake, its sentence and fix | |
| Mes tendances | no writing | writing categories, « Dans 2 textes sur 5 »; summary adds « N fautes d'écriture » | |

## What a learner will notice

- The level on a practice task is the level of what you wrote, whatever level the task was set at, with a line saying how far that is from the task's level.
- A text that doesn't answer the question gets a low mark and says so, and still tells you what level your French shows.
- The same text gets the same level in Practice, free writing, activities and exams far more often.
- Fewer corrections of things that weren't wrong: a comma choice is a suggestion, and a form French accepts is left alone.
- Exam writing results always have the same five criteria and keep corrections for each task; a mixed result shows a wider range.
- Your recurring writing mistakes show in Analyser and Mes tendances.

## Not verified

- **Re-marking was measured on Practice only** (3 reads of 15 texts per run). Free, Activity and Exam were read once each, to keep to about 150 calls a run; they share the prompt, but their own repeat stability isn't measured.
- **Free is the screen that agrees least:** same level as the others on 75 to 79% of pairs, 60% with Activity. It has no task to read, and it rates a level higher than the others on some A1 and A2 texts. The across-screens target is met overall, not by every pair.
- **The oral exam** was checked by its route test (same prompt, same single call, same refusals), not on Luna or with real audio.
- **No real screen was looked at.** The browser specs for writing, exams, Analyser and Mes tendances pass, but none renders a writing mistake in Analyser or Mes tendances, and the new header lines (target gap, off-topic) weren't seen in a browser.
- **The level reference is thin and AI.** No TCFLE-8 corpus was found in `fp-work\m1-data`. Published samples: 6 texts; all three screens rate them on average a third to half a level below the samples' own exam level, which M.1 also saw.
- **The new corrections' judges are Opus and Sonnet, not M.1's Fable and Opus.**
- **Activity's repair calls rose** (16 in 21 reads): the ambiguous-quote round costs calls and time there, not results.
- The re-measure called `judgeExamTask` and the estimate directly, as the route does, rather than through its database plumbing, which the route test covers. TEF writing wasn't in the pack. The study app's real writing wasn't read.

## How it ran

- **Run 1:** 132 reads, 167 Luna calls. **Run 2:** 132 reads, 178 calls (175 in the saved reads, 3 in the 2 failed ones). Batches of 6 at once under the Luna lock, taken only while a batch ran and released after each; run 2 waited for H.1's lock to clear. All `gpt-6-luna`, reasoning high. No paid credits.
- Pack: M.1's texts and job ids, a subset of the jobs (same texts as M.1's pack `e257554d…`; key copied unchanged, `2c3d567f…`). Practice: 15 level texts × 3, planted, simple and samples × 1, off-task × 2. Free: level, planted, simple, samples × 1. Activity: level and planted × 1, on M.1's mission. Exam: every candidate × 1. M.1's target-pull reads weren't repeated: the prompt is now the same at every target.
- Scored by M.1's scorer, extended only so Exam's corrections count and rulings from extra judges can be added; on M.1's own data it gives M.1's numbers, plus two empty Exam rows.
