// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Sample content for the tutor directions. The part shapes are a sketch of what T.3a will define;
 * the French is real. Cited terms use « » here and are shown as inline emphasis by QuotedText.
 */
export type Part =
  | { id: string; kind: "text"; text: string }
  | { id: string; kind: "correction"; wrong: string; right: string; why: string }
  | {
      id: string;
      kind: "word";
      word: string;
      grammar: string;
      meaning: string;
      register: string;
      near: string;
    }
  | { id: string; kind: "example"; french: string; note: string }
  | { id: string; kind: "rule"; title: string; lines: { use: string; sample: string }[] }
  | { id: string; kind: "trap"; title: string; text: string }
  | { id: string; kind: "tip"; title: string; text: string }
  | {
      id: string;
      kind: "quiz";
      question: string;
      sentence: string;
      options: string[];
      answer: number;
      why: string;
    }
  | { id: string; kind: "exercise"; title: string; meta: string }
  | { id: string; kind: "actions" };

export type Message = {
  id: string;
  from: "learner" | "tutor";
  /** Where the sample can scroll to: `&at=word`. */
  at?: string;
  text?: string;
  parts?: Part[];
};

export const conversationTitle = "Bien que et le subjonctif";

export const conversation: Message[] = [
  {
    id: "m1",
    from: "learner",
    at: "correction",
    text: "Bien que j’ai beaucoup de travail, je vais sortir ce soir.",
  },
  {
    id: "m2",
    from: "tutor",
    parts: [
      {
        id: "p-correction",
        kind: "correction",
        wrong: "j’ai",
        right: "j’aie",
        why: "« Bien que » demande le subjonctif.",
      },
      {
        id: "p-plain-1",
        kind: "text",
        text: "Sortir un peu vous fera du bien, vous avez raison ! Qu’est-ce que vous avez prévu ?",
      },
    ],
  },
  {
    id: "m3",
    from: "learner",
    at: "word",
    text: "Je vais au cinéma avec une amie. Pour le TCF, je cherche un mot plus soutenu que « mais ». Vous avez une idée ?",
  },
  {
    id: "m4",
    from: "tutor",
    parts: [
      {
        id: "p-plain-2",
        kind: "text",
        text: "Bon film ! Pour l’écrit, je vous propose un mot que les correcteurs aiment bien retrouver.",
      },
      {
        id: "p-word",
        kind: "word",
        word: "néanmoins",
        grammar: "adverbe",
        meaning: "Malgré cela, et pourtant. Il reconnaît une idée, puis la dépasse.",
        register: "Soutenu",
        near: "pourtant, toutefois, cependant",
      },
      {
        id: "p-example",
        kind: "example",
        french: "Le projet est risqué ; néanmoins, il mérite d’être tenté.",
        note: "Il se place souvent après un point-virgule.",
      },
    ],
  },
  {
    id: "m5",
    from: "learner",
    at: "rule",
    text: "Et avec « malgré », je peux dire « malgré que j’aie du travail » ?",
  },
  {
    id: "m6",
    from: "tutor",
    parts: [
      {
        id: "p-plain-3",
        kind: "text",
        text: "Vous l’entendrez sûrement, mais à l’examen, je vous conseille de l’éviter. Voici comment choisir.",
      },
      {
        id: "p-rule",
        kind: "rule",
        title: "Exprimer la concession",
        lines: [
          { use: "« bien que », « quoique » + subjonctif", sample: "Bien qu’il pleuve, nous sortons." },
          { use: "« même si » + indicatif", sample: "Même s’il pleut, nous sortons." },
          { use: "« malgré » + nom", sample: "Malgré la pluie, nous sortons." },
        ],
      },
      {
        id: "p-trap",
        kind: "trap",
        title: "« Malgré que »",
        text: "Très courant à l’oral, mais souvent critiqué. À l’écrit, préférez « bien que ».",
      },
      {
        id: "p-tip",
        kind: "tip",
        title: "Pour votre texte argumenté",
        text: "« Certes…, néanmoins… » montre en quelques mots que vous savez nuancer.",
      },
    ],
  },
  { id: "m7", from: "learner", at: "quiz", text: "D’accord. Vous pouvez me tester ?" },
  {
    id: "m8",
    from: "tutor",
    parts: [
      { id: "p-plain-4", kind: "text", text: "Avec plaisir ! Une seule question pour commencer." },
      {
        id: "p-quiz",
        kind: "quiz",
        question: "Quelle expression complète la phrase ?",
        sentence: "___ il fasse froid, nous irons à la plage.",
        options: ["Bien qu’", "Même s’", "Parce qu’"],
        answer: 0,
        why: "« Fasse » est au subjonctif, et seul « bien que » l’appelle ici.",
      },
      {
        id: "p-exercise",
        kind: "exercise",
        title: "Exprimer la concession",
        meta: "Grammaire · 10 questions · 8 min",
      },
    ],
  },
  { id: "m9", from: "learner", at: "actions", text: "C’était facile ! Je fais quoi maintenant ?" },
  {
    id: "m10",
    from: "tutor",
    parts: [
      {
        id: "p-plain-5",
        kind: "text",
        text: "Bravo, vous progressez vite sur ce point. Voici ce que je vous propose. C’est vous qui choisissez.",
      },
      { id: "p-actions", kind: "actions" },
    ],
  },
];

