// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { jsonBody, failure } from "@/lib/http";
import { generate, providers } from "@/lib/ai/client";
import { db } from "@/lib/db";
import { parseJson } from "@/lib/schemas";
import {
  ESSENTIAL_CATEGORIES,
  ESSENTIAL_TOPICS,
  essentialProgress,
  markEssentialLearned,
  openEssentialTopic,
  startEssentialSession,
  getEssentialTopic,
} from "@/lib/vocabulary-essentials";
import {
  abandonRevision,
  answerRevision,
  finishRevision,
  getRevisionSession,
  revisionReference,
} from "@/lib/revision";
import { essentialsResults } from "@/lib/server/essentials-results";

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const sessionId = params.get("sessionId");
    if (sessionId)
      return Response.json({
        session: await getRevisionSession(sessionId, true),
      });

    const [progress, active] = await Promise.all([
      essentialProgress(),
      db.practiceSession.findFirst({
        where: { reference: revisionReference, status: "in_progress" },
        orderBy: { createdAt: "desc" },
        select: { id: true, kind: true },
      }),
    ]);
    const activeSession =
      active?.kind === "essentials"
        ? await getRevisionSession(active.id, true)
        : null;
    return Response.json({
      categories: ESSENTIAL_CATEGORIES,
      topics: ESSENTIAL_TOPICS.map(({ drills, ...topic }) => ({
        ...topic,
        drillCount: drills.length,
      })),
      progress,
      activeSession,
      otherRevisionActive: !!active && active.kind !== "essentials",
    });
  } catch (error) {
    return failure(error);
  }
}

async function queuedPOST(request: Request) {
  try {
    const body = await jsonBody(request);
    const action = z.string().parse(body?.action);
    if (action === "openTopic") {
      const input = z
        .object({ action: z.literal("openTopic"), topicId: z.string().min(1) })
        .parse(body);
      return Response.json({
        progress: await openEssentialTopic(input.topicId),
      });
    }
    if (action === "markLearned") {
      const input = z
        .object({
          action: z.literal("markLearned"),
          topicId: z.string().min(1),
          learned: z.boolean(),
        })
        .parse(body);
      return Response.json({
        progress: await markEssentialLearned(input.topicId, input.learned),
      });
    }
    if (action === "generateExamples") {
      const input = z
        .object({
          action: z.literal("generateExamples"),
          topicId: z.string().min(1),
          provider: z.enum(providers).default("manual"),
          response: z.string().max(100000).optional(),
          avoid: z.array(z.string().trim().min(1).max(240)).max(20).optional(),
        })
        .parse(body);
      const topic = getEssentialTopic(input.topicId);
      if (!topic)
        return Response.json({ error: "Notion introuvable." }, { status: 404 });
      const terms = topic.terms.map((term) => term.french);
      const avoidExamples = [
        ...new Set([
          ...(input.avoid || []),
          ...topic.examples.map((example) => example.french),
        ]),
      ];
      const prompt = `Écris exactement trois nouvelles phrases naturelles en français, niveau ${topic.level}, sur le thème « ${topic.title} ». Chaque phrase doit utiliser au moins un mot ou groupe de mots de cette liste (garde les formes correctes selon le contexte) : ${terms.join(", ")}. Évite de reprendre ou paraphraser ces exemples déjà vus : ${avoidExamples.join(" | ")}. Les phrases doivent être différentes les unes des autres, utiles dans la vie réelle, sans liste de mots ni phrase artificielle. Donne une traduction anglaise fidèle. Retourne uniquement ce JSON : {"examples":[{"french":"...","english":"..."},{"french":"...","english":"..."},{"french":"...","english":"..."}]}`;
      if (input.provider === "manual" && !input.response)
        return Response.json({ prompt });
      const schema = z.object({
        examples: z
          .array(
            z.object({
              french: z.string().trim().min(8).max(240),
              english: z.string().trim().min(5).max(300),
            }),
          )
          .length(3),
      });
      const generated = schema.parse(
        parseJson(
          input.response ??
            (await generate(input.provider, prompt, { feature: "vocabulary-essentials", task: "study-content" })),
        ),
      );
      const normalizedTerms = terms.map((term) =>
        term
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .split(/[^a-z0-9]+/)
          .filter(
            (word) =>
              word.length > 3 &&
              ![
                "une",
                "les",
                "des",
                "aux",
                "avec",
                "dans",
                "pour",
                "sous",
                "sur",
                "chez",
                "entre",
              ].includes(word),
          ),
      );
      const examples = generated.examples.map((example) => ({
        ...example,
        audio: example.french,
      }));
      if (
        examples.some((example) => {
          const sentence = example.french
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase();
          return !normalizedTerms.some((words) =>
            words.some((word) => sentence.includes(word)),
          );
        })
      )
        throw new Error(
          "Les phrases proposées doivent réutiliser les mots de cette notion. Réessayez.",
        );
      return Response.json({ examples });
    }
    if (action === "start") {
      const input = z
        .object({
          action: z.literal("start"),
          topicId: z.string().min(1),
          source: z.enum(["curated", "ai"]),
          count: z.number().int().min(1).max(20).default(5),
          provider: z.enum(providers).default("manual"),
          response: z.string().max(150000).optional(),
        })
        .parse(body);
      return Response.json(await startEssentialSession(input));
    }
    if (action === "answer") {
      const input = z
        .object({
          action: z.literal("answer"),
          sessionId: z.string().min(1),
          questionId: z.string().min(1),
          answer: z.number().int().min(0).max(3),
        })
        .parse(body);
      const result = await answerRevision(input);
      return Response.json({
        ...result,
        session: await getRevisionSession(input.sessionId, true),
      });
    }
    if (action === "finish") {
      const input = z
        .object({ action: z.literal("finish"), sessionId: z.string().min(1) })
        .parse(body);
      const result = await finishRevision(input.sessionId);
      return Response.json({
        ...result,
        session: await getRevisionSession(input.sessionId, true),
        // The review and the keys, now that the session is over.
        results: await essentialsResults(input.sessionId),
      });
    }
    if (action === "close") {
      const input = z
        .object({ action: z.literal("close"), sessionId: z.string().min(1) })
        .parse(body);
      return Response.json(await abandonRevision(input.sessionId));
    }
    throw new Error("Action inconnue pour les repères essentiels.");
  } catch (error) {
    return failure(error);
  }
}

export const POST = withAIQueue("Vocabulaire", queuedPOST);
