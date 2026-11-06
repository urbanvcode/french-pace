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
/** The cues of a json3 caption file as timed text. One cue is often a few words. */
export function parseCaptionEvents(events: unknown) {
  type Event = { tStartMs?: number; dDurationMs?: number; segs?: { utf8?: string }[] };
  const cues = ((Array.isArray(events) ? events : []) as Event[])
    .filter((e) => e.segs?.length)
    .map((e) => {
      const startTimeMs = Number(e.tStartMs) || 0;
      return {
        text: (e.segs ?? [])
          .map((s) => s.utf8 ?? "")
          .join("")
          .replace(/\n/g, " ")
          .trim(),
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
      throw new Error("Please choose a video shorter than 30 minutes.");
    // Captions and audio don't depend on each other, so they download together. The audio
    // is optional: if it fails the lesson still works from the captions.
    const downloadCaptions = () =>
      run([
        "--skip-download",
        "--write-subs",
        "--write-auto-subs",
        "--sub-langs",
        "fr.*,fr",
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
    if (captionsDone.status === "rejected") throw captionsDone.reason;
    const sub = (await readdir(dir)).find((x) => x.endsWith(".json3"));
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
        throw new Error(t.note);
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
