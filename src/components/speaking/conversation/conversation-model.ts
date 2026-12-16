// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// The conversation's data and pure helpers (12.8 split them from FreeFlowConversation, unchanged).
import {
  NewsIcon,
  TopicDailyIcon,
  TopicFreeIcon,
  TopicLeisureIcon,
  TopicSettleIcon,
  TopicTravelIcon,
  TopicWorkIcon,
} from "@/components/ui/icons";

export interface UserCorrection {
  original: string;
  betterWay: string;
  explanation: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  translation?: string;
  durationSec?: number;
  wpm?: number;
  fillerWords?: string[];
  connectors?: string[];
  tip?: string;
  correction?: UserCorrection;
  suggestedReplies?: string[];
  suggestedReplyTranslations?: string[];
  suggestedReplyTags?: string[][];
  continuationTopics?: string[];
  coachActions?: Array<{ label: string; intent: string }>;
  createdAt: number;
}

export interface ConversationSession {
  id: string;
  title: string;
  topic: string;
  level: string;
  createdAt: number;
  messages: ChatMessage[];
}

export interface GuidedConversationLesson {
  promptId: string;
  title: string;
  scenario: string;
  taskType: string;
  level: string;
  tips: string[];
  continuationTopics?: string[];
  coachActions?: Array<{ label: string; intent: string }>;
  responseStructure?: Array<{ step: string; purpose: string }>;
  openingLine?: string;
  openingSuggestions?: PracticeSuggestion[];
}

export type SpeakingTaskMode =
  "free" | "interview" | "information" | "persuasion" | "opinion";
export type PracticeSuggestion = { french: string; english?: string; tags?: string[] };

