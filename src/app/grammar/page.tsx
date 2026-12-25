// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import StudioViewer from "@/components/grammar-lab/StudioViewer";
import { grammarHome } from "@/lib/server/grammar-home";

export const metadata = { title: "Grammaire · FrenchPace" };

export const dynamic = "force-dynamic";

export default async function Grammar({ searchParams }: { searchParams: Promise<{ lesson?: string }> }) {
  return <StudioViewer home={(await searchParams).lesson ? null : await grammarHome()} />;
}
