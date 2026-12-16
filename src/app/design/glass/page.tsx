// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import GlassSample, { type GlassMode } from "./GlassSample";

export default async function GlassPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  const { mode } = await searchParams;
  const known: GlassMode =
    mode === "fallback" || mode === "none" || mode === "stress" ? mode : "auto";
  return <GlassSample mode={known} />;
}
