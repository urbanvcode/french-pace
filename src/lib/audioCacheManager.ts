// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, statSync, unlinkSync } from "node:fs";
import { readFile, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { dataPath } from "@/lib/runtime-paths";

export type CacheTier = "vocab" | "dynamic";

export interface CacheStats {
  totalBytes: number;
  totalFiles: number;
  vocabBytes: number;
  vocabFiles: number;
  dynamicBytes: number;
  dynamicFiles: number;
  quotaBytes: number;
  quotaPercent: number;
  byEngine: Record<string, { bytes: number; files: number }>;
}

const ROOT_TTS_DIR = dataPath("audio", "tts");
const VOCAB_DIR = path.join(ROOT_TTS_DIR, "vocab");
const DYNAMIC_DIR = path.join(ROOT_TTS_DIR, "dynamic");
const TEMP_DIR = path.join(ROOT_TTS_DIR, "temp");

// Maximum allowed disk space for dynamic conversation / sentence audio (300 MB)
export const DEFAULT_DYNAMIC_QUOTA_BYTES = 300 * 1024 * 1024;
// When quota is exceeded, prune down to 80% watermark (240 MB)
const WATERMARK_PERCENT = 0.8;

/**
 * Ensure all required cache directories exist.
 */
export function ensureCacheDirs(): void {
  if (!existsSync(ROOT_TTS_DIR)) mkdirSync(ROOT_TTS_DIR, { recursive: true });
  if (!existsSync(VOCAB_DIR)) mkdirSync(VOCAB_DIR, { recursive: true });
  if (!existsSync(DYNAMIC_DIR)) mkdirSync(DYNAMIC_DIR, { recursive: true });
  if (!existsSync(TEMP_DIR)) mkdirSync(TEMP_DIR, { recursive: true });
}

/**
 * Determine cache tier based on explicit flag or text characteristics.
 * Single words, vocabulary terms, or short phrases (<= 80 chars) go to pinned "vocab".
 * Longer multi-sentence drills, tutor chat, or paragraphs go to "dynamic".
 */
export function determineCacheTier(text: string, isVocabParam?: boolean | string | null): CacheTier {
  if (isVocabParam === true || isVocabParam === "true") {
    return "vocab";
  }
  const clean = text.trim();
  // Short dictionary entries without sentence breaks are pinned
  if (clean.length <= 80 && !clean.includes("\n") && (clean.match(/[.!?]/g) || []).length <= 1) {
    return "vocab";
  }
  return "dynamic";
}

export interface CacheKeyParams {
  engine: string;
  voice?: string;
  speed?: number;
  device?: string;
  text: string;
  exaggeration?: number;
  cfgWeight?: number;
  language?: string;
}

/**
 * Generates a stable deterministic hash for TTS parameters and text.
 */
export function generateCacheHash(params: CacheKeyParams): string {
  const parts = [
    params.engine.toLowerCase(),
    (params.voice || "").toLowerCase(),
    (params.speed || 1.0).toFixed(2),
    (params.device || "auto").toLowerCase(),
    params.language || "fr",
    typeof params.exaggeration === "number" ? params.exaggeration.toFixed(2) : "def",
    typeof params.cfgWeight === "number" ? params.cfgWeight.toFixed(2) : "def",
    params.text.trim().toLowerCase(),
  ];
  return createHash("sha256").update(parts.join("::")).digest("hex").slice(0, 32);
}

/**
 * Resolve target file path for a cache entry.
 * Format: data/audio/tts/{tier}/{engine}_{hash}.{ext}
 */
export function getTieredFilePath(
  tier: CacheTier,
  engine: string,
  hash: string,
  ext: "wav" | "mp3"
): string {
  ensureCacheDirs();
  const dir = tier === "vocab" ? VOCAB_DIR : DYNAMIC_DIR;
  return path.join(dir, `${engine}_${hash}.${ext}`);
}

/**
 * Check if audio already exists in either the tiered cache or legacy flat directory.
 */
export function findExistingCachedFile(
  tier: CacheTier,
  engine: string,
  hash: string,
  ext: "wav" | "mp3"
): string | null {
  ensureCacheDirs();
  // 1. Check primary tiered path
  const tieredPath = getTieredFilePath(tier, engine, hash, ext);
  if (existsSync(tieredPath)) {
    return tieredPath;
  }

  // 2. Check opposite tier (e.g., if previously generated under dynamic but requested as vocab)
  const altTier: CacheTier = tier === "vocab" ? "dynamic" : "vocab";
  const altTieredPath = getTieredFilePath(altTier, engine, hash, ext);
  if (existsSync(altTieredPath)) {
    return altTieredPath;
  }

  // 3. Backward compatibility: check legacy flat path (data/audio/tts/{hash}.{ext})
  const legacyFlatPath = path.join(ROOT_TTS_DIR, `${hash}.${ext}`);
  if (existsSync(legacyFlatPath)) {
    return legacyFlatPath;
  }

  return null;
}

/**
 * Enforce LRU quota on the dynamic audio cache directory.
 * Runs asynchronously in the background so it never blocks HTTP responses.
 */
export async function enforceDynamicQuota(
  maxBytes: number = DEFAULT_DYNAMIC_QUOTA_BYTES
): Promise<{ evictedFiles: number; freedBytes: number }> {
  ensureCacheDirs();
  try {
    const entries = readdirSync(DYNAMIC_DIR, { withFileTypes: true });
    let totalBytes = 0;
    const fileStats: Array<{ fullPath: string; size: number; accessTime: number }> = [];

    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const fullPath = path.join(DYNAMIC_DIR, entry.name);
      try {
        const s = statSync(fullPath);
        totalBytes += s.size;
        fileStats.push({
          fullPath,
          size: s.size,
          accessTime: Math.max(s.atimeMs, s.mtimeMs),
        });
      } catch {
        // file could have been removed concurrently
      }
    }

    if (totalBytes <= maxBytes) {
      return { evictedFiles: 0, freedBytes: 0 };
    }

    // Sort ascending: oldest accessed files first
    fileStats.sort((a, b) => a.accessTime - b.accessTime);

    const targetBytes = Math.floor(maxBytes * WATERMARK_PERCENT);
    let freedBytes = 0;
    let evictedFiles = 0;

    for (const item of fileStats) {
      if (totalBytes - freedBytes <= targetBytes) break;
      try {
        await unlink(item.fullPath);
        freedBytes += item.size;
        evictedFiles += 1;
      } catch (err) {
        console.warn(`[AudioCacheManager] Failed to evict file ${item.fullPath}:`, err);
      }
    }

    console.log(
      `[AudioCacheManager] LRU quota enforced: freed ${(freedBytes / 1024 / 1024).toFixed(
        2
      )} MB across ${evictedFiles} files.`
    );
    return { evictedFiles, freedBytes };
  } catch (err) {
    console.error("[AudioCacheManager] Error enforcing dynamic quota:", err);
    return { evictedFiles: 0, freedBytes: 0 };
  }
}

