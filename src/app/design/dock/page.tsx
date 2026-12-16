// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { directions, scenes, type Direction, type Scene } from "./content";
import DockSample from "./DockSample";

/**
 * U.1: directions for the queue, the sound player and the tutor's entry, for the user to pick from.
 * `?d=island|rail|shelf`, `&scene=idle|one|notice|several|details|history|settings|audio|popup|mini|hidden|moments`,
 * `&marks=drawn|lottie` for the ring and bars or the app's Perles, Goutte and Onde (both kept until
 * the user chooses), and `&bare=1` hides the sample's own picker, for screenshots.
 */
export default async function DockPage({
  searchParams,
}: {
  searchParams: Promise<{ d?: string; scene?: string; marks?: string; bare?: string }>;
}) {
  const { d, scene, marks, bare } = await searchParams;
  return (
    <DockSample
      direction={directions.some((x) => x.id === d) ? (d as Direction) : "island"}
      scene={scenes.some((x) => x.id === scene) ? (scene as Scene) : "several"}
      marks={marks === "lottie" ? "lottie" : "drawn"}
      bare={bare === "1"}
    />
  );
}
