// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, readFile, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { audioDir } from "./audio-uploader";
import { transcribe } from "./transcriber";
import { mergeCaptionSegments } from "./sources/segments";
import { dataPath } from "@/lib/runtime-paths";
const exec = promisify(execFile);

/** Runs yt-dlp with these arguments. The default spawns the real program. */
export type YtDlpRunner = (
  args: string[],
  options: { signal?: AbortSignal },
) => Promise<{ stdout: string }>;
const realYtDlp: YtDlpRunner = (args, { signal }) =>
  exec(process.env.YT_DLP_PATH || "yt-dlp", args, {
    timeout: 180000,
    maxBuffer: 8 * 1024 * 1024,
    windowsHide: true,
    signal,
  });
const override = globalThis as typeof globalThis & { frenchprepYtDlp?: YtDlpRunner };
/** Test seam: replaces yt-dlp with a recorded one. Pass null to go back to the real program. */
export function useYtDlpRunner(runner: YtDlpRunner | null) {
  if (runner) override.frenchprepYtDlp = runner;
  else delete override.frenchprepYtDlp;
}
/** First in the message when a video has no French captions and its audio can't be turned into a transcript. */
export const NO_CAPTIONS = "Cette vidéo n’a pas de sous-titres français.";
export function youtubeId(value: string) {
  const u = new URL(value);
  if (u.protocol !== "https:" || u.username || u.password || u.port)
    throw new Error("Use an HTTPS YouTube link.");
  let id: string | null = null;
  if (u.hostname === "youtu.be") id = u.pathname.slice(1);
  else if (
    ["youtube.com", "www.youtube.com", "m.youtube.com"].includes(u.hostname)
  )
    id =
      u.searchParams.get("v") ||
      u.pathname.match(/^\/(?:shorts|embed)\/([\w-]+)$/)?.[1] ||
      null;
  if (!id || !/^[-\w]{11}$/.test(id))
    throw new Error("Enter a valid YouTube video link.");
  return id;
}
/** Sound cues and music notes that captions carry ("[Musique]", "[Applaudissements]", "♪") are not speech. */
export function stripCaptionNoise(text: string) {
  return text
    .replace(/\[[^\]\n]{1,40}\]/gu, " ")
    .replace(/[♪♫♬]+/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

type CaptionMeta = { language?: unknown; subtitles?: unknown; automatic_captions?: unknown };
/**
 * The one French caption track to download, from the video's metadata: a person's captions first
 * (`fr`, or a regional `fr-CA`), then YouTube's own recognition of the French speech (`fr-orig`).
 * Plain `fr` among the automatic captions is a machine translation unless the video is in French,
 * so it counts only when the video's language says French (or says nothing). Asking for every
 * `fr*` track also asks for the translated ones, and YouTube answers those with 429, which made
 * a good download fail. `null` means the video has no French captions; `undefined` that the
 * metadata doesn't say (the request then stays open to `fr` and `fr-orig`).
 */
export function pickCaptionTrack(meta: CaptionMeta): string[] | null | undefined {
  const keys = (value: unknown) => (value && typeof value === "object" ? Object.keys(value) : null);
  const human = keys(meta.subtitles);
  const auto = keys(meta.automatic_captions);
  if (!human && !auto) return undefined;
  const regional = /^fr-[A-Za-z]{2}$/u;
  const person = human?.find((key) => key === "fr") ?? human?.find((key) => regional.test(key));
  if (person) return [person];
  if (auto?.includes("fr-orig")) return ["fr-orig"];
  const language = typeof meta.language === "string" ? meta.language.toLowerCase() : "";
  if (auto?.includes("fr") && (!language || language.startsWith("fr"))) return ["fr"];
  return null;
}
/** The caption file to read: the track asked for, in the order asked, else whatever French file there is. */
export function chooseCaptionFile(files: string[], tracks: string[]) {
  const json = files.filter((file) => file.endsWith(".json3")).sort();
  for (const track of tracks) {
    const file = json.find((name) => name.endsWith(`.${track}.json3`));
    if (file) return file;
  }
  return json[0];
}

/** The cues of a json3 caption file as timed text. One cue is often a few words. */
export function parseCaptionEvents(events: unknown) {
  type Event = { tStartMs?: number; dDurationMs?: number; segs?: { utf8?: string }[] };
  const cues = ((Array.isArray(events) ? events : []) as Event[])
    .filter((e) => e.segs?.length)
    .map((e) => {
      const startTimeMs = Number(e.tStartMs) || 0;
      return {
        text: stripCaptionNoise(
          (e.segs ?? [])
            .map((s) => s.utf8 ?? "")
            .join("")
            .replace(/\n/g, " "),
        ),
        startTimeMs,
        endTimeMs: startTimeMs + (Number(e.dDurationMs) || 0),
      };
    })
    .filter((s) => s.text);
  // A cue with no duration lasts until the next one begins.
  for (let i = 0; i < cues.length; i++)
    if (cues[i].endTimeMs <= cues[i].startTimeMs && i + 1 < cues.length)
      cues[i].endTimeMs = Math.max(cues[i].startTimeMs, cues[i + 1].startTimeMs);
  return cues;
}
export async function fetchYoutube(value: string, options: { signal?: AbortSignal } = {}) {
  const id = youtubeId(value),
    url = `https://www.youtube.com/watch?v=${id}`;
  const name = randomUUID();
  await mkdir(audioDir, { recursive: true });
  const dir = dataPath("temp", name);
  await mkdir(dir, { recursive: true });
  const runner = override.frenchprepYtDlp ?? realYtDlp;
  const run = (args: string[]) =>
    runner(
      [
        "--ignore-config",
        "--no-playlist",
        "--socket-timeout",
        "20",
        ...args,
        "--",
        url,
      ],
      { signal: options.signal },
    );
  try {
    const { stdout } = await run(["--dump-single-json", "--skip-download"]);
    const meta = JSON.parse(stdout);
    if (meta.duration > 1800)
      throw new Error("Cette vidéo dure plus de 30 minutes. Choisissez une vidéo plus courte, ou collez le texte de la leçon.");
    // Captions and audio don't depend on each other, so they download together. The audio
    // is optional: if it fails the lesson still works from the captions.
    // Only the one track wanted is asked for (see pickCaptionTrack); none when the video has no French captions.
    const track = pickCaptionTrack(meta);
    const downloadCaptions = () =>
      track === null
        ? Promise.resolve({ stdout: "" })
        : run([
            "--skip-download",
            "--write-subs",
            "--write-auto-subs",
            "--sub-langs",
            (track ?? ["fr", "fr-orig"]).join(","),
            "--sub-format",
            "json3",
            "-o",
            path.join(dir, "captions"),
          ]);
    const downloadAudio = () =>
      run([
        "-f",
        "bestaudio",
        "--max-filesize",
        "25M",
        "--extract-audio",
        "--audio-format",
        "mp3",
        "--ffmpeg-location",
        process.env.FFMPEG_PATH || "ffmpeg",
        "-o",
        path.join(audioDir, `${name}.%(ext)s`),
      ]);
    const [captionsDone, audioDone] = await Promise.allSettled([
      downloadCaptions(),
      downloadAudio(),
    ]);
    if (options.signal?.aborted) throw options.signal.reason;
    // A caption file that arrived is enough: a failure on one more track must not lose it.
    const sub = chooseCaptionFile(await readdir(dir), track ?? ["fr", "fr-orig"]);
    if (captionsDone.status === "rejected" && !sub) throw captionsDone.reason;
    let rawText = "";
    let segments: { text: string; startTimeMs: number; endTimeMs: number }[] =
      [];
    if (sub) {
      const data = JSON.parse(await readFile(path.join(dir, sub), "utf8"));
      segments = mergeCaptionSegments(parseCaptionEvents(data.events));
      rawText = segments.map((s) => s.text).join(" ");
    }
    let audioUrl: string | undefined;
    let warning: string | undefined;
    if (audioDone.status === "fulfilled") audioUrl = `/api/audio/${name}.mp3`;
    else
      warning =
        "Audio download was unavailable. Use the source video alongside the transcript, or upload an audio file.";
    let timingSource = segments.length ? "captions" : "none";
    if (!rawText && audioUrl) {
      const t = await transcribe({ audioUrl, signal: options.signal });
      if (t.status !== "ok") {
        if (t.status === "failed") console.error("[youtube] audio transcription failed", t.error);
        // Reaching here means the video has no French captions; the note says what the connection could not do.
        throw new Error(`${NO_CAPTIONS} ${t.note}`);
      }
      rawText = t.rawText;
      segments = t.segments;
      timingSource = t.timingSource;
    }
    if (!rawText)
      throw new Error(
        "Cette vidéo n’a ni sous-titres français ni audio que l’on puisse transcrire. Collez le texte de la leçon ou importez un fichier audio.",
      );
    return {
      title: meta.title || "YouTube lesson",
      sourceUrl: url,
      sourceType: "youtube",
      rawText,
      audioUrl,
      durationSeconds: Math.round(meta.duration || 0),
      timingSource,
      segments,
      warning,
    };
  } catch (e) {
    // A failed import leaves no audio file behind: the lesson that would use it isn't made.
    await rm(path.join(audioDir, `${name}.mp3`), { force: true });
    if (e instanceof Error && "code" in e && e.code === "ENOENT")
      throw new Error(
        "L’importation YouTube demande des outils qui ne sont pas installés sur cet ordinateur. Collez le texte de la leçon pour continuer.",
      );
    if (e instanceof Error && !("stderr" in e)) throw e;
    throw new Error(
      "Cette vidéo YouTube n’a pas pu être importée : elle limite peut-être les téléchargements. Collez le texte de la leçon ou importez un fichier audio.",
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