/**
 * Collect detailed cache storage statistics across all tiers and engines.
 */
export function getCacheStats(quotaBytes: number = DEFAULT_DYNAMIC_QUOTA_BYTES): CacheStats {
  ensureCacheDirs();

  let vocabBytes = 0;
  let vocabFiles = 0;
  let dynamicBytes = 0;
  let dynamicFiles = 0;
  const byEngine: Record<string, { bytes: number; files: number }> = {};

  const recordFile = (filename: string, size: number, isVocab: boolean) => {
    if (isVocab) {
      vocabBytes += size;
      vocabFiles += 1;
    } else {
      dynamicBytes += size;
      dynamicFiles += 1;
    }

    // Determine engine from filename prefix e.g. "kokoro_abc.wav" or "chatterbox_xyz.wav"
    const prefixMatch = filename.match(/^([a-z0-9]+)_/i);
    const engineKey = prefixMatch ? prefixMatch[1].toLowerCase() : "legacy";

    if (!byEngine[engineKey]) {
      byEngine[engineKey] = { bytes: 0, files: 0 };
    }
    byEngine[engineKey].bytes += size;
    byEngine[engineKey].files += 1;
  };

  // Inspect Vocab Tier
  if (existsSync(VOCAB_DIR)) {
    for (const f of readdirSync(VOCAB_DIR)) {
      try {
        const s = statSync(path.join(VOCAB_DIR, f));
        if (s.isFile()) recordFile(f, s.size, true);
      } catch {}
    }
  }

  // Inspect Dynamic Tier
  if (existsSync(DYNAMIC_DIR)) {
    for (const f of readdirSync(DYNAMIC_DIR)) {
      try {
        const s = statSync(path.join(DYNAMIC_DIR, f));
        if (s.isFile()) recordFile(f, s.size, false);
      } catch {}
    }
  }

  // Legacy flat files in root tts dir
  if (existsSync(ROOT_TTS_DIR)) {
    for (const f of readdirSync(ROOT_TTS_DIR)) {
      if (f === "vocab" || f === "dynamic" || f === "temp") continue;
      try {
        const s = statSync(path.join(ROOT_TTS_DIR, f));
        if (s.isFile()) recordFile(f, s.size, false);
      } catch {}
    }
  }

  const totalBytes = vocabBytes + dynamicBytes;
  const totalFiles = vocabFiles + dynamicFiles;
  const quotaPercent = Math.min(100, Math.round((dynamicBytes / quotaBytes) * 100));

  return {
    totalBytes,
    totalFiles,
    vocabBytes,
    vocabFiles,
    dynamicBytes,
    dynamicFiles,
    quotaBytes,
    quotaPercent,
    byEngine,
  };
}

