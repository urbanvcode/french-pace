import { Suspense } from "react";
import PatternsView from "@/components/answer-analysis/PatternsView";

/** Mes tendances: results by target across finished attempts. `?days=&format=` hold the filters. */
export default function PatternsPage() {
  return (
    <Suspense fallback={null}>
      <PatternsView />
    </Suspense>
  );
}
