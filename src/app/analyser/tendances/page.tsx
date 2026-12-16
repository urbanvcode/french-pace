// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { Suspense } from "react";
import PageWash from "@/components/ui/PageWash";
import PatternsView from "@/components/answer-analysis/PatternsView";

/** Mes tendances: results by target across finished attempts. `?days=&format=` hold the filters. */
export default function PatternsPage() {
  return (
    <>
      <PageWash />
      <Suspense fallback={null}>
        <PatternsView />
      </Suspense>
    </>
  );
}