export interface PruneOptions {
  action: "clear_dynamic" | "clear_inactive_engines" | "purge_all";
  activeEngine?: string;
}

/**
 * Execute targeted user-requested cache pruning.
 */
export async function pruneCache(options: PruneOptions): Promise<{ removed: number; freedBytes: number }> {
  ensureCacheDirs();
  let removed = 0;
  let freedBytes = 0;

  const deleteFile = async (p: string) => {
    try {
      const s = await stat(p);
      await unlink(p);
      freedBytes += s.size;
      removed += 1;
    } catch {}
  };

  if (options.action === "clear_dynamic") {
    // Clear only dynamic sentences / tutor chat, preserving pinned vocab
    if (existsSync(DYNAMIC_DIR)) {
      for (const f of readdirSync(DYNAMIC_DIR)) {
        await deleteFile(path.join(DYNAMIC_DIR, f));
      }
    }
    // Also clear legacy files
    for (const f of readdirSync(ROOT_TTS_DIR)) {
      if (f === "vocab" || f === "dynamic" || f === "temp") continue;
      await deleteFile(path.join(ROOT_TTS_DIR, f));
    }
  } else if (options.action === "clear_inactive_engines" && options.activeEngine) {
    const active = options.activeEngine.toLowerCase();
    // Delete files not belonging to the active engine in dynamic cache
    if (existsSync(DYNAMIC_DIR)) {
      for (const f of readdirSync(DYNAMIC_DIR)) {
        if (!f.toLowerCase().startsWith(`${active}_`)) {
          await deleteFile(path.join(DYNAMIC_DIR, f));
        }
      }
    }
  } else if (options.action === "purge_all") {
    // Purge everything including vocab
    if (existsSync(VOCAB_DIR)) {
      for (const f of readdirSync(VOCAB_DIR)) {
        await deleteFile(path.join(VOCAB_DIR, f));
      }
    }
    if (existsSync(DYNAMIC_DIR)) {
      for (const f of readdirSync(DYNAMIC_DIR)) {
        await deleteFile(path.join(DYNAMIC_DIR, f));
      }
    }
    if (existsSync(ROOT_TTS_DIR)) {
      for (const f of readdirSync(ROOT_TTS_DIR)) {
        if (f === "vocab" || f === "dynamic" || f === "temp") continue;
        await deleteFile(path.join(ROOT_TTS_DIR, f));
      }
    }
  }

  return { removed, freedBytes };
}
