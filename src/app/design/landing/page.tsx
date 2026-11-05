import LandingToday from "./LandingToday";

export default async function LandingSample({
  searchParams,
}: {
  searchParams: Promise<{ skill?: string }>;
}) {
  const { skill } = await searchParams;
  return <LandingToday skill={skill === "listening" ? "listening" : "reading"} />;
}
