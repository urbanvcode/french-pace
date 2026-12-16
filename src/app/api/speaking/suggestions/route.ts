// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { generate, providers } from "@/lib/ai/client";
import { failure, jsonBody } from "@/lib/http";
import { parseJson } from "@/lib/schemas";

const taskModeSchema = z.enum([
  "free",
  "interview",
  "information",
  "persuasion",
  "opinion",
]);
const suggestionTagSchema = z.enum([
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

const resultSchema = z.object({
  suggestions: z
    .array(
      z.object({
        french: z.string().min(2),
        english: z.string().min(2),
        tags: z.array(suggestionTagSchema).min(1).max(3),
      }),
    )
    .length(3),
  openPrompt: z.string().min(2),
  continuationTopics: z.array(z.string().min(2)).default([]),
});
const topicIdeasSchema = z.object({
  topicIdeas: z
    .array(
      z.object({ title: z.string().min(2), description: z.string().min(4) }),
    )
    .length(6),
});

async function queuedPOST(req: Request) {
  try {
    const body = z
      .object({
        context: z.string().min(2),
        level: z.string().default("B2"),
        mode: z.enum(["replies", "topics"]).default("replies"),
        taskMode: taskModeSchema.default("free"),
        intent: z.string().trim().max(300).optional(),
        provider: z.enum(providers).default("gemini"),
      })
      .parse(await jsonBody(req));

    const provider = ["manual", "gemini-cli", "codex-cli"].includes(
      body.provider,
    )
      ? "gemini"
      : body.provider;

    if (body.mode === "topics") {
      const prompt = `Propose exactement six sujets de conversation en français pour un apprenant de niveau ${body.level}. Ils doivent être concrets, accessibles à l’oral, variés et suffisamment différents des sujets déjà proposés. Pour chaque sujet, écris un titre court et une phrase qui aide à trouver quoi raconter. Réponds uniquement en JSON valide : {"topicIdeas":[{"title":"...","description":"..."}]}.\n\n${body.context}`;
      try {
        const raw = await generate(provider, prompt, { feature: "speaking-suggestions", json: true });
        return Response.json({
          success: true,
          ...topicIdeasSchema.parse(parseJson(raw)),
        });
      } catch {
        return Response.json({
          success: true,
          topicIdeas: [
            {
              title: "Un souvenir marquant",
              description:
                "Racontez une journée ou une rencontre qui vous a marqué.",
            },
            {
              title: "Une habitude à changer",
              description: "Expliquez ce que vous aimeriez faire différemment.",
            },
            {
              title: "La ville idéale",
              description:
                "Imaginez les lieux et services importants pour vous.",
            },
            {
              title: "Un petit plaisir",
              description:
                "Parlez d’une activité simple qui vous met de bonne humeur.",
            },
            {
              title: "Une découverte récente",
              description:
                "Présentez quelque chose que vous avez appris ou essayé.",
            },
            {
              title: "La vie dans dix ans",
              description: "Partagez vos idées sur le quotidien de demain.",
            },
          ],
        });
      }
    }

    const intentPrompt = body.intent
      ? `\n\nOBJECTIF / INTENTION SPÉCIFIQUE (contenu à suivre) : ${JSON.stringify(body.intent)}. Fais correspondre les trois propositions à cette intention précise, avec trois formulations ou stratégies distinctes.`
      : "";

    const modeInstructions = {
      free: `Conversation spontanée : propose une réponse directe et développée, un exemple vécu, puis une opinion nuancée ou une relance. Fais généralement 2 à 4 phrases complètes; quand le dernier échange porte sur une opinion, un désaccord ou un sujet complexe, développe les propositions en 3 à 5 phrases. Si l'intention demande de terminer l'échange, la troisième option peut être une vraie formule de clôture polie.`,
      interview: `Entretien dirigé : propose trois réponses personnelles de candidat, pas des questions à l'examinateur. Chaque proposition fait environ 2 à 4 phrases et varie l'angle (réponse directe, détail concret, exemple ou transition).`,
      information: `Interaction de recueil d'informations : propose trois questions utiles et différentes que le candidat peut poser à son interlocuteur (prix/conditions, détails pratiques, précision ou prochaine étape). Chaque question doit être complète et polie. N'ajoute une formule de fin que si le contexte ou l'intention indique que l'appel se termine.`,
      persuasion: `Convaincre un interlocuteur : écris trois prises de parole plus substantielles, d'environ 3 à 5 phrases chacune. Varie les tactiques : bénéfice concret, réponse à une objection avec exemple, compromis ou conclusion persuasive.`,
      opinion: `Opinion argumentée / monologue : écris trois paragraphes oraux de 4 à 6 phrases, assez étoffés pour servir de modèle de développement et adaptés au niveau. Chaque paragraphe doit contenir une position claire, un raisonnement, un exemple précis, une nuance ou limite, et une phrase de conclusion; varie réellement les thèses et les exemples.`,
    }[body.taskMode];

    const prompt = `À partir de cet échange en français, propose exactement trois réponses orales complètes, naturelles, adaptées au niveau ${body.level}, et différentes par leur fonction. Ne coupe aucune phrase et ne produis pas de fragments.
Mode de pratique : ${body.taskMode}.
Règles de longueur et de stratégie : ${modeInstructions}${intentPrompt}
Ajoute une traduction anglaise fidèle pour chacune.
Ajoute à chaque proposition un ou plusieurs tags choisis exclusivement parmi : reponse_directe, exemple_concret, opinion_nuancee, question_precise, question_relance, argument, repondre_objection, transition, detail, conclusion, cloture_politesse. Les tags doivent décrire ce que cette phrase aide à faire. N'utilise cloture_politesse que pour une formule qui clôt réellement et naturellement un échange; ne pousse pas l'apprenant à terminer trop tôt.
Ajoute aussi dans "openPrompt" une piste ouverte courte qui donne seulement un sujet dont l'apprenant peut parler par lui-même sans réponse rédigée.
Ajoute aussi dans "continuationTopics" une liste de 3 thèmes ou angles de relance pour continuer la conversation par soi-même.

CONVERSATION :
${body.context}

Réponds UNIQUEMENT en JSON valide avec cette structure :
{
  "suggestions": [
    {"french": "...", "english": "...", "tags": ["reponse_directe"]},
    {"french": "...", "english": "...", "tags": ["exemple_concret"]},
    {"french": "...", "english": "...", "tags": ["opinion_nuancee", "question_relance"]}
  ],
  "openPrompt": "...",
  "continuationTopics": ["Piste 1", "Piste 2", "Piste 3"]
}`;

    let parsed: z.infer<typeof resultSchema>;
    try {
      const raw = await generate(provider, prompt, { feature: "speaking-suggestions", json: true });
      parsed = resultSchema.parse(parseJson(raw));
    } catch {
      // Fallback if parsing or network had an issue
      parsed = {
        suggestions: [
          {
            french: "Oui, tout à fait, je partage cette perspective.",
            english: "Yes, absolutely, I share that perspective.",
            tags: ["reponse_directe" as const],
          },
          {
            french:
              "D'ailleurs, cela me rappelle une expérience similaire que j'ai eue.",
            english: "Besides, that reminds me of a similar experience I had.",
            tags: ["exemple_concret" as const],
          },
          {
            french:
              "C'est un point intéressant, mais comment vois-tu la suite des choses ?",
            english:
              "That's an interesting point, but how do you see things moving forward?",
            tags: ["opinion_nuancee" as const, "question_relance" as const],
          },
        ],
        openPrompt:
          "Parlez librement d'un souvenir, d'une opinion ou d'un exemple personnel lié à la discussion.",
        continuationTopics: [
          "Partager une anecdote personnelle",
          "Poser une question en retour pour relancer la discussion",
          "Nuancer ou donner un avis contrasté",
        ],
      };
      if (body.taskMode === "opinion") {
        parsed.suggestions = [
          {
            french:
              "À mon avis, cette question doit être examinée à la fois du point de vue individuel et collectif. D'abord, la solution peut améliorer le quotidien, parce qu'elle donne davantage de souplesse aux personnes concernées. Par exemple, dans mon entourage, j'ai vu que cette organisation permettait de mieux concilier les responsabilités et le temps personnel. Cependant, il faut aussi prévoir des règles claires pour éviter que certains en subissent les inconvénients. En définitive, je suis favorable à cette évolution, à condition de l'adapter aux besoins de chacun.",
            english:
              "In my view, this issue should be considered from both an individual and a collective perspective. First, the solution can improve daily life because it gives those concerned more flexibility. For example, I have seen people around me use this arrangement to better balance responsibilities and personal time. However, clear rules are also needed to prevent some people from bearing the disadvantages. Ultimately, I support this change, provided it is adapted to everyone's needs.",
            tags: ["argument", "conclusion"],
          },
          {
            french:
              "Je comprends l'argument en faveur de cette idée, mais je pense qu'il faut en mesurer les effets à long terme. Si elle est bien organisée, elle peut apporter un avantage concret, notamment en réduisant les déplacements et la fatigue. J'ai par exemple constaté que quelques jours de travail à distance permettent de gagner du temps sans perdre le contact avec l'équipe. Cela dit, cette formule ne convient pas à tous les métiers et peut isoler certaines personnes. Il faudrait donc la proposer avec des moments réguliers d'échange en personne.",
            english:
              "I understand the argument in favor of this idea, but I think its long-term effects should be considered. If well organized, it can offer a concrete benefit, particularly by reducing commutes and fatigue. For example, I have noticed that a few days of remote work save time without losing contact with the team. That said, this arrangement does not suit every profession and can isolate some people. It should therefore be offered alongside regular in-person discussions.",
            tags: ["exemple_concret", "opinion_nuancee"],
          },
          {
            french:
              "Pour ma part, je serais plutôt favorable à cette proposition, car elle répond à un besoin réel. Le principal avantage est qu'elle permet de mieux organiser son temps et de consacrer plus d'énergie aux priorités. On peut le voir, par exemple, dans les familles qui gagnent en souplesse pour gérer les trajets et les obligations quotidiennes. Néanmoins, il serait exagéré de croire que cette mesure règle tout : l'accès doit rester équitable et les résultats doivent être évalués. C'est pourquoi je défends une mise en place progressive, suivie d'un bilan.",
            english:
              "Personally, I would be rather in favor of this proposal because it addresses a real need. Its main advantage is that it helps people organize their time and devote more energy to priorities. For example, families can gain flexibility in managing commutes and daily obligations. Nevertheless, it would be an exaggeration to think this measure solves everything: access must remain fair and results should be assessed. That is why I support a gradual introduction followed by a review.",
            tags: ["opinion_nuancee", "transition", "conclusion"],
          },
        ];
      } else if (body.taskMode === "persuasion") {
        parsed.suggestions = [
          {
            french:
              "Je comprends que tu hésites, mais cette activité pourrait vraiment te faire du bien. On pourrait choisir une date qui t'arrange et commencer par une seule journée, sans engagement. La dernière fois que j'ai essayé, j'ai découvert un endroit que je ne connaissais pas et j'en ai gardé un très bon souvenir. Tu serais d'accord pour tenter l'expérience une fois ?",
            english:
              "I understand that you are hesitant, but this activity could really do you good. We could choose a date that suits you and start with just one day, without any commitment. The last time I tried it, I discovered a place I did not know and came away with a great memory. Would you be willing to give it a try once?",
            tags: ["argument", "exemple_concret"],
          },
          {
            french:
              "Tu as raison de penser au coût, mais on peut limiter la dépense en partageant le trajet et en réservant tôt. En plus, ce serait l'occasion de passer du temps ensemble au lieu de toujours remettre ce projet à plus tard. Si tu préfères, on peut fixer un budget maximum avant de décider. Est-ce que cette solution te rassurerait ?",
            english:
              "You are right to consider the cost, but we can keep it down by sharing the trip and booking early. It would also be a chance to spend time together instead of always postponing this plan. If you prefer, we can set a maximum budget before deciding. Would that make you feel more comfortable?",
            tags: ["repondre_objection", "question_relance"],
          },
          {
            french:
              "On pourrait essayer une version plus simple pour que cela ne prenne pas toute la journée. Je m'occupe de l'organisation et tu choisis l'horaire qui te convient; comme ça, tu gardes une marge de liberté. Si tu n'aimes pas, on ne recommencera pas, mais au moins on aura essayé ensemble. Alors, qu'en dis-tu ?",
            english:
              "We could try a simpler version so it does not take the whole day. I will handle the planning and you can choose a time that works for you, so you still have flexibility. If you do not enjoy it, we will not do it again, but at least we will have tried together. What do you think?",
            tags: ["repondre_objection", "conclusion"],
          },
        ];
      }
    }

    return Response.json({ success: true, ...parsed });
  } catch (error) {
    return failure(error);
  }
}

export const POST = withAIQueue("Expression orale", queuedPOST);
