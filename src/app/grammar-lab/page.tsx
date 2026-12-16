// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { Metadata } from "next";
import LabWorkspace from "@/components/grammar-lab/LabWorkspace";
import { readLabShelf } from "@/lib/grammar-lab/history";
import { LAB_DEMOS } from "@/lib/grammar-lab/fixtures";
import { categoryForFamilies } from "@/lib/grammar-lab/catalogue";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Grammaire Lab · FrenchPace",
  robots: { index: false, follow: false },
};
export default async function GrammarLab() {
  return (
    <LabWorkspace
      initialShelf={await readLabShelf()}
      references={LAB_DEMOS.map((d) => ({
        id: d.id,
        title: d.lesson.plan.title,
        level: d.lesson.plan.level,
        category: categoryForFamilies(d.lesson.plan.families),
      }))}
    />
  );
}
