// Chunk 7.2, on a copy of a real database only. Run with FRENCHPREP_TEST_MODE=1 and
// FRENCHPREP_TEST_ROOT and FRENCHPREP_TEST_DATABASE_URL pointing at that copy.
// Fills each waiting lesson by parts, with made-up rows and one part failing, then retries it.
// Prints what changed: sentences must not, and no other lesson may.
import { db } from "../src/lib/db";
import { saveAnalysisByParts } from "../src/lib/lessons";

const stored = async () => {
  const lessons = await db.lesson.findMany({
    orderBy: { id: "asc" },
    include: { sentences: { orderBy: { orderIndex: "asc" } }, vocabularies: { orderBy: { id: "asc" } }, connectors: { orderBy: { id: "asc" } }, quizQuestions: { orderBy: { id: "asc" } } },
  });
  return new Map(lessons.map((l) => [l.id, l]));
};
const before = await stored();
const waiting = [...before.values()].filter((l) => l.analysisStatus === "pending");
for (const lesson of waiting) {
  const first = lesson.sentences[0].frenchText.slice(0, 60);
  const analysis = (connector: string) => ({
    cefrLevel: lesson.cefrLevel,
    sentences: lesson.sentences.map((s) => ({ frenchText: s.frenchText, englishText: `English for ${s.orderIndex}.` })),
    vocabularies: [{ french: "essai", english: "test", partOfSpeech: "nom", cefrLevel: "B1", contextSentence: first, notes: "" }],
    connectors: [{ connector: "mais", category: connector, explanation: "Essai.", register: "courant" }],
    quizQuestions: ["Un", "Deux", "Trois"].map((name) => ({
      questionFrench: `${name} ?`,
      optionA: `${name} A`, optionB: `${name} B`, optionC: `${name} C`, optionD: `${name} D`,
      correctOption: "A", targetSkill: "detail", cefrLevel: "B1", explanation: "Essai.", evidence: first,
      distractorNotes: { A: "a", B: "b", C: "c", D: "d" },
    })),
  });
  const failed = await saveAnalysisByParts(lesson.id, analysis("not-a-category"));
  const middle = (await stored()).get(lesson.id)!;
  const retried = await saveAnalysisByParts(lesson.id, analysis("opposition"));
  const after = (await stored()).get(lesson.id)!;
  const shape = (l: typeof lesson) => JSON.stringify(l.sentences.map(({ id, orderIndex, frenchText, startTimeMs, endTimeMs }) => ({ id, orderIndex, frenchText, startTimeMs, endTimeMs })));
  console.log({
    lesson: lesson.id,
    sentences: lesson.sentences.length,
    afterFailure: failed,
    afterRetry: retried,
    sentenceIdsTextAndTimingUnchanged: shape(lesson) === shape(middle) && shape(lesson) === shape(after),
    translated: after.sentences.filter((s) => s.englishText).length,
    questionsUntouchedByRetry: JSON.stringify(middle.quizQuestions) === JSON.stringify(after.quizQuestions),
  });
}
const after = await stored();
const others = [...before.keys()].filter((id) => !waiting.some((l) => l.id === id));
console.log({ otherLessons: others.length, otherLessonsUnchanged: others.filter((id) => JSON.stringify(before.get(id)) === JSON.stringify(after.get(id))).length });
console.log({ partRowsOnOtherLessons: await db.lessonPart.count({ where: { lessonId: { in: others } } }) });
await db.$disconnect();
