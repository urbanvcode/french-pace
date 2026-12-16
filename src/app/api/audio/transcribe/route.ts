// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { existsSync, mkdirSync } from "node:fs";
import { unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { transcribeWithWorker } from "@/lib/server/asrWorker";
import { dataPath } from "@/lib/runtime-paths";

const tempDir = dataPath("audio", "tts", "temp");

export async function POST(req: Request) {
  let tempAudioPath: string | null = null;

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const language = (formData.get("language") as string) || "fr-FR";

    if (!file) {
      return NextResponse.json({ success: false, error: "No audio file provided" }, { status: 400 });
    }

    if (!existsSync(tempDir)) {
      mkdirSync(tempDir, { recursive: true });
    }

    // Determine extension
    const origName = file.name || "recording.webm";
    const ext = path.extname(origName) || ".webm";
    const baseId = `rec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    tempAudioPath = path.join(tempDir, `${baseId}${ext}`);

    // Write incoming audio blob to disk
    const buffer = Buffer.from(await file.arrayBuffer());
    await writeFile(tempAudioPath, buffer);

    const engine = (formData.get("engine") as string) || "nemotron";
    const model = (formData.get("model") as string) || "";
    const latencyMode = (formData.get("latencyMode") as string) || "realtime";
    const device = (formData.get("device") as string) || "gpu";

    const result = await transcribeWithWorker({ audio: tempAudioPath, engine, model, language, latencyMode, device });

    return NextResponse.json(result);
  } catch (error) {
    console.error("[Transcribe API Error]", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Transcription failed",
      },
      { status: 500 }
    );
  } finally {
    // Clean up temporary audio after the worker has completed the request.
    if (tempAudioPath && existsSync(tempAudioPath)) {
      unlink(tempAudioPath).catch(() => {});
    }
  }
}
