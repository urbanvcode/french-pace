// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { readFile } from "node:fs/promises";
import path from "node:path";
import { examAssetDir } from "@/lib/server/exam-audio";
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  const { name } = await params;
  if (!/^[a-f0-9-]{36}\.(wav|svg|webm)$/.test(name))
    return new Response("Introuvable", { status: 404 });
  try {
    const bytes = await readFile(path.join(examAssetDir, name));
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": name.endsWith("svg")
          ? "image/svg+xml"
          : name.endsWith("webm")
            ? "audio/webm"
            : "audio/wav",
        "Cache-Control": "private, max-age=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Introuvable", { status: 404 });
  }
}
