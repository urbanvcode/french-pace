// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import HelpHome from "@/components/help/HelpHome";
import PageWash from "@/components/ui/PageWash";

export const metadata = { title: "Glossaire et raccourcis · Aide · FrenchPace" };

/** The words the app uses, and the keys that do things. */
export default function Page() {
  return (
    <>
      <PageWash />
      <HelpHome room="terms" />
    </>
  );
}
