import type { SampleState } from "./data";
import CleanHome from "./CleanHome";

const states: SampleState[] = ["normal", "plein", "fini", "vide", "sansmot", "sansnews"];

/**
 * Chunk 12.12, round 4: one clean home page. The word of the day and the schedule lead, and the
 * rest stays quiet below them. `?state=normal|plein|fini|vide|sansmot|sansnews`.
 * Nothing here is wired to the live page.
 */
export default async function CleanHomePage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string }>;
}) {
  const { state } = await searchParams;
  return <CleanHome state={states.includes(state as SampleState) ? (state as SampleState) : "normal"} />;
}
