// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import {
  cancelLocalGeneration,
  localGenerationStatus,
} from "@/lib/ai/local-cli";
import { changeAIQueue } from "@/lib/ai/request-queue";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(localGenerationStatus());
}

export async function DELETE() {
  await changeAIQueue("stop");
  const cancelled = cancelLocalGeneration();
  return Response.json({ cancelled, ...localGenerationStatus() });
}
