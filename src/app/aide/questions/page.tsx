// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { QuestionsPage } from "@/components/help/ReferencePages";
import PageWash from "@/components/ui/PageWash";

export const metadata = { title: "Questions fréquentes · Aide · FrenchPrep" };

/** Aide › Questions fréquentes: Every question, by topic. */
export default function Page() {
  return (
    <>
      <PageWash />
      <QuestionsPage />
    </>
  );
}
