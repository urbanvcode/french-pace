// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { TroubleshootingPage } from "@/components/help/ReferencePages";
import PageWash from "@/components/ui/PageWash";

export const metadata = { title: "Dépannage · Aide · FrenchPace" };

/** Aide › Dépannage: Symptom, then what to do. */
export default function Page() {
  return (
    <>
      <PageWash />
      <TroubleshootingPage />
    </>
  );
}
