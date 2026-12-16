// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { generate, providers } from "@/lib/ai/client";
import { cefr, parseJson } from "@/lib/schemas";
import { failure, jsonBody } from "@/lib/http";

const resultSchema = z.object({
  themes: z.array(z.string().trim().min(3).max(100)).min(4).max(8),
});

async function queuedPOST(request: Request) {
  try {
    const body = z
      .object({
        skill: z.enum(["listening", "reading", "writing", "speaking"]),
        level: cefr,
        exam: z.enum(["tcf", "tef", "general"]),
        task: z.string().max(30).optional(),
        provider: z.enum(providers),
        recent: z.array(z.string().max(100)).max(10).default([]),
      })
      .parse(await jsonBody(request));
    if (body.provider === "manual") {
      throw new Error(
        "Choisissez un fournisseur automatique pour générer des thèmes.",
      );
    }

    const oralFormat =
      body.exam === "tcf"
        ? body.task === "task1"
          ? "un entretien dirigé de 2 minutes : axes concrets sur lesquels un examinateur peut poser des questions personnelles progressives (parcours, travail ou études, habitudes, loisirs, projets)"
          : body.task === "task2"
            ? "une interaction où le candidat doit obtenir des renseignements précis dans une situation quotidienne"
            : "une question de société pour défendre un point de vue avec arguments, exemples et nuance"
        : body.exam === "tef"
          ? body.task === "sectionA"
            ? "un appel après une petite annonce pour recueillir des renseignements précis"
            : "une proposition quotidienne à défendre pour convaincre un proche"
          : body.task === "opinion"
            ? "une question ouverte pour défendre un point de vue argumenté"
            : "un échange de la vie quotidienne avec des rôles clairs";
    const formatInstruction =
      body.skill === "speaking"
        ? `Format oral sélectionné : ${oralFormat}. Propose des situations ou questions plausibles pour s'entraîner à cette tâche. Pour la tâche 1 du TCF, propose des axes d'entretien et des questions typiques, pas des sujets de débat ni des scénarios de téléphone.`
        : `Propose des thèmes qui conviennent à une activité de ${body.skill}.`;
    const prompt = `Propose 6 thèmes précis et variés pour une activité de ${body.skill} niveau ${body.level}, parcours ${body.exam.toUpperCase()}. ${formatInstruction} Ils doivent ressembler aux formats et sujets fréquents des examens de français pour adultes au Canada, sans prétendre reproduire un sujet officiel. Évite ces thèmes récemment pratiqués : ${JSON.stringify(body.recent)}. Chaque proposition est un thème court et concret, idéalement moins de 12 mots. Retourne uniquement {"themes":["..."]}.`;
    return Response.json(
      resultSchema.parse(parseJson(await generate(body.provider, prompt, { feature: "lesson-themes" }))),
    );
  } catch (error) {
    return failure(error);
  }
}

export const POST = withAIQueue("Thèmes de leçon", queuedPOST);
