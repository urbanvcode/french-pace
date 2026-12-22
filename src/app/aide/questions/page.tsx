// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import HelpHome from "@/components/help/HelpHome";
import PageWash from "@/components/ui/PageWash";

export const metadata = { title: "Questions fréquentes · Aide · FrenchPace" };

/** Every question, by subject; `#id` opens one. */
export default function Page() {
  return (
    <>
      <PageWash />
      <HelpHome room="questions" />
    </>
  );
}
