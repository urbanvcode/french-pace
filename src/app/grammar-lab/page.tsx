import type { Metadata } from "next";
import LabWorkspace from "@/components/grammar-lab/LabWorkspace";
import { readLabHistory } from "@/lib/grammar-lab/history";
import { LAB_DEMOS } from "@/lib/grammar-lab/fixtures";
import { categoryForFamilies } from "@/lib/grammar-lab/catalogue";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Grammaire Lab · FrenchPrep",
  robots: { index: false, follow: false },
};
export default async function GrammarLab({
  searchParams,
}: {
  searchParams: Promise<{ take?: string }>;
}) {
  const { take } = await searchParams;
  return (
    <LabWorkspace
      take={take === "a" || take === "b" ? take : undefined}
      initialHistory={await readLabHistory()}
      references={LAB_DEMOS.map((d) => ({
        id: d.id,
        title: d.lesson.plan.title,
        level: d.lesson.plan.level,
        category: categoryForFamilies(d.lesson.plan.families),
      }))}
    />
  );
}
