import { z } from "zod";
import { db } from "@/lib/db";
import { generate, providers } from "@/lib/ai/client";
import { parseJson } from "@/lib/schemas";
import { failure, jsonBody } from "@/lib/http";
import {
  batchPrompt,
  examConfigSchema,
  makeBlueprint,
  validateUnit,
  type ExamUnit,
  type UnitPlan,
} from "@/lib/reading-exam";

export async function POST(request: Request) {
  try {
    const body = z
      .object({
        config: examConfigSchema,
        provider: z.enum(providers),
        draftId: z.string().optional(),
        response: z.string().max(500000).optional(),
        expectedUnits: z.number().int().nonnegative().optional(),
      })
      .parse(await jsonBody(request));
    let draft = body.draftId
      ? await db.practiceSession.findUnique({ where: { id: body.draftId } })
      : null;
    if (body.draftId && !draft)
      throw new Error("Cette génération n'existe plus. Recommencez une série.");
    if (draft?.kind === "reading_exam_set" && draft.reference)
      return Response.json({ id: draft.reference, done: true });
    if (draft && draft.kind !== "reading_exam_draft")
      throw new Error("Génération invalide.");
    if (!draft) {
      const plan = makeBlueprint(body.config);
      draft = await db.practiceSession.create({
        data: {
          kind: "reading_exam_draft",
          questionsJson: "[]",
          metaJson: JSON.stringify({
            schemaVersion: 1,
            config: body.config,
            plan,
          }),
        },
      });
      // Give the client a durable draft ID before an AI request can fail.
      return Response.json({
        draftId: draft.id,
        completed: 0,
        total: plan.length,
        next: true,
      });
    }
    const meta = JSON.parse(draft.metaJson!);
    const config = examConfigSchema.parse(meta.config);
    if (JSON.stringify(config) !== JSON.stringify(body.config))
      throw new Error("Les options ont changé. Démarrez une nouvelle série.");
    const plan: UnitPlan[] = makeBlueprint(config);
    const units: ExamUnit[] = JSON.parse(draft.questionsJson);
    if (body.expectedUnits !== undefined && body.expectedUnits !== units.length)
      return Response.json({
        draftId: draft.id,
        completed: units.length,
        total: plan.length,
        next: true,
      });
    const current = plan.slice(units.length, units.length + 3);
    const prompt = batchPrompt(config, current, units);
    if (body.provider === "manual" && !body.response)
      return Response.json({
        prompt,
        draftId: draft.id,
        completed: units.length,
        total: plan.length,
      });
    const validate = (raw: string) => {
      const data = z
        .object({ units: z.array(z.unknown()).length(current.length) })
        .parse(parseJson(raw));
      return data.units.map((unit, i) => validateUnit(unit, current[i]));
    };
    let raw = body.response ?? (await generate(body.provider, prompt));
    let batch: ExamUnit[];
    try {
      batch = validate(raw);
    } catch (error) {
      if (body.provider === "manual") throw error;
      raw = await generate(
        body.provider,
        `${prompt}\nRépare ce lot rejeté; respecte le plan et retourne le JSON complet. Erreur: ${error instanceof Error ? error.message : String(error)}\nLot: ${raw}`,
      );
      batch = validate(raw);
    }
    // A second pass solves each item without receiving the intended answer key.
    if (body.provider !== "manual") {
      const solve = async (candidate: ExamUnit[]) => {
        const publicUnits = candidate.map(
          ({ graphCondition: _condition, questions, ...unit }) => ({
            ...unit,
            questions: questions.map(
              ({
                correctOption: _key,
                explanation: _explanation,
                distractorNotes: _notes,
                evidence: _evidence,
                ...q
              }) => q,
            ),
          }),
        );
        const verdict = z
          .object({
            answers: z.array(
              z.object({
                id: z.string(),
                option: z.enum(["A", "B", "C", "D"]),
                ambiguous: z.boolean(),
                reason: z.string(),
                difficultyLevel: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]),
                difficultyReason: z.string().min(1).max(1000),
              }),
            ),
          })
          .parse(
            parseJson(
              await generate(
                body.provider,
                `Résous indépendamment toutes les questions depuis leurs supports. Signale ambiguous=true si plusieurs réponses sont défendables ou si aucune n'est démontrable. Évalue aussi la difficulté réelle de chaque question en CECR (A1 à C2), selon vocabulaire, syntaxe, profondeur d'inférence et proximité des distracteurs. Le niveau prévu n'est pas une preuve : juge le support ET la question. difficultyReason explique brièvement ce classement. Réponds uniquement {"answers":[{"id":"...","option":"A","ambiguous":false,"reason":"...","difficultyLevel":"B1","difficultyReason":"..."}]}. Données: ${JSON.stringify(publicUnits)}`,
              ),
            ),
          );
        const qs = candidate.flatMap((u) => u.questions);
        for (const question of qs) {
          const reviews = verdict.answers.filter(
            (answer) => answer.id === question.id,
          );
          if (
            reviews.length === 1 &&
            !reviews[0].ambiguous &&
            reviews[0].option === question.correctOption
          ) {
            question.difficultyLevel = reviews[0].difficultyLevel;
            question.difficultyReason = reviews[0].difficultyReason;
          }
        }
        return qs
          .filter((q) => {
            const matches = verdict.answers.filter((a) => a.id === q.id);
            return (
              matches.length !== 1 ||
              matches[0].ambiguous ||
              matches[0].option !== q.correctOption
            );
          })
          .map((q) => q.id);
      };
      let rejected = await solve(batch);
      if (rejected.length) {
        raw = await generate(
          body.provider,
          `${prompt}\nLe contrôle indépendant a rejeté ces questions: ${rejected.join(", ")}. Réécris les documents/questions ambigus pour qu'une seule réponse soit démontrable; conserve les IDs et renvoie tout le lot. Lot: ${JSON.stringify(batch)}`,
        );
        batch = validate(raw);
        rejected = await solve(batch);
        if (rejected.length)
          throw new Error(
            "Certaines réponses restent ambiguës. Réessayez ce lot; les lots précédents sont conservés.",
          );
      }
    }
    const all = [...units, ...batch];
    const supportTexts = all.flatMap((u) =>
      u.documents.map((d) =>
        [d.body, ...d.rows.flat()]
          .join(" ")
          .normalize("NFKC")
          .toLocaleLowerCase("fr")
          .replace(/\s+/g, " ")
          .trim(),
      ),
    );
    if (new Set(supportTexts).size !== supportTexts.length)
      throw new Error(
        "Un document a été répété. Réessayez ce lot pour obtenir des supports différents.",
      );
    const ids = all.flatMap((u) => [
      ...u.documents.map((d) => d.id),
      ...u.charts.map((c) => c.id),
      ...u.questions.map((q) => q.id),
      u.id,
    ]);
    if (new Set(ids).size !== ids.length)
      throw new Error(
        "Les identifiants de supports doivent être uniques dans toute la série.",
      );
    const complete = all.length === plan.length;
    const count = all.reduce((n, u) => n + u.questions.length, 0);
    const result = await db.$transaction(async (tx) => {
      const saved = await tx.practiceSession.updateMany({
        where: {
          id: draft.id,
          kind: "reading_exam_draft",
          questionsJson: draft.questionsJson,
        },
        data: { questionsJson: JSON.stringify(all), questionCount: count },
      });
      if (!saved.count)
        throw new Error(
          "Ce lot a déjà été enregistré dans une autre fenêtre. Reprenez la génération.",
        );
      if (!complete) return null;
      if (count !== plan.reduce((n, u) => n + u.count, 0))
        throw new Error("Le nombre total de questions est incorrect.");
      const title = `${config.exam.toUpperCase()} Canada · ${config.scope === "full" ? "Examen complet" : config.scope === "targeted" ? "Entraînement ciblé" : "Série de lecture"} · ${count} questions`;
      const lesson = await tx.lesson.create({
        data: {
          title,
          sourceType: "generated-reading-exam",
          primarySkill: "reading",
          analysisStatus: "ready",
          cefrLevel: config.scope === "full" ? "A1–C2" : config.level,
          // Search text only. The player uses the structured units, never this concatenation.
          rawText:
            all
              .flatMap((u) => u.documents.map((d) => `${d.title}\n${d.body}`))
              .join("\n\n") || title,
          tagsJson: JSON.stringify([
            config.exam.toUpperCase(),
            "format examen",
            "compréhension écrite",
            `${count} questions`,
          ]),
        },
      });
      await tx.practiceSession.update({
        where: { id: draft.id },
        data: {
          kind: "reading_exam_set",
          reference: lesson.id,
          status: "completed",
          completedAt: new Date(),
          searchText: title,
        },
      });
      return lesson.id;
    });
    return Response.json({
      id: result,
      draftId: draft.id,
      completed: all.length,
      total: plan.length,
      next: !complete,
      done: complete,
    });
  } catch (error) {
    return failure(error);
  }
}