export const longQuestion: Message = {
  id: "l1",
  from: "learner",
  text: "Quelle est la différence entre « pourtant », « cependant », « toutefois » et « néanmoins » ?",
};

export const longReply: Message = {
  id: "l2",
  from: "tutor",
  parts: [
    {
      id: "l-1",
      kind: "text",
      text: "Bonne question ! Ces quatre mots marquent tous une opposition et, dans bien des phrases, on peut passer de l’un à l’autre sans changer le sens. Ce qui les sépare, c’est surtout le registre et la force de l’opposition.",
    },
    {
      id: "l-2",
      kind: "text",
      text: "« Pourtant » est le plus courant. Il souligne une surprise : on attendait autre chose. « Il a beaucoup révisé, pourtant il a échoué. » Vous pouvez l’utiliser à l’oral comme à l’écrit, sans risque.",
    },
    {
      id: "l-3",
      kind: "text",
      text: "« Cependant » est un peu plus soutenu et plus neutre. Il introduit une réserve, sans idée de surprise. C’est un très bon choix pour ouvrir une phrase dans un texte argumenté : « Cette mesure est utile. Cependant, elle coûte cher. »",
    },
    {
      id: "l-4",
      kind: "text",
      text: "« Toutefois » nuance plus qu’il n’oppose : il apporte une limite à ce qui vient d’être dit. « Vous pouvez entrer ; toutefois, ne touchez à rien. » On le trouve surtout à l’écrit, et dans les consignes.",
    },
    {
      id: "l-5",
      kind: "text",
      text: "« Néanmoins » est le plus soutenu des quatre. Il reconnaît ce qui précède, puis maintient l’idée malgré tout. « Le projet est risqué ; néanmoins, il mérite d’être tenté. » Gardez-le pour l’écrit soigné : une fois par texte suffit.",
    },
    {
      id: "l-6",
      kind: "text",
      text: "En pratique, pour votre examen : « pourtant » à l’oral, « cependant » pour structurer vos paragraphes, et « néanmoins » pour une touche soignée dans la conclusion. Si vous voulez, écrivez-moi une phrase avec chacun, et je vous dirai si elle sonne juste.",
    },
  ],
};

export const waitQuestion = "Et « quoique », c’est exactement pareil que « bien que » ?";

export const planStarters = [
  { id: "s1", skill: "listening", group: "Dans votre plan", text: "Préparer la dictée d’aujourd’hui" },
  { id: "s2", skill: "grammar", group: "Vos erreurs", text: "Revoir mes 3 erreurs sur le subjonctif" },
  { id: "s3", skill: "vocabulary", group: "Vos mots", text: "Réviser mes 12 mots enregistrés" },
  { id: "s4", skill: "writing", group: "Votre écrit", text: "Reprendre ma dernière lettre" },
] as const;

export const lessonStarters = [
  { id: "s5", skill: "reading", group: "Cette phrase", text: "Expliquer la phrase sélectionnée" },
  { id: "s6", skill: "vocabulary", group: "Ce texte", text: "Les mots difficiles de ce passage" },
  { id: "s7", skill: "grammar", group: "Ce texte", text: "Me tester sur ce texte" },
] as const;

export const attachedForPage = [
  { id: "plan", icon: "today", label: "Plan du jour", detail: "Dictée, puis un texte à lire" },
  { id: "mistakes", icon: "mistakes", label: "3 erreurs de quiz", detail: "Subjonctif, depuis lundi" },
  { id: "words", icon: "words", label: "12 mots enregistrés", detail: "Les plus récents" },
  { id: "writing", icon: "writing", label: "Dernier écrit", detail: "Lettre de réclamation, mardi" },
] as const;

