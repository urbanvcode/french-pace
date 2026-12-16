// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  generate as generateRaw,
  providers,
  type Provider,
} from "@/lib/ai/client";
import { parseJson } from "@/lib/schemas";
import { failure, jsonBody } from "@/lib/http";
import {
  blueprint,
  configSchema,
  duration,
  examTitle,
  generationPrompt,
  validateUnit,
  type Unit,
} from "@/lib/competency-exam";
import { examExpressionOn, examListeningOn, expressionBatchOnEngine, listeningBatchOnEngine } from "@/lib/server/exam-engine";
import {
  renderAudio,
  renderVisuals,
  examAudioSettingsSchema,
} from "@/lib/server/exam-audio";
export const maxDuration = 300;
async function generate(provider: Provider, prompt: string): Promise<string> {
  let request = prompt;
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await generateRaw(provider, request, {
      feature: "exam-generation",
      task: "study-content",
    });
    try {
      parseJson(response);
      return response;
    } catch (error) {
      if (!(error instanceof SyntaxError) || attempt === 2) throw error;
      request = `${prompt}\nYour last response was invalid or incomplete JSON. Return a complete valid JSON object only. Escape quotes and line breaks inside strings, close every array/object, and do not include Markdown or commentary. Keep wording concise to avoid truncation.`;
    }
  }
  throw new Error("Invalid AI response.");
}
async function queuedPOST(req: Request) {
  try {
    const b = z
      .object({
        config: configSchema,
        audioSettings: examAudioSettingsSchema.optional(),
        provider: z.enum(providers),
        draftId: z.string().optional(),
        response: z.string().max(500000).optional(),
        expectedUnits: z.number().int().optional(),
      })
      .parse(await jsonBody(req));
    let draft = b.draftId
      ? await db.practiceSession.findUnique({ where: { id: b.draftId } })
      : null;
    if (b.draftId && !draft) throw new Error("Génération introuvable.");
    if (draft?.kind === "competency_exam_set")
      return Response.json({ id: draft.id, done: true });
    if (draft && draft.kind !== "competency_exam_draft")
      throw new Error("Génération invalide.");
    const c = b.config,
      plan = blueprint(c);
    if (c.scope === "source")
      throw new Error(
        "Les extraits doivent être créés à partir d'un audio source.",
      );
    if (!draft) {
      draft = await db.practiceSession.create({
        data: {
          kind: "competency_exam_draft",
          questionsJson: "[]",
          metaJson: JSON.stringify({
            config: c,
            audioSettings: b.audioSettings,
            title: examTitle(c),
            schemaVersion: 1,
          }),
          searchText: examTitle(c),
        },
      });
      return Response.json({
        draftId: draft.id,
        completed: 0,
        total: plan.length,
        next: true,
      });
    }
    if (
      JSON.stringify(JSON.parse(draft.metaJson!).config) !== JSON.stringify(c)
    )
      throw new Error("Les paramètres ont changé. Créez une nouvelle série.");
    const previous: Unit[] = JSON.parse(draft.questionsJson);
    if (b.expectedUnits !== undefined && b.expectedUnits !== previous.length)
      return Response.json({
        draftId: draft.id,
        completed: previous.length,
        total: plan.length,
        next: true,
      });
    const progress = (items: Unit[], done = false) =>
      Response.json({
        draftId: draft!.id,
        id: done ? draft!.id : undefined,
        done,
        completed: items.length,
        total: plan.length,
        next: !done,
        approved: items.reduce((n, u) => n + u.questions.length, 0),
        audioReady: items
          .filter(
            (u) => u.audio && (!u.visualOptions.length || u.visualUrls?.length),
          )
          .reduce((n, u) => n + u.questions.length, 0),
        totalQuestions: plan.reduce((n, p) => n + p.count, 0),
      });
    // Prepare one saved item per request. A failed audio stage never regenerates text.
    const pendingAudio =
      c.skill === "listening"
        ? previous.findIndex(
            (u) =>
              !u.audio || (u.visualOptions.length > 0 && !u.visualUrls?.length),
          )
        : -1;
    if (pendingAudio >= 0) {
      const metadata = JSON.parse(draft.metaJson!);
      let ready = previous[pendingAudio];
      if (!ready.audio) {
        ready = await renderAudio(
          ready,
          metadata.audioSettings ??
            b.audioSettings ?? {
              engine: "edge",
              voice: "fr-FR-VivienneMultilingualNeural",
              speed: 1,
              device: "auto",
            },
        );
        const snapshot = [...previous];
        snapshot[pendingAudio] = ready;
        const saved = await db.practiceSession.updateMany({
          where: {
            id: draft.id,
            kind: "competency_exam_draft",
            questionsJson: draft.questionsJson,
          },
          data: { questionsJson: JSON.stringify(snapshot) },
        });
        if (!saved.count)
          throw new Error(
            "Generation changed in another window. Resume saved progress.",
          );
        draft.questionsJson = JSON.stringify(snapshot);
      }
      if (ready.visualOptions.length && !ready.visualUrls?.length)
        ready = await renderVisuals(ready);
      const all = [...previous];
      all[pendingAudio] = ready;
      const done =
        all.length === plan.length &&
        all.every(
          (u) => u.audio && (!u.visualOptions.length || u.visualUrls?.length),
        );
      const saved = await db.practiceSession.updateMany({
        where: {
          id: draft.id,
          kind: "competency_exam_draft",
          questionsJson: draft.questionsJson,
        },
        data: {
          questionsJson: JSON.stringify(all),
          metaJson: JSON.stringify({
            ...metadata,
            pendingStart: undefined,
            pendingResponse: undefined,
          }),
          ...(done
            ? {
                kind: "competency_exam_set",
                status: "completed",
                completedAt: new Date(),
                questionCount: all.reduce((n, u) => n + u.questions.length, 0),
                durationSeconds: duration(c),
              }
            : {}),
        },
      });
      if (!saved.count)
        throw new Error(
          "Generation changed in another window. Resume saved progress.",
        );
      return progress(all, done);
    }
    const batch = plan.slice(previous.length, previous.length + 3);
    const prompt = generationPrompt(c, batch, previous);
    if (b.provider === "manual" && !b.response)
      return Response.json({
        draftId: draft.id,
        prompt,
        completed: previous.length,
        total: plan.length,
      });
    const validateWithRepair = async (response: string): Promise<Unit[]> => {
      const envelope = z.object({
        units: z.array(z.unknown()).length(batch.length),
      });
      let parsed: z.infer<typeof envelope> | undefined;
      let candidateResponse = response;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          parsed = envelope.parse(parseJson(candidateResponse));
          break;
        } catch (error) {
          if (b.provider === "manual" || attempt === 2) throw error;
          candidateResponse = await generate(
            b.provider,
            `${prompt}\nReturn exactly ${batch.length} units in a complete valid {"units":[...]} object. The previous response was invalid: ${String(error)}. Use concise text and escape string contents correctly.`,
          );
        }
      }
      if (!parsed) throw new Error("Invalid generation envelope.");
      const results: Unit[] = [];
      for (let index = 0; index < batch.length; index++) {
        let candidate = parsed.units[index];
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            results.push(validateUnit(candidate, batch[index], c));
            break;
          } catch (error) {
            if (b.provider === "manual" || attempt === 2) throw error;
            const repair = await generate(
              b.provider,
              `${generationPrompt(c, [batch[index]], [...previous, ...results])}\nRepair ONLY this unit. It MUST contain exactly ${batch[index].count} questions, sharing the same script. Do not split them into separate units. Validation error: ${String(error)}. Every question needs FOUR distinct options and FOUR distractors explanations for A/B/C/D including the correct answer. Copy evidence as an exact contiguous excerpt from turns[].text. Return {units:[repairedUnit]} only.\nRejected unit: ${JSON.stringify(candidate)}`,
            );
            candidate = z
              .object({ units: z.array(z.unknown()).length(1) })
              .parse(parseJson(repair)).units[0];
          }
        }
      }
      return results;
    };
    const metadata = JSON.parse(draft.metaJson!);
    // Chunk 13.6: writing and speaking tasks on the engine, behind `exam-expression`. Listening keeps the code below.
    let units: Unit[];
    // 13.5: listening scripts and questions on the engine, behind `exam-listening`; audio is rendered on the next request, as before.
    const listeningOnEngine = c.skill === "listening" && examListeningOn(b.provider, b.response);
    if (c.skill !== "listening" && examExpressionOn(b.provider, b.response))
      units = await expressionBatchOnEngine(c, batch, previous, b.provider);
    else if (listeningOnEngine) units = await listeningBatchOnEngine(c, batch, previous, b.provider);
    else {
      const raw =
        b.response ??
        (metadata.pendingStart === previous.length
          ? metadata.pendingResponse
          : undefined) ??
        (await generate(b.provider, prompt));
      await db.practiceSession.updateMany({
        where: {
          id: draft.id,
          kind: "competency_exam_draft",
          questionsJson: draft.questionsJson,
        },
        data: {
          metaJson: JSON.stringify({
            ...metadata,
            pendingStart: previous.length,
            pendingResponse: raw,
          }),
        },
      });
      units = await validateWithRepair(raw);
    }
    if (c.skill === "listening" && !listeningOnEngine) {
      if (b.provider !== "manual") {
        for (let reviewAttempt = 0; reviewAttempt < 3; reviewAttempt++) {
          const candidate = units.map((u) => ({
            type: u.plan.type,
            instructions: u.instructions,
            script: u.turns,
            spokenPrompt: u.spokenPrompt,
            images:
              u.plan.type === "spoken_propositions"
                ? [u.visualOptions[u.questions[0].answer]]
                : u.visualOptions,
            questions: u.questions.map(
              ({
                answer: _a,
                evidence: _e,
                explanation: _x,
                distractors: _d,
                ...q
              }) => q,
            ),
          }));
          const verdict = z
            .object({
              answers: z.array(
                z.object({
                  id: z.string(),
                  answer: z.number().int().min(0).max(3),
                  ambiguous: z.boolean(),
                  reason: z.string().max(2000).optional(),
                  difficultyLevel: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]),
                  difficultyReason: z.string().min(1).max(1000),
                }),
              ),
            })
            .parse(
              parseJson(
                await generate(
                  b.provider,
                  `Résous ces QCM indépendamment, sans corrigé. Signale toute ambiguïté ou information absente. Évalue aussi la difficulté réelle de chaque question selon le vocabulaire, la syntaxe, les inférences et les distracteurs, indépendamment du niveau prévu. Retourne {answers:[{id,answer:0..3,ambiguous:boolean,reason:string,difficultyLevel:A1|A2|B1|B2|C1|C2,difficultyReason:string}]}. Pour les propositions orales, les options peuvent être les quatre propositions du script, et la description de l’image cible fournit le contexte visuel. Pour les dialogues avec images, les descriptions représentent les quatre choix dans leur ordre. Ne considère pas l’absence de texte dans une option comme une ambiguïté si la proposition orale ou l’image est disponible. Données: ${JSON.stringify(candidate)}`,
                ),
              ),
            );
          const qs = units.flatMap((u) => u.questions);
          const rejected = qs.filter((q) => {
            const matches = verdict.answers.filter((v) => v.id === q.id);
            return (
              matches.length !== 1 ||
              matches[0].ambiguous ||
              matches[0].answer !== q.answer
            );
          });
          if (verdict.answers.length !== qs.length || rejected.length) {
            if (reviewAttempt === 2)
              throw new Error(
                "La validation audio a encore rejeté ce lot après trois essais. Les lots précédents sont conservés ; relancez pour reprendre.",
              );
            const rejectedIds = new Set(rejected.map((q) => q.id));
            const indexes = units
              .map((unit, i) =>
                unit.questions.some((q) => rejectedIds.has(q.id)) ? i : -1,
              )
              .filter((i) => i >= 0);
            // A malformed reviewer response must be retried, not used to replace approved items.
            if (!indexes.length) continue;
            for (const index of indexes) {
              const repair = await generate(
                b.provider,
                `${generationPrompt(c, [batch[index]], [...previous, ...units.filter((_, i) => i !== index)])}\nRewrite ONLY this rejected item so one answer is explicitly supported. Correct answer, evidence, explanation and all FOUR choice explanations. Review: ${JSON.stringify(verdict.answers.filter((v) => units[index].questions.some((q) => q.id === v.id)))}\nRejected item: ${JSON.stringify(units[index])}\nReturn {units:[oneRepairedUnit]} only.`,
              );
              const candidate = z
                .object({ units: z.array(z.unknown()).length(1) })
                .parse(parseJson(repair)).units[0];
              // Apply the same structural repair loop without touching the other batch items.
              const originalBatch = batch[index];
              let current = candidate;
              for (let attempt = 0; attempt < 3; attempt++) {
                try {
                  units[index] = validateUnit(current, originalBatch, c);
                  break;
                } catch (error) {
                  if (attempt === 2) throw error;
                  const fixed = await generate(
                    b.provider,
                    `${generationPrompt(c, [originalBatch], previous)}\nFix this item. ${String(error)}. Include four choice explanations and verbatim evidence. Return {units:[oneUnit]}. Item: ${JSON.stringify(current)}`,
                  );
                  current = z
                    .object({ units: z.array(z.unknown()).length(1) })
                    .parse(parseJson(fixed)).units[0];
                }
              }
            }
            continue;
          }
          for (const q of qs) {
            const reviewed = verdict.answers.find((v) => v.id === q.id)!;
            q.difficultyLevel = reviewed.difficultyLevel;
            q.difficultyReason = reviewed.difficultyReason;
          }
          break;
        }
      }
    }
    const all = [...previous, ...units];
    const done =
      all.length === plan.length &&
      (c.skill !== "listening" || all.every((u) => u.audio));
    const changed = await db.practiceSession.updateMany({
      where: {
        id: draft.id,
        questionsJson: draft.questionsJson,
        kind: "competency_exam_draft",
      },
      data: {
        questionsJson: JSON.stringify(all),
        metaJson: JSON.stringify({
          ...metadata,
          pendingStart: undefined,
          pendingResponse: undefined,
        }),
        ...(done
          ? {
              kind: "competency_exam_set",
              status: "completed",
              completedAt: new Date(),
              questionCount: all.reduce((s, u) => s + u.questions.length, 0),
              durationSeconds: duration(c),
            }
          : {}),
      },
    });
    if (!changed.count)
      throw new Error(
        "La génération a changé dans une autre fenêtre. Reprenez le lot enregistré.",
      );
    return progress(all, done);
  } catch (e) {
    if (e instanceof SyntaxError) {
      return failure(
        new Error(
          "L’IA a renvoyé une réponse JSON incomplète après plusieurs essais. Votre progression est conservée ; relancez pour reprendre.",
        ),
      );
    }
    if (
      e instanceof Error &&
      /504|deadline.exceeded|deadline expired|timed? ?out|ETIMEDOUT/i.test(
        e.message,
      )
    ) {
      return failure(
        new Error(
          "Le service IA a dépassé son délai de réponse. Les lots terminés sont conservés. Cliquez sur Créer la leçon pour reprendre le lot restant.",
        ),
      );
    }
    return failure(e);
  }
}

export const POST = withAIQueue("Préparation à l’examen", queuedPOST);
