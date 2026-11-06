import { z } from "zod";
import { cefr } from "@/lib/schemas";
import { saveAudio } from "@/lib/ingestion/audio-uploader";
import { createLessonFromSource } from "@/lib/ingestion/lesson-from-source";
import { resolveSource, type SourceInput } from "@/lib/ingestion/sources";
import { resolveSourceInJob } from "@/lib/ingestion/source-job";
import { engineFor } from "@/lib/generation/flags";
import { failure, jsonBody } from "@/lib/http";
export const runtime = "nodejs";
export async function POST(req: Request) {
  try {
    let input: SourceInput;
    let level = "B1";
    let primarySkill: "listening" | "reading" | "writing" = "reading";
    let exam: "tcf" | "tef" | "general" | undefined;
    if (req.headers.get("content-type")?.includes("multipart/form-data")) {
      if (Number(req.headers.get("content-length") || 0) > 27 * 1024 * 1024)
        throw new Error("Upload limit is 25 MB.");
      const form = await req.formData();
      const file = form.get("audio");
      if (!(file instanceof File)) throw new Error("Choose an audio file.");
      const rawText = z
        .string()
        .max(60000)
        .parse(form.get("rawText") || "");
      level = cefr.parse(form.get("level") || "B1");
      primarySkill = z
        .enum(["listening", "reading", "writing"])
        .parse(form.get("skill") || "listening");
      exam = z
        .enum(["tcf", "tef", "general"])
        .optional()
        .parse(form.get("exam") || undefined);
      input = {
        kind: "upload",
        title: z
          .string()
          .min(1)
          .max(300)
          .parse(form.get("title") || file.name),
        text: rawText,
        audioUrl: await saveAudio(file),
      };
    } else {
      const b = z
        .object({
          type: z.enum(["rfi", "youtube", "website", "text"]),
          url: z.string().max(3000).optional(),
          title: z.string().max(300).default("French text"),
          rawText: z.string().max(60000).default(""),
          level: cefr.default("B1"),
          skill: z.enum(["listening", "reading", "writing"]).default("reading"),
          exam: z.enum(["tcf", "tef", "general"]).optional(),
        })
        .parse(await jsonBody(req));
      level = b.level;
      primarySkill = b.skill;
      exam = b.exam;
      input =
        b.type === "text"
          ? { kind: "text", title: b.title, text: b.rawText }
          : { kind: b.type === "website" ? "article" : b.type, url: b.url || "" };
    }
    // Links are fetched in a job (yt-dlp included) once the link-lesson recipe is on v2.
    const source =
      engineFor("link-lesson") === "v2" && input.kind !== "text" && input.kind !== "upload"
        ? await resolveSourceInJob(input)
        : await resolveSource(input);
    const lesson = await createLessonFromSource(source, { level, skill: primarySkill, exam });
    return Response.json({
      id: lesson.id,
      warning: source.warnings.length ? source.warnings.join(" ") : undefined,
    });
  } catch (e) {
    return failure(e);
  }
}
