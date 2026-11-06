import { z } from "zod";
import { cefr } from "@/lib/schemas";
import { providers } from "@/lib/ai/client";
import { saveAudio } from "@/lib/ingestion/audio-uploader";
import { classifySourceInput } from "@/lib/ingestion/classify-source";
import { startLessonBuild, type NewLessonInput } from "@/lib/lesson-build";
import { learnerSourceMessage } from "@/lib/lesson-build-view";
import { engineFor } from "@/lib/generation/flags";
import { jsonBody } from "@/lib/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const options = z.object({
  level: cefr.default("B1"),
  skill: z.enum(["listening", "reading"]).default("reading"),
  exam: z.enum(["tcf", "tef", "general"]).optional(),
  // A manual exchange can't fill a lesson by itself: the creator keeps the older steps for it.
  provider: z.enum(providers).refine((value) => value !== "manual"),
  questionCount: z.number().int().min(1).max(30).optional(),
});

const reply = (error: string, status = 400) => Response.json({ error }, { status });

/**
 * One action for a link lesson (7.6): the lesson row is made and answered at once, and its
 * source, questions and other parts fill in from the server afterwards. Only with `link-lesson`
 * on `v2`; the older routes are untouched.
 */
export async function POST(req: Request) {
  if (engineFor("link-lesson") !== "v2") return reply("Cette création n’est pas disponible.", 404);
  try {
    let input: NewLessonInput;
    let parsed: z.infer<typeof options>;
    if (req.headers.get("content-type")?.includes("multipart/form-data")) {
      if (Number(req.headers.get("content-length") || 0) > 27 * 1024 * 1024)
        return reply("Le fichier est trop lourd : 25 Mo au maximum.");
      const form = await req.formData();
      const file = form.get("audio");
      if (!(file instanceof File)) return reply("Choisissez un fichier audio.");
      parsed = options.parse({
        level: form.get("level") || undefined,
        skill: form.get("skill") || undefined,
        exam: form.get("exam") || undefined,
        provider: form.get("provider"),
        questionCount: form.get("questionCount") ? Number(form.get("questionCount")) : undefined,
      });
      const text = z.string().max(60000).parse(form.get("text") || "");
      let audioUrl: string;
      try {
        audioUrl = await saveAudio(file);
      } catch {
        return reply("Ce fichier n’a pas pu être ajouté : choisissez un MP3, un WAV ou un M4A de 25 Mo au maximum.");
      }
      input = { kind: "upload", audioUrl, title: z.string().min(1).max(300).parse(form.get("title") || file.name), text };
    } else {
      const body = z.object({ value: z.string().max(60000) }).and(options).parse(await jsonBody(req));
      parsed = body;
      const guess = classifySourceInput(body.value);
      if (guess.kind === "empty") return reply("Collez un lien, un texte ou choisissez un fichier.");
      if (guess.kind === "text" && !guess.ready) return reply("Ce texte est trop court : collez un passage complet.");
      input = guess.kind === "link" ? { kind: "link", source: guess.source, url: guess.url } : { kind: "text", text: guess.text };
    }
    const id = await startLessonBuild(input, { level: parsed.level, skill: parsed.skill, exam: parsed.exam }, { provider: parsed.provider, questionCount: parsed.questionCount });
    return Response.json({ id });
  } catch (error) {
    console.error("[lessons/start]", error);
    return reply(learnerSourceMessage(error));
  }
}
