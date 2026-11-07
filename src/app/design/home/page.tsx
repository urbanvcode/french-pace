import { directions, type HomeDirection } from "./data";
import HomeSample from "./HomeSample";

/**
 * Chunk 12.12, round 2: three directions for the whole home page, for the user to pick from.
 * `?d=cap|journal|mosaique`, and `&bare=1` hides the sample's own picker, for screenshots.
 * Same data in all three; nothing here is wired to the live page.
 */
export default async function HomeSamplePage({
  searchParams,
}: {
  searchParams: Promise<{ d?: string; bare?: string }>;
}) {
  const { d, bare } = await searchParams;
  return (
    <HomeSample
      direction={directions.some((x) => x.id === d) ? (d as HomeDirection) : "cap"}
      bare={bare === "1"}
    />
  );
}
