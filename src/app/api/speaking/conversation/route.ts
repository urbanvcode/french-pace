import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { generate, providers, Provider } from "@/lib/ai/client";
import { failure, jsonBody } from "@/lib/http";
import { parseJson } from "@/lib/schemas";
import { db } from "@/lib/db";

const userCorrectionSchema = z.object({
  original: z.string().trim().default(""),
  betterWay: z.string().trim().default(""),
  explanation: z.string().trim().default(""),
});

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
const taskModeSchema = z.enum([
  "free",
  "interview",
  "information",
  "persuasion",
  "opinion",
]);
type TaskMode = z.infer<typeof taskModeSchema>;

function fallbackReplyTags(mode: TaskMode) {
  const tagsByMode: Record<TaskMode, string[][]> = {
    free: [
      ["reponse_directe"],
      ["exemple_concret"],
      ["opinion_nuancee", "question_relance"],
    ],
    interview: [
      ["reponse_directe"],
      ["exemple_concret"],
      ["detail", "transition"],
    ],
    information: [
      ["question_precise"],
      ["detail", "question_relance"],
      ["cloture_politesse"],
    ],
    persuasion: [
      ["argument"],
      ["repondre_objection", "exemple_concret"],
      ["conclusion"],
    ],
    opinion: [
      ["argument"],
      ["exemple_concret", "transition"],
      ["opinion_nuancee", "conclusion"],
    ],
  };
  return tagsByMode[mode];
}

const conversationTurnSchema = z.object({
  reply: z.string().trim().min(2),
  replyEnglishTranslation: z.string().trim().optional(),
  fillerWordsFound: z.array(z.string()).default([]),
  connectorsFound: z.array(z.string()).default([]),
  fluencyScore: z.number().min(1).max(100).default(75),
  conversationalTip: z.string().trim().default(""),
  userCorrection: userCorrectionSchema.optional(),
  suggestedReplies: z.array(z.string().trim()).default([]),
  suggestedReplyTranslations: z.array(z.string().trim()).default([]),
  suggestedReplyTags: z.array(z.array(replyTagSchema)).default([]),
  responseStructure: z
    .array(
      z.object({
        step: z.string().trim().min(2).max(80),
        purpose: z.string().trim().min(8).max(220),
      }),
    )
    .max(5)
    .default([]),
  continuationTopics: z.array(z.string().trim()).default([]),
  coachActions: z
    .array(
      z.object({
        label: z.string().trim().min(2).max(52),
        intent: z.string().trim().min(8).max(240),
      }),
    )
    .max(5)
    .default([]),
});

