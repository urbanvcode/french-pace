// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { LabPlan, LabSentence } from "./schema";

export const STUDIO_PILLARS = [
  { label: "Situation", subtitle: "Comprendre le besoin" },
  { label: "Construction", subtitle: "Voir comment cela fonctionne" },
  { label: "Repères", subtitle: "Choisir avec le contexte" },
  { label: "Comparaison", subtitle: "Comprendre la différence" },
  { label: "Pièges", subtitle: "Anticiper les erreurs" },
  { label: "Usage réel", subtitle: "Passer à la vie quotidienne" },
  { label: "À vous", subtitle: "Mettre la notion en pratique" },
  { label: "Exemples", subtitle: "Voir la règle en contexte" },
] as const;
export type StudioGraphic =
  | {
      type: "flow";
      layout?: "sequence" | "choices";
      title: string;
      nodes: { label: string; detail: string; concept?: string }[];
      caption: string;
    }
  | { type: "timeline"; background: string; event: string; caption: string }
  | {
      type: "events";
      title: string;
      events: {
        when: "before" | "reference" | "ongoing" | "after";
        label: string;
        text: string;
        concept?: string;
      }[];
      caption: string;
    }
  | {
      type: "replacement";
      rows: {
        source: string;
        target: string;
        label: string;
        concept: string;
      }[];
    }
  | {
      type: "agreement";
      controller: string;
      base: string;
      ending: string;
      result: string;
      caption: string;
    };
