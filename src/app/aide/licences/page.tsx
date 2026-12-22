// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import HelpLegal from "@/components/help/HelpLegal";
import { helpNotices } from "@/lib/server/help-files";
import PageWash from "@/components/ui/PageWash";

export const metadata = { title: "Licences des autres · Aide · FrenchPace" };

/** What FrenchPace owes to others, from the notices shipped with it. */
export default async function Page() {
  return (
    <>
      <PageWash />
      <HelpLegal page="others" notices={await helpNotices()} />
    </>
  );
}
