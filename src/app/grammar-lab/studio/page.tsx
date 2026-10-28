import type { Metadata } from "next";
import StudioViewer from "@/components/grammar-lab/StudioViewer";
export const metadata: Metadata = {
  title: "Grammar Studio · FrenchPrep",
  robots: { index: false, follow: false },
};
export default function GrammarStudio() {
  return <StudioViewer />;
}