export type StudioLesson = {
  workedExamples?: import("./studio-examples").StudioWorkedExample[];
  id: string;
  title: string;
  category: string;
  level: string;
  minutes: number;
  objective: string;
  introduction: {
    title: string;
    definition: string;
    pointers: string[];
    /** Key ideas (plan concept IDs); older lessons show every concept. */
    focus?: string[];
    prerequisites?: string[];
    /** The introduction's single visual; older lessons reuse situation.graphic. */
    visual?: StudioGraphic;
  };
  concepts: LabPlan["concepts"];
  situation: {
    title: string;
    description: string;
    dialogue: { speaker: string; sentence: LabSentence }[];
    graphic?: StudioGraphic;
    observations: { concept?: string; text: string }[];
  };
  construction: {
    title: string;
    lead: string;
    formulas: {
      label: string;
      concept?: string;
      parts: string[];
      example: LabSentence;
    }[];
    detail: string;
    /** Lexicon-built tables (lessons from 28 October 2026). */
    conjugation?: import("./studio-conjugation").StudioConjugation;
    /** Authored paradigm of older lessons. */
    paradigm?: {
      title: string;
      rows: {
        person: string;
        stem: string;
        ending: string;
        sameSound: boolean;
      }[];
      phonetics: string;
      irregulars: { verb: string; stem: string; example: string }[];
      scope: string;
    };
  };
  signals: {
    title: string;
    lead: string;
    items: {
      label: string;
      kind: "Indice" | "Construction" | "Usage";
      explanation: string;
      example: LabSentence;
    }[];
    caution: string;
  };
  contrast: {
    title: string;
    lead: string;
    items: {
      label: string;
      concept?: string;
      sentence: LabSentence;
      meaning: string;
    }[];
  };
  traps: {
    title: string;
    items: { before: string; after: LabSentence; why: string }[];
  };
  usage: {
    title: string;
    lead: string;
    items: { label: string; sentence: LabSentence; note: string }[];
    takeaway: string;
  };
  practice: {
    questions?: import("../grammar").PracticeQuestion[];
    question: string;
    options: { text: string; correct: boolean; feedback: string }[];
    manipulation: {
      prompt: string;
      before: string;
      answers: string[];
      explanation: string;
    };
    production: string;
    checklist: string[];
  };
};
const sentence = (
  text: string,
  english: string,
  spans: [string, string][] = [],
): LabSentence => ({
  text,
  english,
  annotations: spans.map(([text, conceptId]) => ({
    text,
    conceptId,
    occurrence: 0,
  })),
});
export const STUDIO_LESSONS: StudioLesson[] = [
  {
    id: "past",
    introduction: {
      title: "Deux temps pour construire un récit.",
      definition:
        "L’imparfait et le passé composé permettent de présenter les faits passés sous des angles différents. Ensemble, ils aident à faire voir une scène et à raconter ce qui s’y produit.",
      pointers: [
        "Installer une situation déjà en cours",
        "Faire ressortir un événement",
        "Comprendre comment le choix du temps change le récit",
      ],
    },
    title: "Raconter une scène, puis l’événement",
    category: "Temps",
    level: "B1",
    minutes: 12,
    objective:
      "Distinguer la situation en cours de l’événement qui fait avancer un récit.",
    concepts: [
      {
        id: "passe-compose",
        label: "Passé composé",
        description: "L’événement présenté comme un tout.",
        family: "tense",
      },
      {
        id: "imparfait",
        label: "Imparfait",
        description: "La situation vue dans son déroulement.",
        family: "tense",
      },
    ],
    situation: {
      title: "Le téléphone sonne. Que se passait-il ?",
      observations: [
        {
          concept: "imparfait",
          text: "Préparais montre que le dîner était déjà en préparation au moment de l’appel.",
        },
        {
          concept: "passe-compose",
          text: "As appelé fait ressortir l’événement qui survient pendant cette préparation.",
        },
      ],
      description:
        "Vous racontez à une amie pourquoi vous n’avez pas répondu tout de suite.",
      dialogue: [
        {
          speaker: "Léa",
          sentence: sentence(
            "Pourquoi tu n’as pas répondu ?",
            "Why didn’t you answer?",
          ),
        },
        {
          speaker: "Vous",
          sentence: sentence(
            "Je préparais le dîner quand tu as appelé.",
            "I was making dinner when you called.",
            [
              ["préparais", "imparfait"],
              ["as appelé", "passe-compose"],
            ],
          ),
        },
      ],
      graphic: {
        type: "timeline",
        background: "Je préparais le dîner",
        event: "Tu as appelé",
        caption: "Une scène en cours. Un événement dans cette scène.",
      },
    },
    construction: {
      title: "Deux constructions. Deux rôles.",
      lead: "Choisissez d’abord le point de vue, puis construisez le verbe.",
      formulas: [
        {
          label: "Présenter la scène",
          concept: "imparfait",
          parts: [
            "radical de nous sans -ons",
            "-ais / -ais / -ait / -ions / -iez / -aient",
          ],
          example: sentence(
            "Nous préparons → je préparais.",
            "We prepare → I was preparing.",
            [["préparais", "imparfait"]],
          ),
        },
        {
          label: "Présenter l’événement",
          concept: "passe-compose",
          parts: ["avoir ou être au présent", "participe passé"],
          example: sentence(
            "Tu as appelé pendant le dîner.",
            "You called during dinner.",
            [["as appelé", "passe-compose"]],
          ),
        },
      ],
      detail:
        "À l’imparfait, être utilise le radical ét- : j’étais. Les terminaisons -ais, -ait et -aient ont ici le même son. Au passé composé, le choix de l’auxiliaire dépend du verbe et de sa construction ; avec être, le participe s’accorde généralement avec le sujet. L’accord avec avoir demande une explication distincte.",
      paradigm: {
        title: "Préparer · indicatif imparfait",
        rows: [
          { person: "je", stem: "prépar", ending: "ais", sameSound: true },
          { person: "tu", stem: "prépar", ending: "ais", sameSound: true },
          {
            person: "il / elle / on",
            stem: "prépar",
            ending: "ait",
            sameSound: true,
          },
          { person: "nous", stem: "prépar", ending: "ions", sameSound: false },
          { person: "vous", stem: "prépar", ending: "iez", sameSound: false },
          {
            person: "ils / elles",
            stem: "prépar",
            ending: "aient",
            sameSound: true,
          },
        ],
        phonetics:
          "Les quatre formes marquées du symbole ≈ ont le même son : préparais, préparait, préparaient. Nous et vous se distinguent à l’oral.",
        irregulars: [
          { verb: "être", stem: "ét-", example: "j’étais · nous étions" },
        ],
        scope:
          "Un seul radical exceptionnel est nécessaire ici : être. Les autres verbes suivent le radical de nous au présent, avec certains ajustements orthographiques.",
      },
    },
    signals: {
      title: "Le sens choisit le temps.",
      lead: "Un mot donne une piste. Il ne choisit pas le temps à votre place.",
      items: [
        {
          label: "Une situation déjà en cours",
          kind: "Indice",
          explanation: "On entre dans la scène sans en présenter les limites.",
          example: sentence(
            "À huit heures, je préparais le dîner.",
            "At eight, I was making dinner.",
            [["préparais", "imparfait"]],
          ),
        },
        {
          label: "Un événement présenté comme un tout",
          kind: "Indice",
          explanation: "On situe ce qui s’est produit dans le récit.",
          example: sentence(
            "À huit heures, j’ai appelé Léa.",
            "At eight, I called Léa.",
            [["ai appelé", "passe-compose"]],
          ),
        },
      ],
      caution:
        "Hier, souvent et quand ne déclenchent pas automatiquement un temps. Demandez-vous comment vous présentez l’action.",
    },
    contrast: {
      title: "La même action. Un autre regard.",
      lead: "Ces deux phrases sont correctes. Elles ne racontent pas la scène de la même façon.",
      items: [
        {
          label: "À l’intérieur de la scène",
          concept: "imparfait",
          sentence: sentence(
            "Quand Léa est arrivée, je préparais le dîner.",
            "When Léa arrived, I was making dinner.",
            [
              ["préparais", "imparfait"],
              ["est arrivée", "passe-compose"],
            ],
          ),
          meaning: "La préparation était déjà en cours à son arrivée.",
        },
        {
          label: "La suite des événements",
          concept: "passe-compose",
          sentence: sentence(
            "Quand Léa est arrivée, j’ai préparé le dîner.",
            "When Léa arrived, I made dinner.",
            [
              ["ai préparé", "passe-compose"],
              ["est arrivée", "passe-compose"],
            ],
          ),
          meaning:
            "La préparation est présentée comme l’événement suivant, après son arrivée.",
        },
      ],
    },
    traps: {
      title: "Gardez le sens et la construction.",
      items: [
        {
          before: "Je préparé le dîner.",
          after: sentence("J’ai préparé le dîner.", "I made dinner.", [
            ["ai préparé", "passe-compose"],
          ]),
          why: "Le passé composé demande un auxiliaire conjugué : ai + préparé.",
        },
        {
          before: "Je préparait le dîner.",
          after: sentence("Je préparais le dîner.", "I was making dinner.", [
            ["préparais", "imparfait"],
          ]),
          why: "Avec je, l’imparfait s’écrit -ais, même si -ait se prononce de la même façon.",
        },
      ],
    },
    usage: {
      title: "Le récit vit aussi à l’oral.",
      lead: "La différence entre scène et événement reste utile dans une conversation quotidienne.",
      items: [
        {
          label: "Conversation courante",
          sentence: sentence(
            "On discutait quand Léa est arrivée.",
            "We were chatting when Léa arrived.",
            [
              ["discutait", "imparfait"],
              ["est arrivée", "passe-compose"],
            ],
          ),
          note: "On est fréquent pour parler d’un groupe qui inclut la personne qui parle.",
        },
        {
          label: "Avec nous",
          sentence: sentence(
            "Nous discutions quand Léa est arrivée.",
            "We were chatting when Léa arrived.",
            [
              ["discutions", "imparfait"],
              ["est arrivée", "passe-compose"],
            ],
          ),
          note: "Nous conserve le même sens ici et convient aussi à un récit plus soigné.",
        },
      ],
      takeaway:
        "Imaginez la scène, puis identifiez les événements que vous voulez faire ressortir.",
    },
    practice: {
      question:
        "Léa appelle pendant votre préparation. Quelle phrase présente la préparation en cours ?",
      options: [
        {
          text: "Je préparais le dîner quand Léa a appelé.",
          correct: true,
          feedback:
            "Oui. Préparais installe la scène en cours ; a appelé présente l’événement.",
        },
        {
          text: "J’ai préparé le dîner quand Léa a appelé.",
          correct: false,
          feedback:
            "Cette phrase est grammaticale, mais présente la préparation comme un événement associé à l’appel, plutôt que comme la scène déjà en cours.",
        },
      ],
      manipulation: {
        prompt:
          "Complétez avec préparer à l’imparfait, pour la scène en cours.",
        before: "Je ___ le dîner quand Léa a appelé.",
        answers: ["préparais"],
        explanation:
          "Prépar- + -ais avec je. L’accent de préparais fait partie de l’orthographe.",
      },
      production:
        "Racontez en deux phrases une activité en cours et un événement survenu pendant cette activité. Vous pouvez inventer la scène.",
      checklist: [
        "Une scène à l’imparfait",
        "Un événement au passé composé",
        "Des auxiliaires et terminaisons adaptés au sujet",
      ],
    },
  },
  {
    id: "pronouns",
    introduction: {
      title: "Deux petits mots pour reprendre une idée.",
      definition:
        "Y et EN sont des pronoms : ils reprennent un groupe déjà connu. Ils évitent la répétition, mais ne remplacent ni le sujet de la phrase ni, avec EN, la quantité que vous souhaitez préciser.",
      pointers: [
        "Retrouver le groupe remplacé",
        "Choisir Y ou EN selon la construction",
        "Placer le pronom sans perdre le sujet ni la quantité",
      ],
    },
    title: "Y et EN : remplacer sans répéter",
    category: "Pronoms",
    level: "B1",
    minutes: 10,
    objective:
      "Identifier le complément remplacé et placer Y ou EN dans une phrase simple.",
    concepts: [
      {
        id: "y",
        label: "Y · lieu ou complément en à",
        description:
          "Remplace ici un lieu ou un complément non humain introduit par à.",
        family: "pronoun",
      },
      {
        id: "en",
        label: "EN · quantité ou complément en de",
        description:
          "Remplace ici une quantité indéfinie ou un complément introduit par de.",
        family: "pronoun",
      },
    ],
    situation: {
      title: "Une conversation, sans les répétitions.",
      observations: [
        {
          concept: "y",
          text: "Y reprend au marché. Le lieu est déjà connu grâce à la question de Léa.",
        },
        {
          concept: "en",
          text: "EN reprend les pommes. Trois reste dans la réponse pour en préciser le nombre.",
        },
      ],
      description: "Vous organisez une course au marché avec une amie.",
      dialogue: [
        {
          speaker: "Léa",
          sentence: sentence(
            "Tu vas au marché ? Tu achètes des pommes ?",
            "Are you going to the market? Are you buying apples?",
          ),
        },
        {
          speaker: "Vous",
          sentence: sentence(
            "Oui, j’y vais. J’en achète trois.",
            "Yes, I’m going there. I’m buying three.",
            [
              ["y", "y"],
              ["en", "en"],
            ],
          ),
        },
      ],
      graphic: {
        type: "replacement",
        rows: [
          { source: "au marché", target: "y", label: "Le lieu", concept: "y" },
          {
            source: "des pommes",
            target: "en",
            label: "Ce qu’on compte",
            concept: "en",
          },
        ],
      },
    },
    construction: {
      title: "Remplacer le groupe. Garder la quantité.",
      lead: "Dans ces phrases simples, le pronom se place avant le verbe conjugué.",
      formulas: [
        {
          label: "Reprendre le lieu",
          concept: "y",
          parts: ["sujet", "y", "verbe"],
          example: sentence(
            "Je vais au marché → j’y vais.",
            "I’m going to the market → I’m going there.",
            [["y", "y"]],
          ),
        },
        {
          label: "Reprendre ce qu’on compte",
          concept: "en",
          parts: ["sujet", "en", "verbe", "quantité conservée"],
          example: sentence(
            "J’achète trois pommes → j’en achète trois.",
            "I’m buying three apples → I’m buying three.",
            [["en", "en"]],
          ),
        },
      ],
      detail:
        "Avec un infinitif, le pronom se place généralement devant le verbe dont il dépend : je vais en acheter trois. À l’impératif affirmatif, l’ordre change : vas-y. Pour une personne, on emploie souvent une autre construction : je pense à Léa → je pense à elle. Cette leçon se concentre sur les lieux, les choses et les quantités.",
    },
    signals: {
      title: "Retrouvez le groupe d’origine.",
      lead: "Regardez le sens et la construction complète avant de choisir.",
      items: [
        {
          label: "Aller à un lieu",
          kind: "Construction",
          explanation: "Y reprend ici la destination déjà connue.",
          example: sentence(
            "Je vais à la bibliothèque. J’y vais demain.",
            "I’m going to the library. I’m going there tomorrow.",
            [["y", "y"]],
          ),
        },
        {
          label: "Parler de quelque chose",
          kind: "Construction",
          explanation:
            "EN reprend ici le sujet de la conversation introduit par de.",
          example: sentence(
            "Nous parlons du voyage. Nous en parlons souvent.",
            "We talk about the trip. We talk about it often.",
            [["en", "en"]],
          ),
        },
      ],
      caution:
        "Une préposition seule ne suffit pas : identifiez ce qui est remplacé. EN peut aussi reprendre une quantité, sans de visible dans la phrase d’origine.",
    },
    contrast: {
      title: "Même lieu, trajet différent.",
      lead: "Ces réponses sont correctes. Le pronom change le lieu repris et la direction du déplacement.",
      items: [
        {
          label: "Aller à ce lieu",
          concept: "y",
          sentence: sentence(
            "Tu vas au marché ? Oui, j’y vais.",
            "Are you going to the market? Yes, I’m going there.",
            [["y", "y"]],
          ),
          meaning: "Y reprend au marché : le lieu vers lequel je vais.",
        },
        {
          label: "Venir de ce lieu",
          concept: "en",
          sentence: sentence(
            "Tu viens du marché ? Oui, j’en viens.",
            "Are you coming from the market? Yes, I’m coming from there.",
            [["en", "en"]],
          ),
          meaning:
            "EN reprend du marché : le lieu d’où je viens. Le verbe change aussi pour exprimer ce trajet.",
        },
      ],
    },
    traps: {
      title: "Le pronom ne remplace pas tout.",
      items: [
        {
          before: "Oui, y vais.",
          after: sentence("Oui, j’y vais.", "Yes, I’m going there.", [
            ["y", "y"],
          ]),
          why: "Y remplace le lieu, pas le sujet. Il faut conserver je, élidé en j’.",
        },
        {
          before: "J’en achète trois pommes.",
          after: sentence("J’en achète trois.", "I’m buying three.", [
            ["en", "en"],
          ]),
          why: "Dans cette réponse simple, EN reprend déjà les pommes. Gardez trois pour préciser la quantité.",
        },
      ],
    },
    usage: {
      title: "Des réponses courtes, mais complètes.",
      lead: "Y et EN sont utiles aussi bien à l’oral qu’à l’écrit. C’est l’entourage de la phrase qui peut changer de registre.",
      items: [
        {
          label: "Écrit standard",
          sentence: sentence(
            "Je n’en achète pas aujourd’hui.",
            "I’m not buying any today.",
            [["en", "en"]],
          ),
          note: "Conservez ne dans une négation à l’écrit standard.",
        },
        {
          label: "Oral familier fréquent",
          sentence: sentence(
            "J’en achète pas aujourd’hui.",
            "I’m not buying any today.",
            [["en", "en"]],
          ),
          note: "Ne est souvent omis à l’oral familier ; EN garde sa place avant le verbe.",
        },
      ],
      takeaway:
        "Identifiez le groupe repris, choisissez le pronom, puis vérifiez le sujet et la quantité.",
    },
    practice: {
      question:
        "Tu achètes trois pommes ? Choisissez la réponse qui reprend les pommes et conserve leur nombre.",
      options: [
        {
          text: "Oui, j’y achète trois.",
          correct: false,
          feedback:
            "Y reprendrait un lieu ici ; il ne reprend pas les pommes qu’on compte.",
        },
        {
          text: "Oui, j’en achète trois.",
          correct: true,
          feedback: "Oui. EN reprend les pommes et trois indique la quantité.",
        },
        {
          text: "Oui, j’en achète.",
          correct: false,
          feedback:
            "Cette phrase est grammaticale, mais ne conserve pas le nombre demandé : trois.",
        },
      ],
      manipulation: {
        prompt: "Complétez uniquement le pronom qui reprend au marché.",
        before: "Tu vas au marché ? Oui, j’___ vais.",
        answers: ["y"],
        explanation: "Y reprend au marché. Je s’élide devant y : j’y vais.",
      },
      production:
        "Imaginez une course à faire. Écrivez une phrase avec Y pour un lieu, puis une phrase avec EN et une quantité.",
      checklist: [
        "Un lieu clairement repris par Y",
        "Une quantité conservée avec EN",
        "Un sujet et un verbe dans chaque phrase",
      ],
    },
  },
  {
    id: "agreement",
    introduction: {
      title: "Un lien entre le nom et l’adjectif.",
      definition:
        "L’adjectif précise une caractéristique du nom. En français, sa forme dépend généralement du genre et du nombre de ce nom : c’est l’accord. Certaines marques s’écrivent sans s’entendre.",
      pointers: [
        "Identifier le nom que l’adjectif décrit",
        "Repérer son genre et son nombre",
        "Vérifier les marques écrites, même silencieuses",
      ],
    },
    title: "L’adjectif s’accorde avec le nom",
    category: "Accords",
    level: "A2",
    minutes: 9,
    objective:
      "Relier un adjectif au nom qu’il décrit et former un accord régulier.",
    concepts: [
      {
        id: "nom",
        label: "Le nom · donne l’accord",
        description: "Le nom détermine le genre et le nombre.",
        family: "agreement",
      },
      {
        id: "adjectif",
        label: "L’adjectif · reçoit l’accord",
        description: "L’adjectif décrit le nom et s’accorde avec lui.",
        family: "agreement",
      },
    ],
    situation: {
      title: "Quelle veste cherchez-vous ?",
      observations: [
        {
          concept: "nom",
          text: "Veste est féminin singulier ; chaussures est féminin pluriel. Ces noms donnent l’accord.",
        },
        {
          concept: "adjectif",
          text: "Noire reçoit e avec veste ; noires reçoit es avec chaussures. Ici, la différence s’écrit sans s’entendre.",
        },
      ],
      description:
        "Dans une boutique, vous décrivez les vêtements que vous souhaitez essayer.",
      dialogue: [
        {
          speaker: "Vendeur",
          sentence: sentence(
            "Vous cherchez quelle veste ?",
            "What kind of jacket are you looking for?",
          ),
        },
        {
          speaker: "Vous",
          sentence: sentence(
            "Une veste noire. Et des chaussures noires.",
            "A black jacket. And black shoes.",
            [
              ["veste", "nom"],
              ["noire", "adjectif"],
              ["chaussures", "nom"],
              ["noires", "adjectif"],
            ],
          ),
        },
      ],
      graphic: {
        type: "agreement",
        controller: "des chaussures",
        base: "noir",
        ending: "es",
        result: "féminin · pluriel",
        caption: "Le nom donne le genre et le nombre. L’adjectif les reçoit.",
      },
    },
    construction: {
      title: "Trouvez le nom. Accordez l’adjectif.",
      lead: "Pour un adjectif régulier comme noir, ajoutez les marques qui conviennent.",
      formulas: [
        {
          label: "Féminin singulier",
          concept: "adjectif",
          parts: ["noir", "e"],
          example: sentence("Une veste noire.", "A black jacket.", [
            ["veste", "nom"],
            ["noire", "adjectif"],
          ]),
        },
        {
          label: "Féminin pluriel",
          concept: "adjectif",
          parts: ["noir", "e", "s"],
          example: sentence("Des chaussures noires.", "Black shoes.", [
            ["chaussures", "nom"],
            ["noires", "adjectif"],
          ]),
        },
      ],
      detail:
        "Noir, noire, noirs et noires se prononcent de la même façon dans ces exemples : l’accord est visible à l’écrit. Avec petit → petite, le féminin s’entend. Les adjectifs déjà terminés par e, comme rouge, ne prennent pas un deuxième e au féminin. Certaines couleurs et certains adjectifs ont d’autres règles.",
    },
    signals: {
      title: "Le nom commande, même à distance.",
      lead: "Le déterminant aide à repérer le genre et le nombre. Vérifiez toujours quel nom est décrit.",
      items: [
        {
          label: "Une veste",
          kind: "Construction",
          explanation: "Veste est féminin singulier : noire prend e.",
          example: sentence("Cette veste est noire.", "This jacket is black.", [
            ["veste", "nom"],
            ["noire", "adjectif"],
          ]),
        },
        {
          label: "Des chaussures",
          kind: "Construction",
          explanation: "Chaussures est féminin pluriel : noires prend es.",
          example: sentence(
            "Ces chaussures sont noires.",
            "These shoes are black.",
            [
              ["chaussures", "nom"],
              ["noires", "adjectif"],
            ],
          ),
        },
      ],
      caution:
        "Des indique le pluriel, mais pas le genre. Il faut connaître le genre du nom : une chaussure.",
    },
    contrast: {
      title: "Une lettre peut s’écrire sans s’entendre.",
      lead: "Le nom change le nombre de l’adjectif. Dans ces groupes, noire et noires ont le même son.",
      items: [
        {
          label: "Un seul objet",
          concept: "nom",
          sentence: sentence("Une chaussure noire.", "One black shoe.", [
            ["chaussure", "nom"],
            ["noire", "adjectif"],
          ]),
          meaning: "Féminin singulier : on écrit noire.",
        },
        {
          label: "Plusieurs objets",
          concept: "adjectif",
          sentence: sentence("Des chaussures noires.", "Black shoes.", [
            ["chaussures", "nom"],
            ["noires", "adjectif"],
          ]),
          meaning:
            "Féminin pluriel : on écrit noires. Le s ne s’entend pas ici.",
        },
      ],
    },
    traps: {
      title: "Ne vous fiez pas seulement au son.",
      items: [
        {
          before: "Une veste noir.",
          after: sentence("Une veste noire.", "A black jacket.", [
            ["veste", "nom"],
            ["noire", "adjectif"],
          ]),
          why: "Veste est féminin : ajoutez e à noir.",
        },
        {
          before: "Des chaussures noire.",
          after: sentence("Des chaussures noires.", "Black shoes.", [
            ["chaussures", "nom"],
            ["noires", "adjectif"],
          ]),
          why: "Chaussures est féminin pluriel : l’adjectif prend es.",
        },
      ],
    },
    usage: {
      title: "Écouter aide. Relire reste essentiel.",
      lead: "La règle de l’accord reste la même dans une conversation et dans un message écrit.",
      items: [
        {
          label: "Dans la boutique",
          sentence: sentence(
            "Je voudrais ces chaussures noires.",
            "I’d like these black shoes.",
            [
              ["chaussures", "nom"],
              ["noires", "adjectif"],
            ],
          ),
          note: "À l’oral, le s de noires ne s’entend pas dans cette phrase.",
        },
        {
          label: "Dans un message",
          sentence: sentence(
            "Les chaussures sont noires.",
            "The shoes are black.",
            [
              ["chaussures", "nom"],
              ["noires", "adjectif"],
            ],
          ),
          note: "À l’écrit, l’accord reste nécessaire, même après sont.",
        },
      ],
      takeaway:
        "Relisez le nom et son adjectif ensemble, même quand la marque d’accord est silencieuse.",
    },
    practice: {
      question:
        "Vous décrivez plusieurs chaussures noires. Quelle forme complète des chaussures… ?",
      options: [
        {
          text: "noir",
          correct: false,
          feedback:
            "Noir est la forme masculine singulière. Chaussures demande le féminin pluriel.",
        },
        {
          text: "noire",
          correct: false,
          feedback: "Le féminin est présent, mais il manque le s du pluriel.",
        },
        {
          text: "noires",
          correct: true,
          feedback: "Oui. Noir + e pour le féminin + s pour le pluriel.",
        },
      ],
      manipulation: {
        prompt: "Complétez l’adjectif noir au féminin pluriel.",
        before: "Les chaussures sont ___.",
        answers: ["noires"],
        explanation:
          "Chaussures est féminin pluriel ; l’adjectif reçoit les marques es.",
      },
      production:
        "Décrivez deux vêtements réels ou imaginaires avec noir : un au singulier et un au pluriel. Choisissez des noms dont vous connaissez le genre.",
      checklist: [
        "Le genre de chaque nom identifié",
        "Un adjectif accordé avec chaque nom",
        "Les lettres silencieuses vérifiées",
      ],
    },
  },
];
