// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import LegalPage from "@/components/help/LegalPage";
import PageWash from "@/components/ui/PageWash";

export const metadata = {
  title: "Conditions d'utilisation · FrenchPace",
};

/** Conditions d'utilisation, in French or English: the same text as the repository's Markdown file. */
export default function Page() {
  return (
    <>
      <PageWash />
      <LegalPage doc="conditions" />
    </>
  );
}