export const attachedOnLesson = [
  {
    id: "screen",
    icon: "screen",
    label: "Leçon : Travailler quatre jours",
    detail: "Le texte que vous lisez",
  },
  {
    id: "selection",
    icon: "selection",
    label: "Phrase : Bien que la réforme séduise…",
    detail: "La phrase sélectionnée",
  },
  ...attachedForPage,
] as const;

export type Attached = (typeof attachedOnLesson)[number];

export const history = [
  {
    group: "Aujourd’hui",
    rows: [
      { id: "h1", title: conversationTitle, meta: "10 messages · depuis une leçon" },
      { id: "h2", title: "Préparer l’expression orale", meta: "6 messages" },
    ],
  },
  {
    group: "Hier",
    rows: [
      { id: "h3", title: "Les connecteurs de l’opposition", meta: "14 messages" },
      { id: "h4", title: "Le subjonctif après « il faut que »", meta: "8 messages · depuis un quiz" },
    ],
  },
  {
    group: "Cette semaine",
    rows: [
      { id: "h5", title: "Négocier un délai par courriel", meta: "12 messages" },
      { id: "h6", title: "Corriger ma lettre de réclamation", meta: "9 messages" },
      { id: "h7", title: "Les chiffres à l’oral", meta: "5 messages" },
    ],
  },
];

export const notes = [
  { id: "n1", text: "« Bien que » + subjonctif, « même si » + indicatif.", meta: "Aujourd’hui · Bien que et le subjonctif" },
  { id: "n2", text: "« Certes…, néanmoins… » pour nuancer dans la conclusion.", meta: "Hier · Les connecteurs de l’opposition" },
];

export const lesson = {
  skill: "Lecture",
  title: "Travailler quatre jours par semaine : une fausse bonne idée ?",
  paragraphs: [
    "Depuis quelques années, la semaine de quatre jours s’invite dans le débat public. Plusieurs entreprises françaises l’ont déjà adoptée, et leurs salariés disent souvent mieux concilier leur travail et leur vie personnelle.",
    "Bien que la réforme séduise de nombreux salariés, les économistes restent partagés. Certains y voient un moyen de réduire la fatigue et l’absentéisme ; d’autres craignent que les mêmes tâches, concentrées sur moins de jours, n’augmentent le stress.",
    "Dans les petites structures, la question est encore plus délicate. Un commerce ouvert six jours sur sept ne peut pas fermer du jour au lendemain : il doit réorganiser les plannings, parfois embaucher, et convaincre ses clients que le service restera le même.",
    "Les premières études menées à l’étranger donnent des résultats encourageants, mais leurs auteurs appellent à la prudence : les entreprises volontaires sont rarement représentatives de l’ensemble de l’économie.",
    "Reste une question que les chiffres ne tranchent pas : que voulons-nous faire de ce temps retrouvé ? Pour beaucoup, la réponse dépasse largement le monde de l’entreprise.",
  ],
};

export type Scene =
  | "first"
  | "chat"
  | "long"
  | "wait"
  | "error"
  | "offline"
  | "history";
export const scenes: { id: Scene; label: string }[] = [
  { id: "first", label: "Première ouverture" },
  { id: "chat", label: "Conversation" },
  { id: "long", label: "Réponse longue" },
  { id: "wait", label: "Attente" },
  { id: "error", label: "Erreur" },
  { id: "offline", label: "Sans connexion" },
  { id: "history", label: "Historique" },
];
export type Direction = "thread" | "desk" | "page";
export const directions: { id: Direction; label: string }[] = [
  { id: "thread", label: "A · Le fil" },
  { id: "desk", label: "B · Le bureau" },
  { id: "page", label: "C · La page" },
];
export type Form = "full" | "mini";
export type DirectionProps = {
  form: Form;
  scene: Scene;
  at: string;
  images: boolean;
};

/** A short name for a part, for lists and tokens. */
export function partName(part: Part) {
  switch (part.kind) {
    case "word":
      return { kind: "Carte de mot", title: part.word };
    case "example":
      return { kind: "Exemple", title: part.french };
    case "rule":
      return { kind: "Règle", title: part.title };
    case "trap":
      return { kind: "Piège", title: part.title };
    case "tip":
      return { kind: "Conseil", title: part.title };
    case "quiz":
      return { kind: "Quiz", title: "Une question" };
    case "exercise":
      return { kind: "Exercice", title: part.title };
    default:
      return { kind: "", title: "" };
  }
}
