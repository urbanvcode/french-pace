// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { Metadata } from "next";
import StudioViewer from "@/components/grammar-lab/StudioViewer";
export const metadata: Metadata = {
  title: "Grammar Studio · FrenchPace",
  robots: { index: false, follow: false },
};
export default function GrammarStudio() {
  return <StudioViewer />;
}
