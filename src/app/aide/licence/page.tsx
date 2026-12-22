// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import HelpLegal from "@/components/help/HelpLegal";
import PageWash from "@/components/ui/PageWash";

export const metadata = { title: "La licence · Aide · FrenchPace" };

/** The licence in three gestures, with the way to its full text. */
export default function Page() {
  return (
    <>
      <PageWash />
      <HelpLegal page="licence" />
    </>
  );
}
