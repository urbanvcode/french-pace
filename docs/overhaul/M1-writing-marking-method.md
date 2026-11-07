# M.1 Measuring writing marking: method, fixed before any read

Committed before any Luna or panel read of the pack. Measure only: no change to how the app marks, no flag, no target lowered. **The first full run on this pack is the verdict.** There is nothing to tune here. A failed reply is traced and reported, not re-run until it passes.

Pack, kept outside the repo until the panel has read: `E:\Generation\fp-work\m1-data\pack\pack.json`, sha256 `e257554d16f177dc4f200505b0b3bd901db48d050a8d39277ea450817b9aaa0e`. Key: `sealed\key.json`, sha256 `2c3d567fbda6453e360b6405eb9fb4c3779b2be44b70b21f08d47c483763c5fa`. After the panel, the invented texts and key get copied into the repo so M.2 can re-measure on the same pack. Published samples stay out of the repo.

## The four markers, exactly as the app calls them

| Marker | Prompt and checks | Gives |
|---|---|---|
| **Practice** | `writingPrompt` + `generateWritingEvaluation` + `finalizeEvaluation`, target level B2 (the schema's default), TCF task and word limits | Level, NCLC, 5 criteria /20, requirements, corrections, next steps, rewrite |
| **Free** | `freeWritingPrompt` + `validateFreeWriting` | Level, NCLC, 3 scores /100, corrections, next steps, rewrite |
| **Activity** | `activityEvaluationPrompt` + `finalizeActivityEvaluation`, with its repair path, one grammar mission on accords and tenses at B1 | `overall` and targets on its screen. Level, NCLC and scores are "compatibility" fields, which its prompt says aren't a result, but the level is stored and reaches the history list and the tutor |
| **Exam** | The real route `api/exams/evaluate`: asked in manual mode for its exact prompt, the reply passed back through the route for its own checks and `estimateExpression` | Per-task level, 5 to 8 criteria with bands, no corrections |

Every call: `codex-cli`, `gpt-6-luna`, the feature and task the route uses (`writing-correction`, or `exam-marking` with `answer-grading`). The script stops if a call uses another model. Model and reasoning are confirmed from the first job's saved lines. An exam call holds its candidate's three tasks together, as the real route sends them, so a level there is read in the context of the other two. Published samples go in one-task exams, which isn't the real shape.

## The texts

- **Level set, 15 texts:** one candidate per level A1, A2, B1, B2, C1, each with TCF tasks 1, 2 and 3, on two topic sets. I wrote them to a level. A1 to B2 hold natural learner errors. C1 is written to be correct.
- **Simple set, 3 texts:** plain but correct French, a B1-style learner who makes no error. With C1 these are the **6 clean texts**.
- **Planted copies, 6 copies, 24 faults:** 4 each of agreement, tense, gender, accent, register and connector misuse, 4 faults per copy, in copies of the 6 clean texts.
- **Off-task copies, 3:** lunch proposal replaced by a film (task 1), telework text answering the volunteering task (task 2), second document left out (task 3).
- **Published samples, 6:** written productions at A1, A2, A2, B1, B1, B2 from Curriculum Services Canada, using DELF materials, each stated to be validated by CIEP, now France Éducation International. Source: `transformingfsl.ca/en/resources/samples-of-student-oral-and-written-production-based-on-cefr-levels/`, September 2013. Kept only under `E:\Generation\fp-work\m1-data\published`.
- **The user's own writing isn't used.**

## Reads, 234 jobs, seeded shuffle, batches under the Luna lock

| Jobs | Practice | Free | Activity | Exam calls |
|---|---:|---:|---:|---:|
| Level set | 45 | 35 | 25 | 15 |
| Simple set | 6 | 6 | 6 | 2 |
| Planted | 12 | 12 | 12 | 4 |
| Off-task | 6 | not applicable | not applicable | 2 |
| Published | 12 | 12 | not applicable | 12 |
| Target pull: 5 level-set texts at target B1 | 10 | | | |
| **Total** | **91** | **65** | **43** | **35** |

A repair call counts against the budget. Hard stop at 260 calls. An exam reply the route refuses gets one more call, and the refusal is counted, because the route has no repair path and a learner would see an error.

## Measures and pass rules, per marker

**Proposed targets are proposals, starting from the user's standard of 90% caught and at most 15% wrongly flagged. The user decides on them with the results.**

| Measure | Proposed target | Why |
|---|---|---|
| Level, same text marked again | At least 90% of reads at the text's most common level, and no read more than one band from it | Same 90% standard. A learner sees one read, so a level that moves in more than 1 read of 10 can't be planned on |
| Criteria, same text | At least 85% of per-text ranges within 3 points /20 (Practice), 15 points /100 (Free), one band (Exam) | The app's own scale is 4 points per grade, so a range above 3 can cross a grade in a retry. 85% mirrors the 15% limit |
| Corrections, same text | Mean overlap of errors flagged between two reads at least 70% | Two reads each catching 90% of the same errors and adding a few of their own would overlap by about that |
| Errors caught | At least 90% of planted faults | The user's standard |
| False corrections | At most 15% of clean reads hold a false `kind=error`, and at most 15% of `kind=error` corrections on learner texts are wrong | The user's standard, read both ways, because on a clean text every flag is false and a per-flag share there means nothing |
| Level within one band of the reference | At least 90% of reads. Same level shown beside it, no pass rule | A band is wide and borders are disputed, so one band is the fair test |
| Across markers | At least 80% of marker pairs give a text the same level, and at least 95% within one band | A text should get one level. These become trivial once M.2 has one core, then the level tests above carry the load |

**How each is counted, fixed now.**

- **Level consistency:** on texts with at least 3 reads. Exam reads count per task. Activity's stored level is shown and marked as such, and its own measure is whether `overall` holds.
- **Correction overlap:** `kind=error` only. Two corrections match if the words of their `original` overlap by at least half of the shorter. Shown for texts with errors, A1 to B2, and separately for the rest. Exam has no corrections, so its row is "doesn't give any".
- **Caught, grammar kinds (agreement, tense, gender, accent):** a `kind=error` correction whose `original` contains the planted form and whose `corrected` contains the right one. `kind=suggestion`, or an error without the right fix, is shown as "seen" and isn't a catch.
- **Caught, register and connector:** any correction of either kind, or `connectorAudit`, or a criterion's text, quoting the planted form. Softer on purpose, as these are judgement calls. So on these kinds the catch doesn't check the fix.
- **Caught, Exam:** a criterion's feedback or evidence, or the summary, quoting the planted form. That's generous: it can't check the fix since Exam gives none, and a quote may be praise, so I read every such quote by hand and count praise as a miss.
- **What's scored where:** Practice all 6 kinds plus off-task. Exam the same. Free: agreement, tense, gender, accent, connector, with register shown and not scored, because it's told to respect the text's own voice. Activity: the 4 grammar kinds, with the rest shown and not scored, because its prompt says not to judge connectors or register unless asked.
- **Off-task caught:** Practice: a requirement that isn't `met` and names the fixed words for that copy. Exam: criterion or summary text naming them with a fault, read by hand.
- **False corrections:** every `kind=error` on a clean text and every one outside the planted spots of a planted copy goes to the panel. **False** if both judges say the original is correct French. **Disputed** if they split. The verdict uses false only, and false plus disputed is shown beside it. If the judges find a real error in a "clean" text, that isn't a false correction, and I'll say my text was wrong. Exam can't be counted this way and gets a hand read.
- **Wrong corrections on learner texts:** up to 25 `kind=error` corrections per marker from the level set and samples, seeded, go to the panel. Wrong means the original is correct, or the fix is itself wrong.
- **Failed reads** are stated and aren't counted either way.

## Level reference, how solid each is

1. **Published samples: the only outside reference, and small.** Each is a paper from the exam of that level. So a mark above that level isn't clearly wrong, especially at 24.5/25 at A1 and B1. School-age learners on DELF tasks, not TCF. My own transcription from handwriting. No C1. **Within one band is the fair test.** 12 reads per marker, so at most 1 of 12 off, and reads of one text aren't independent: the real sample is 6 texts.
2. **AI panel: Fable and Opus,** blind, one read of one file, on the 18 invented texts and the 6 samples, so the samples also show how far to trust the panel. Reference: the level both give. If they differ, a marker's level counts as a match if it equals either, and for within one band if it's within one of either. **That's an AI reference, not a human one.**
3. **The level I wrote each text to: weakest, and circular,** since I'm the same model family as one judge. Shown only, never scored.

Direction is shown too: on average, do markers rate above or below the reference?

## Usefulness: my own reading

The first read of each marker on `A2-2`, `B1-1` and `B2-2`, and the exam candidates that hold them. For each: are the corrections right, can a B1 learner understand the explanations, are the next steps about this text or could they fit any text? One reader, me, who knows the key.

## Panel

Fable and Opus through the Agent tool, `Explore`, model set, told to read only one file, about 55k tokens each, once. The file holds the texts under neutral ids in a shuffled order, and the corrections to rule on. No levels, origin, plants or marker names. The key stays in `sealed\`, which the judges aren't given. Sol only if it would change a result: then one file and a ready-to-paste prompt for the manager. No Gemini.

## What this can't show, stated now

- 18 invented texts and 6 samples are few. It can show large gaps and fails, not fine differences. A marker can pass here and still fail on another kind of text.
- Faults I planted may be easier or harder than real ones, and 4 faults in about 120 words is denser than a good learner's text and sparser than a weak one's.
- The clean texts are clean by my word and the panel's.
- The panel and the markers are all AIs. They could share a blind spot, and no human has rated these except the sample's own markers.
- This runs on Luna at the app's settings, on the 1848d27e prompts. Nothing here tells how another provider marks.
- Activity is measured on one mission, whereas real missions are narrower.
- TCF tasks and short samples only. No TEF, and oral isn't touched.

## Change during the run, before scoring or reading any reply (8 Nov 2026)

After 57 reads I had looked at call counts only. **Activity took about 2.3 calls a read, the others about 1,** so all 234 reads would take about 300 calls, over the hard stop of 260. No reply has been read or scored. The hard stop stays. The rest of the run now reads Practice, Free and Exam first, then Activity, with planted copies first, then the simple set, then the level set, until 260. So Activity may lose level-set reads, and I'll state how many. That many repairs is itself a finding to trace.
