import type { Metadata } from "next";
import LabWorkspace from "@/components/grammar-lab/LabWorkspace";
import { readLabHistory, readLabShelf } from "@/lib/grammar-lab/history";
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
  searchParams: Promise<{ history?: string }>;
}) {
  // Design takes for « Mes leçons », compared live with the user (12.11).
  const { history } = await searchParams;
  const library =
    history === "a" ? "shelves" : history === "b" ? "index" : undefined;
  return (
    <LabWorkspace
      initialHistory={await readLabHistory()}
      library={library}
      initialShelf={library ? await readLabShelf() : []}
      references={LAB_DEMOS.map((d) => ({
        id: d.id,
        title: d.lesson.plan.title,
        level: d.lesson.plan.level,
        category: categoryForFamilies(d.lesson.plan.families),
      }))}
    />
  );
}
