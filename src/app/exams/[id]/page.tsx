// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { configSchema, publicUnits, type Unit } from "@/lib/competency-exam";
import type { AttemptState } from "@/lib/exam-attempt";
import CompetencyExamPlayer from "@/components/exams/CompetencyExamPlayer";
export const dynamic = "force-dynamic";
export default async function ExamPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ attempt?: string; view?: string }>;
}) {
  const { id } = await params,
    { attempt: attemptId, view } = await searchParams;
  const set = await db.practiceSession.findFirst({
    where: { id, kind: "competency_exam_set" },
  });
  if (!set) notFound();
  const meta = JSON.parse(set.metaJson!),
    config = configSchema.parse(meta.config),
    units: Unit[] = JSON.parse(set.questionsJson);
  const attempt = attemptId
    ? await db.practiceSession.findFirst({
        where: {
          id: attemptId,
          kind: "competency_exam_attempt",
          reference: id,
        },
      })
    : null;
  const initial = attempt
    ? {
        sessionId: attempt.id,
        state: JSON.parse(attempt.metaJson!) as AttemptState,
        serverNow: Date.now(),
        ...(attempt.status === "completed"
          ? { review: publicUnits(units, true) }
          : {}),
      }
    : undefined;
  return (
    <>
      <CompetencyExamPlayer
        key={view === "overview" ? "overview" : attemptId || "resume"}
        forceOverview={view === "overview"}
        setId={id}
        config={config}
        units={publicUnits(units)}
        title={meta.title}
        initial={view === "overview" ? undefined : initial}
      />
    </>
  );
}
