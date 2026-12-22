// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { Metadata } from "next";
import { connection } from "next/server";
import MistakesStudio from "@/components/mistakes/MistakesStudio";
import { mistakesOverview, seedMistakes } from "@/lib/server/mistakes";

export const metadata: Metadata = { title: "Mes erreurs" };

export default async function MesErreurs({ searchParams }: { searchParams: Promise<{ theme?: string }> }) {
  const { theme } = await searchParams;
  await connection();
  await seedMistakes();
  return <MistakesStudio initial={await mistakesOverview()} theme={typeof theme === "string" ? theme : undefined} />;
}
