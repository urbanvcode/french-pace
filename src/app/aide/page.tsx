// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import HelpCenter from "@/components/help/HelpCenter";
import PageWash from "@/components/ui/PageWash";
import appPackage from "../../../package.json";

export const metadata = { title: "Aide · FrenchPrep" };

/** Aide: help in French or English, the tour to replay, the licence and updates. */
export default function AidePage() {
  return (
    <>
      <PageWash />
      <HelpCenter version={appPackage.version} />
    </>
  );
}
