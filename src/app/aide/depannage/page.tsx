// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import HelpHome from "@/components/help/HelpHome";
import PageWash from "@/components/ui/PageWash";

export const metadata = { title: "Dépannage · Aide · FrenchPace" };

/** A symptom, then what to do. */
export default function Page() {
  return (
    <>
      <PageWash />
      <HelpHome room="fix" />
    </>
  );
}
