import { db } from "./db";
import { validateAnalysis } from "./schemas";
export async function saveAnalysis(id: string, input: unknown) {
  return db.$transaction(async (tx) => {
    const lesson = await tx.lesson.findUniqueOrThrow({
      where: { id },
      include: { sentences: { orderBy: { orderIndex: "asc" } } },
    });
    const a = validateAnalysis(input, lesson.rawText);
    const timed = lesson.sentences.filter((s) => s.startTimeMs !== null);
    const normalized = (s: string) => s.replace(/\s+/g, " ").trim();
    const sentences = a.sentences.map((s, i) => {
      const original = timed.find(
        (t) => normalized(t.frenchText) === normalized(s.frenchText),
      );
      return {
        ...s,
        orderIndex: i,
        startTimeMs: original?.startTimeMs ?? null,
        endTimeMs: original?.endTimeMs ?? null,
      };
    });
    await tx.sentence.deleteMany({ where: { lessonId: id } });
    await tx.vocabularyItem.deleteMany({
      where: { lessonId: id, saved: false },
    });
    await tx.lessonConnector.deleteMany({ where: { lessonId: id } });
    await tx.quizQuestion.deleteMany({ where: { lessonId: id } });
    await tx.lesson.update({
      where: { id },
      data: {
        analysisStatus: "ready",
        sentences: { create: sentences },
        vocabularies: { create: a.vocabularies },
        connectors: { create: a.connectors },
        quizQuestions: {
          create: a.quizQuestions.map(
            ({ evidence, distractorNotes, ...q }) => ({
              ...q,
              explanation: `${q.explanation}\n\n« ${evidence} »`,
              distractorNotes: JSON.stringify(distractorNotes),
            }),
          ),
        },
      },
    });
    return { id };
  });
}