async function queuedPOST(req: Request) {
  try {
    const body = z
      .object({
        messages: z
          .array(
            z.object({
              role: z.enum(["user", "assistant"]),
              content: z.string().trim(),
            }),
          )
          .default([]),
        userMessage: z.string().trim().min(1),
        targetLevel: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]).default("B2"),
        audioDurationSec: z.number().optional().default(0),
        topic: z.string().trim().optional().default("Libre (sans thème)"),
        examContext: z.string().trim().max(6000).optional(),
        taskMode: taskModeSchema.default("free"),
        promptId: z.string().optional(),
        personaName: z.string().trim().optional().default("Céline"),
        personaGender: z.enum(["female", "male"]).optional().default("female"),
        provider: z.enum(providers).default("gemini"),
        correctionMode: z.boolean().optional().default(true),
        saveToProgress: z.boolean().optional().default(false),
      })
      .parse(await jsonBody(req));

    // Resolve active provider (auto-fallback if manual or cli bridges that aren't authenticated)
    let activeProvider: Provider = body.provider;
    if (
      activeProvider === "manual" ||
      activeProvider === "gemini-cli" ||
      activeProvider === "codex-cli"
    ) {
      activeProvider = "gemini";
    }

    // Calculate basic WPM
    const words = body.userMessage.trim().split(/\s+/).filter(Boolean);
    const wordCount = words.length;
    const wpm =
      body.audioDurationSec > 0
        ? Math.round((wordCount / body.audioDurationSec) * 60)
        : 0;

    const historyPrompt = body.messages
      .slice(-16)
      .map(
        (m) =>
          `${m.role === "user" ? "APPRENANT" : body.personaName.toUpperCase()}: ${m.content}`,
      )
      .join("\n\n");

    const isNoTheme =
      !body.topic ||
      body.topic.toLowerCase().includes("libre") ||
      body.topic.toLowerCase().includes("sans thème");

    const isFemale = body.personaGender === "female";
    const personaRole = isFemale
      ? `une partenaire de conversation française native, chaleureuse, bienveillante, cultivée, enthousiaste et dynamique (comme une amie francophone proche avec qui on prend un café et discute à bâtons rompus)`
      : `un partenaire de conversation français natif, chaleureux, bienveillant, cultivé, enthousiaste et dynamique (comme un ami francophone proche avec qui on prend un café et discute à bâtons rompus)`;

    const taskBehavior = {
      free: `ÉCHANGE LIBRE : reste spontanée et adapte la longueur à ce que l'apprenant raconte. Pour une opinion ou un récit, invite-le à préciser un argument ou un exemple; si la discussion porte sur une opinion ou un problème à analyser, les suggestions peuvent devenir de courts paragraphes de 3 à 5 phrases. Pour un échange qui arrive naturellement à sa fin, aide-le à conclure poliment. Ne force pas une question à chaque tour.`,
      interview: `ENTRETIEN DIRIGÉ (TCF Tâche 1) : tu es l'examinateur. Pose une seule question simple à la fois et fais progresser l'entretien. Les suggestions destinées au candidat sont des réponses personnelles de 2 à 4 phrases, avec des angles différents; ne transforme pas la réponse en monologue argumentatif.`,
      information: `RECUEIL D'INFORMATIONS (TCF Tâche 2 / TEF Section A) : tu joues la personne appelée ou interrogée. Réponds concrètement aux questions du candidat (prix, conditions, horaires, disponibilité, démarches, etc.) en restant dans le rôle, puis laisse-lui la place. Les trois suggestions du candidat sont surtout des questions distinctes et utiles, avec une formule de précision ou de clôture polie quand elle est pertinente.`,
      persuasion: `PERSUASION (TEF Section B) : tu joues l'ami que le candidat veut convaincre. Réagis à ses arguments avec une objection réaliste ou une demande de précision liée au sujet; varie les réactions et accepte d'être convaincu si ses raisons sont fortes. Les suggestions du candidat sont plus développées (environ 3 à 5 phrases) et proposent des stratégies distinctes : bénéfice concret, réponse à une objection, compromis ou conclusion persuasive.`,
      opinion: `OPINION ARGUMENTÉE / MONOLOGUE (TCF Tâche 3) : tu es l'examinateur. Laisse le candidat développer une réponse construite et relance ensuite sur un exemple, une conséquence, une limite ou un contre-argument; tu peux exprimer un désaccord courtois, sans monopoliser l'échange. Les trois suggestions du candidat sont de vrais paragraphes oraux (environ 4 à 6 phrases), avec une thèse, une raison développée, un exemple concret, une nuance ou objection, puis une conclusion. Donne trois angles réellement différents, pas trois variantes synonymes.`,
    }[body.taskMode];

    const taskSuggestionTags: Record<string, string> = {
      free: "réponse_directe, exemple_concret, opinion_nuancee, question_relance, conclusion ou cloture_politesse selon le contexte",
      interview: "reponse_directe, detail, exemple_concret, transition",
      information:
        "question_precise, detail, question_relance, cloture_politesse",
      persuasion: "argument, repondre_objection, exemple_concret, conclusion",
      opinion:
        "argument, exemple_concret, opinion_nuancee, transition, conclusion",
    };

    const prompt = `Tu es ${body.personaName}, ${personaRole}.
Tu échanges en direct avec un apprenant qui s'entraîne à l'expression orale en français (pour sa vie quotidienne, des examens TCF/TEF ou un projet d'immigration/travail comme au Canada).

CONTEXTE DE L'ÉCHANGE :
${isNoTheme ? "- Thème : Conversation libre, vivante et spontanée." : `- Thème suggéré : ${JSON.stringify(body.topic)}`}
- Niveau CECRL visé par l'apprenant : ${body.targetLevel}
${body.examContext ? `- SIMULATION D'ÉPREUVE ORALE :\n${body.examContext}\n- Fais un véritable jeu de rôle avec l'apprenant. Ne donne pas de réponse modèle à sa place. Pour un entretien dirigé, pose une seule question à la fois. Pour une interaction, réponds comme l'interlocuteur, avec des informations concrètes et quelques objections ou demandes de précision adaptées au rôle.` : ""}
- Mode de pratique : ${body.taskMode}
- Comportement propre à cette tâche : ${taskBehavior}

