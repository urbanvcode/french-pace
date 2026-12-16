// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { existsSync, mkdirSync } from "node:fs";
import { readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { synthesizeWithWorker } from "@/lib/server/ttsWorker";
import { frenchPronunciationVoice, normalizeSpeechText, speechInputText } from "@/lib/speech-text";
import {
  determineCacheTier,
  enforceDynamicQuota,
  findExistingCachedFile,
  generateCacheHash,
  getTieredFilePath,
} from "@/lib/audioCacheManager";
import { dataPath } from "@/lib/runtime-paths";

const ttsDir = dataPath("audio", "tts");
const tempDir = path.join(ttsDir, "temp");
export const maxDuration = 1800;

function splitIntoChunks(text: string, maxLen = 180): string[] {
  if (text.length <= maxLen) return [text];

  const sentences = text.match(/[^.!?;\n]+[.!?;\n]+|[^.!?;\n]+$/g) || [text];
  const chunks: string[] = [];
  let current = "";

  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;

    if (current.length + trimmed.length + 1 <= maxLen) {
      current = current ? `${current} ${trimmed}` : trimmed;
    } else {
      if (current) chunks.push(current);
      if (trimmed.length > maxLen) {
        const words = trimmed.split(/\s+/);
        let sub = "";
        for (const w of words) {
          if (sub.length + w.length + 1 <= maxLen) {
            sub = sub ? `${sub} ${w}` : w;
          } else {
            if (sub) chunks.push(sub);
            sub = w;
          }
        }
        current = sub;
      } else {
        current = trimmed;
      }
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

async function generateGoogleTTS(text: string, filePath: string): Promise<Buffer> {
  const chunks = splitIntoChunks(text);
  const buffers: Buffer[] = [];

  for (const chunk of chunks) {
    const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=fr&q=${encodeURIComponent(chunk)}`;
    const upstream = await fetch(ttsUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      },
    });

    if (!upstream.ok) {
      throw new Error(`Google TTS upstream failed: ${upstream.statusText}`);
    }

    const arrayBuffer = await upstream.arrayBuffer();
    buffers.push(Buffer.from(arrayBuffer));
  }

  const combined = Buffer.concat(buffers);
  await writeFile(filePath, combined);
  return combined;
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const originalText = normalizeSpeechText(searchParams.get("text") || "");
    const text = speechInputText(originalText, searchParams.get("lang") || "fr");
    if (!text || text.length > 3000) {
      return new Response("Missing or text too long (max 3000 chars)", { status: 400 });
    }

    const engine = (searchParams.get("engine") || "edge").toLowerCase();
    const requestedVoice = searchParams.get("voice") || (engine === "edge" ? "fr-FR-RemyMultilingualNeural" : "");
    const language = searchParams.get("lang") || "fr";
    const voice = engine === "edge" ? frenchPronunciationVoice(requestedVoice, text, language) : requestedVoice;
    const speed = parseFloat(searchParams.get("speed") || "1.0") || 1.0;
    const device = (searchParams.get("device") || "auto").toLowerCase();
    const isVocab = searchParams.get("vocab") === "true";
    const exaggeration = searchParams.has("exaggeration")
      ? parseFloat(searchParams.get("exaggeration")!)
      : undefined;
    const cfgWeight = searchParams.has("cfgWeight")
      ? parseFloat(searchParams.get("cfgWeight")!)
      : undefined;

    if (!existsSync(tempDir)) {
      mkdirSync(tempDir, { recursive: true });
    }

    // Determine extension based on engine format
    const isWav = engine === "piper" || engine === "kokoro" || engine === "chatterbox" || engine.startsWith("qwen-");
    const ext: "wav" | "mp3" = isWav ? "wav" : "mp3";
    const contentType = isWav ? "audio/wav" : "audio/mpeg";

    // 1. Determine storage tier: pinned vocabulary vs managed dynamic conversation
    const tier = determineCacheTier(text, isVocab);

    // 2. Generate deterministic cache key
    const hash = generateCacheHash({
      engine,
      // Older Windows workers decoded accented UTF-8 text as the system code
      // page. Regenerate those entries rather than replaying corrupted speech.
      voice: `${voice === "chatterbox-fr-celine" ? `${voice}:fr-reference-v2` : voice}:utf8-v1${engine === "edge" ? ":locale-v1" : ""}`,
      speed,
      device,
      language,
      exaggeration,
      cfgWeight,
      text,
    });

    // Helper to calculate duration for WAV files
    const getWavDuration = (buf: Buffer): number | undefined => {
      if (isWav && buf.length >= 44 && buf.toString("ascii", 0, 4) === "RIFF") {
        const byteRate = buf.readUInt32LE(28);
        if (byteRate > 0) return (buf.length - 44) / byteRate;
      }
      return undefined;
    };

    // 3. Check for existing cached file (across tier, alt-tier, and legacy flat folder)
    const existingFile = findExistingCachedFile(tier, engine, hash, ext);
    if (existingFile) {
      const buffer = await readFile(existingFile);
      const calculatedDuration = getWavDuration(buffer);
      return new Response(new Uint8Array(buffer), {
        headers: {
          "Content-Type": contentType,
          "Content-Length": String(buffer.byteLength),
          "Accept-Ranges": "bytes",
          "Cache-Control": "public, max-age=31536000, immutable",
          "X-TTS-Engine": engine,
          "X-TTS-Model": engine === "chatterbox" ? "multilingual-fr" : engine,
          "X-TTS-Language": language,
          "X-TTS-Tier": tier,
          "X-TTS-Cached": "true",
          ...(calculatedDuration ? { "X-TTS-Duration": calculatedDuration.toFixed(3) } : {}),
        },
      });
    }

    // Determine destination path for newly synthesized file
    const targetFilePath = getTieredFilePath(tier, engine, hash, ext);

    // 4. If Google web TTS was specifically chosen
    if (engine === "google") {
      const googleBuffer = await generateGoogleTTS(text, targetFilePath);
      return new Response(new Uint8Array(googleBuffer), {
        headers: {
          "Content-Type": "audio/mpeg",
          "Content-Length": String(googleBuffer.byteLength),
          "Accept-Ranges": "bytes",
          "Cache-Control": "public, max-age=31536000, immutable",
          "X-TTS-Engine": "google",
          "X-TTS-Tier": tier,
          "X-TTS-Cached": "false",
        },
      });
    }

    // 5. Invoke Neural Python Engine (Chatterbox, Kokoro, Piper, Edge)
    const tempTextFile = path.join(tempDir, `req_${hash}_${Date.now()}.txt`);
    await writeFile(tempTextFile, text, "utf-8");

    try {
      const workerResult = await synthesizeWithWorker({ text, engine, voice, speed, device, language, exaggeration, cfgWeight, output: targetFilePath });
      if (workerResult.success !== true) throw new Error(String(workerResult.error || "Speech synthesis failed"));

      if (existsSync(targetFilePath)) {
        // Asynchronously enforce quota on dynamic cache in background without blocking response
        if (tier === "dynamic") {
          enforceDynamicQuota().catch((err) =>
            console.warn("[TTS] Dynamic quota background error:", err)
          );
        }

        const audioBuffer = await readFile(targetFilePath);
        const calculatedDuration = getWavDuration(audioBuffer);
        return new Response(new Uint8Array(audioBuffer), {
          headers: {
            "Content-Type": contentType,
            "Content-Length": String(audioBuffer.byteLength),
            "Accept-Ranges": "bytes",
            "Cache-Control": "public, max-age=31536000, immutable",
            "X-TTS-Engine": engine,
            "X-TTS-Model": engine === "chatterbox" ? "multilingual-fr" : engine,
            "X-TTS-Language": language,
            "X-TTS-Tier": tier,
            "X-TTS-Cached": "false",
            ...(calculatedDuration ? { "X-TTS-Duration": calculatedDuration.toFixed(3) } : {}),
          },
        });
      }
      throw new Error("TTS script exited cleanly but output file was not found.");
    } catch (engineErr) {
      if (engine.startsWith("qwen-")) {
        const message = engineErr instanceof Error ? engineErr.message : "Qwen3-TTS could not start.";
        return Response.json({ error: message }, { status: 503 });
      }
      console.warn(`[TTS] ${engine} failed, falling back to Google TTS:`, engineErr);
      // Fallback to Google Web TTS
      const fallbackFile = getTieredFilePath(tier, "google-fallback", hash, "mp3");
      const fallbackBuffer = await generateGoogleTTS(text, fallbackFile);
      return new Response(new Uint8Array(fallbackBuffer), {
        headers: {
          "Content-Type": "audio/mpeg",
          "Content-Length": String(fallbackBuffer.byteLength),
          "Accept-Ranges": "bytes",
          "Cache-Control": "no-store",
          "X-TTS-Engine": "google-fallback",
          "X-TTS-Tier": tier,
          "X-TTS-Cached": "false",
        },
      });
    } finally {
      // Clean up temporary text file
      if (existsSync(tempTextFile)) {
        unlink(tempTextFile).catch(() => {});
      }
    }
  } catch (err) {
    console.error("[TTS Route Error]", err);
    return new Response("Internal error", { status: 500 });
  }
}
