import CreatorSamples from "./CreatorSamples";

/** 12.1 samples: two directions for « Créer une séance », for the user to pick. Nothing is created. */
export default async function CreatorSamplesPage({
  searchParams,
}: {
  searchParams: Promise<{ v?: string }>;
}) {
  const { v } = await searchParams;
  return <CreatorSamples start={v === "b" ? "b" : "a"} />;
}
