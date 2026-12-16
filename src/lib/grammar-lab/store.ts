// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "../db";
import { demoLesson, LAB_DEMOS, LAB_REFERENCES } from "./fixtures";
import {
  labLessonSchema,
  type GrammarLabLesson,
  type LabCheck,
  LAB_PROMPT_VERSION,
} from "./schema";

export type LabRecord = {
  id: string;
  revisionId: string;
  number: number;
  lesson: GrammarLabLesson;
  metadata: Record<string, unknown>;
  createdAt: string;
};
export async function loadLabLesson(
  id: string,
  revisionId?: string,
): Promise<LabRecord | null> {
  if (id.startsWith("studio:")) return null;
  const root = await db.grammarLabLesson.findUnique({ where: { id } });
  if (root) {
    const revision = await db.grammarLabRevision.findFirst({
      where: { id: revisionId || root.activeRevisionId || "", lessonId: id },
    });
    if (!revision) return null;
    return {
      id,
      revisionId: revision.id,
      number: revision.number,
      lesson: labLessonSchema.parse(JSON.parse(revision.contentJson)),
      metadata: JSON.parse(revision.metadataJson),
      createdAt: revision.createdAt.toISOString(),
    };
  }
  const demo = demoLesson(id);
  if (!demo || (revisionId && revisionId !== `${id}-v1`)) return null;
  return {
    id,
    revisionId: `${id}-v1`,
    number: 1,
    lesson: demo.lesson,
    metadata: {
      provider: "reference",
      promptVersion: LAB_PROMPT_VERSION,
      review: { approved: true, issues: [] },
      references: LAB_REFERENCES,
    },
    createdAt: "2026-10-25T00:00:00.000Z",
  };
}
export async function materializeLabDemo(id: string) {
  const demo = demoLesson(id);
  if (!demo) return;
  await db.$transaction(async (tx) => {
    await tx.grammarLabLesson.upsert({
      where: { id },
      create: {
        id,
        title: demo.lesson.plan.title,
        topic: demo.lesson.plan.topic,
        level: demo.lesson.plan.level,
        activeRevisionId: `${id}-v1`,
      },
      update: {},
    });
    await tx.grammarLabRevision.upsert({
      where: { id: `${id}-v1` },
      create: {
        id: `${id}-v1`,
        lessonId: id,
        number: 1,
        contentJson: JSON.stringify(demo.lesson),
        metadataJson: JSON.stringify({
          provider: "reference",
          promptVersion: LAB_PROMPT_VERSION,
          review: { approved: true, issues: [] },
          references: LAB_REFERENCES,
        }),
      },
      update: {},
    });
  });
}
export async function listLabLessons() {
  const roots = await db.grammarLabLesson.findMany({
    where: { NOT: { id: { startsWith: "studio:" } } },
    orderBy: { updatedAt: "desc" },
  });
  return [
    ...roots.map((r) => ({
      id: r.id,
      title: r.title,
      level: r.level,
      topic: r.topic,
      reference: !!demoLesson(r.id),
      updatedAt: r.updatedAt.toISOString(),
    })),
    ...LAB_DEMOS.filter((d) => !roots.some((r) => r.id === d.id)).map((d) => ({
      id: d.id,
      title: d.lesson.plan.title,
      level: d.lesson.plan.level,
      topic: d.lesson.plan.topic,
      reference: true,
      updatedAt: "2026-10-25T00:00:00.000Z",
    })),
  ];
}
export async function saveLabRevision(
  lesson: GrammarLabLesson,
  metadata: unknown,
  lessonId?: string,
  expectedRevisionId?: string,
) {
  labLessonSchema.parse(lesson);
  if (lessonId) await materializeLabDemo(lessonId);
  return db.$transaction(async (tx) => {
    const root = lessonId
      ? await tx.grammarLabLesson.findUnique({ where: { id: lessonId } })
      : await tx.grammarLabLesson.create({
          data: {
            title: lesson.plan.title,
            topic: lesson.plan.topic,
            level: lesson.plan.level,
          },
        });
    if (!root) throw new Error("Leçon introuvable.");
    if (lessonId && root.activeRevisionId !== expectedRevisionId)
      throw new Error(
        "Une autre version est devenue active. Rechargez avant de réessayer ; votre version précédente est conservée.",
      );
    const latest = await tx.grammarLabRevision.findFirst({
      where: { lessonId: root.id },
      orderBy: { number: "desc" },
      select: { number: true },
    });
    const revision = await tx.grammarLabRevision.create({
      data: {
        lessonId: root.id,
        number: (latest?.number || 0) + 1,
        contentJson: JSON.stringify(lesson),
        metadataJson: JSON.stringify(metadata),
      },
    });
    await tx.grammarLabLesson.update({
      where: { id: root.id },
      data: {
        title: lesson.plan.title,
        topic: lesson.plan.topic,
        level: lesson.plan.level,
        activeRevisionId: revision.id,
      },
    });
    return {
      id: root.id,
      revisionId: revision.id,
      number: revision.number,
      href: `/grammar-lab/${root.id}`,
    };
  });
}
export async function latestLabProgress(revisionId: string) {
  return db.grammarLabSession.findFirst({
    where: { revisionId, mode: "guided" },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
  });
}
export async function startLabSession(
  record: LabRecord,
  mode: "guided" | "practice",
  checks?: LabCheck[],
) {
  await materializeLabDemo(record.id);
  return db.grammarLabSession.create({
    data: {
      revisionId: record.revisionId,
      mode,
      stepId: record.lesson.plan.steps[0].id,
      checksJson: JSON.stringify(
        checks || record.lesson.steps.flatMap((s) => s.checks),
      ),
    },
  });
}
