// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { Metadata } from "next";
import { connection } from "next/server";
import RevancheStudio from "@/components/atelier/RevancheStudio";
import { revancheOverview } from "@/lib/server/revanche";

export const metadata: Metadata = { title: "La Revanche" };

export default async function Revanche() {
  await connection();
  return <RevancheStudio initial={await revancheOverview()} />;
}
