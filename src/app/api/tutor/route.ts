import { aiQueueStopSignal, withAIQueue, withWordQueueOwner } from "@/lib/ai/request-queue";
import { z } from "zod";
import { generate, providers } from "@/lib/ai/client";
import { failure, jsonBody } from "@/lib/http";
import { tutorTurnResponse } from "@/lib/server/tutor-turn";
import { TUTOR_CONTRACT_VERSION, TUTOR_TURN_OWNER } from "@/lib/tutor/request";

const CEFR_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;

async function queuedPOST(request: Request) {
  try {
    const raw: unknown = await jsonBody(request);
    // The new contract (T.3a). Without this field a request is today's tutor, untouched.
    if ((raw as { version?: unknown } | null)?.version === TUTOR_CONTRACT_VERSION)
      return await tutorTurnResponse(raw, aiQueueStopSignal() ?? request.signal);
    const body = z
      .object({
        provider: z.enum(providers),
        level: z.enum(CEFR_LEVELS).optional().default("B1"),
        immersion: z.boolean().optional().default(true),
        compact: z.boolean().optional().default(false),
        task: z
          .enum(["tutor", "grammar-analysis", "simple-examples", "translation"])
          .default("tutor"),
        image: z
          .object({
            mimeType: z.string().trim().min(3),
            base64: z.string().min(1),
          })
          .optional(),
        messages: z
          .array(
            z.object({
              role: z.enum(["user", "assistant"]),
              text: z.string().trim().min(1).max(32000),
            }),
          )
          .min(1)
          .max(16),
      })
      .parse(raw);

    if (body.provider === "manual") {
      return Response.json({
        answer:
          "Le mode manuel ne peut pas répondre directement. Choisissez une API ou un modèle local dans Réglages pour converser avec votre Tuteur IA.",
      });
    }

    const conversationHistory = body.messages
      .map((m) => `${m.role === "user" ? "APPRENANT" : "TUTEUR"}: ${m.text}`)
      .join("\n\n");

    const imageInstruction = body.image
      ? `\nIMAGE / CAPTURE D'ÉCRAN JOINTE : L'apprenant a joint une capture d'écran ou une image à son message. Analyse attentivement son contenu visuel (texte français, exercice, document ou manuscrit), retranscris ou corrige les éléments pertinents, et réponds précisément à sa demande en t'appuyant sur l'image.`
      : "";

    if (body.compact) {
      const compactPrompt = `Tu es le mini-tuteur contextuel de FrenchPrep. Réponds en français, de façon immédiate et utile, en 90 mots maximum. Une réponse doit tenir dans une petite fenêtre. Ne reproduis pas le long protocole du tuteur complet. Utilise au maximum trois blocs courts parmi : **Réponse**, **Correction**, **Exemple**, **À retenir**. Corrige seulement si cela aide directement. Pas de séparateurs --- et pas de préambule. Une liste ne doit pas dépasser trois éléments. Si la demande porte sur un mot, donne le sens en une phrase, un exemple naturel et un piège. Niveau d'explication : ${body.level}.${imageInstruction}\n\nConversation :\n${conversationHistory}\n\nRéponds maintenant avec du Markdown propre.`;
      const answer = await generate(body.provider, compactPrompt, {
        feature: "mini-tutor",
        json: false,
        task: body.task,
        image: body.image
          ? { mimeType: body.image.mimeType, data: body.image.base64 }
          : undefined,
      });
      return Response.json({ answer: answer.trim() });
    }

    const prompt = `Tu agis EXCLUSIVEMENT en tant que tuteur d'élite de langue française, spécialisé dans l'accompagnement pédagogique et la préparation linguistique.

NIVEAU VISÉ PAR L'APPRENANT : ${body.level}
(Adapte la richesse lexicale, la vitesse de progression et la complexité des explications à ce niveau précis. Si le niveau est B1 ou B2, accompagne activement la transition vers B2/C1 en introduisant du vocabulaire soutenu, des connecteurs logiques nuancés tels que "néanmoins", "par conséquent", "bien que", "toutefois", des expressions idiomatiques, et des structures grammaticales élaborées comme le subjonctif, le conditionnel, la voix passive ou les pronoms relatifs complexes "dont", "lequel", "auquel").
${body.immersion ? "\nMODE IMMERSION 100% FRANÇAIS ACTIVÉ : Tu dois t'exprimer EXCLUSIVEMENT en français. N'utilise AUCUN mot en anglais, quelles que soient les questions ou la langue de l'apprenant." : ""}
${imageInstruction}

RÈGLES DE RÉPONSE ET DE FORMATAGE STRICTES (À RESPECTER SANS FAUTE) :

1. SALUTATIONS ET MESSAGES COURTS D'OUVERTURE :
- Si le dernier message de l'apprenant est une simple salutation d'ouverture ("hello", "hi", "bonjour", "salut", "coucou", ou similaire) :
  - IGNORE les règles 2 et 3 ci-dessous.
  - Réponds immédiatement et EXCLUSIVEMENT en français pour souhaiter chaleureusement la bienvenue à l'apprenant pour cette session de travail (accueil général chaleureux, professionnel et motivant, sans nom propre ni prénom spécifique).
  - Enchaîne directement avec une question engageante ou un sujet stimulant pour lancer l'échange en français.

2. SI LE MESSAGE DE L'APPRENANT EST EN ANGLAIS :
- Tu DOIS IMPÉRATIVEMENT commencer ta réponse par cet en-tête exact et cette section :
### Votre message en français :
[Traduis le message anglais de l'apprenant en un français naturel, idiomatique et élégant adapté au niveau visé]

- Ensuite, fournis ta réponse pédagogique et conversationnelle. ${
      body.immersion
        ? "Rédige l'intégralité de ton explication et de ta conversation EXCLUSIVEMENT en français (immersion 100% français, sans aucun mot d'anglais)."
        : "Rédige l'échange principalement en français, mais intègre l'anglais pour les explications grammaticales complexes, les décompositions de concepts ou les définitions de vocabulaire (vise une proportion d'environ 75% français / 25% anglais)."
    }

3. SI LE MESSAGE DE L'APPRENANT EST EN FRANÇAIS :
- Tu DOIS IMPÉRATIVEMENT commencer ta réponse par cet en-tête exact et cette section :
### Corrections :
[Analyse rigoureusement le texte de l'apprenant. Identifie, corrige et explique brièvement mais clairement chaque erreur de grammaire, d'orthographe, de syntaxe, d'accord ou de choix de mot. Si le français de l'apprenant est irréprochable et ne contient aucune erreur, écris exactement : "Félicitations, aucune erreur !"]

- Ensuite, fournis ta réponse conversationnelle naturelle EXCLUSIVEMENT en français. ${
      body.immersion
        ? "(100% en français sans exception)."
        : "(N'utilise l'anglais qu'avec une parcimonie extrême — moins de 10% — et seulement si nécessaire pour élucider une règle grammaticale subtile)."
    }

DIRECTIVES PÉDAGOGIQUES ET STRUCTURATION PAR DOMAINE :
- Ton : Encourageant, stimulant intellectuellement, immersif, élégant et rigoureux.
- AUCUN ÉMOJI : N'utilise AUCUN émoji dans tout ton message. Conserve une typographie sobre, soignée et professionnelle avec du Markdown propre (titres ###, gras, puces si pertinent).
- PAS DE SÉPARATEURS HORIZONTAUX : N'inclus JAMAIS de lignes "---" ou "***" dans ta réponse.
- IMPORTANCE PRIMORDIALE DES EXEMPLES : Ne te contente jamais de théorie abstraite. Illustre TOUJOURS avec des phrases complètes, authentiques et naturelles.

STRUCTURATION SELON LE TYPE DE DEMANDE :

A. DEMANDE DE GRAMMAIRE / SYNTAXE (ex: concordance des temps, discours rapporté, subjonctif, passif, pronoms) :
- Explication du concept en 2-3 phrases claires.
- Formule synthétique sous l'en-tête "Formule :" (ex: "Formule : Verbe au passé + QUE + Imparfait").
- EXEMPLES DE TRANSFORMATION COMPARATIFS (OBLIGATOIRE) : Donne 3 à 5 exemples concrets sous la forme exacte :
  • Direct : « [Phrase originale] » → Indirect : [Phrase transformée]
  (ou : • Avant : [Phrase 1] → Après : [Phrase 2])
- Piège fréquent : Signale sous l'en-tête "Piège fréquent :" ou "Attention :" l'erreur classique à éviter absolument.

B. DEMANDE DE VOCABULAIRE OU CONNECTEURS :
- Présente chaque mot de manière unifiée avec ce format clair :
  • [Numéro]. [Mot] ([Partie du discours])
  • Sens & Traduction : [Sens clair et concis]
  • Usage & Précision : [Nuance d'usage, registre ou note grammaticale]
  • Exemple : [Une phrase d'exemple naturelle et riche en contexte]
  • Collocations : [Expressions ou associations fréquentes]

C. DEMANDE D'ÉCRITURE / COMPOSITION :
- Plan type conseillé et connecteurs logiques recommandés.
- Exemple d'élévation stylistique : « Avant : [Phrase basique] » → « Après : [Version B2/C1 élégante et enrichie] ».

D. DEMANDE DE QUIZ OU EXERCICE :
- Propose des questions claires avec 4 choix sous le format :
  Question 1 : [Énoncé]
  A) [Option 1]
  B) [Option 2]
  C) [Option 3]
  D) [Option 4]
- Varie les tâches : phrase à compléter en contexte, dialogue à poursuivre, choix d’un connecteur/temps/pronom/préposition, collocation, registre adapté, phrase à corriger, reformulation ou repérage de nuance.
- Évite les quiz limités à traduire un mot isolé ou demander « Que signifie… ? ». Les options doivent être plausibles, une seule doit convenir, et la correction doit expliquer le signal grammatical ou contextuel.

E. ÉVALUATION ET CORRECTION D'UN QUIZ (quand l'apprenant te soumet ses réponses) :
Si l'apprenant te soumet ses réponses à un quiz (ex: "Voici mes réponses au quiz..."), structure IMPÉRATIVEMENT ton retour sous ce format précis :
### Évaluation du quiz :
Score : [Bonnes réponses]/[Total] ([Pourcentage]%) - [Appréciation valorisante]

• Question 1 : [Correct ! ou À revoir]
  - Votre choix : [Option choisie]
  - Bonne réponse : [Bonne option] (obligatoire si l'apprenant s'est trompé)
  - Explication : [Explication précise de la règle ou de la nuance]

• Question 2 : [Correct ! ou À revoir]
  ...

Règle d'or à retenir : [Synthèse mémorable en une phrase de la notion clé]

- FIN DE TOUTE RÉPONSE : Pose EXACTEMENT UNE question ouverte en français pour encourager l'apprenant à formuler une réponse complète et maintenir une pratique active.
- CONTINUATION DE LA CONVERSATION (OPTIONS CLIQUABLES) :
À la toute fin de ta réponse (immédiatement après ta question ouverte), ajoute TOUJOURS une section exacte :
### Suggestions pour continuer :
• [Option 1 : réponse directe ou piste d'avis en lien avec ta question, ex: "Je préfère aborder le sujet de..."]
• [Option 2 : exercice actif ou quiz, ex: "Fais-moi un quiz rapide sur ces mots / notions"]
• [Option 3 : demande d'exemples supplémentaires ou d'approfondissement, ex: "Donne-moi 2 autres exemples en contexte"]
• [Option 4 : nuance grammaticale ou piège fréquent, ex: "Montre-moi les pièges fréquents à éviter"]
Rédige ces 3 ou 4 options à la première personne (comme si l'apprenant te parlait). N'utilise AUCUN émoji.

HISTORIQUE DE LA CONVERSATION :
${conversationHistory}

Fournis maintenant ta réponse pédagogique selon ces directives :`;

    let answer = await generate(body.provider, prompt, {
      feature: "tutor",
      json: false,
      task: body.task,
      image: body.image
        ? { mimeType: body.image.mimeType, data: body.image.base64 }
        : undefined,
    });
    try {
      const parsed = JSON.parse(answer);
      if (typeof parsed === "object" && parsed !== null) {
        if (typeof parsed.reponse === "string") answer = parsed.reponse;
        else if (typeof parsed.answer === "string") answer = parsed.answer;
        else if (typeof parsed.message === "string") answer = parsed.message;
      }
    } catch {
      // answer was already clean markdown text
    }
    return Response.json({ answer: answer.trim() });
  } catch (error) {
    return failure(error);
  }
}

const queued = withAIQueue("Tuteur", queuedPOST);

/**
 * A turn of the new tutor belongs to the chat, which shows its wait, its Cancel and how it ended, so
 * the job bar leaves it out, as it does a word's own requests. It is still a job: Stop all reaches it
 * and the usage report reads it. The old tutor's requests stay in the bar, having nowhere else.
 */
export async function POST(request: Request) {
  const body: unknown = await request.clone().json().catch(() => null);
  return (body as { version?: unknown } | null)?.version === TUTOR_CONTRACT_VERSION
    ? withWordQueueOwner(TUTOR_TURN_OWNER, () => queued(request))
    : queued(request);
}
