import { z } from "zod";
import { db } from "@/lib/db";
import { cefr } from "@/lib/schemas";
import { fetchRfi } from "@/lib/ingestion/rfi";
import { fetchYoutube } from "@/lib/ingestion/youtube";
import { saveAudio } from "@/lib/ingestion/audio-uploader";
import { fetchArticle } from "@/lib/ingestion/article";
import { failure, jsonBody } from "@/lib/http";
export const runtime = "nodejs";
export async function POST(req: Request) {
  try {
    let data: {
      title: string;
      rawText: string;
      sourceType: string;
      audioUrl?: string;
      sourceUrl?: string;
      durationSeconds?: number;
      timingSource?: string;
      segments?: { text: string; startTimeMs: number; endTimeMs: number }[];
      warning?: string;
    };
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
      data = {
        title: z
          .string()
          .min(1)
          .max(300)
          .parse(form.get("title") || file.name),
        rawText,
        sourceType: "upload",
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
      data =
        b.type === "rfi"
          ? await fetchRfi(b.url || "")
          : b.type === "youtube"
            ? await fetchYoutube(b.url || "")
            : b.type === "website"
              ? await fetchArticle(b.url || "")
              : {
                  title: b.title || "French text",
                  rawText: b.rawText.trim(),
                  sourceType: "text",
                };
      if (!data.rawText.trim())
        throw new Error("Paste a French text to continue.");
    }
    if (data.rawText.length > 60000)
      throw new Error("Use a shorter lesson (up to 60,000 characters).");
    const { segments, warning, ...lessonData } = data;
    const lesson = await db.lesson.create({
      data: {
        title: lessonData.title,
        rawText: lessonData.rawText,
        sourceType: lessonData.sourceType,
        sourceUrl: lessonData.sourceUrl,
        audioUrl: lessonData.audioUrl,
        durationSeconds: lessonData.durationSeconds,
        timingSource: lessonData.timingSource,
        cefrLevel: level,
        primarySkill,
        ...(exam && primarySkill !== "writing"
          ? {
              tagsJson: JSON.stringify([
                exam === "general"
                  ? "Français général"
                  : `${exam.toUpperCase()} Canada`,
                primarySkill === "listening"
                  ? "Compréhension orale"
                  : "Compréhension écrite",
              ]),
            }
          : {}),
        sentences: segments?.length
          ? {
              create: segments.map((s, i) => ({
                orderIndex: i,
                frenchText: s.text,
                englishText: "",
                startTimeMs: s.startTimeMs,
                endTimeMs: s.endTimeMs,
              })),
            }
          : lessonData.rawText.trim()
            ? {
                create: lessonData.rawText
                  .split(/\n\s*\n+/)
                  .map((text) => text.trim())
                  .filter(Boolean)
                  .map((text, i) => ({
                    orderIndex: i,
                    frenchText: text,
                    englishText: "",
                    startTimeMs: null,
                    endTimeMs: null,
                  })),
              }
            : undefined,
      },
    });
    return Response.json({ id: lesson.id, warning });
  } catch (e) {
    return failure(e);
  }
}
