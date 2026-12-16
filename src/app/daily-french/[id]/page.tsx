// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { dailyFrenchSchema, parseDailyFrenchAnswers } from "@/lib/daily-french";
import DailyFrenchConversation from "@/components/daily-french/DailyFrenchConversation";

export const dynamic = "force-dynamic";

export default async function DailyFrenchConversationPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ attemptId?: string; restart?: string }> }) {
  const [{ id }, search] = await Promise.all([params, searchParams]);
  const row = await db.dailyConversation.findUnique({ where: { id } });
  if (!row) notFound();
  let content;
  try { content = dailyFrenchSchema.parse(JSON.parse(row.conversationJson)); } catch { notFound(); }
  const attempt = search.attemptId ? await db.dailyConversationAttempt.findFirst({ where: { id: search.attemptId, conversationId: id } }) : null;
  return <DailyFrenchConversation conversation={{ id: row.id, topic: row.topic, category: row.category, level: row.level, version: row.version, titleFrench: row.titleFrench, settingFrench: row.settingFrench, objectiveFrench: row.objectiveFrench, createdAt: row.createdAt.toISOString(), content }} initialAttempt={attempt ? { id: attempt.id, answers: parseDailyFrenchAnswers(attempt.answersJson), currentTurn: attempt.currentTurn, completed: !!attempt.completedAt } : null} restartOnOpen={search.restart === "1"} />;
}
