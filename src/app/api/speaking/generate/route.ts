import { withAIQueue } from "@/lib/ai/request-queue";
import { lessonThemeInstruction } from "@/lib/lesson-theme";
import { z } from "zod";
import { db } from "@/lib/db";
import { generate, providers } from "@/lib/ai/client";
import { parseJson, cefr } from "@/lib/schemas";
import { failure, jsonBody } from "@/lib/http";

const replyTagSchema = z.enum([
  "reponse_directe",
  "exemple_concret",
  "opinion_nuancee",
  "question_precise",
  "question_relance",
  "argument",
  "repondre_objection",
  "transition",
  "detail",
  "conclusion",
  "cloture_politesse",
]);

const generatedSpeakingCoreSchema = z.object({
  title: z.string().trim().min(3),
  scenario: z.string().trim().min(10),
  context: z.string().trim().optional(),
  level: cefr,
  prepMinutes: z.number().int().min(0).max(10).default(1),
  speakMinutes: z.number().min(1).max(10).default(3),
  tips: z.array(z.string().trim()).min(2),
  continuationTopics: z.array(z.string().trim().min(8).max(220)).length(3),
  coachActions: z
    .array(
      z.object({
        label: z.string().trim().min(2).max(52),
        intent: z.string().trim().min(8).max(240),
      }),
    )
    .length(5),
  responseStructure: z
    .array(
      z.object({
        step: z.string().trim().min(2).max(80),
        purpose: z.string().trim().min(8).max(220),
      }),
    )
    .max(5)
    .default([])
    // This is optional coaching metadata. A malformed model outline must not
    // prevent a complete speaking lesson from being saved; the client supplies
    // a task-aware fallback when this field is empty.
    .catch([]),
  tags: z.array(z.string().trim()).default([]),
});

const generatedOpeningPracticeSchema = z.object({
  openingSuggestions: z
    .array(
      z.object({
        french: z.string().trim().min(20).max(700),
        english: z.string().trim().min(10).max(900).optional(),
        tags: z.array(replyTagSchema).min(1).max(3),
      }),
    )
    .length(3),
  openingLine: z.string().trim().min(20).max(450),
});

const generatedSpeakingSchema = generatedSpeakingCoreSchema.extend(
  generatedOpeningPracticeSchema.shape,
);

