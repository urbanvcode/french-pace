// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { loadLabLesson } from "@/lib/grammar-lab/store";
import { publicLabLesson } from "@/lib/grammar-lab/schema";
import LabReader from "@/components/grammar-lab/LabReader";
export const dynamic = "force-dynamic";
export default async function GrammarLabLesson({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ revision?: string }>;
}) {
  const [{ id }, search] = await Promise.all([params, searchParams]);
  const [record, current] = await Promise.all([
    loadLabLesson(id, search.revision),
    loadLabLesson(id),
  ]);
  if (!record || !current) notFound();
  const revisions = await db.grammarLabRevision.findMany({
    where: { lessonId: id },
    orderBy: { number: "desc" },
    select: { id: true, number: true, createdAt: true },
  });
  return (
    <LabReader
      key={record.revisionId}
      record={{ ...record, lesson: publicLabLesson(record.lesson) }}
      isCurrent={current.revisionId === record.revisionId}
      revisions={
        revisions.length
          ? revisions.map((r) => ({
              ...r,
              createdAt: r.createdAt.toISOString(),
            }))
          : [{ id: record.revisionId, number: 1, createdAt: record.createdAt }]
      }
    />
  );
}
