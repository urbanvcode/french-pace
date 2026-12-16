// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import PartsSample from "./PartsSample";

/** T.3c: every part of a tutor reply. `?live=1` makes the buttons act; `?blocked=1` shows a refusal. */
export default async function TutorPartsPage({
  searchParams,
}: {
  searchParams: Promise<{ live?: string; blocked?: string }>;
}) {
  const { live, blocked } = await searchParams;
  return <PartsSample live={live === "1"} blocked={blocked === "1"} />;
}
