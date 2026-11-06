import { z } from "zod";
import { providers } from "@/lib/ai/client";
import { addLessonText, readLessonBuild, startBuild, stopBuild } from "@/lib/lesson-build";
import { isPartStage, type BuildStage } from "@/lib/lesson-build-view";
import { engineFor } from "@/lib/generation/flags";
import { jsonBody } from "@/lib/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const reply = (error: string, status = 400) => Response.json({ error }, { status });

/** The live state of a lesson being built, for the page that shows it. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const view = await readLessonBuild((await params).id);
  return view ? Response.json(view) : reply("Cette leçon n’existe plus.", 404);
}

const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("stop") }),
  z.object({
    action: z.literal("retry"),
    /** One part, or every one that isn't done. */
    part: z.enum(["questions", "translations", "vocabulary", "connectors"]).optional(),
    provider: z.enum(providers).refine((value) => value !== "manual"),
    questionCount: z.number().int().min(1).max(30).optional(),
  }),
  z.object({
    action: z.literal("text"),
    text: z.string().trim().min(20).max(60000),
    provider: z.enum(providers).refine((value) => value !== "manual"),
    questionCount: z.number().int().min(1).max(30).optional(),
  }),
]);

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (engineFor("link-lesson") !== "v2") return reply("Cette action n’est pas disponible.", 404);
  const { id } = await params;
  try {
    const parsed = body.safeParse(await jsonBody(req));
    if (!parsed.success) return reply("Cette demande n’est pas valide.");
    const command = parsed.data;
    if (!(await readLessonBuild(id))) return reply("Cette leçon n’existe plus.", 404);
    if (command.action === "stop") {
      stopBuild(id);
    } else if (command.action === "text") {
      await addLessonText(id, command.text, { provider: command.provider, questionCount: command.questionCount });
    } else {
      // A retry asks only for what isn't done: the parts already done are never run again.
      const only: BuildStage[] | undefined = command.part && isPartStage(command.part) ? [command.part] : undefined;
      startBuild(id, { provider: command.provider, questionCount: command.questionCount }, only);
    }
    return Response.json(await readLessonBuild(id));
  } catch (error) {
    console.error("[lessons/build]", error);
    return reply(error instanceof Error && /[àâçéèêëîïôûùüœ’]/.test(error.message) ? error.message : "Cette action n’a pas abouti. Réessayez.");
  }
}
