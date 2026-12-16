// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { GlossaryPage } from "@/components/help/ReferencePages";
import PageWash from "@/components/ui/PageWash";

export const metadata = {
  title: "Glossaire et raccourcis · Aide · FrenchPrep",
};

/** Aide › Glossaire et raccourcis: The app's words and keyboard keys. */
export default function Page() {
  return (
    <>
      <PageWash />
      <GlossaryPage />
    </>
  );
}
