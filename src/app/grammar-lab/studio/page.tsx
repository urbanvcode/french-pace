// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { Metadata } from "next";
import StudioViewer from "@/components/grammar-lab/StudioViewer";
import { grammarHome } from "@/lib/server/grammar-home";
export const metadata: Metadata = {
  title: "Grammar Studio · FrenchPace",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function GrammarStudio({ searchParams }: { searchParams: Promise<{ lesson?: string }> }) {
  return <StudioViewer home={(await searchParams).lesson ? null : await grammarHome()} />;
}