async function queuedPOST(req: Request) {
  try {
    const b = z
      .object({
        exam: z.enum(["tcf", "tef", "general"]),
        task: z.enum([
          "task1",
          "task2",
          "task3",
          "sectionA",
          "sectionB",
          "dialogue",
          "opinion",
        ]),
        level: cefr,
        theme: z.string().trim().max(180).default(""),
        instructions: z.string().trim().max(4000).optional(),
        lessonId: z.string().optional(),
        provider: z.enum(providers).default("manual"),
        response: z.string().max(200000).optional(),
      })
      .parse(await jsonBody(req));
    const allowed =
      b.exam === "tcf"
        ? ["task1", "task2", "task3"]
        : b.exam === "tef"
          ? ["sectionA", "sectionB"]
          : ["dialogue", "opinion"];
    if (!allowed.includes(b.task))
      throw new Error("Cette tâche ne correspond pas au parcours choisi.");

    const prompt = `Tu es un concepteur pédagogique d'expression orale pour ${b.exam === "tcf" ? "le TCF Canada" : b.exam === "tef" ? "le TEF Canada" : "le français général"}.
Génère une séance orale complète, réaliste et calibrée précisément au niveau demandé. Respecte le format sélectionné sans le mélanger avec celui d'un autre examen.

Paramètres de génération :
- Examen : ${b.exam.toUpperCase()}
- Tâche/Section : ${b.task}
- Niveau CECRL visé : ${b.level}
- ${lessonThemeInstruction(b.theme)}
${b.instructions ? `Consigne du programme à respecter : ${b.instructions}` : ""}

Spécifications selon l'examen :
${
  b.exam === "tcf"
    ? b.task === "task1"
      ? "- TCF Canada Tâche 1 : entretien dirigé sans préparation (2 minutes). L'examinateur pose des questions simples et progressives sur l'identité, le parcours, les habitudes, les goûts et les projets du candidat. Génère une situation d'entretien et des axes de questions, sans demander au candidat de faire un monologue appris."
      : b.task === "task2"
        ? "- TCF Canada Tâche 2 : interaction avec 2 minutes de préparation et environ 3 min 30 d'échange. Le candidat cherche des renseignements précis dans une situation courante; l'interlocuteur répond et peut demander des précisions."
        : "- TCF Canada Tâche 3 : expression d'un point de vue sans préparation (4 min 30). Le candidat défend une opinion argumentée, organisée et nuancée sur une question de société."
    : b.exam === "tef"
      ? b.task === "sectionA"
        ? "- TEF Canada Section A : Recueillir des informations pendant 5 minutes, sans temps de préparation distinct. Le candidat appelle un interlocuteur à propos d'une petite annonce et pose des questions précises pour obtenir les renseignements utiles."
        : "- TEF Canada Section B : Argumenter et convaincre pendant 10 minutes, sans temps de préparation distinct. Le candidat doit convaincre un ami d'accepter une proposition ou de participer à une activité, en répondant à ses objections."
      : b.task === "dialogue"
        ? "- Français général · Dialogue : crée une situation de conversation naturelle et précise. Le candidat échange avec un interlocuteur, réagit aux détails donnés, pose des questions de suivi et fait avancer la discussion. Le scénario doit nommer les deux rôles et fournir un vrai point de départ lié au thème."
        : "- Français général · Monologue d'opinion : formule une question ouverte liée au thème. Le candidat présente et développe son point de vue avec des raisons, des exemples et une nuance; l'interlocuteur peut ensuite demander une précision ou exprimer un désaccord. Le scénario doit préciser ce rôle et cet objectif."
}

Fournis une réponse JSON contenant :
1. title : Titre percutant et clair du sujet (ex: "Louer un appartement à Québec : demander les informations clés").
2. scenario : Description complète et détaillée de la mise en situation, du rôle du candidat et du rôle de l'examinateur.
3. level : Le niveau "${b.level}".
4. prepMinutes : Temps de préparation en minutes. Pour TCF tâche 1 et 3, utilise 0; pour TCF tâche 2, 2; pour TEF, 0; pour français général, 1.
5. speakMinutes : Temps de parole attendu en minutes. Utilise exactement 2 pour TCF tâche 1, 3.5 pour TCF tâche 2, 4.5 pour TCF tâche 3, 5 pour TEF section A, 10 pour TEF section B, 3 pour un dialogue général et 4 pour un monologue d'opinion général.
6. tips : 3 conseils méthodologiques courts, distincts et spécifiquement liés à la situation générée. Chaque conseil s'appuie sur les objectifs réels du candidat et suggère une action concrète ou une formule utile; évite les conseils génériques qui pourraient convenir à n'importe quel sujet.
7. continuationTopics : exactement 3 pistes courtes et directement liées au sujet que le candidat peut développer avec ses propres mots.
8. coachActions : exactement 5 objets {"label":"...","intent":"..."}. Chaque label est un petit bouton clair (2 à 5 mots) et chaque intent donne une consigne ciblée pour générer une réponse liée à cette mise en situation. Varie les approches (question précise, anecdote, opinion, précision ou objection) selon la tâche et le sujet; propose une formule de clôture polie si elle correspond à la tâche.
9. responseStructure : pour TCF Tâche 3 ou une tâche d'opinion/persuasion, exactement 5 objets avec les clés string "step" et "purpose". Ils apprennent à construire une réponse développée sans fournir un discours à mémoriser. Pour l'opinion : position, raison, exemple, nuance/limite, conclusion. Pour convaincre : bénéfice, argument, preuve liée au sujet, réponse à une objection/compromis, invitation à décider. Chaque étape contient un intitulé court et une explication concrète adaptée au sujet et au niveau. Pour les autres tâches, retourne [].
10. tags : 2 à 4 mots-clés thématiques en français.

Réponds UNIQUEMENT par un objet JSON valide.`;

    const openingPrompt = (
      lesson: z.infer<typeof generatedSpeakingCoreSchema>,
    ) =>
      `Tu es un concepteur pédagogique pour ${b.exam === "tcf" ? "le TCF Canada" : b.exam === "tef" ? "le TEF Canada" : "le français général"}. Le sujet vient d'être créé et enregistré. Génère maintenant l'ouverture de la simulation et les trois premières réponses suggérées en te basant exclusivement sur les informations finales ci-dessous. Ne transforme pas le rôle du candidat et ne propose aucune phrase passe-partout.

Examen : ${b.exam.toUpperCase()}
Tâche : ${b.task}
Niveau : ${lesson.level}
Titre définitif : ${lesson.title}
Scénario définitif : ${lesson.scenario}
${lesson.context ? `Contexte : ${lesson.context}` : ""}

Consignes :
- openingLine : écris la toute première réplique de l'examinateur ou du personnage, dans son rôle et liée aux détails précis du scénario. Pour une tâche de demande d'informations, l'interlocuteur répond au téléphone et invite le candidat à poser ses questions. Pour un entretien, il pose une vraie première question personnelle. Pour une tâche d'opinion, il présente la question à débattre. Pour un dialogue général, lance une vraie conversation avec une question précise sur la situation. Pour convaincre, il laisse le candidat introduire sa proposition.
- openingSuggestions : exactement trois réponses complètes que le candidat pourrait envoyer immédiatement après cette réplique. Elles doivent être différentes, adaptées au niveau et ancrées dans les détails précis du scénario. Pour TCF Tâche 2 et TEF Section A, écris trois questions distinctes sur les informations indiquées dans le scénario. Pour TCF Tâche 1, écris trois réponses personnelles à la première question. Pour TCF Tâche 3 et le monologue d'opinion général, écris trois paragraphes développés et distincts avec des raisons, des exemples ou une nuance propres au sujet. Pour TEF Section B, écris trois propositions persuasives qui prennent en compte l'activité et les objections mentionnées. Pour un dialogue général, écris trois réponses naturelles qui réagissent aux détails de la première réplique et font avancer cet échange précis.
- Chaque suggestion contient french, une traduction anglaise english, et 1 à 3 tags parmi reponse_directe, exemple_concret, opinion_nuancee, question_precise, question_relance, argument, repondre_objection, transition, detail, conclusion, cloture_politesse.
- N'invente pas de faits absents du scénario. Ne répète pas la même structure dans les trois suggestions.

Réponds uniquement en JSON valide sous la forme {"openingLine":"...","openingSuggestions":[{"french":"...","english":"...","tags":["..."]},{"french":"...","english":"...","tags":["..."]},{"french":"...","english":"...","tags":["..."]}]}.`;

    const manualPrompt = `${prompt}\n\nAprès avoir rédigé le titre et le scénario dans ce même résultat, base-toi sur ces détails définitifs pour générer aussi les champs openingLine et openingSuggestions. Pour ces deux champs, suis ces règles : openingLine est la première réplique de l'examinateur ou du personnage, directement liée au sujet et au rôle. openingSuggestions contient exactement trois réponses complètes, distinctes et ancrées dans le scénario : trois questions précises pour TCF Tâche 2/TEF Section A, trois réponses personnelles pour TCF Tâche 1, trois paragraphes d'opinion développés pour TCF Tâche 3 ou le monologue général, trois propositions persuasives pour TEF Section B, ou trois réponses naturelles qui font avancer le dialogue général. Chaque suggestion contient french, english et 1 à 3 tags parmi reponse_directe, exemple_concret, opinion_nuancee, question_precise, question_relance, argument, repondre_objection, transition, detail, conclusion, cloture_politesse. Retourne les deux champs dans le même objet JSON.`;

    if (b.provider === "manual" && !b.response) {
      return Response.json({ prompt: manualPrompt });
    }

    let result: z.infer<typeof generatedSpeakingCoreSchema>;
    let openingPractice:
      z.infer<typeof generatedOpeningPracticeSchema> | undefined;
    let generateOpeningAfterSave = false;

    if (b.provider === "manual") {
      const complete = generatedSpeakingSchema.parse(
        parseJson(b.response ?? ""),
      );
      result = complete;
      openingPractice = complete;
    } else {
      const generatedCore = b.response
        ? parseJson(b.response)
        : parseJson(await generate(b.provider, prompt, { feature: "lesson-creator-speaking" }));
      result = generatedSpeakingCoreSchema.parse(generatedCore);

      if (b.response) {
        const complete = generatedSpeakingSchema.safeParse(generatedCore);
        if (complete.success) openingPractice = complete.data;
      }

      if (!openingPractice) {
        generateOpeningAfterSave = true;
      }
    }

    const timings =
      b.exam === "tcf"
        ? b.task === "task1"
          ? [0, 2]
          : b.task === "task2"
            ? [2, 3.5]
            : [0, 4.5]
        : b.exam === "tef"
          ? [0, b.task === "sectionA" ? 5 : 10]
          : [1, b.task === "dialogue" ? 3 : 4];
    result.prepMinutes = timings[0];
    result.speakMinutes = timings[1];
    const coachPack = {
      tips: result.tips,
      continuationTopics: result.continuationTopics,
      coachActions: result.coachActions,
      responseStructure: result.responseStructure,
    };

    const saved = await db.speakingPrompt.create({
      data: {
        lessonId: b.lessonId || null,
        promptType: `${b.exam}_${b.task}`,
        title: result.title,
        scenario: result.context
          ? `${result.context}\n\n${result.scenario}`
          : result.scenario,
        targetCefr: result.level,
        prepMinutes: result.prepMinutes,
        speakMinutes: result.speakMinutes,
        tipsJson: JSON.stringify({ ...coachPack, ...(openingPractice ?? {}) }),
        generated: true,
      },
    });

    if (generateOpeningAfterSave) {
      try {
        openingPractice = generatedOpeningPracticeSchema.parse(
          parseJson(await generate(b.provider, openingPrompt(result), { feature: "lesson-creator-speaking" })),
        );
        await db.speakingPrompt.update({
          where: { id: saved.id },
          data: {
            tipsJson: JSON.stringify({ ...coachPack, ...openingPractice }),
          },
        });
      } catch (openingError) {
        openingPractice = undefined;
        console.warn(
          "[Generate Speaking Opening Error] Using the task-aware client fallback.",
          openingError,
        );
      }
    }

    return Response.json({
      id: saved.id,
      prompt: { ...result, ...(openingPractice ?? {}) },
    });
  } catch (e) {
    console.error("[Generate Speaking Task Error]", e);
    return failure(e);
  }
}

export const POST = withAIQueue("Expression orale", queuedPOST);
