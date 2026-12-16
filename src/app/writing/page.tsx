// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import WritingEditor from "@/components/writing/WritingEditor";
import SkillLanding from "@/components/landing/SkillLanding";
import { getSkillLanding } from "@/lib/server/skill-landing";

export const dynamic = "force-dynamic";

/**
 * Expression écrite. With `?prompt=` it is that exercise's editor (12.5 rebuilds it); otherwise the
 * landing (12.2): the draft or next exercise, ways to start one, and the library. `?lesson=` keeps
 * to the exercises made from one lesson.
 */
export default async function Writing({
  searchParams,
}: {
  searchParams: Promise<{ lesson?: string; prompt?: string; mode?: string }>;
}) {
  const search = await searchParams;
  const [prompts, history, total] = await Promise.all([
    db.writingPrompt.findMany({
      where: {
        generated: true,
        ...(search.lesson ? { lessonId: search.lesson } : {}),
      },
      orderBy: { createdAt: "desc" },
    }),
    db.writingSubmission.findMany({
      where: { promptId: search.prompt || "", prompt: { generated: true } },
      take: 20,
      orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
    }),
    db.writingSubmission.count({
      where: { promptId: search.prompt || "", prompt: { generated: true } },
    }),
  ]);
  const showExercise = Boolean(search.prompt && prompts.some((prompt) => prompt.id === search.prompt));
  if (showExercise)
    return (
      <WritingEditor
        key={search.prompt}
        prompts={prompts}
        initialId={search.prompt!}
        history={history.map((item) => ({ ...item, submittedAt: item.submittedAt.toISOString() }))}
        total={total}
      />
    );
  const { items } = await getSkillLanding("writing", { lessonId: search.lesson });
  const lesson = search.lesson
    ? await db.lesson.findUnique({ where: { id: search.lesson }, select: { title: true } })
    : null;
  return <SkillLanding skill="writing" items={items} scope={lesson ? `Exercices de « ${lesson.title} »` : undefined} />;
}
