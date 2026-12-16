// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { transcriptionAvailable } from "@/lib/ingestion/transcriber";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** What the creator may promise: right now, can an audio file be turned into text on its own? */
export async function GET() {
  return Response.json({ transcription: transcriptionAvailable() });
}
