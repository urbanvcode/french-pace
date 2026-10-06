import {
  cancelLocalGeneration,
  localGenerationStatus,
} from "@/lib/ai/local-cli";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(localGenerationStatus());
}

export async function DELETE() {
  const cancelled = cancelLocalGeneration();
  return Response.json({ cancelled, ...localGenerationStatus() });
}
