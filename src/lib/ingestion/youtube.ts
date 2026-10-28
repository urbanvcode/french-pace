import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, readFile, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { audioDir, transcribeAudio } from "./audio-uploader";
import { dataPath } from "@/lib/runtime-paths";
const exec = promisify(execFile);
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
export async function fetchYoutube(value: string) {
  const id = youtubeId(value),
    url = `https://www.youtube.com/watch?v=${id}`;
  const name = randomUUID();
  await mkdir(audioDir, { recursive: true });
  const dir = dataPath("temp", name);
  await mkdir(dir, { recursive: true });
  const bin = process.env.YT_DLP_PATH || "yt-dlp";
  const run = (args: string[]) =>
    exec(
      bin,
      [
        "--ignore-config",
        "--no-playlist",
        "--socket-timeout",
        "20",
        ...args,
        "--",
        url,
      ],
      { timeout: 180000, maxBuffer: 8 * 1024 * 1024, windowsHide: true },
    );
  try {
    const { stdout } = await run(["--dump-single-json", "--skip-download"]);
    const meta = JSON.parse(stdout);
    if (meta.duration > 1800)
      throw new Error("Please choose a video shorter than 30 minutes.");
    await run([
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
    const sub = (await readdir(dir)).find((x) => x.endsWith(".json3"));
    let rawText = "";
    let segments: { text: string; startTimeMs: number; endTimeMs: number }[] =
      [];
    if (sub) {
      const data = JSON.parse(await readFile(path.join(dir, sub), "utf8"));
      segments = (data.events || [])
        .filter((e: { segs?: unknown[] }) => e.segs?.length)
        .map(
          (e: {
            tStartMs: number;
            dDurationMs: number;
            segs: { utf8: string }[];
          }) => ({
            text: e.segs
              .map((s) => s.utf8)
              .join("")
              .replace(/\n/g, " ")
              .trim(),
            startTimeMs: e.tStartMs,
            endTimeMs: e.tStartMs + e.dDurationMs,
          }),
        )
        .filter((s: { text: string }) => s.text);
      for (let i = 0; i < segments.length - 1; i++)
        segments[i].endTimeMs = Math.min(
          segments[i].endTimeMs,
          segments[i + 1].startTimeMs,
        );
      segments = segments.filter((s) => s.endTimeMs > s.startTimeMs);
      rawText = segments.map((s) => s.text).join(" ");
    }
    let audioUrl: string | undefined;
    let warning: string | undefined;
    try {
      await run([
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
      audioUrl = `/api/audio/${name}.mp3`;
    } catch {
      warning =
        "Audio download was unavailable. Use the source video alongside the transcript, or upload an audio file.";
    }
    let timingSource = segments.length ? "captions" : "none";
    if (!rawText && audioUrl) {
      const t = await transcribeAudio(audioUrl);
      rawText = t.rawText;
      segments = t.segments;
      timingSource = t.timingSource;
    }
    if (!rawText)
      throw new Error(
        "No French captions or transcribable audio available. Paste a transcript or upload audio.",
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
    if (e instanceof Error && "code" in e && e.code === "ENOENT")
      throw new Error(
        "YouTube import needs yt-dlp and FFmpeg. See Settings for setup, or paste a transcript.",
      );
    if (e instanceof Error && !("stderr" in e)) throw e;
    throw new Error(
      "YouTube could not be imported. The video may restrict downloads; paste a transcript or upload audio instead.",
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