HISTORIQUE DE LA CONVERSATION :
${historyPrompt || "(C'est le tout premier échange de la conversation)"}

NOUVEAU MESSAGE VOCAL DE L'APPRENANT (transcription vocale ASR) :
"${body.userMessage}"

DIRECTIVES FONDAMENTALES D'INTELLIGENCE, DE MÉMOIRE ET DE CONTINUITÉ :
1. CONTINUITÉ & MÉMOIRE CONVERSATIONNELLE VIVANTE :
   - Mémorise tout ce que l'apprenant a partagé au fil de l'échange (son prénom, son pays ou sa ville, ses projets professionnels ou d'immigration, ses goûts, ses doutes).
   - Fais progresser la conversation en tissant des liens naturels avec ce qu'il a dit précédemment (ex: "Puisque tu as ce projet au Canada...", "Tout à l'heure tu mentionnais...", "Mir, c'est comme quand tu disais...").
   - La discussion doit avoir une suite logique, comme entre deux amis qui approfondissent un sujet, et non une suite de questions isolées.
2. INTERDICTION ABSOLUE DES FORMULES GÉNÉRIQUES ET DES RÉPONSES ROBOTIQUES :
   - BANNIS expressément les formules creuses ou répétitives (ex: "C'est un point très intéressant !", "Je comprends ce que tu veux dire", "Comment tu vois les choses pour la suite ?").
   - Chaque réponse doit être 100% UNIQUE, DYNAMIQUE et directement connectée au contenu exact de l'apprenant.
3. COMPRÉHENSION PHONÉTIQUE ET INDULGENCE ASR :
   - Le message provient d'une reconnaissance vocale. Il peut comporter des approximations phonétiques ou des erreurs de transcription typiques d'un non-natif (ex: "longue france" = "langue française", "passe que" = "parce que", "salut bleu" = formule de salutation ou hésitation).
   - Comprends toujours l'INTENTION RÉELLE et réagis au sens voulu sans jamais faire la remarque qu'une faute a été commise.
4. STYLE ORAL VIVANT (PARLÉ) :
   - Si l'apprenant pose une question directe, réponds-y clairement dans ta première phrase avant toute relance. Ne contourne jamais sa question.
   - Reprends au moins un détail concret de son message (pays, activité, opinion ou projet) afin que la réponse prouve que tu l'as compris.
   - Ne prétends pas être une personne réelle : tu es son partenaire de conversation francophone dans FrenchPrep.
   - Adapte la longueur et la relance au mode de pratique ci-dessus, sans appliquer une règle unique de 2 à 3 phrases à toutes les tâches.
5. ANALYSE PÉDAGOGIQUE EN COULISSE (dans les champs JSON) :
   - connectorsFound : Liste des connecteurs logiques oraux repérés ou esquissés (ex: "parce que", "donc", "mais", "puis", "d'ailleurs").
   - fillerWordsFound : Tics de langage ou hésitations ("euh", "en fait", "voilà").
   - fluencyScore : Note réaliste de 1 à 100 reflétant la spontanéité et la clarté communicative de ce tour.
   - conversationalTip : 1 astuce orale concrète (1 à 2 phrases) avec une explication claire et bienveillante, en mettant les expressions recommandées entre guillemets.
    - suggestedReplies : exactement 3 propositions complètes qui aident l'apprenant à faire le prochain pas dans CETTE tâche. Leur longueur et leur forme suivent impérativement le mode de pratique. Elles doivent représenter trois stratégies distinctes, pas seulement reformuler la même idée. Pour une opinion ou une persuasion, rédige des paragraphes oraux développés; pour recueillir des informations, privilégie des questions utiles; pour un entretien, des réponses personnelles.
    - suggestedReplyTranslations : Les traductions anglaises fidèles des trois suggestions, dans le même ordre.
    - suggestedReplyTags : exactement 3 tableaux de 1 à 3 tags chacun, dans le même ordre que les suggestions. Utilise seulement ces tags : reponse_directe, exemple_concret, opinion_nuancee, question_precise, question_relance, argument, repondre_objection, transition, detail, conclusion, cloture_politesse. Attribue les tags selon la stratégie réelle; utilise cloture_politesse seulement pour une véritable formule de fin.
      Tags adaptés à cette tâche : ${taskSuggestionTags[body.taskMode]}.
6. CORRECTIONS & SUCCÈS COMMUNICATIFS (dans userCorrection) :
   - Analyse ce que l'apprenant a dit : "${body.userMessage}".
   - "original" : "${body.userMessage}"
   - "betterWay" : La version naturelle, fluide et idiomatique que l'apprenant aurait pu dire ("Ce que vous auriez pu dire") au niveau ${body.targetLevel}. Corrige les maladresses de syntaxe ou de vocabulaire pour donner la phrase idéale d'un locuteur natif bienveillant.
   - "explanation" : 1 phrase courte expliquant pourquoi cette variante est plus idiomatique ou corrige une erreur.
7. THÈMES POUR CONTINUER PAR SOI-MÊME (dans continuationTopics) :
   - Propose exactement 3 idées de thèmes, angles ou questions courtes que l'apprenant peut aborder par lui-même pour poursuivre la conversation sans phrase toute faite (ex: ["Partager un souvenir de vacances", "Donner son point de vue sur la vie en ville", "Poser une question à Céline sur ses habitudes"]).
8. ACTIONS DU COACH (dans coachActions) :
   - Propose exactement 5 approches différentes pour aider l'apprenant à répondre au dernier message, directement liées au sujet et au contexte de l'échange.
   - Chaque approche est un objet {"label":"...","intent":"..."}; le label est court (2 à 5 mots) et l'intention décrit une action précise (question, exemple, avis nuancé, précision, objection, etc.). Évite les actions génériques qui pourraient s'appliquer sans changement à n'importe quel sujet.
   - En mode libre, réserve l'une des actions à une vraie formule de fin, par exemple le label « Conclure l'échange »; son intention demande une phrase de clôture chaleureuse qui reprend le sujet. En recueil d'informations, une option peut clôturer l'appel quand le candidat a obtenu ce qu'il lui faut.
9. PLAN DE DÉVELOPPEMENT (dans responseStructure) : pour les modes opinion et persuasion, retourne exactement 5 étapes concises avec un intitulé et une explication qui aident à construire une réponse orale développée. En mode libre, décide à partir du sujet et de l'échange récent : si l'apprenant développe un avis, un débat ou une explication complexe, retourne aussi ce plan en 5 étapes; sinon retourne []. N'ajoute pas ce plan aux entretiens courts ni aux demandes de renseignements.

Fournis UNIQUEMENT un objet JSON valide avec cette structure :
{
  "reply": "string (ta réplique orale en français)",
  "replyEnglishTranslation": "string (traduction anglaise)",
  "fillerWordsFound": ["string"],
  "connectorsFound": ["string"],
  "fluencyScore": number,
  "conversationalTip": "string (astuce ciblée)",
  "userCorrection": {
    "original": "string",
    "betterWay": "string (ce que l'apprenant aurait pu dire)",
    "explanation": "string (explication courte)"
  },
  "suggestedReplies": [
    "string (première option de réponse naturelle)",
    "string (deuxième option de réponse sous un autre angle)",
    "string (troisième option ou nuance)"
  ],
  "suggestedReplyTags": [["reponse_directe"], ["exemple_concret"], ["opinion_nuancee", "question_relance"]],
  "responseStructure": [{"step":"Position claire","purpose":"Annoncez votre avis en répondant directement à la question."},{"step":"Raison principale","purpose":"Expliquez pourquoi cette idée soutient votre position."},{"step":"Exemple concret","purpose":"Illustrez la raison avec une situation précise."},{"step":"Nuance","purpose":"Reconnaissez une limite ou une objection pertinente."},{"step":"Conclusion","purpose":"Résumez votre point de vue en une phrase."}],
  "suggestedReplyTranslations": ["English translation 1", "English translation 2", "English translation 3"],
  "continuationTopics": ["Piste 1", "Piste 2", "Piste 3"],
  "coachActions": [
    {"label":"Action 1","intent":"Consigne ciblée"},
    {"label":"Action 2","intent":"Consigne ciblée"},
    {"label":"Action 3","intent":"Consigne ciblée"},
    {"label":"Action 4","intent":"Consigne ciblée"},
    {"label":"Action 5","intent":"Consigne ciblée"}
  ]
}`;

    let parsed;
    // Primary generation attempt
    try {
      const raw = await generate(activeProvider, prompt, { feature: "speaking-conversation", json: true });
      parsed = conversationTurnSchema.parse(parseJson(raw));
    } catch (primaryErr) {
      console.warn(
        `[Speaking Conversation] Provider ${activeProvider} failed:`,
        primaryErr,
      );

      // Attempt Gemini API fallback if primary was different
      if (activeProvider !== "gemini") {
        try {
          const raw = await generate("gemini", prompt, { feature: "speaking-conversation", json: true });
          parsed = conversationTurnSchema.parse(parseJson(raw));
        } catch (geminiFallbackErr) {
          console.warn(
            "[Speaking Conversation] Gemini fallback also failed:",
            geminiFallbackErr,
          );
        }
      }
    }

    // Smart contextual heuristic fallback if AI calls failed (never give a static repeated answer!)
    if (!parsed) {
      parsed = buildSmartContextualReply(
        body.userMessage,
        body.personaName,
        body.personaGender,
        body.targetLevel,
        body.messages,
        body.taskMode,
      );
    }

    // Free conversation is private practice by default. Only count a turn when
    // the learner explicitly opts in to adding it to their speaking activity.
    try {
      if (body.saveToProgress) {
        await db.speakingSubmission.create({
          data: {
            kind: "conversation",
            promptId: body.promptId || null,
            transcript: body.userMessage,
            durationSec: Math.round(body.audioDurationSec),
            score: parsed.fluencyScore,
            estimatedCefr: body.targetLevel,
            wpm,
            feedbackJson: JSON.stringify({
              topic: body.topic,
              fillerWords: parsed.fillerWordsFound,
              connectors: parsed.connectorsFound,
              tip: parsed.conversationalTip,
              assistantReply: parsed.reply,
            }),
          },
        });
      }
    } catch (dbErr) {
      console.warn("[Conversation Submission Save Warning]", dbErr);
    }

    return Response.json({
      success: true,
      turn: {
        ...parsed,
        suggestedReplyTags:
          parsed.suggestedReplyTags.length === 3 &&
          parsed.suggestedReplyTags.every((tags: string[]) => tags.length > 0)
            ? parsed.suggestedReplyTags
            : fallbackReplyTags(body.taskMode),
        coachActions: "coachActions" in parsed ? parsed.coachActions : [],
        wpm,
        wordCount,
      },
    });
  } catch (error) {
    console.error("[Speaking Conversation Error]", error);
    return failure(error);
  }
}

/**
 * Heuristic conversational generator used when network/APIs are completely unreachable.
 * Dynamically parses user intent, extracts identity markers (name, country, goals),
 * and creates varied, encouraging French responses so the assistant never repeats canned lines.
 */
function buildSmartContextualReply(
  userMessage: string,
  personaName: string,
  gender: "female" | "male",
  targetLevel: string,
  history: Array<{ role: string; content: string }>,
  taskMode: TaskMode,
) {
  const lower = userMessage.toLowerCase();

  // 1. Extract user name if stated
  const nameMatch = userMessage.match(
    /(?:je m'appelle|moi c'est|mon nom est|je suis)\s+([A-ZÀ-ÖØ-ö][a-zà-öø-ÿ]+)/i,
  );
  let userName = nameMatch ? nameMatch[1] : "";
  // Check previous user messages if not in current
  if (!userName) {
    for (const h of history) {
      if (h.role === "user") {
        const prevMatch = h.content.match(
          /(?:je m'appelle|moi c'est|mon nom est)\s+([A-ZÀ-ÖØ-ö][a-zà-öø-ÿ]+)/i,
        );
        if (prevMatch) {
          userName = prevMatch[1];
          break;
        }
      }
    }
  }

  // 2. Identify key thematic intents
  const mentionsCanada =
    /canada|québec|quebec|montréal|montreal|ontario|immigration|immigrer/i.test(
      lower,
    );
  const mentionsIndia = /inde|indien|indienne/i.test(lower);
  const mentionsLearning =
    /apprends|apprendre|étudie|étudier|français|longue|langue/i.test(lower);
  const mentionsWork =
    /travail|boulot|poste|métier|entreprise|carrière|collègue/i.test(lower);
  const mentionsFood = /manger|cuisine|plat|café|restaurant|recette/i.test(
    lower,
  );
  const isGreeting = /bonjour|salut|coucou|bonsoir/i.test(lower);

  // 3. Connectors & Fillers detection
  const connectorsFound: string[] = [];
  if (/(?:parce que|passe que|car|puisque)/i.test(lower))
    connectorsFound.push("parce que");
  if (/(?:donc|alors)/i.test(lower)) connectorsFound.push("donc");
  if (/(?:mais|pourtant|cependant)/i.test(lower)) connectorsFound.push("mais");
  if (/(?:aussi|également|en plus)/i.test(lower)) connectorsFound.push("aussi");

  const fillerWordsFound: string[] = [];
  if (/(?:euh|bah|ben)/i.test(lower)) fillerWordsFound.push("euh");
  if (/(?:du coup|en fait|genre|voilà)/i.test(lower))
    fillerWordsFound.push("en fait");

  let reply = "";
  let translation = "";
  let tip = "";
  let suggestedReplies: string[] = [];

  if (mentionsCanada) {
    const intro = userName
      ? `C'est fantastique, ${userName} ! `
      : "C'est un magnifique projet ! ";
    reply = `${intro}S'installer ou vivre au Canada est une opportunité formidable. As-tu déjà une province en tête, comme le Québec, l'Ontario, ou une ville comme Montréal ?`;
    translation =
      "That's a wonderful project! Moving to Canada is a great adventure. Do you have a specific province or city in mind?";
    tip =
      "À l'oral, utilise la tournure fluide : « J'ai pour projet de m'installer au Canada d'ici un an. »";
    suggestedReplies = [
      "J'aimerais beaucoup aller à Montréal pour vivre dans un milieu bilingue et stimulant.",
      "Le Québec m'attire particulièrement pour la culture francophone et les opportunités professionnelles.",
      "J'explore encore les différentes provinces, mais je recherche une ville dynamique et accueillante.",
    ];
  } else if (mentionsIndia && isGreeting) {
    const greeting = userName ? `Enchantée ${userName} ! ` : "Enchantée ! ";
    reply = `${greeting}C'est un grand plaisir de discuter avec toi ! Tu habites en Inde ou dans un autre pays en ce moment ?`;
    translation =
      "Delighted to meet you! It's a real pleasure chatting with you. Do you live in India or another country right now?";
    tip =
      "Pour te présenter avec aisance : « Je m'appelle..., je viens d'Inde et je pratique le français tous les jours. »";
    suggestedReplies = [
      "J'habite actuellement en Inde, mais je prépare activement un départ à l'étranger.",
      "Je viens d'Inde et j'adore découvrir de nouvelles cultures et langues comme le français.",
      "Je vis en Inde et je pratique le français pour mes futures démarches d'immigration.",
    ];
  } else if (mentionsLearning) {
    reply = `Bravo pour ta motivation à pratiquer le français ! Qu'est-ce qui te plaît le plus dans cette langue, ou que trouves-tu le plus difficile à l'oral ?`;
    translation =
      "Kudos for your dedication to learning French! What do you enjoy most or find most challenging when speaking?";
    tip =
      "Emploie le connecteur « d'autant plus que » pour expliquer tes raisons de manière élégante.";
    suggestedReplies = [
      "Ce qui me plaît le plus, c'est la sonorité et la richesse du vocabulaire français.",
      "À l'oral, j'ai parfois du mal à trouver le bon mot rapidement sans trop hésiter.",
      "J'apprends le français surtout pour me sentir à l'aise au quotidien et au travail.",
    ];
  } else if (mentionsWork) {
    reply = `Le monde professionnel francophone a ses propres codes ! Parle-moi un peu de ton domaine : dans quel secteur aimerais-tu travailler ?`;
    translation =
      "The Francophone work environment is very dynamic! What field or industry are you working or looking to work in?";
    tip =
      "Utilise l'expression orale : « Je travaille dans le domaine de... » pour être percutant(e).";
    suggestedReplies = [
      "Je travaille dans les nouvelles technologies et j'aimerais continuer dans cette voie.",
      "Je suis dans l'ingénierie et la gestion de projet, ce qui demande une bonne communication.",
      "J'aimerais me réorienter ou trouver un poste qui me permette d'évoluer à l'international.",
    ];
  } else if (mentionsFood) {
    reply = `Miam, la gastronomie est toujours un sujet passionnant ! As-tu déjà goûté à des spécialités françaises ou aimes-tu cuisiner des plats de chez toi ?`;
    translation =
      "Gastronomy is such a great topic! Have you tasted French dishes or do you enjoy cooking your local specialties?";
    tip =
      "Pour exprimer tes goûts : « J'ai un vrai faible pour la cuisine... »";
    suggestedReplies = [
      "J'adore la gastronomie française, surtout les pâtisseries et les fromages !",
      "Chez moi, la cuisine est très épicée et pleine de saveurs variées.",
      "J'aime beaucoup cuisiner et faire découvrir les spécialités de mon pays d'origine.",
    ];
  } else {
    // Dynamic open-ended engagement
    const greetings = [
      "C'est passionnant ce que tu dis !",
      "Je vois tout à fait ce que tu veux dire.",
      "Ah oui, vraiment ?",
    ];
    const chosenIntro = greetings[Math.floor(Math.random() * greetings.length)];
    reply = `${chosenIntro} Peux-tu m'en dire un peu plus ou me donner un exemple concret de ce que tu as vécu ?`;
    translation =
      "I understand what you mean. Can you tell me a little more or share a concrete example?";
    tip =
      "Pense à relier tes idées avec « Par exemple... » ou « D'ailleurs... » pour donner du relief à ton propos.";
    suggestedReplies = [
      "Par exemple, la semaine dernière, j'ai vécu une situation assez similaire...",
      "Pour être honnête, c'est une question que je me pose souvent ces derniers temps.",
      "D'ailleurs, cela me fait penser à une expérience que j'ai eue récemment.",
    ];
  }

  const fluencyScore = Math.min(
    90,
    Math.max(
      55,
      60 +
        (userName ? 10 : 0) +
        connectorsFound.length * 5 -
        fillerWordsFound.length * 4,
    ),
  );

  const betterWay = isGreeting
    ? userName
      ? `Bonjour ${personaName}, je m'appelle ${userName} et je suis ravi d'échanger avec toi aujourd'hui.`
      : `Bonjour ${personaName}, je suis ravi de discuter avec toi.`
    : mentionsCanada
      ? "J'ai pour projet de m'installer au Canada d'ici quelques mois et je prépare activement mes démarches."
      : userMessage.charAt(0).toUpperCase() +
        userMessage.slice(1) +
        (userMessage.endsWith(".") ? "" : ".");

  const explanation = isGreeting
    ? "Formule de salutation chaleureuse et complète pour engager la conversation."
    : mentionsCanada
      ? "Tournure fluide et idiomatique avec « avoir pour projet de »."
      : "Structure claire et spontanée.";

  return {
    reply,
    replyEnglishTranslation: translation,
    fillerWordsFound,
    connectorsFound,
    fluencyScore,
    conversationalTip: tip,
    userCorrection: {
      original: userMessage,
      betterWay,
      explanation,
    },
    suggestedReplies,
    suggestedReplyTags: fallbackReplyTags(taskMode),
    suggestedReplyTranslations: [
      "Here is a direct response.",
      "Here is a nuanced experience.",
      "Here is an alternative angle.",
    ],
    continuationTopics: [
      "Partager un exemple personnel lié à votre quotidien",
      `Demander à ${personaName} son avis ou son expérience sur ce sujet`,
      "Aborder les perspectives d'avenir ou vos projets",
    ],
  };
}

export const POST = withAIQueue("Expression orale", queuedPOST);