export function getSpeakingTaskMode(taskType?: string): SpeakingTaskMode {
  const task = (taskType || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (task.includes("section b")) return "persuasion";
  if (task.includes("tache 3") || task.includes("opinion")) return "opinion";
  if (task.includes("section a") || task.includes("tache 2"))
    return "information";
  if (task.includes("tache 1")) return "interview";
  return "free";
}

export const SUGGESTION_TAG_LABELS: Record<string, string> = {
  reponse_directe: "Réponse directe",
  exemple_concret: "Exemple concret",
  opinion_nuancee: "Opinion nuancée",
  question_precise: "Question précise",
  question_relance: "Relance",
  argument: "Argument",
  repondre_objection: "Répondre à une objection",
  transition: "Transition",
  detail: "Précision",
  conclusion: "Conclusion",
  cloture_politesse: "Clôture polie",
};

export function defaultSuggestionTags(mode: SpeakingTaskMode): string[][] {
  const byMode: Record<SpeakingTaskMode, string[][]> = {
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
  return byMode[mode];
}

export function defaultResponseStructure(mode: SpeakingTaskMode) {
  if (mode === "opinion")
    return [
      {
        step: "Présenter votre position",
        purpose: "Répondez clairement à la question et annoncez votre avis.",
      },
      {
        step: "Développer une raison",
        purpose:
          "Expliquez le bénéfice ou la cause qui soutient votre opinion.",
      },
      {
        step: "Donner un exemple précis",
        purpose:
          "Illustrez l'idée avec une expérience ou une situation concrète.",
      },
      {
        step: "Ajouter une nuance",
        purpose:
          "Reconnaissez une limite ou un autre point de vue et répondez-y.",
      },
      {
        step: "Conclure votre réponse",
        purpose: "Résumez votre position sans répéter tout le paragraphe.",
      },
    ];
  if (mode === "persuasion")
    return [
      {
        step: "Relier votre idée à son besoin",
        purpose:
          "Montrez que vous avez compris ce qui compte pour votre interlocuteur.",
      },
      {
        step: "Présenter un avantage",
        purpose:
          "Choisissez un bénéfice concret plutôt qu'une promesse générale.",
      },
      {
        step: "Appuyer avec un exemple",
        purpose:
          "Montrez comment la proposition fonctionnerait dans la pratique.",
      },
      {
        step: "Répondre à une réserve",
        purpose:
          "Reconnaissez l'objection puis proposez une adaptation ou un compromis.",
      },
      {
        step: "Proposer la prochaine étape",
        purpose: "Terminez par une invitation simple à décider ou à essayer.",
      },
    ];
  return [];
}

export function buildLessonOpeningLine(
  lesson: Pick<GuidedConversationLesson, "title" | "scenario">,
  mode: SpeakingTaskMode,
) {
  const title = lesson.title.trim();
  if (mode === "interview")
    return `Pour commencer, pouvez-vous vous présenter et me parler de votre parcours, notamment de ce qui vous amène à ${title.toLowerCase()} ?`;
  if (mode === "information")
    return `Bonjour, vous m’appelez au sujet de « ${title} ». Pour que je vous renseigne utilement, qu’aimeriez-vous savoir en priorité ?`;
  if (mode === "persuasion")
    return `Salut ! Tu voulais me parler de « ${title} ». Explique-moi ce que tu proposes et pourquoi tu penses que cela pourrait me plaire.`;
  if (mode === "opinion")
    return `Vous allez donner votre avis sur « ${title} ». Quelle est votre position, et quel argument vous paraît le plus important ?`;
  return `Pour notre échange sur « ${title} », quel aspect aimeriez-vous aborder en premier ?`;
}

export function buildLessonOpeningSuggestions(
  lesson: Pick<
    GuidedConversationLesson,
    "title" | "scenario" | "openingSuggestions"
  >,
  mode: SpeakingTaskMode,
): PracticeSuggestion[] {
  const generated = lesson.openingSuggestions?.filter(
    (item) => item.french.trim().length > 0,
  );
  if (generated?.length === 3) return generated;

  const context = `${lesson.title} ${lesson.scenario}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (mode === "information") {
    const questions: PracticeSuggestion[] = [];
    if (/loyer|prix|tarif|cout|budget|charge|frais/.test(context))
      questions.push({
        french:
          "Pourriez-vous me préciser le montant du loyer et les charges qui sont comprises ?",
        tags: ["question_precise", "detail"],
      });
    if (/transport|metro|bus|proximite|quartier|commerce|adresse/.test(context))
      questions.push({
        french:
          "Quels transports en commun et quels commerces se trouvent à proximité du logement ?",
        tags: ["question_precise", "detail"],
      });
    if (/disponib|date|bail|contrat|condition|caution|depot/.test(context))
      questions.push({
        french:
          "À partir de quelle date le logement est-il disponible et quelles sont les conditions du bail ?",
        tags: ["question_precise", "question_relance"],
      });
    if (/meuble|equipement|inclus/.test(context))
      questions.push({
        french:
          "Le logement est-il meublé, et quels équipements ou services sont inclus ?",
        tags: ["question_precise", "detail"],
      });
    if (/horaire|heure|jour|duree|planning|disponibil/.test(context))
      questions.push({
        french:
          "Quels jours et quels horaires sont possibles, et combien de temps faut-il prévoir ?",
        tags: ["question_precise", "detail"],
      });
    if (/inscription|formation|cours|atelier|programme/.test(context))
      questions.push({
        french:
          "Quel est le contenu du programme et comment faut-il procéder pour s’inscrire ?",
        tags: ["question_precise", "question_relance"],
      });
    if (/emploi|poste|travail|salaire|contrat|recrut/.test(context))
      questions.push({
        french:
          "Pourriez-vous m’en dire plus sur les responsabilités du poste et les conditions du contrat ?",
        tags: ["question_precise", "detail"],
      });
    if (questions.length < 3)
      questions.push({
        french: `Concernant « ${lesson.title} », pourriez-vous me préciser les principales conditions à connaître avant de prendre une décision ?`,
        tags: ["question_precise", "detail"],
      });
    if (questions.length < 3)
      questions.push({
        french:
          "Quelle serait la prochaine étape si je souhaite donner suite à cette annonce ?",
        tags: ["question_relance"],
      });
    return questions.slice(0, 3);
  }

  if (mode === "interview")
    return [
      {
        french:
          "Je m’appelle [votre prénom] et je viens de [votre ville ou pays]. En ce moment, je travaille ou j’étudie dans le domaine de [votre domaine].",
        tags: ["reponse_directe"],
      },
      {
        french:
          "Mon parcours m’a surtout appris à [compétence ou expérience]. J’aimerais maintenant continuer à progresser en français pour [votre objectif concret].",
        tags: ["exemple_concret", "detail"],
      },
      {
        french: `Ce qui m’amène à parler de « ${lesson.title} », c’est mon intérêt pour ce sujet et le lien avec mon projet actuel. Je peux vous expliquer ce qui m’a conduit à ce choix.`,
        tags: ["transition", "exemple_concret"],
      },
    ];

  if (mode === "persuasion")
    return [
      {
        french: `Je voudrais te proposer « ${lesson.title} », parce que cela pourrait vraiment nous être utile. On pourrait commencer simplement et choisir ensemble une option qui nous convient. Qu’en penses-tu ?`,
        tags: ["argument", "question_relance"],
      },
      {
        french: `Je comprends que tu puisses hésiter à propos de « ${lesson.title} ». Pourtant, l’avantage concret serait de pouvoir en profiter sans tout organiser d’un coup; on pourrait faire un essai court et décider ensuite.`,
        tags: ["repondre_objection", "argument"],
      },
      {
        french: `On pourrait adapter « ${lesson.title} » à tes contraintes : fixer un budget, choisir un moment pratique et partager les tâches. Comme ça, tu gardes de la flexibilité tout en profitant de l’idée. Est-ce que ce compromis te conviendrait ?`,
        tags: ["repondre_objection", "conclusion"],
      },
    ];

  if (mode === "opinion")
    return [
      {
        french: `À mon avis, « ${lesson.title} » présente un avantage important pour les personnes concernées. D’abord, cette question touche directement à leur quotidien et à leurs choix. Par exemple, une expérience concrète permettrait de voir les effets de cette situation. Il faut toutefois tenir compte des limites et des besoins différents de chacun. En définitive, je suis favorable à cette approche si elle reste bien encadrée.`,
        tags: ["argument", "conclusion"],
      },
      {
        french: `Je comprends les arguments des deux côtés, mais je penche plutôt pour une solution équilibrée concernant « ${lesson.title} ». Le principal bénéfice serait de répondre au besoin sans négliger les conséquences à long terme. On peut l’illustrer par une situation vécue ou observée dans son entourage. Cependant, cette solution doit être adaptée au contexte plutôt qu’appliquée de la même façon à tous. C’est pourquoi je privilégie une mise en place progressive.`,
        tags: ["opinion_nuancee", "exemple_concret"],
      },
      {
        french: `Pour ma part, je pense que le débat autour de « ${lesson.title} » dépend surtout de la manière dont on met cette idée en pratique. Elle peut apporter un réel progrès, notamment si elle facilite la vie quotidienne. En revanche, sans règles claires, certains risques pourraient apparaître. Il faudrait donc comparer les résultats et écouter les personnes concernées. Cette précaution me semble essentielle avant de généraliser la mesure.`,
        tags: ["opinion_nuancee", "transition", "conclusion"],
      },
    ];

  return [
    {
      french: `J’aimerais d’abord parler de « ${lesson.title} », surtout de la façon dont ce sujet se manifeste dans la vie quotidienne.`,
      tags: ["reponse_directe"],
    },
    {
      french: `Un exemple concret lié à « ${lesson.title} » me vient à l’esprit : je pourrais raconter ce que j’ai observé et ce que j’en ai retenu.`,
      tags: ["exemple_concret"],
    },
    {
      french: `Je pourrais aussi donner un avis plus nuancé sur « ${lesson.title} », en présentant un avantage, une limite et une question à approfondir.`,
      tags: ["opinion_nuancee", "question_relance"],
    },
  ];
}

export const STORAGE_KEY = "frenchprep:speaking-sessions";
export const DEFAULT_PERSONA_VOICE = "fr_FR-siwis-medium";

export const CONVERSATION_TOPICS = [
  "Conversation libre (sans thème)",
  "Café & Vie Quotidienne",
  "Immigration & Installation au Canada",
  "Voyages, Cultures & Aventures",
  "Monde du Travail & Télétravail",
  "Gastronomie, Loisirs & Passions",
  "Actualités & Société",
];

export const TOPIC_DETAILS = [
  {
    title: CONVERSATION_TOPICS[0],
    description: "Laissez la discussion suivre son cours.",
    icon: TopicFreeIcon,
  },
  {
    title: CONVERSATION_TOPICS[1],
    description: "Les habitudes, les rencontres et la vie de tous les jours.",
    icon: TopicDailyIcon,
  },
  {
    title: CONVERSATION_TOPICS[2],
    description: "Le logement, les démarches et les nouveaux repères.",
    icon: TopicSettleIcon,
  },
  {
    title: CONVERSATION_TOPICS[3],
    description: "Les découvertes, les cultures et les souvenirs de voyage.",
    icon: TopicTravelIcon,
  },
  {
    title: CONVERSATION_TOPICS[4],
    description: "La vie professionnelle, les projets et le télétravail.",
    icon: TopicWorkIcon,
  },
  {
    title: CONVERSATION_TOPICS[5],
    description: "Les plaisirs, les passions et les bonnes adresses.",
    icon: TopicLeisureIcon,
  },
  {
    title: CONVERSATION_TOPICS[6],
    description: "Les idées, les médias et les sujets de société.",
    icon: NewsIcon,
  },
];

export const CEFR_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
