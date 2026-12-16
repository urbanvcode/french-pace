// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { dailyFrenchTurnCount, parseDailyFrenchAnswers } from "@/lib/daily-french";
import DailyFrenchHome, { type DailyHistoryRow } from "@/components/daily-french/DailyFrenchHome";

export const dynamic = "force-dynamic";
const PER_PAGE = 12;

export default async function DailyFrenchPage({ searchParams }: { searchParams: Promise<{ page?: string; q?: string; category?: string; level?: string }> }) {
  const query = await searchParams;
  const search = (query.q || "").trim().slice(0, 120);
  const category = (query.category || "Tous").trim().slice(0, 60);
  const level = ["A1", "A2", "B1", "B2", "C1", "C2"].includes(query.level || "") ? query.level! : "Tous";
  const where = {
    ...(category !== "Tous" ? { category } : {}),
    ...(level !== "Tous" ? { level } : {}),
    ...(search ? { OR: [
      { titleFrench: { contains: search } },
      { topic: { contains: search } },
      { settingFrench: { contains: search } },
    ] } : {}),
  };
  const count = await db.dailyConversation.count({ where });
  const pages = Math.max(1, Math.ceil(count / PER_PAGE));
  const page = Math.max(1, Math.min(pages, Number.parseInt(query.page || "1", 10) || 1));
  const [rows, categoryRows] = await Promise.all([
    db.dailyConversation.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
      include: {
        _count: { select: { attempts: true } },
        attempts: { orderBy: { updatedAt: "desc" }, take: 1 },
      },
    }),
    db.dailyConversation.findMany({ distinct: ["category"], orderBy: { category: "asc" }, select: { category: true } }),
  ]);
  const history: DailyHistoryRow[] = rows.map(row => {
    const latest = row.attempts[0];
    const answers = latest ? parseDailyFrenchAnswers(latest.answersJson) : {};
    const turnCount = dailyFrenchTurnCount(row.conversationJson);
    return {
      id: row.id,
      topic: row.topic,
      category: row.category,
      level: row.level,
      titleFrench: row.titleFrench,
      settingFrench: row.settingFrench,
      version: row.version,
      createdAt: row.createdAt.toISOString(),
      attemptCount: row._count.attempts,
      latestAttempt: latest ? { id: latest.id, currentTurn: latest.currentTurn, answered: Object.keys(answers).length, turnCount, completed: !!latest.completedAt, updatedAt: latest.updatedAt.toISOString() } : null,
    };
  });
  return <DailyFrenchHome history={history} page={page} pageCount={pages} totalCount={count} search={search} historyCategory={category} historyCategories={categoryRows.map(row => row.category)} historyLevel={level} />;
}
