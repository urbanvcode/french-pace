// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import {
  labLessonSchema,
  type GrammarLabLesson,
  type LabBlock,
  type LabCheck,
  type LabSentence,
  type LabPlan,
} from "./schema";

export const LAB_REFERENCES = [
  {
    title: "OQLF · Futur proche et futur simple",
    url: "https://vitrinelinguistique.oqlf.gouv.qc.ca/24122/la-grammaire/le-verbe/temps-grammaticaux/futur/le-futur-proche",
    note: "La distance temporelle seule ne détermine pas le choix du futur.",
  },
  {
    title: "Portail linguistique du Canada · Dont",
    url: "https://nos-langues.canada.ca/fr/cles-de-la-redaction/dont",
    note: "Dont peut compléter un verbe, un adjectif ou un nom.",
  },
  {
    title: "Académie française · Questions de langue",
    url: "https://www.academie-francaise.fr/questions-de-langue",
    note: "La place des pronoms dépend notamment de l’impératif et de l’infinitif dont ils dépendent.",
  },
];

export const S = (
  text: string,
  english = "",
  annotations: [string, string, number?][] = [],
): LabSentence => ({
  text,
  english,
  annotations: annotations.map(([text, conceptId, occurrence = 0]) => ({
    text,
    conceptId,
    occurrence,
  })),
});
type BlockInput = LabBlock extends infer B
  ? B extends LabBlock
    ? Omit<B, "id" | "conceptIds" | "objectiveIds">
    : never
  : never;
type CheckInput = zCheck;
type zCheck = Omit<
  LabCheck,
  | "id"
  | "objectiveId"
  | "conceptIds"
  | "english"
  | "sentence"
  | "options"
  | "expectedAnswer"
  | "acceptedAnswers"
  | "tokens"
  | "pairs"
  | "feedbackRules"
> &
  Partial<
    Pick<
      LabCheck,
      | "english"
      | "sentence"
      | "options"
      | "expectedAnswer"
      | "acceptedAnswers"
      | "tokens"
      | "pairs"
      | "feedbackRules"
    >
  >;
type FixtureSpec = {
  id: string;
  title: string;
  english: string;
  level: LabPlan["level"];
  summary: string;
  objective: string;
  concepts: LabPlan["concepts"];
  prerequisites?: LabPlan["prerequisites"];
  scene: BlockInput;
  rule: string[];
  build: BlockInput[];
  checks: [CheckInput, CheckInput, CheckInput];
  detail?: { title: string; blocks: BlockInput[] };
  recap: string[];
};
const choice = (
  prompt: string,
  options: [string, string][],
  correctIndex: number,
  hint: string,
): CheckInput => ({
  kind: "choice",
  prompt,
  options: options.map(([text, feedback]) => ({ text, feedback })),
  correctIndex,
  explanation: options[correctIndex][1],
  hint,
});
const gap = (
  prompt: string,
  sentence: string,
  expectedAnswer: string,
  completed: LabSentence,
  explanation: string,
  hint: string,
  wrong?: [string, string][],
): CheckInput => ({
  kind: "gap",
  prompt,
  sentence,
  expectedAnswer,
  completed,
  explanation,
  hint,
  feedbackRules:
    wrong?.map(([answer, explanation]) => ({ answer, explanation })) || [],
});
const transform = (
  prompt: string,
  sentence: string,
  expectedAnswer: string,
  explanation: string,
  hint: string,
  acceptedAnswers: string[] = [],
): CheckInput => ({
  kind: "transform",
  prompt,
  sentence,
  expectedAnswer,
  explanation,
  hint,
  acceptedAnswers,
});
const comparison = (
  title: string,
  sides: {
    conceptId: string;
    title: string;
    meaning: string;
    example: LabSentence;
  }[],
  takeaway: string,
): BlockInput => ({ type: "comparison", title, sides, takeaway });
const construction = (
  title: string,
  patterns: Extract<LabBlock, { type: "construction" }>["patterns"],
): BlockInput => ({ type: "construction", title, patterns });
const replacement = (
  title: string,
  mappings: Extract<LabBlock, { type: "replacement" }>["mappings"],
): BlockInput => ({ type: "replacement", title, mappings });
const transformation = (
  title: string,
  steps: Extract<LabBlock, { type: "transformation" }>["steps"],
  relation: Extract<LabBlock, { type: "transformation" }>["relation"],
  note: string,
): BlockInput => ({ type: "transformation", title, steps, relation, note });
const concept = (
  id: string,
  label: string,
  description: string,
  family: LabPlan["concepts"][number]["family"],
) => ({ id, label, description, family });
const explanation = (
  title: string,
  paragraphs: string[],
  examples: LabSentence[] = [],
): BlockInput => ({
  type: "explanation",
  title,
  paragraphs: paragraphs.map((t) => S(t)),
  examples,
});

function fixture(spec: FixtureSpec) {
  const conceptIds = spec.concepts.map((c) => c.id),
    objectiveIds = ["objectif"];
  const sections = [
    {
      id: "observer",
      title: "Observer en contexte",
      intent: "Repérer ce que la forme change dans la situation.",
      blocks: [spec.scene],
      checks: [] as CheckInput[],
      depth: "core" as const,
    },
    {
      id: "comprendre",
      title: "Comprendre le choix",
      intent: "Relier la règle au sens que vous voulez exprimer.",
      blocks: [explanation("Le repère essentiel", spec.rule)],
      checks: [spec.checks[0]],
      depth: "core" as const,
    },
    {
      id: "construire",
      title: "Passer à la pratique",
      intent: "Suivre une démonstration pour construire une nouvelle phrase.",
      blocks: spec.build,
      checks: [spec.checks[1]],
      depth: "core" as const,
    },
    {
      id: "appliquer",
      title: "À vous de jouer",
      intent: spec.objective,
      blocks: [
        explanation("Changer de situation", [
          "Essayez cette nouvelle situation sans recopier les exemples. Vous pouvez consulter l’indice, revoir une étape ou passer cette vérification.",
        ]),
      ],
      checks: [spec.checks[2]],
      depth: "core" as const,
    },
    ...(spec.detail
      ? [
          {
            id: "approfondir",
            title: spec.detail.title,
            intent: "Explorer une nuance ou une exception utile.",
            blocks: spec.detail.blocks,
            checks: [] as CheckInput[],
            depth: "detail" as const,
          },
        ]
      : []),
  ];
  return {
    id: `demo-${spec.id}`,
    lesson: labLessonSchema.parse({
      schemaVersion: 1,
      plan: {
        title: spec.title,
        titleEnglish: spec.english,
        topic: spec.title,
        level: spec.level,
        summary: spec.summary,
        estimatedMinutes: 10,
        families: [...new Set(spec.concepts.map((c) => c.family))],
        concepts: spec.concepts,
        objectives: [{ id: "objectif", text: spec.objective }],
        prerequisites: spec.prerequisites || [],
        steps: sections.map((section) => ({
          id: section.id,
          title: section.title,
          intent: section.intent,
          objectiveIds,
          conceptIds,
          operations: [...new Set(section.blocks.map((b) => b.type))],
          depth: section.depth,
        })),
        recap: spec.recap,
      },
      steps: sections.map((section) => ({
        id: section.id,
        blocks: section.blocks.map((b, i) => ({
          ...b,
          id: `${section.id}-${i + 1}`,
          conceptIds,
          objectiveIds,
        })),
        checks: section.checks.map((c, i) => ({
          ...c,
          id: `${section.id}-q${i + 1}`,
          objectiveId: "objectif",
          conceptIds,
        })),
      })),
    }),
  };
}

const past = fixture({
  id: "past-contrast",
  title: "Passé composé ou imparfait ?",
  english: "Events and background in a past story",
  level: "B1",
  summary: "Racontez ce qui s’est passé et la situation qui l’entourait.",
  objective:
    "Raconter une scène passée en distinguant le contexte de l’événement.",
  concepts: [
    concept(
      "passe-compose",
      "Passé composé",
      "Un événement envisagé comme un tout achevé.",
      "tense",
    ),
    concept(
      "imparfait",
      "Imparfait",
      "Une situation vue en cours, une description ou une habitude passée.",
      "tense",
    ),
  ],
  scene: comparison(
    "Une scène, deux rôles",
    [
      {
        conceptId: "imparfait",
        title: "Le contexte",
        meaning:
          "La lecture était déjà en cours. On regarde la scène de l’intérieur.",
        example: S(
          "Je lisais quand le téléphone a sonné.",
          "I was reading when the phone rang.",
          [
            ["lisais", "imparfait"],
            ["a sonné", "passe-compose"],
          ],
        ),
      },
      {
        conceptId: "passe-compose",
        title: "L’événement",
        meaning:
          "La sonnerie survient dans ce contexte. On présente l’événement comme accompli.",
        example: S(
          "Le téléphone a sonné pendant que je lisais.",
          "The phone rang while I was reading.",
          [
            ["a sonné", "passe-compose"],
            ["lisais", "imparfait"],
          ],
        ),
      },
    ],
    "Les deux temps peuvent raconter la même scène. Ils donnent des rôles différents aux faits.",
  ),
  rule: [
    "Le passé composé présente un événement achevé ou une étape du récit. L’imparfait présente une situation en cours, une description ou une habitude dans un cadre passé.",
    "La durée ne décide pas à elle seule : une activité de dix ans peut être présentée comme un tout achevé. Un mot comme souvent aide à interpréter le contexte, sans imposer automatiquement un temps.",
  ],
  build: [
    {
      type: "timeline",
      title: "Situer l’événement dans la scène",
      events: [
        {
          id: "lecture",
          label: "La lecture est en cours",
          conceptId: "imparfait",
          position: "ongoing",
          example: S("Je lisais.", "I was reading.", [["lisais", "imparfait"]]),
        },
        {
          id: "appel",
          label: "La sonnerie survient",
          conceptId: "passe-compose",
          position: "reference",
          example: S("Le téléphone a sonné.", "The phone rang.", [
            ["a sonné", "passe-compose"],
          ]),
        },
      ],
      explanation:
        "L’imparfait ne dit pas quand la lecture se termine. Le passé composé situe la sonnerie comme un événement dans la scène.",
    },
    construction("Deux constructions indépendantes", [
      {
        label: "Passé composé",
        conceptId: "passe-compose",
        parts: [
          { label: "Sujet", text: "Elle ", role: "subject" },
          { label: "Avoir au présent", text: "a ", role: "auxiliary" },
          { label: "Participe passé", text: "téléphoné.", role: "participle" },
        ],
        example: S("Elle a téléphoné.", "She called.", [
          ["a téléphoné", "passe-compose"],
        ]),
        note: "Présent d’avoir ou d’être + participe passé. Le choix de l’auxiliaire dépend du verbe.",
      },
      {
        label: "Imparfait",
        conceptId: "imparfait",
        parts: [
          { label: "Sujet", text: "Elle ", role: "subject" },
          { label: "Radical de nous parlons", text: "parl", role: "stem" },
          { label: "Terminaison de elle", text: "ait.", role: "ending" },
        ],
        example: S("Elle parlait.", "She was speaking.", [
          ["parlait", "imparfait"],
        ]),
        note: "Nous parlons → parl- + -ait. Être utilise le radical ét-.",
      },
    ]),
  ],
  checks: [
    choice(
      "La pluie formait le décor au moment de votre départ. Quel récit convient ?",
      [
        [
          "Il pleuvait quand je suis sorti.",
          "Pleuvait situe la pluie en cours ; suis sorti raconte le départ.",
        ],
        [
          "Il a plu, puis je suis sorti.",
          "Cette phrase raconte deux faits successifs. Elle ne présente pas la pluie comme le décor au moment du départ.",
        ],
      ],
      0,
      "Distinguez ce qui était en cours de ce qui est arrivé.",
    ),
    gap(
      "Présentez la préparation comme une activité déjà en cours.",
      "Nous ___ le dîner quand Léa est arrivée.",
      "préparions",
      S(
        "Nous préparions le dîner quand Léa est arrivée.",
        "We were preparing dinner when Léa arrived.",
        [
          ["préparions", "imparfait"],
          ["est arrivée", "passe-compose"],
        ],
      ),
      "Préparions présente l’activité en cours au moment de l’arrivée.",
      "Préparer : nous préparons → prépar- + -ions.",
      [
        [
          "avons préparé",
          "Cette forme présente la préparation comme un tout achevé ; la consigne demande une activité vue en cours.",
        ],
      ],
    ),
    transform(
      "Réécrivez la scène : marcher était en cours ; la chute est survenue. Utilisez je.",
      "Je marche dans la rue. Je tombe.",
      "Je marchais dans la rue quand je suis tombé.",
      "Marchais installe l’activité ; suis tombé raconte l’événement. L’accord dépend de la personne qui parle.",
      "Reliez le contexte et l’événement avec quand.",
      ["Je marchais dans la rue quand je suis tombée."],
    ),
  ],
  detail: {
    title: "Durée et accord : deux nuances",
    blocks: [
      explanation(
        "Une longue période peut être achevée",
        [
          "Une durée longue n’impose pas l’imparfait. Avec être, le participe passé s’accorde généralement avec le sujet ; avec avoir, il peut s’accorder avec un complément direct placé avant, selon la construction.",
        ],
        [
          S(
            "J’ai travaillé ici pendant dix ans, puis j’ai déménagé.",
            "I worked here for ten years, then moved.",
            [
              ["ai travaillé", "passe-compose"],
              ["ai déménagé", "passe-compose"],
            ],
          ),
        ],
      ),
    ],
  },
  recap: [
    "Choisissez d’abord le rôle du fait dans le récit.",
    "Imparfait : situation en cours, description ou habitude. Passé composé : événement envisagé comme achevé.",
    "Vérifiez ensuite la formation ; la durée et les mots indicateurs ne suffisent pas.",
  ],
});

const yen = fixture({
  id: "y-en",
  title: "Y et EN : remplacer sans perdre le sens",
  english: "Replace complements with y and en",
  level: "B1",
  summary:
    "Repérez le complément, choisissez le pronom et gardez les informations nécessaires.",
  objective:
    "Remplacer un complément par Y ou EN en conservant la quantité et la bonne place.",
  concepts: [
    concept(
      "y",
      "Y",
      "Reprend notamment un lieu ou à + une chose selon le verbe.",
      "pronoun",
    ),
    concept(
      "en",
      "EN",
      "Reprend notamment de + une chose, une provenance ou une quantité.",
      "pronoun",
    ),
  ],
  prerequisites: [
    {
      title: "Regarder la construction complète",
      explanation:
        "Repérez ce que le verbe introduit : aller à un lieu, parler de quelque chose, avoir une quantité.",
      example: S("Je parle de ce projet.", "I am talking about this project.", [
        ["de ce projet", "en"],
      ]),
    },
  ],
  scene: comparison(
    "Quel complément disparaît ?",
    [
      {
        conceptId: "y",
        title: "Un lieu",
        meaning:
          "À la bibliothèque indique la destination : on peut la reprendre par y.",
        example: S(
          "Tu vas à la bibliothèque ? Oui, j’y vais.",
          "Are you going to the library? Yes, I am.",
          [
            ["à la bibliothèque", "y"],
            ["y", "y"],
          ],
        ),
      },
      {
        conceptId: "en",
        title: "Une quantité",
        meaning: "En reprend billets. Le nombre trois reste exprimé.",
        example: S(
          "Tu as trois billets ? Oui, j’en ai trois.",
          "Do you have three tickets? Yes, I have three.",
          [
            ["trois billets", "en"],
            ["en", "en"],
          ],
        ),
      },
    ],
    "Choisissez d’après la construction et le sens du complément, pas seulement un mot isolé.",
  ),
  rule: [
    "Y peut reprendre un lieu introduit notamment par à, chez ou dans, et certains compléments à + chose. EN peut reprendre de + chose, une provenance ou une quantité.",
    "Le pronom se place avant le verbe dont il dépend : j’y pense, je vais y penser. À l’impératif affirmatif, il suit le verbe : vas-y, prends-en.",
    "Gardez un nombre ou une quantité nécessaire : j’en ai trois. Pour une personne, la construction du verbe peut demander un autre pronom : je pense à elle.",
  ],
  build: [
    replacement("Voir ce qui change et ce qui reste", [
      {
        before: S("Je vais à la bibliothèque.", "I am going to the library.", [
          ["à la bibliothèque", "y"],
        ]),
        after: S("J’y vais.", "I am going there.", [["y", "y"]]),
        from: "à la bibliothèque",
        to: "y",
        conceptId: "y",
        explanation: "Le lieu devient y. Je s’élide devant y : j’y.",
        retained: [],
      },
      {
        before: S("J’ai trois billets.", "I have three tickets.", [
          ["trois billets", "en"],
        ]),
        after: S("J’en ai trois.", "I have three of them.", [["en", "en"]]),
        from: "trois billets",
        to: "en",
        conceptId: "en",
        explanation: "En reprend le nom. Trois conserve la quantité annoncée.",
        retained: ["trois"],
      },
    ]),
    transformation(
      "Le pronom suit son verbe",
      [
        {
          instruction: "Reprendre le lieu de aller, qui est ici à l’infinitif.",
          before: S(
            "Je vais aller au marché.",
            "I am going to go to the market.",
            [["au marché", "y"]],
          ),
          after: S("Je vais y aller.", "I am going to go there.", [["y", "y"]]),
        },
      ],
      "equivalent",
      "Y se place devant aller, pas devant vais : c’est aller au marché que l’on reprend.",
    ),
  ],
  checks: [
    choice(
      "Vous parlez d’un projet. Quelle reprise conserve cette construction ?",
      [
        ["J’en parle.", "Parler de ce projet → en parler."],
        [
          "J’y parle.",
          "Y ne reprend pas ici de ce projet. La construction est parler de.",
        ],
      ],
      0,
      "Observez la préposition demandée par parler.",
    ),
    gap(
      "Gardez le sujet et remplacez le lieu.",
      "Tu vas au cinéma ? Oui, j’___ vais.",
      "y",
      S(
        "Tu vas au cinéma ? Oui, j’y vais.",
        "Are you going to the cinema? Yes, I am.",
        [
          ["au cinéma", "y"],
          ["y", "y"],
        ],
      ),
      "Y reprend au cinéma. Le sujet j’ est déjà présent.",
      "Il s’agit d’une destination.",
    ),
    transform(
      "Reprenez pommes avec EN. Conservez le nombre et écrivez la phrase entière.",
      "J’achète quatre pommes.",
      "J’en achète quatre.",
      "En reprend pommes ; quatre reste après le verbe. Le sujet s’élide : j’en.",
      "Sujet élidé + en + verbe + nombre.",
    ),
  ],
  detail: {
    title: "Personnes et impératif",
    blocks: [
      explanation(
        "La construction décide",
        [
          "Avec penser à une personne, employez généralement un pronom tonique : je pense à elle. Avec répondre à quelqu’un, on peut employer lui : je lui réponds. Ne généralisez donc pas à toute expression contenant à.",
          "À l’impératif affirmatif, les pronoms peuvent suivre le verbe et demander un trait d’union. Quand ils dépendent d’un infinitif, ils restent devant cet infinitif.",
        ],
        [
          S("Vas-y !", "Go there!", [["y", "y"]]),
          S("Va en chercher deux.", "Go and get two of them.", [["en", "en"]]),
        ],
      ),
    ],
  },
  recap: [
    "Identifiez le complément et la construction du verbe.",
    "Y et EN se placent auprès du verbe dont ils dépendent.",
    "Conservez les quantités et vérifiez l’élision du sujet.",
  ],
});

const dont = fixture({
  id: "dont",
  title: "DONT : retrouver le lien avec DE",
  english: "Dont: find the de relationship",
  level: "B1",
  summary: "Reliez deux idées en retrouvant le complément introduit par de.",
  objective: "Relier deux phrases avec DONT en identifiant ce que DE complète.",
  concepts: [
    concept(
      "dont",
      "DONT",
      "Reprend un complément en de, lié à un verbe, un adjectif ou un nom.",
      "pronoun",
    ),
    concept(
      "que",
      "QUE",
      "Reprend un complément direct dans la proposition relative.",
      "pronoun",
    ),
  ],
  scene: comparison(
    "Deux liens différents",
    [
      {
        conceptId: "dont",
        title: "Parler de ce film",
        meaning: "De ce film complète le verbe parler.",
        example: S(
          "Voici le film dont je parle.",
          "Here is the film I am talking about.",
          [["dont", "dont"]],
        ),
      },
      {
        conceptId: "que",
        title: "Regarder ce film",
        meaning: "Ce film est le complément direct de regarder.",
        example: S(
          "Voici le film que je regarde.",
          "Here is the film I am watching.",
          [["que", "que"]],
        ),
      },
    ],
    "Retrouvez la relation dans la phrase de départ avant de choisir le pronom.",
  ),
  rule: [
    "DONT reprend un complément introduit par de. Ce lien peut dépendre d’un verbe (parler de), d’un adjectif (être fier de) ou d’un nom (l’histoire de ce film).",
    "Ne répétez pas le complément repris par dont. Le choix ne se déduit pas uniquement du verbe qui suit immédiatement le pronom.",
  ],
  build: [
    replacement("Relier sans répéter", [
      {
        before: S("Je parle de ce livre.", "I am talking about this book.", [
          ["de ce livre", "dont"],
        ]),
        after: S(
          "Voici le livre dont je parle.",
          "Here is the book I am talking about.",
          [["dont", "dont"]],
        ),
        from: "de ce livre",
        to: "dont",
        conceptId: "dont",
        explanation: "Le groupe de ce livre devient dont dans la relative.",
        retained: [],
      },
    ]),
    explanation(
      "Le lien peut venir d’un nom",
      [
        "Dans j’ai aimé l’histoire de ce film, de ce film complète histoire. Dont peut donc reprendre ce complément, même si aimer prend lui-même un complément direct.",
      ],
      [
        S(
          "Le film dont j’ai aimé l’histoire est très triste.",
          "The film whose story I liked is very sad.",
          [["dont", "dont"]],
        ),
      ],
    ),
  ],
  checks: [
    choice(
      "Dans le film dont j’ai aimé l’histoire, que reprend DONT ?",
      [
        [
          "De ce film, complément de histoire.",
          "Le lien de dépend du nom histoire : l’histoire de ce film.",
        ],
        [
          "Le complément direct du verbe aimer.",
          "Le complément direct de aimer est l’histoire. Dont reprend de ce film, à l’intérieur de ce groupe.",
        ],
      ],
      0,
      "Reconstituez j’ai aimé l’histoire de ce film.",
    ),
    gap(
      "Complétez avec le pronom qui reprend DE.",
      "C’est le dossier ___ j’ai besoin.",
      "dont",
      S("C’est le dossier dont j’ai besoin.", "This is the file I need.", [
        ["dont", "dont"],
      ]),
      "Avoir besoin de ce dossier → le dossier dont j’ai besoin.",
      "L’expression complète est avoir besoin de.",
    ),
    transform(
      "Reliez les deux phrases avec DONT, sans répéter de lui.",
      "C’est un collègue. Je suis fier de lui.",
      "C’est un collègue dont je suis fier.",
      "Dont reprend de lui, complément de l’adjectif fier.",
      "Gardez le premier groupe nominal comme antécédent.",
    ),
  ],
  detail: {
    title: "Après une préposition composée",
    blocks: [
      explanation(
        "À côté de n’est pas un simple DE",
        [
          "Une locution comme à côté de demande une autre construction : la maison à côté de laquelle je travaille. Ne remplacez pas automatiquement tout de par dont.",
        ],
        [
          S(
            "Voici la maison dont je parle.",
            "Here is the house I am talking about.",
            [["dont", "dont"]],
          ),
        ],
      ),
    ],
  },
  recap: [
    "Reconstituez le lien avec de.",
    "Ce lien peut compléter un verbe, un adjectif ou un nom.",
    "Un emploi correct de dont ne devient pas faux parce que le verbe suivant se construit sans de.",
  ],
});

const adjective = fixture({
  id: "adjective-agreement",
  title: "L’accord de l’adjectif : trouver le donneur",
  english: "Adjective agreement",
  level: "A1",
  summary: "Reliez l’adjectif au nom qui détermine son genre et son nombre.",
  objective: "Accorder un adjectif avec le nom qu’il décrit.",
  concepts: [
    concept(
      "nom",
      "Le nom",
      "Le nom donne le genre et le nombre.",
      "agreement",
    ),
    concept(
      "adjectif",
      "L’adjectif",
      "L’adjectif reçoit les marques d’accord.",
      "agreement",
    ),
  ],
  scene: comparison(
    "Le nom commande le changement",
    [
      {
        conceptId: "nom",
        title: "Un nom féminin singulier",
        meaning: "Une maison : féminin, une seule maison.",
        example: S("Une maison blanche.", "A white house.", [
          ["maison", "nom"],
          ["blanche", "adjectif"],
        ]),
      },
      {
        conceptId: "adjectif",
        title: "Un nom féminin pluriel",
        meaning: "Des maisons : féminin, plusieurs maisons.",
        example: S("Des maisons blanches.", "White houses.", [
          ["maisons", "nom"],
          ["blanches", "adjectif"],
        ]),
      },
    ],
    "Repérez d’abord le nom ; observez ensuite l’adjectif.",
  ),
  rule: [
    "L’adjectif s’accorde en genre et en nombre avec le nom qu’il décrit, même lorsqu’un verbe les sépare.",
    "Beaucoup d’adjectifs ajoutent -e au féminin et -s au pluriel. D’autres changent autrement : blanc → blanche. Certains restent identiques au féminin : calme.",
  ],
  build: [
    {
      type: "agreement",
      title: "Suivre la relation d’accord",
      example: S(
        "Les petites maisons sont blanches.",
        "The small houses are white.",
        [
          ["maisons", "nom"],
          ["petites", "adjectif"],
          ["blanches", "adjectif"],
        ],
      ),
      controller: "maisons",
      target: "blanches",
      features: "Féminin pluriel",
      explanation:
        "Maisons donne son genre et son nombre à petites et blanches. Le verbe sont ne supprime pas ce lien.",
    },
  ],
  checks: [
    choice(
      "Quel mot donne l’accord dans les fenêtres ouvertes ?",
      [
        [
          "Fenêtres.",
          "Le nom fenêtres est féminin pluriel ; ouvertes s’accorde avec lui.",
        ],
        [
          "Les.",
          "Les indique le pluriel, mais le nom fenêtres détermine le genre et le nombre de l’adjectif.",
        ],
      ],
      0,
      "Cherchez ce qui est décrit.",
    ),
    gap(
      "Accordez petit avec maisons.",
      "Les ___ maisons sont ici.",
      "petites",
      S("Les petites maisons sont ici.", "The small houses are here.", [
        ["petites", "adjectif"],
        ["maisons", "nom"],
      ]),
      "Maisons est féminin pluriel : petites.",
      "Ajoutez les marques du féminin et du pluriel.",
    ),
    transform(
      "Mettez le groupe entier au pluriel.",
      "Une porte ouverte.",
      "Des portes ouvertes.",
      "Le nom portes et l’adjectif ouvertes prennent le pluriel.",
      "Changez aussi le déterminant.",
    ),
  ],
  recap: [
    "Trouvez le nom décrit.",
    "Déterminez son genre et son nombre.",
    "Vérifiez la forme de l’adjectif, y compris les formes particulières.",
  ],
});

const participle = fixture({
  id: "participle-agreement",
  title: "Le participe passé avec AVOIR",
  english: "Past participle agreement with avoir",
  level: "B2",
  summary:
    "Repérez le complément direct et sa position avant de décider de l’accord.",
  objective:
    "Accorder un participe passé avec AVOIR quand le complément direct le précède.",
  concepts: [
    concept(
      "cod",
      "Complément direct",
      "Le groupe qui complète directement le verbe.",
      "agreement",
    ),
    concept(
      "participe",
      "Participe passé",
      "La forme qui peut recevoir l’accord.",
      "agreement",
    ),
  ],
  scene: comparison(
    "La place change la décision",
    [
      {
        conceptId: "cod",
        title: "Complément après",
        meaning:
          "Les lettres se trouve après écrit : pas d’accord avec ce complément.",
        example: S("J’ai écrit les lettres.", "I wrote the letters.", [
          ["écrit", "participe"],
          ["les lettres", "cod"],
        ]),
      },
      {
        conceptId: "participe",
        title: "Complément avant",
        meaning:
          "Que reprend les lettres avant le participe : accord au féminin pluriel.",
        example: S(
          "Les lettres que j’ai écrites sont ici.",
          "The letters I wrote are here.",
          [
            ["Les lettres", "cod"],
            ["que", "cod"],
            ["écrites", "participe"],
          ],
        ),
      },
    ],
    "Avec avoir, le sujet ne commande pas cet accord.",
  ),
  rule: [
    "Pour cette construction, cherchez le complément direct : j’ai écrit quoi ? les lettres. S’il est placé avant le participe passé, celui-ci s’accorde avec ce complément.",
    "Si le complément direct suit le participe, ou si le verbe n’en a pas, cette règle ne déclenche pas d’accord. Des constructions particulières demandent une analyse supplémentaire.",
  ],
  build: [
    {
      type: "agreement",
      title: "Relier le complément au participe",
      example: S(
        "Les lettres, je les ai écrites.",
        "The letters, I wrote them.",
        [
          ["Les lettres", "cod"],
          ["les", "cod"],
          ["écrites", "participe"],
        ],
      ),
      controller: "les",
      target: "écrites",
      features: "Féminin pluriel ; complément direct avant",
      explanation:
        "Les reprend les lettres. Il précède ai écrites : le participe reçoit -es.",
    },
  ],
  checks: [
    choice(
      "Pourquoi écrit reste-t-il sans -es dans elle a écrit les lettres ?",
      [
        [
          "Le complément direct suit le participe.",
          "Les lettres vient après écrit ; le sujet elle ne suffit pas à déclencher l’accord avec avoir.",
        ],
        [
          "Le sujet elle est singulier.",
          "Avec avoir, on ne décide pas cet accord d’après le sujet.",
        ],
      ],
      0,
      "Localisez les lettres.",
    ),
    gap(
      "Que reprend les lettres. Accordez écrire.",
      "Voici les lettres que j’ai ___ hier.",
      "écrites",
      S(
        "Voici les lettres que j’ai écrites hier.",
        "Here are the letters I wrote yesterday.",
        [
          ["les lettres", "cod"],
          ["que", "cod"],
          ["écrites", "participe"],
        ],
      ),
      "Que est le complément direct placé avant ; il reprend les lettres, féminin pluriel.",
      "Le complément direct est-il avant ou après ?",
      [
        [
          "écrit",
          "Le complément direct que est placé avant et reprend les lettres : il faut écrites.",
        ],
      ],
    ),
    transform(
      "Remplacez les photos par LES et accordez si nécessaire.",
      "J’ai pris les photos.",
      "Je les ai prises.",
      "Les reprend les photos avant ai prises ; pris devient prises.",
      "Placez le pronom avant l’auxiliaire.",
    ),
  ],
  detail: {
    title: "Les limites de cette procédure",
    blocks: [
      explanation("Un premier modèle, pas tous les cas", [
        "Avec un infinitif, avec en ou dans certaines constructions impersonnelles, vérifiez la règle particulière. Ne décidez pas l’accord uniquement parce qu’un mot se trouve avant le participe.",
      ]),
    ],
  },
  recap: [
    "Identifiez le complément direct.",
    "Vérifiez s’il précède le participe.",
    "Accordez avec ce complément, pas avec le sujet.",
  ],
});

const subjunctive = fixture({
  id: "subjunctive",
  title: "Le subjonctif : une construction à reconnaître",
  english: "Recognise and build subjunctive constructions",
  level: "B1",
  summary: "Exprimez une nécessité et construisez le verbe après il faut que.",
  objective:
    "Exprimer une nécessité avec IL FAUT QUE suivi du subjonctif présent.",
  concepts: [
    concept(
      "declencheur",
      "La construction",
      "Il faut que introduit ici une nécessité.",
      "mood",
    ),
    concept(
      "subjonctif",
      "Le subjonctif présent",
      "La forme verbale appelée par cette construction.",
      "mood",
    ),
  ],
  scene: comparison(
    "Dire un fait ou exprimer une nécessité",
    [
      {
        conceptId: "declencheur",
        title: "Un fait affirmé",
        meaning: "On présente le départ comme un fait.",
        example: S("Je sais qu’elle part.", "I know she is leaving.", [
          ["Je sais", "declencheur"],
        ]),
      },
      {
        conceptId: "subjonctif",
        title: "Une nécessité",
        meaning: "Il faut que présente le départ comme nécessaire.",
        example: S("Il faut qu’elle parte.", "She needs to leave.", [
          ["Il faut qu’", "declencheur"],
          ["parte", "subjonctif"],
        ]),
      },
    ],
    "Reconnaissez la construction. Le subjonctif ne signifie pas simplement que le fait est irréel.",
  ),
  rule: [
    "Après il faut que, utilisez le subjonctif. La proposition possède son propre sujet : il faut que tu partes.",
    "Pour beaucoup de verbes, partez de ils/elles au présent, retirez -ent, puis ajoutez la terminaison. Nous et vous peuvent utiliser un autre radical. Être et avoir ont des formes particulières.",
  ],
  build: [
    transformation(
      "Retrouver une forme régulière",
      [
        {
          instruction:
            "Partir de la forme ils finissent ; garder finiss- et ajouter -e pour elle.",
          before: S("Ils finissent.", "They finish.", [
            ["finissent", "subjonctif"],
          ]),
          after: S("Il faut qu’elle finisse.", "She needs to finish.", [
            ["Il faut qu’", "declencheur"],
            ["finisse", "subjonctif"],
          ]),
        },
      ],
      "meaning-change",
      "Finiss- + -e → finisse. La construction change : on exprime maintenant une nécessité.",
    ),
    {
      type: "table",
      title: "Être : des formes à connaître",
      purpose: "paradigm",
      columns: ["Subjonctif présent"],
      rows: [
        ["je", "sois"],
        ["tu", "sois"],
        ["il", "soit"],
        ["nous", "soyons"],
        ["vous", "soyez"],
        ["ils", "soient"],
      ].map(([key, form]) => ({
        key,
        label:
          key === "il" ? "il / elle / on" : key === "ils" ? "ils / elles" : key,
        cells: [form],
      })),
      paradigm: { lemma: "être", mood: "subjonctif", tense: "présent" },
      note: "Les formes d’être ne se construisent pas en retirant simplement -ent de sont.",
    },
  ],
  checks: [
    choice(
      "Quelle phrase exprime correctement une nécessité ?",
      [
        [
          "Il faut que tu sois prêt.",
          "Il faut que appelle sois, subjonctif présent d’être avec tu.",
        ],
        [
          "Il faut que tu es prêt.",
          "Es est à l’indicatif. La construction il faut que demande ici sois.",
        ],
      ],
      0,
      "Observez la construction avant que.",
    ),
    gap(
      "Utilisez finir au subjonctif présent avec elle.",
      "Il faut qu’elle ___ ce dossier.",
      "finisse",
      S(
        "Il faut qu’elle finisse ce dossier.",
        "She needs to finish this file.",
        [
          ["Il faut qu’", "declencheur"],
          ["finisse", "subjonctif"],
        ],
      ),
      "Ils finissent → finiss- + -e : finisse.",
      "Le radical est finiss-.",
    ),
    transform(
      "Exprimez la nécessité avec il faut que. Conservez le sujet nous.",
      "Nous sommes à l’heure.",
      "Il faut que nous soyons à l’heure.",
      "Être devient soyons avec nous au subjonctif présent.",
      "Consultez le tableau d’être.",
    ),
  ],
  detail: {
    title: "Deux radicaux et même sujet",
    blocks: [
      explanation(
        "Ne généralisez pas un seul radical",
        [
          "Prendre utilise prenn- avec je, tu, il/elle et ils/elles, mais pren- avec nous et vous : que je prenne, que nous prenions.",
          "Avec vouloir et un seul sujet, l’infinitif est souvent plus naturel : je veux partir. Avec deux sujets : je veux qu’elle parte.",
        ],
        [
          S(
            "Il faut que nous prenions le train.",
            "We need to take the train.",
            [
              ["Il faut que", "declencheur"],
              ["prenions", "subjonctif"],
            ],
          ),
        ],
      ),
    ],
  },
  recap: [
    "Reconnaissez la construction avant de choisir le mode.",
    "Après il faut que, utilisez le subjonctif.",
    "Vérifiez le radical, la personne et les formes irrégulières.",
  ],
});

// The smaller reference lessons exercise the same renderer with different operations.
const articles = fixture({
  id: "articles",
  title: "UN, LE ou DU : quel nom présentez-vous ?",
  english: "Indefinite, definite and partitive articles",
  level: "A2",
  summary:
    "Choisissez un article selon ce que votre interlocuteur peut identifier.",
  objective:
    "Choisir un article défini, indéfini ou partitif dans une situation concrète.",
  concepts: [
    concept(
      "indefini",
      "UN / UNE",
      "Introduit un élément non identifié.",
      "determiner",
    ),
    concept(
      "defini",
      "LE / LA",
      "Renvoie notamment à un élément identifié.",
      "determiner",
    ),
    concept(
      "partitif",
      "DU / DE LA",
      "Présente une quantité non comptée.",
      "determiner",
    ),
  ],
  scene: comparison(
    "Commander au café",
    [
      {
        conceptId: "indefini",
        title: "Une portion comptée",
        meaning: "Un café désigne ici une consommation.",
        example: S("Je voudrais un café.", "I would like a coffee.", [
          ["un", "indefini"],
        ]),
      },
      {
        conceptId: "partitif",
        title: "Une quantité non comptée",
        meaning: "Du café désigne une quantité de boisson.",
        example: S("Je bois du café.", "I drink coffee.", [["du", "partitif"]]),
      },
    ],
    "Le même nom peut se construire différemment selon ce que vous voulez dire.",
  ),
  rule: [
    "Un ou une introduit souvent un élément non identifié. Le ou la peut reprendre un élément déjà identifié. Du ou de la présente une quantité non comptée.",
    "Le choix dépend du sens dans la situation et du genre du nom. Dans une négation simple avec avoir, un, une et du deviennent généralement de ; après être, l’article peut rester.",
  ],
  build: [
    transformation(
      "Introduire puis reprendre",
      [
        {
          instruction:
            "Après l’introduction, reprendre le même objet identifié.",
          before: S("J’ai un vélo.", "I have a bicycle.", [["un", "indefini"]]),
          after: S("Le vélo est neuf.", "The bicycle is new.", [
            ["Le", "defini"],
          ]),
        },
      ],
      "meaning-change",
      "La deuxième phrase apporte une nouvelle information sur le même vélo.",
    ),
  ],
  checks: [
    choice(
      "Vous évoquez pour la première fois une voiture non identifiée. Que dites-vous ?",
      [
        ["J’ai une voiture.", "Une introduit ici un objet non identifié."],
        [
          "J’ai la voiture.",
          "La suppose une voiture identifiable dans le contexte ; ce n’est pas la situation donnée.",
        ],
      ],
      0,
      "Votre interlocuteur sait-il de quelle voiture il s’agit ?",
    ),
    gap(
      "Vous reprenez le vélo déjà présenté.",
      "J’ai un vélo. ___ vélo est bleu.",
      "Le",
      S(
        "J’ai un vélo. Le vélo est bleu.",
        "I have a bicycle. The bicycle is blue.",
        [
          ["un", "indefini"],
          ["Le", "defini"],
        ],
      ),
      "Le reprend le vélo déjà identifié.",
      "Ce vélo a déjà été introduit.",
    ),
    transform(
      "Mettez la phrase à la forme négative avec ne… pas.",
      "J’ai du pain.",
      "Je n’ai pas de pain.",
      "Dans cette négation simple avec avoir, du devient de.",
      "Pensez à l’élision de ne et au changement d’article.",
    ),
  ],
  recap: [
    "Identifiez ce que le contexte rend connu.",
    "Distinguez une unité comptée d’une quantité non comptée.",
    "Vérifiez les changements dans la négation.",
  ],
});

const prepositions = fixture({
  id: "prepositions",
  title: "À, EN, AU, AUX : aller quelque part",
  english: "Prepositions with cities and countries",
  level: "A2",
  summary:
    "Choisissez une construction de destination avec une ville ou un pays.",
  objective:
    "Indiquer une destination avec la préposition adaptée au nom de lieu.",
  concepts: [
    concept(
      "ville",
      "À + ville",
      "Une destination urbaine ordinaire.",
      "preposition",
    ),
    concept(
      "pays",
      "EN / AU / AUX",
      "Une destination exprimée par un pays.",
      "preposition",
    ),
  ],
  scene: comparison(
    "Deux noms de lieu",
    [
      {
        conceptId: "ville",
        title: "Une ville",
        meaning: "Paris est un nom de ville.",
        example: S("Je vais à Paris.", "I am going to Paris.", [
          ["à Paris", "ville"],
        ]),
      },
      {
        conceptId: "pays",
        title: "Un pays",
        meaning:
          "Canada est un nom de pays masculin commençant par une consonne.",
        example: S("Je vais au Canada.", "I am going to Canada.", [
          ["au Canada", "pays"],
        ]),
      },
    ],
    "Apprenez le nom du pays avec son genre et sa construction.",
  ),
  rule: [
    "Pour de nombreux noms de villes, employez à. Avec les pays féminins et les pays masculins commençant par une voyelle, on emploie généralement en : en France, en Iran.",
    "Avec un pays masculin commençant par une consonne : au Canada. Avec un nom de pays pluriel : aux États-Unis. Certaines îles et certains noms particuliers demandent leur propre construction.",
  ],
  build: [
    {
      type: "table",
      title: "Des constructions de destination",
      purpose: "reference",
      columns: ["Construction", "Exemple"],
      rows: [
        { key: "feminin", label: "Pays féminin", cells: ["en", "en France"] },
        {
          key: "masculin",
          label: "Masculin, consonne",
          cells: ["au", "au Japon"],
        },
        {
          key: "voyelle",
          label: "Masculin, voyelle",
          cells: ["en", "en Iran"],
        },
        {
          key: "pluriel",
          label: "Pays pluriel",
          cells: ["aux", "aux États-Unis"],
        },
      ],
      note: "Ce tableau concerne la destination. La provenance utilise d’autres constructions : de France, du Japon.",
    },
  ],
  checks: [
    choice(
      "Vous annoncez une destination : le Japon. Quel groupe convient ?",
      [
        [
          "Au Japon.",
          "Japon est masculin et commence par une consonne : au Japon.",
        ],
        [
          "En Japon.",
          "Pour ce nom masculin commençant par une consonne, la construction est au Japon.",
        ],
      ],
      0,
      "Utilisez le genre du nom.",
    ),
    gap(
      "Complétez la destination vers la France.",
      "Elle part ___ France.",
      "en",
      S("Elle part en France.", "She is leaving for France.", [
        ["en France", "pays"],
      ]),
      "France est un nom féminin : en France.",
      "La France est un nom féminin.",
    ),
    transform(
      "Remplacez Paris par les États-Unis et adaptez la préposition.",
      "Je vais à Paris.",
      "Je vais aux États-Unis.",
      "Le nom du pays est pluriel : aux États-Unis.",
      "Un nom de pays pluriel demande aux.",
    ),
  ],
  recap: [
    "Distinguez ville et pays.",
    "Pour un pays, observez genre, nombre et initiale.",
    "Apprenez les constructions particulières sans inventer de règle universelle.",
  ],
});

const imperative = fixture({
  id: "imperative",
  title: "L’impératif : trois personnes, une intention",
  english: "The imperative: give an instruction",
  level: "A2",
  summary:
    "Adressez une consigne directement et placez les pronoms selon la négation.",
  objective: "Donner une consigne à l’impératif affirmatif ou négatif.",
  concepts: [
    concept(
      "imperatif",
      "L’impératif",
      "Une consigne adressée à tu, nous ou vous, sans sujet exprimé.",
      "mood",
    ),
    concept(
      "position",
      "La place du pronom",
      "Elle change entre l’impératif affirmatif et négatif.",
      "structure",
    ),
  ],
  scene: comparison(
    "La consigne change de forme",
    [
      {
        conceptId: "imperatif",
        title: "Faire",
        meaning: "La consigne affirmative invite à effectuer l’action.",
        example: S("Prends-en deux.", "Take two of them.", [
          ["Prends", "imperatif"],
          ["en", "position", 1],
        ]),
      },
      {
        conceptId: "position",
        title: "Ne pas faire",
        meaning: "La négation replace en avant le verbe.",
        example: S("N’en prends pas.", "Do not take any.", [
          ["en", "position"],
          ["prends", "imperatif"],
        ]),
      },
    ],
    "Le sujet n’est pas écrit. La négation change la position du pronom.",
  ),
  rule: [
    "L’impératif présent se construit avec tu, nous ou vous, mais sans écrire ces sujets. Il peut exprimer un ordre, un conseil ou une invitation selon le contexte.",
    "À l’affirmatif, un pronom complément peut suivre le verbe avec un trait d’union : prends-en. Au négatif, il le précède : n’en prends pas. Certains verbes en -er retrouvent un s devant y ou en : vas-y.",
  ],
  build: [
    {
      type: "table",
      title: "Parler à l’impératif présent",
      purpose: "paradigm",
      columns: ["Forme sans sujet"],
      rows: [
        { key: "tu", label: "À une personne", cells: ["parle"] },
        { key: "nous", label: "Avec nous", cells: ["parlons"] },
        { key: "vous", label: "À vous", cells: ["parlez"] },
      ],
      paradigm: { lemma: "parler", mood: "impératif", tense: "présent" },
      note: "Trois personnes sont pertinentes ici. Un tableau de six personnes serait trompeur.",
    },
    transformation(
      "Ajouter une négation",
      [
        {
          instruction:
            "Placer en avant le verbe et entourer le groupe avec ne… pas.",
          before: S("Prends-en deux.", "Take two of them.", [
            ["Prends", "imperatif"],
            ["en", "position", 1],
          ]),
          after: S("N’en prends pas.", "Do not take any.", [
            ["en", "position"],
            ["prends", "imperatif"],
          ]),
        },
      ],
      "meaning-change",
      "La phrase négative interdit l’action ; elle ne conserve pas l’intention affirmative.",
    ),
  ],
  checks: [
    choice(
      "Vous invitez un groupe à entrer. Quelle consigne convient ?",
      [
        [
          "Entrez !",
          "Entrez est l’impératif adressé à vous, sans sujet exprimé.",
        ],
        [
          "Vous entrez !",
          "Vous entrez est une phrase avec sujet. Elle peut avoir une valeur de consigne, mais ce n’est pas la forme de l’impératif demandée.",
        ],
      ],
      0,
      "L’impératif n’exprime pas le pronom sujet.",
    ),
    gap(
      "Adressez une consigne avec nous : parler.",
      "___ plus doucement.",
      "Parlons",
      S("Parlons plus doucement.", "Let us speak more softly.", [
        ["Parlons", "imperatif"],
      ]),
      "Parlons est la forme de nous à l’impératif.",
      "La terminaison est -ons.",
    ),
    transform(
      "Mettez la consigne à la forme négative.",
      "Vas-y.",
      "N’y va pas.",
      "Au négatif, y se place avant va et le s euphonique de vas-y disparaît.",
      "Ne + pronom + verbe + pas.",
    ),
  ],
  recap: [
    "Choisissez tu, nous ou vous sans écrire le sujet.",
    "Vérifiez la place des pronoms selon la négation.",
    "Ne confondez pas le s euphonique avec une terminaison présente partout.",
  ],
});

const negation = fixture({
  id: "negation",
  title: "NE… PAS et NE… PLUS : placer et choisir",
  english: "Negation and its meaning",
  level: "A2",
  summary:
    "Distinguez une absence d’action d’un changement par rapport à avant.",
  objective: "Construire une négation et distinguer PAS de PLUS en contexte.",
  concepts: [
    concept("pas", "NE… PAS", "Nie l’action ou la situation.", "structure"),
    concept(
      "plus",
      "NE… PLUS",
      "Indique la fin d’une situation auparavant vraie.",
      "structure",
    ),
  ],
  scene: comparison(
    "Deux sens à entendre",
    [
      {
        conceptId: "pas",
        title: "Une absence",
        meaning:
          "La phrase n’indique pas à elle seule ce qui se passait avant.",
        example: S("Je ne travaille pas ici.", "I do not work here.", [
          ["ne", "pas"],
          ["pas", "pas"],
        ]),
      },
      {
        conceptId: "plus",
        title: "Un changement",
        meaning: "Je travaillais ici auparavant ; ce n’est plus le cas.",
        example: S("Je ne travaille plus ici.", "I no longer work here.", [
          ["ne", "plus"],
          ["plus", "plus"],
        ]),
      },
    ],
    "Pas et plus ne sont pas interchangeables sans changer le sens.",
  ),
  rule: [
    "Dans une phrase écrite standard à temps simple, ne et pas ou plus entourent le verbe conjugué. Devant une voyelle, ne devient n’.",
    "À un temps composé, la négation entoure l’auxiliaire : je n’ai pas compris. À l’oral familier, ne est souvent omis ; conservez-le dans les constructions écrites travaillées ici.",
  ],
  build: [
    construction("Entourer l’auxiliaire", [
      {
        label: "Passé composé négatif",
        conceptId: "pas",
        parts: [
          { label: "Sujet", text: "Je ", role: "subject" },
          { label: "Ne élidé", text: "n’", role: "other" },
          { label: "Auxiliaire", text: "ai ", role: "auxiliary" },
          { label: "Pas", text: "pas ", role: "other" },
          { label: "Participe", text: "compris.", role: "participle" },
        ],
        example: S("Je n’ai pas compris.", "I did not understand.", [
          ["n’", "pas"],
          ["pas", "pas"],
        ]),
        note: "Le participe compris reste après pas. Les deux morceaux de la négation sont distincts.",
      },
    ]),
  ],
  checks: [
    choice(
      "Vous habitiez à Lyon auparavant et avez déménagé. Quelle phrase exprime ce changement ?",
      [
        ["Je n’habite plus à Lyon.", "Plus indique que la situation a cessé."],
        [
          "Je n’habite pas à Lyon.",
          "La phrase nie la situation actuelle, sans exprimer aussi clairement le changement depuis avant.",
        ],
      ],
      0,
      "La situation était vraie auparavant.",
    ),
    gap(
      "Exprimez la fin d’une habitude.",
      "Je ne prends ___ le bus : maintenant, je marche.",
      "plus",
      S(
        "Je ne prends plus le bus : maintenant, je marche.",
        "I no longer take the bus: now I walk.",
        [
          ["ne", "plus"],
          ["plus", "plus"],
        ],
      ),
      "Plus signale la fin de l’ancienne habitude.",
      "On oppose avant et maintenant.",
    ),
    transform(
      "Mettez la phrase au négatif avec ne… pas.",
      "J’ai terminé.",
      "Je n’ai pas terminé.",
      "Ne s’élide devant ai ; pas vient après l’auxiliaire.",
      "La négation entoure ai.",
    ),
  ],
  recap: [
    "Choisissez pas ou plus selon le sens.",
    "À un temps composé, entourez l’auxiliaire.",
    "Vérifiez l’élision de ne.",
  ],
});

const questions = fixture({
  id: "questions",
  title: "Poser une question sans changer le sens",
  english: "Build a question",
  level: "A1",
  summary: "Passez d’une affirmation à une question avec est-ce que.",
  objective:
    "Construire une question totale avec EST-CE QUE et l’élision nécessaire.",
  concepts: [
    concept(
      "question",
      "EST-CE QUE",
      "Introduit une question à laquelle on peut répondre oui ou non.",
      "structure",
    ),
  ],
  scene: explanation(
    "Vous voulez vérifier une information",
    [
      "Votre collègue parle français. Vous souhaitez le vérifier auprès de lui.",
    ],
    [
      S("Est-ce que vous parlez français ?", "Do you speak French?", [
        ["Est-ce que", "question"],
      ]),
    ],
  ),
  rule: [
    "Pour une question totale, placez est-ce que devant le sujet et le verbe. L’ordre sujet + verbe reste inchangé.",
    "Que devient qu’ devant une voyelle ou un h muet : est-ce qu’elle vient ? Une question avec où, quand ou pourquoi demande une autre information.",
  ],
  build: [
    transformation(
      "Garder le sujet devant le verbe",
      [
        {
          instruction: "Ajouter est-ce que devant l’affirmation.",
          before: S("Vous parlez français.", "You speak French.", [
            ["Vous parlez", "question"],
          ]),
          after: S(
            "Est-ce que vous parlez français ?",
            "Do you speak French?",
            [["Est-ce que", "question"]],
          ),
        },
      ],
      "meaning-change",
      "L’affirmation devient une demande de confirmation. On ne transforme pas le verbe en inversant ses lettres.",
    ),
  ],
  checks: [
    choice(
      "Quelle question conserve l’ordre sujet + verbe ?",
      [
        ["Est-ce que tu viens ?", "Tu reste avant viens après est-ce que."],
        [
          "Est-ce que viens tu ?",
          "Après est-ce que, conservez tu viens. Cette phrase mélange deux constructions.",
        ],
      ],
      0,
      "Conservez l’ordre de tu viens.",
    ),
    gap(
      "Complétez avec la forme élidée.",
      "Est-ce ___elle arrive ?",
      "qu’",
      S("Est-ce qu’elle arrive ?", "Is she arriving?", [
        ["Est-ce qu’", "question"],
      ]),
      "Que s’élide devant elle : qu’elle.",
      "La réponse doit inclure l’apostrophe.",
    ),
    transform(
      "Posez une question avec est-ce que.",
      "Ils travaillent ici.",
      "Est-ce qu’ils travaillent ici ?",
      "Que s’élide devant ils ; le sujet reste devant travaillent.",
      "Ajoutez la construction interrogative devant le sujet.",
    ),
  ],
  recap: [
    "Placez est-ce que avant le sujet.",
    "Gardez l’ordre sujet + verbe.",
    "Écrivez est-ce qu’ devant une voyelle.",
  ],
});

const present = fixture({
  id: "present",
  title: "Le présent des verbes en -ER",
  english: "Present tense of regular -er verbs",
  level: "A1",
  summary: "Construisez une forme en reliant le sujet à sa terminaison.",
  objective: "Conjuguer PARLER au présent avec le sujet donné.",
  concepts: [
    concept(
      "present",
      "Présent en -ER",
      "Radical parl- et terminaison liée au sujet.",
      "tense",
    ),
  ],
  scene: explanation(
    "Qui parle ?",
    ["La personne change la terminaison écrite du verbe."],
    [
      S(
        "Je parle français. Nous parlons français.",
        "I speak French. We speak French.",
        [
          ["parle", "present"],
          ["parlons", "present"],
        ],
      ),
    ],
  ),
  rule: [
    "Pour parler, retirez -er pour garder parl-. Ajoutez -e, -es, -e, -ons, -ez ou -ent selon le sujet.",
    "Ce modèle convient à de nombreux verbes réguliers en -er. Aller est irrégulier. Certaines familles demandent aussi un changement orthographique du radical.",
  ],
  build: [
    {
      type: "table",
      title: "Parler au présent de l’indicatif",
      purpose: "paradigm",
      columns: ["Radical", "Terminaison", "Forme"],
      rows: [
        ["je", "e"],
        ["tu", "es"],
        ["il", "e"],
        ["nous", "ons"],
        ["vous", "ez"],
        ["ils", "ent"],
      ].map(([key, ending]) => ({
        key,
        label:
          key === "il" ? "il / elle / on" : key === "ils" ? "ils / elles" : key,
        cells: ["parl-", `-${ending}`, `parl${ending}`],
      })),
      paradigm: { lemma: "parler", mood: "indicatif", tense: "présent" },
      note: "-ent est silencieux dans ils parlent. Les terminaisons écrites ne correspondent pas toutes à une différence audible.",
    },
  ],
  checks: [
    choice(
      "Quelle forme convient avec nous ?",
      [
        ["Nous parlons.", "Nous prend ici la terminaison -ons."],
        ["Nous parlez.", "-ez correspond à vous, pas à nous."],
      ],
      0,
      "Repérez d’abord le sujet.",
    ),
    gap(
      "Conjuguez parler avec vous.",
      "Vous ___ français.",
      "parlez",
      S("Vous parlez français.", "You speak French.", [["parlez", "present"]]),
      "Parl- + -ez = parlez.",
      "Vous demande -ez.",
    ),
    {
      kind: "order",
      prompt: "Reconstituez la phrase qui décrit ce que fait le groupe.",
      tokens: ["français", "parlent", "Ils"],
      expectedAnswer: "Ils parlent français.",
      explanation: "Ils commande parlent, puis vient le complément français.",
      hint: "Commencez par le sujet.",
    },
  ],
  recap: [
    "Retirez -er pour trouver parl-.",
    "Choisissez la terminaison d’après le sujet.",
    "Vérifiez les verbes irréguliers et les changements orthographiques.",
  ],
});

const future = fixture({
  id: "future-choice",
  title: "Deux futurs : le lien avec le présent",
  english: "Choosing between two future forms",
  level: "A2",
  summary:
    "Comparez la façon de présenter l’avenir, sans réduire le choix à une distance.",
  objective:
    "Distinguer la construction des deux futurs et éviter une règle fondée sur la seule distance temporelle.",
  concepts: [
    concept(
      "proche",
      "Futur proche",
      "Aller au présent + infinitif ; événement présenté comme lié au présent.",
      "tense",
    ),
    concept(
      "simple",
      "Futur simple",
      "Une forme verbale qui situe l’événement dans l’avenir.",
      "tense",
    ),
  ],
  scene: comparison(
    "Demain accepte les deux constructions",
    [
      {
        conceptId: "proche",
        title: "Un projet ancré dans le présent",
        meaning: "Le déménagement est présenté comme déjà envisagé ou préparé.",
        example: S(
          "Je vais déménager l’année prochaine.",
          "I am going to move next year.",
          [["vais déménager", "proche"]],
        ),
      },
      {
        conceptId: "simple",
        title: "Une annonce future",
        meaning:
          "On situe le déménagement dans l’avenir sans exprimer le même ancrage.",
        example: S(
          "Je déménagerai l’année prochaine.",
          "I will move next year.",
          [["déménagerai", "simple"]],
        ),
      },
    ],
    "L’année prochaine n’interdit pas le futur proche. La distance seule ne suffit pas.",
  ),
  rule: [
    "Le futur proche se construit avec aller au présent suivi d’un infinitif. Il peut présenter un événement futur comme ancré dans la situation présente.",
    "Le futur simple situe un événement dans l’avenir et a aussi des emplois comme la promesse ou la prévision. Les contextes et les intentions comptent : ni demain ni bientôt n’imposent à eux seuls une forme.",
  ],
  build: [
    construction("Deux formes, deux composants distincts", [
      {
        label: "Futur proche",
        conceptId: "proche",
        parts: [
          { label: "Sujet", text: "Je ", role: "subject" },
          { label: "Aller au présent", text: "vais ", role: "verb" },
          { label: "Infinitif", text: "partir.", role: "verb" },
        ],
        example: S("Je vais partir.", "I am going to leave.", [
          ["vais partir", "proche"],
        ]),
        note: "L’infinitif ne devient pas un participe passé.",
      },
      {
        label: "Futur simple",
        conceptId: "simple",
        parts: [
          { label: "Sujet", text: "Je ", role: "subject" },
          { label: "Radical", text: "partir", role: "stem" },
          { label: "Terminaison", text: "ai.", role: "ending" },
        ],
        example: S("Je partirai.", "I will leave.", [["partirai", "simple"]]),
        note: "Une seule forme verbale : partir- + -ai.",
      },
    ]),
  ],
  checks: [
    choice(
      "Le mot demain impose-t-il le futur simple ?",
      [
        [
          "Non : le contexte et l’intention restent nécessaires.",
          "Les deux futurs peuvent s’employer avec demain ; leur différence ne se réduit pas à une distance.",
        ],
        [
          "Oui : le futur proche est réservé à aujourd’hui.",
          "Cette limite est inventée. On peut dire il va neiger demain.",
        ],
      ],
      0,
      "La distance temporelle ne suffit pas.",
    ),
    gap(
      "Construisez le futur proche avec aller au présent.",
      "Nous ___ partir demain.",
      "allons",
      S("Nous allons partir demain.", "We are going to leave tomorrow.", [
        ["allons partir", "proche"],
      ]),
      "Aller au présent avec nous : allons ; partir reste à l’infinitif.",
      "Conjuguez aller, pas partir.",
    ),
    transform(
      "Transformez au futur simple avec je.",
      "Je vais parler.",
      "Je parlerai.",
      "Le futur simple de parler avec je est parlerai.",
      "Infinitif parler + terminaison -ai.",
    ),
  ],
  recap: [
    "Futur proche : aller au présent + infinitif.",
    "Futur simple : une forme verbale avec sa terminaison.",
    "Le choix dépend du contexte, pas uniquement d’une distance.",
  ],
});

const connectors = fixture({
  id: "cause-consequence",
  title: "Cause et conséquence : suivre le lien",
  english: "Cause and consequence",
  level: "B1",
  summary: "Distinguez l’explication d’un fait de son résultat.",
  objective:
    "Relier deux faits en choisissant une construction de cause ou de conséquence.",
  concepts: [
    concept(
      "cause",
      "La cause",
      "Explique pourquoi un fait se produit.",
      "connector",
    ),
    concept(
      "resultat",
      "La conséquence",
      "Présente ce qui résulte d’un fait.",
      "connector",
    ),
  ],
  scene: comparison(
    "Les mêmes faits, deux organisations",
    [
      {
        conceptId: "cause",
        title: "Expliquer pourquoi",
        meaning: "La pluie explique la décision de rester.",
        example: S(
          "Je reste parce qu’il pleut.",
          "I am staying because it is raining.",
          [["parce qu’", "cause"]],
        ),
      },
      {
        conceptId: "resultat",
        title: "Annoncer le résultat",
        meaning: "La décision est présentée comme une conséquence de la pluie.",
        example: S(
          "Il pleut, donc je reste.",
          "It is raining, so I am staying.",
          [["donc", "resultat"]],
        ),
      },
    ],
    "Le connecteur indique le rôle logique de la proposition qui suit.",
  ),
  rule: [
    "Parce que introduit une proposition qui donne une cause. Donc relie ici un fait à une conséquence. Observez le sens et la construction complète.",
    "Grâce à et à cause de sont suivis d’un groupe nominal ou d’un pronom. Ils orientent l’interprétation de la cause ; ne transformez pas une appréciation contextuelle en interdiction grammaticale universelle.",
  ],
  build: [
    construction("La proposition et son connecteur", [
      {
        label: "Cause avec parce que",
        conceptId: "cause",
        parts: [
          { label: "Fait expliqué", text: "Je reste ", role: "clause" },
          { label: "Connecteur élidé", text: "parce qu’", role: "connector" },
          { label: "Cause", text: "il pleut.", role: "clause" },
        ],
        example: S(
          "Je reste parce qu’il pleut.",
          "I am staying because it is raining.",
          [["parce qu’", "cause"]],
        ),
        note: "Ne rajoutez pas d’espace entre qu’ et il.",
      },
      {
        label: "Conséquence avec donc",
        conceptId: "resultat",
        parts: [
          { label: "Premier fait", text: "Il pleut, ", role: "clause" },
          { label: "Connecteur", text: "donc ", role: "connector" },
          { label: "Résultat", text: "je reste.", role: "clause" },
        ],
        example: S(
          "Il pleut, donc je reste.",
          "It is raining, so I am staying.",
          [["donc", "resultat"]],
        ),
        note: "Le résultat se trouve après donc.",
      },
    ]),
  ],
  checks: [
    choice(
      "Dans je pars parce que je suis fatigué, quel est le rôle de la fatigue ?",
      [
        [
          "La cause du départ.",
          "La proposition après parce que explique pourquoi la personne part.",
        ],
        [
          "La conséquence du départ.",
          "La phrase donne la fatigue comme explication du départ, pas comme son résultat.",
        ],
      ],
      0,
      "Posez la question pourquoi pars-tu ?",
    ),
    gap(
      "Introduisez une conséquence avec donc.",
      "Le bus est annulé, ___ nous marchons.",
      "donc",
      S(
        "Le bus est annulé, donc nous marchons.",
        "The bus is cancelled, so we walk.",
        [["donc", "resultat"]],
      ),
      "La marche est présentée comme la conséquence de l’annulation.",
      "La réponse attendue est le connecteur de conséquence indiqué.",
    ),
    transform(
      "Reliez les deux faits avec parce que. Gardez je rentre au début.",
      "Il fait froid. Je rentre.",
      "Je rentre parce qu’il fait froid.",
      "Parce que s’élide devant il : parce qu’il. Le froid explique la décision de rentrer.",
      "Fait expliqué + parce que + cause.",
    ),
  ],
  recap: [
    "Repérez le fait expliqué et sa cause.",
    "Repérez ce qui est présenté comme résultat.",
    "Choisissez aussi une construction compatible : proposition ou groupe nominal.",
  ],
});

const conditions = fixture({
  id: "si-conditions",
  title: "SI : imaginer une autre situation",
  english: "Hypothetical conditions",
  level: "B2",
  summary: "Associez une condition envisagée et sa conséquence hypothétique.",
  objective:
    "Construire une hypothèse avec SI + imparfait et une conséquence au conditionnel présent.",
  concepts: [
    concept(
      "condition",
      "La condition",
      "Si + imparfait dans cette hypothèse.",
      "condition",
    ),
    concept(
      "consequence",
      "La conséquence envisagée",
      "Le conditionnel présent exprime ici le résultat hypothétique.",
      "mood",
    ),
  ],
  scene: comparison(
    "Une condition et son résultat",
    [
      {
        conceptId: "condition",
        title: "Ce qui devrait changer",
        meaning: "La personne imagine disposer de davantage de temps.",
        example: S(
          "Si j’avais plus de temps, je voyagerais.",
          "If I had more time, I would travel.",
          [
            ["Si j’avais", "condition"],
            ["voyagerais", "consequence"],
          ],
        ),
      },
      {
        conceptId: "consequence",
        title: "Ce que cela permettrait",
        meaning: "Le voyage dépend de cette condition imaginée.",
        example: S(
          "Je voyagerais si j’avais plus de temps.",
          "I would travel if I had more time.",
          [
            ["voyagerais", "consequence"],
            ["si j’avais", "condition"],
          ],
        ),
      },
    ],
    "L’ordre des propositions peut changer ; leur relation reste visible.",
  ),
  rule: [
    "Pour cette hypothèse portant sur le présent ou l’avenir, employez si + imparfait, puis le conditionnel présent dans la conséquence.",
    "Ne mettez pas le conditionnel dans cette proposition conditionnelle après si. D’autres constructions de si existent, comme l’interrogation indirecte : le raccourci ne décrit pas tous les emplois du mot.",
  ],
  build: [
    construction("Construire l’hypothèse", [
      {
        label: "Condition et conséquence",
        conceptId: "condition",
        parts: [
          {
            label: "Si + imparfait",
            text: "Si j’avais une voiture, ",
            role: "clause",
          },
          {
            label: "Conséquence au conditionnel",
            text: "je viendrais.",
            role: "clause",
          },
        ],
        example: S(
          "Si j’avais une voiture, je viendrais.",
          "If I had a car, I would come.",
          [
            ["Si j’avais", "condition"],
            ["viendrais", "consequence"],
          ],
        ),
        note: "Avoir → avais ; venir → viendr- + -ais.",
      },
    ]),
  ],
  checks: [
    choice(
      "Quelle hypothèse suit le modèle travaillé ?",
      [
        [
          "Si j’avais le temps, je lirais.",
          "Avais est à l’imparfait ; lirais est au conditionnel.",
        ],
        [
          "Si j’aurais le temps, je lirais.",
          "Dans cette condition hypothétique, utilisez avais après si, pas aurais.",
        ],
      ],
      0,
      "Vérifiez d’abord la proposition introduite par si.",
    ),
    gap(
      "Utilisez venir au conditionnel présent avec je.",
      "Si j’avais une voiture, je ___ demain.",
      "viendrais",
      S(
        "Si j’avais une voiture, je viendrais demain.",
        "If I had a car, I would come tomorrow.",
        [
          ["Si j’avais", "condition"],
          ["viendrais", "consequence"],
        ],
      ),
      "Venir utilise viendr- + -ais au conditionnel avec je.",
      "La réponse est la conséquence envisagée.",
    ),
    transform(
      "Corrigez uniquement le temps après si ; écrivez toute la phrase.",
      "Si je serais riche, je voyagerais.",
      "Si j’étais riche, je voyagerais.",
      "Être devient étais à l’imparfait dans cette condition.",
      "Après si, choisissez l’imparfait de être.",
    ),
  ],
  recap: [
    "Identifiez la condition et la conséquence.",
    "Dans ce modèle : si + imparfait, puis conditionnel présent.",
    "Ne généralisez pas ce modèle à toutes les phrases contenant si.",
  ],
});

const comparatives = fixture({
  id: "comparatives",
  title: "Comparer : PLUS… QUE et AUSSI… QUE",
  english: "Compare qualities",
  level: "A2",
  summary: "Comparez une qualité sans confondre supériorité et égalité.",
  objective: "Comparer la taille de deux objets avec PLUS… QUE ou AUSSI… QUE.",
  concepts: [
    concept(
      "plus",
      "PLUS… QUE",
      "Exprime ici une qualité plus élevée.",
      "comparison",
    ),
    concept(
      "aussi",
      "AUSSI… QUE",
      "Exprime une égalité de qualité.",
      "comparison",
    ),
  ],
  scene: comparison(
    "Deux comparaisons possibles",
    [
      {
        conceptId: "plus",
        title: "Une différence",
        meaning: "Le premier sac est plus grand.",
        example: S(
          "Ce sac est plus grand que le mien.",
          "This bag is bigger than mine.",
          [
            ["plus", "plus"],
            ["que", "plus"],
          ],
        ),
      },
      {
        conceptId: "aussi",
        title: "Une égalité",
        meaning: "Les deux sacs ont la même taille.",
        example: S(
          "Ce sac est aussi grand que le mien.",
          "This bag is as big as mine.",
          [
            ["aussi", "aussi"],
            ["que", "aussi"],
          ],
        ),
      },
    ],
    "Les deux parties de la comparaison fonctionnent ensemble.",
  ),
  rule: [
    "Pour comparer un adjectif, placez plus ou aussi avant l’adjectif, puis que devant le second terme.",
    "La comparaison d’une quantité utilise d’autres constructions, comme autant de. Certains adjectifs ont une forme particulière : bon → meilleur.",
  ],
  build: [
    construction("Garder les deux repères", [
      {
        label: "Égalité de qualité",
        conceptId: "aussi",
        parts: [
          { label: "Premier objet", text: "Ce sac est ", role: "clause" },
          { label: "Égalité", text: "aussi ", role: "other" },
          { label: "Qualité", text: "grand ", role: "other" },
          { label: "Deuxième terme", text: "que le mien.", role: "complement" },
        ],
        example: S(
          "Ce sac est aussi grand que le mien.",
          "This bag is as big as mine.",
          [
            ["aussi", "aussi"],
            ["que", "aussi"],
          ],
        ),
        note: "Aussi… que compare ici la qualité grand.",
      },
    ]),
  ],
  checks: [
    choice(
      "Les deux chambres ont la même taille. Quel groupe convient ?",
      [
        ["Aussi grande que.", "Aussi… que exprime l’égalité de qualité."],
        [
          "Plus grande que.",
          "Plus… que exprime une différence de taille, pas l’égalité donnée.",
        ],
      ],
      0,
      "La situation indique une égalité.",
    ),
    gap(
      "Exprimez une égalité de taille.",
      "Cette boîte est ___ grande que l’autre.",
      "aussi",
      S(
        "Cette boîte est aussi grande que l’autre.",
        "This box is as big as the other one.",
        [
          ["aussi", "aussi"],
          ["que", "aussi"],
        ],
      ),
      "Aussi… que encadre la qualité comparée.",
      "Choisissez le premier élément de l’égalité.",
    ),
    transform(
      "Remplacez la supériorité par une égalité.",
      "Ce livre est plus long que le mien.",
      "Ce livre est aussi long que le mien.",
      "Le changement de plus à aussi modifie la relation comparée.",
      "Conservez que et les deux objets.",
    ),
  ],
  recap: [
    "Plus… que exprime ici une supériorité.",
    "Aussi… que exprime une égalité de qualité.",
    "Distinguez les constructions de qualité et de quantité.",
  ],
});

const passive = fixture({
  id: "passive",
  title: "La voix passive : changer le point de départ",
  english: "Change focus with the passive voice",
  level: "B2",
  summary: "Présentez le même événement en partant de ce qui subit l’action.",
  objective:
    "Transformer une phrase active au présent en phrase passive en conservant l’événement.",
  concepts: [
    concept(
      "agent",
      "L’agent",
      "La personne ou le groupe qui effectue l’action.",
      "voice",
    ),
    concept(
      "patient",
      "Le sujet passif",
      "Ce sur quoi porte l’action devient le sujet.",
      "voice",
    ),
  ],
  scene: comparison(
    "Le même événement",
    [
      {
        conceptId: "agent",
        title: "Partir de l’agent",
        meaning: "Le technicien est le sujet de la phrase active.",
        example: S(
          "Le technicien répare la machine.",
          "The technician repairs the machine.",
          [
            ["Le technicien", "agent"],
            ["la machine", "patient"],
          ],
        ),
      },
      {
        conceptId: "patient",
        title: "Partir de la machine",
        meaning: "La machine devient le sujet de la phrase passive.",
        example: S(
          "La machine est réparée par le technicien.",
          "The machine is repaired by the technician.",
          [
            ["La machine", "patient"],
            ["le technicien", "agent"],
          ],
        ),
      },
    ],
    "L’information mise au premier plan change ; l’événement de base reste le même.",
  ),
  rule: [
    "Dans ce modèle, le complément direct de la phrase active devient le sujet passif. On utilise être au temps voulu, puis le participe passé accordé avec ce nouveau sujet.",
    "L’agent peut être introduit par par, ou être omis s’il est inconnu ou peu important. Tous les verbes et tous les contextes ne se prêtent pas aussi naturellement au passif.",
  ],
  build: [
    transformation(
      "Réorganiser la phrase",
      [
        {
          instruction:
            "Placer la machine comme sujet et accorder le participe au féminin singulier.",
          before: S(
            "Le technicien répare la machine.",
            "The technician repairs the machine.",
            [
              ["Le technicien", "agent"],
              ["la machine", "patient"],
            ],
          ),
          after: S(
            "La machine est réparée par le technicien.",
            "The machine is repaired by the technician.",
            [
              ["La machine", "patient"],
              ["le technicien", "agent"],
            ],
          ),
        },
      ],
      "equivalent",
      "Est reste au présent. Réparée s’accorde avec machine.",
    ),
  ],
  checks: [
    choice(
      "Quel groupe devient le sujet passif dans le jardinier arrose les fleurs ?",
      [
        [
          "Les fleurs.",
          "Le complément direct de arrose devient le sujet passif.",
        ],
        [
          "Le jardinier.",
          "Le jardinier est l’agent de l’action. Il peut apparaître après par.",
        ],
      ],
      0,
      "Cherchez ce qui est arrosé.",
    ),
    gap(
      "Accordez le participe passé avec la porte.",
      "La porte est ___ par le gardien.",
      "fermée",
      S(
        "La porte est fermée par le gardien.",
        "The door is closed by the guard.",
        [
          ["La porte", "patient"],
          ["le gardien", "agent"],
        ],
      ),
      "Fermée reçoit le féminin singulier de porte.",
      "Utilisez fermer au participe passé.",
    ),
    transform(
      "Transformez au passif présent en conservant l’agent.",
      "Le jardinier arrose les fleurs.",
      "Les fleurs sont arrosées par le jardinier.",
      "Les fleurs devient sujet ; sont est au présent et arrosées s’accorde au féminin pluriel.",
      "Sujet passif + être + participe + par + agent.",
    ),
  ],
  recap: [
    "Identifiez le complément direct de la phrase active.",
    "Placez-le comme sujet passif.",
    "Conservez le temps et accordez le participe avec ce sujet.",
  ],
});

const reported = fixture({
  id: "reported-speech",
  title: "Rapporter une parole : repérer qui parle",
  english: "Report speech and keep the references clear",
  level: "B2",
  summary:
    "Adaptez les pronoms sans perdre l’identité de la personne qui parle.",
  objective:
    "Rapporter une affirmation après IL DIT QUE avec les pronoms adaptés.",
  concepts: [
    concept(
      "direct",
      "Parole directe",
      "Les mots sont donnés du point de vue du locuteur initial.",
      "reported",
    ),
    concept(
      "indirect",
      "Parole rapportée",
      "Le narrateur adapte les références personnelles.",
      "reported",
    ),
  ],
  scene: comparison(
    "Paul parle ; vous rapportez",
    [
      {
        conceptId: "direct",
        title: "Paul parle lui-même",
        meaning: "Je désigne Paul dans sa propre parole.",
        example: S("Paul dit : je suis prêt.", "Paul says: I am ready.", [
          ["je", "direct"],
        ]),
      },
      {
        conceptId: "indirect",
        title: "Vous rapportez ses mots",
        meaning: "Il désigne maintenant Paul dans votre phrase.",
        example: S("Paul dit qu’il est prêt.", "Paul says that he is ready.", [
          ["qu’il", "indirect"],
        ]),
      },
    ],
    "Le changement de pronom conserve la personne désignée.",
  ),
  rule: [
    "Après un verbe introducteur au présent comme dit, une affirmation peut être introduite par que. Adaptez les pronoms et les possessifs aux personnes réelles.",
    "Les temps et les repères comme demain dépendent du moment où la parole est rapportée. Un verbe introducteur au passé demande une analyse supplémentaire ; ne changez pas tous les temps mécaniquement.",
  ],
  build: [
    transformation(
      "Changer le point de vue",
      [
        {
          instruction: "Rapporter la parole de Paul avec il dit que.",
          before: S("Paul dit : je suis prêt.", "Paul says: I am ready.", [
            ["je", "direct"],
          ]),
          after: S("Paul dit qu’il est prêt.", "Paul says that he is ready.", [
            ["qu’il", "indirect"],
          ]),
        },
      ],
      "equivalent",
      "Que s’élide devant il. Suis devient est parce que le sujet est maintenant il.",
    ),
  ],
  checks: [
    choice(
      "Dans Paul dit : je suis prêt, qui est JE ?",
      [
        ["Paul.", "Le je de la parole directe désigne Paul, qui parle."],
        [
          "La personne qui rapporte la phrase.",
          "Le je appartient ici à la parole de Paul, pas automatiquement au narrateur.",
        ],
      ],
      0,
      "Repérez le locuteur initial.",
    ),
    gap(
      "Rapportez la parole de Léa : je suis prête.",
      "Léa dit qu’___ est prête.",
      "elle",
      S("Léa dit qu’elle est prête.", "Léa says she is ready.", [
        ["qu’elle", "indirect"],
      ]),
      "Elle reprend Léa dans la parole rapportée.",
      "Le pronom désigne Léa.",
    ),
    transform(
      "Rapportez la parole de Paul et Marc après ils disent que.",
      "Paul et Marc disent : nous sommes prêts.",
      "Ils disent qu’ils sont prêts.",
      "Nous, prononcé par Paul et Marc, devient ils dans le récit.",
      "Adaptez le sujet et être.",
    ),
  ],
  recap: [
    "Identifiez qui parle et de qui il parle.",
    "Adaptez les pronoms sans changer leurs référents.",
    "Vérifiez séparément le moment et les temps du récit.",
  ],
});

const nonfinite = fixture({
  id: "nonfinite",
  title: "Infinitif ou gérondif : deux rôles",
  english: "Infinitive and gerund",
  level: "B2",
  summary:
    "Distinguez une action complémentaire de la manière de faire une autre action.",
  objective:
    "Exprimer une manière avec EN + participe présent en gardant le même sujet.",
  concepts: [
    concept(
      "infinitif",
      "L’infinitif",
      "Une forme non personnelle, par exemple marcher.",
      "nonfinite",
    ),
    concept(
      "gerondif",
      "Le gérondif",
      "En + participe présent, ici pour exprimer une manière.",
      "nonfinite",
    ),
  ],
  scene: comparison(
    "Que fait la deuxième action ?",
    [
      {
        conceptId: "infinitif",
        title: "Une action voulue",
        meaning: "Marcher complète veux : c’est l’action souhaitée.",
        example: S("Je veux marcher.", "I want to walk.", [
          ["marcher", "infinitif"],
        ]),
      },
      {
        conceptId: "gerondif",
        title: "Une manière de rentrer",
        meaning: "En marchant indique comment la personne rentre.",
        example: S("Je rentre en marchant.", "I walk home.", [
          ["en marchant", "gerondif"],
        ]),
      },
    ],
    "Ces formes ne demandent pas un tableau de six sujets.",
  ),
  rule: [
    "Le gérondif se construit avec en + participe présent. Dans le modèle travaillé, il exprime la manière de faire l’action principale et a le même sujet.",
    "Pour beaucoup de verbes, le participe présent part de nous au présent sans -ons, puis ajoute -ant : nous marchons → marchant. Être, avoir et savoir ont des formes particulières.",
  ],
  build: [
    {
      type: "table",
      title: "Des formes non personnelles",
      purpose: "inventory",
      columns: ["Infinitif", "Gérondif"],
      rows: [
        { key: "marcher", label: "Marcher", cells: ["marcher", "en marchant"] },
        { key: "faire", label: "Faire", cells: ["faire", "en faisant"] },
        { key: "etre", label: "Être", cells: ["être", "en étant"] },
      ],
      note: "Chaque ligne présente un verbe différent ; ce tableau n’est pas un paradigme de personnes.",
    },
  ],
  checks: [
    choice(
      "Dans elle apprend en écoutant, qui écoute ?",
      [
        [
          "Elle.",
          "Dans ce modèle de gérondif, la personne qui apprend est aussi celle qui écoute.",
        ],
        [
          "Une autre personne non précisée.",
          "Le gérondif de ce modèle partage le sujet de l’action principale.",
        ],
      ],
      0,
      "Reliez les deux actions au même sujet.",
    ),
    gap(
      "Exprimez la manière avec faire au gérondif.",
      "J’apprends ___ des exercices.",
      "en faisant",
      S("J’apprends en faisant des exercices.", "I learn by doing exercises.", [
        ["en faisant", "gerondif"],
      ]),
      "Faire donne faisant ; le gérondif est en faisant.",
      "La réponse comporte en et le participe présent.",
    ),
    transform(
      "Reliez les actions pour exprimer le moyen de progresser.",
      "Elle progresse. Elle pratique chaque jour.",
      "Elle progresse en pratiquant chaque jour.",
      "Les deux actions ont le même sujet ; en pratiquant exprime ici le moyen.",
      "Nous pratiquons donne pratiquant ; ajoutez en.",
    ),
  ],
  recap: [
    "Choisissez la forme selon son rôle dans la phrase.",
    "Gérondif : en + participe présent.",
    "Vérifiez le sujet partagé et les formes particulières.",
  ],
});

const ne = fixture({
  id: "ne-expletif",
  title: "Le NE explétif : un indice de registre",
  english: "Expletive ne does not negate the clause",
  level: "C1",
  summary: "Distinguez un ne de registre soutenu d’une véritable négation.",
  objective:
    "Interpréter NE après craindre que sans inverser le sens de la proposition.",
  concepts: [
    concept(
      "expletif",
      "NE explétif",
      "Ne sans valeur négative dans la construction étudiée.",
      "structure",
    ),
    concept(
      "negation",
      "NE… PAS",
      "Une véritable négation de la proposition.",
      "structure",
    ),
  ],
  scene: comparison(
    "Un petit mot, deux lectures",
    [
      {
        conceptId: "expletif",
        title: "La pluie est redoutée",
        meaning: "On craint qu’il pleuve. Ne n’annule pas la pluie.",
        example: S("Je crains qu’il ne pleuve.", "I fear it may rain.", [
          ["ne", "expletif"],
        ]),
      },
      {
        conceptId: "negation",
        title: "L’absence de pluie est redoutée",
        meaning: "On craint qu’il ne pleuve pas.",
        example: S(
          "Je crains qu’il ne pleuve pas.",
          "I fear it may not rain.",
          [
            ["ne", "negation"],
            ["pas", "negation"],
          ],
        ),
      },
    ],
    "Dans ces exemples, l’ajout de pas change le sens.",
  ),
  rule: [
    "Après craindre que à l’affirmatif, ne peut être explétif dans un registre soutenu : il ne porte pas la négation. Il peut généralement être omis dans ce modèle.",
    "Ce ne ne doit pas être ajouté partout après que. Sa présence dépend de constructions précises et du registre ; pas introduit ici une véritable négation.",
  ],
  build: [
    transformation(
      "Alléger le registre sans changer la crainte",
      [
        {
          instruction: "Retirer le ne explétif dans la construction donnée.",
          before: S("Je crains qu’il ne pleuve.", "I fear it may rain.", [
            ["ne", "expletif"],
          ]),
          after: S("Je crains qu’il pleuve.", "I fear it may rain.", [
            ["pleuve", "expletif"],
          ]),
        },
      ],
      "equivalent",
      "La crainte concerne toujours la pluie. Ne n’était pas négatif dans cette construction.",
    ),
  ],
  checks: [
    choice(
      "Dans je crains qu’il ne vienne, que redoute-t-on dans la lecture avec ne explétif ?",
      [
        [
          "Sa venue.",
          "Le ne explétif n’inverse pas le sens : on redoute qu’il vienne.",
        ],
        [
          "Son absence.",
          "Pour redouter son absence, on peut exprimer une vraie négation : qu’il ne vienne pas.",
        ],
      ],
      0,
      "Distinguez ne seul et ne… pas dans cette construction.",
    ),
    gap(
      "Ajoutez le mot qui crée une vraie négation.",
      "Je crains qu’il ne vienne ___.",
      "pas",
      S("Je crains qu’il ne vienne pas.", "I fear he may not come.", [
        ["ne", "negation"],
        ["pas", "negation"],
      ]),
      "Pas donne ici une vraie valeur négative à la proposition.",
      "La crainte porte maintenant sur l’absence.",
    ),
    transform(
      "Retirez seulement le ne explétif sans changer le sens.",
      "Je crains qu’elle ne parte.",
      "Je crains qu’elle parte.",
      "La crainte concerne toujours son départ.",
      "Conservez le subjonctif parte.",
    ),
  ],
  recap: [
    "Identifiez la construction qui permet le ne explétif.",
    "Ne lui attribuez pas automatiquement un sens négatif.",
    "Interprétez la présence de pas et le registre séparément.",
  ],
});

const register = fixture({
  id: "register",
  title: "Nuancer une demande selon la relation",
  english: "Adjust a request to its audience",
  level: "C2",
  summary:
    "Comparez des formulations grammaticales selon leur effet sur l’interlocuteur.",
  objective:
    "Choisir une demande adaptée à la relation sans qualifier toute alternative de faute.",
  concepts: [
    concept(
      "direct",
      "Demande directe",
      "Présente explicitement l’action demandée.",
      "register",
    ),
    concept(
      "attenue",
      "Demande atténuée",
      "Laisse davantage de marge à l’interlocuteur.",
      "register",
    ),
  ],
  scene: comparison(
    "Deux demandes grammaticales",
    [
      {
        conceptId: "direct",
        title: "Une consigne directe",
        meaning:
          "Convient notamment quand le cadre autorise une instruction explicite.",
        example: S(
          "Envoyez-moi le dossier aujourd’hui.",
          "Send me the file today.",
          [["Envoyez-moi", "direct"]],
        ),
      },
      {
        conceptId: "attenue",
        title: "Une demande atténuée",
        meaning:
          "Présente la disponibilité de l’autre comme une possibilité à considérer.",
        example: S(
          "Pourriez-vous m’envoyer le dossier aujourd’hui ?",
          "Could you send me the file today?",
          [["Pourriez-vous", "attenue"]],
        ),
      },
    ],
    "Le contexte décide de l’effet produit. La demande directe n’est pas automatiquement une faute.",
  ),
  rule: [
    "Le choix dépend de la relation, de l’enjeu, de l’urgence et du genre de message. L’impératif peut être parfaitement approprié dans une consigne attendue.",
    "Le conditionnel et une formulation interrogative peuvent atténuer une demande. Une formule plus longue ne garantit pas à elle seule un meilleur ton ; évitez les précautions qui rendent l’action demandée indécise.",
  ],
  build: [
    transformation(
      "Changer l’effet sur le destinataire",
      [
        {
          instruction:
            "Atténuer la demande à un interlocuteur que vous connaissez peu.",
          before: S("Répétez cette information.", "Repeat that information.", [
            ["Répétez", "direct"],
          ]),
          after: S(
            "Pourriez-vous répéter cette information ?",
            "Could you repeat that information?",
            [["Pourriez-vous", "attenue"]],
          ),
        },
      ],
      "meaning-change",
      "L’action demandée est conservée ; la relation et le degré de directivité sont reformulés.",
    ),
  ],
  checks: [
    choice(
      "Une consigne directe est-elle nécessairement une erreur grammaticale ?",
      [
        [
          "Non : il faut examiner le contexte et la relation.",
          "La grammaticalité et l’effet pragmatique sont deux dimensions distinctes.",
        ],
        [
          "Oui : une demande doit toujours être au conditionnel.",
          "Cette obligation n’existe pas. Le conditionnel est une ressource parmi d’autres.",
        ],
      ],
      0,
      "Distinguez correction grammaticale et adéquation.",
    ),
    gap(
      "Atténuez la demande avec pouvoir au conditionnel.",
      "___-vous préciser la date ?",
      "Pourriez",
      S("Pourriez-vous préciser la date ?", "Could you specify the date?", [
        ["Pourriez-vous", "attenue"],
      ]),
      "Pourriez-vous présente la demande comme une possibilité offerte à l’autre.",
      "Pouvoir, vous, conditionnel présent.",
    ),
    transform(
      "Reformulez avec pourriez-vous pour un interlocuteur peu familier.",
      "Confirmez votre présence.",
      "Pourriez-vous confirmer votre présence ?",
      "La reformulation atténue la demande tout en conservant l’action attendue.",
      "Placez l’infinitif confirmer après pourriez-vous.",
    ),
  ],
  recap: [
    "Évaluez la relation et la situation.",
    "Distinguez les formes incorrectes des choix de registre.",
    "Adaptez l’atténuation sans rendre la demande vague.",
  ],
});

const emphasis = fixture({
  id: "emphasis",
  title: "C’EST… QUI / QUE : mettre une information en relief",
  english: "Focus a sentence with c’est… qui or que",
  level: "B1",
  summary: "Mettez en avant un élément en gardant sa fonction dans la phrase.",
  objective:
    "Mettre en relief un sujet avec C’EST… QUI et un complément direct avec C’EST… QUE.",
  concepts: [
    concept("sujet", "C’EST… QUI", "Met ici le sujet en relief.", "other"),
    concept(
      "objet",
      "C’EST… QUE",
      "Met ici le complément direct en relief.",
      "other",
    ),
  ],
  scene: comparison(
    "Quelle information répondez-vous ?",
    [
      {
        conceptId: "sujet",
        title: "Qui appelle ?",
        meaning: "On met Léa en avant comme sujet de appelle.",
        example: S(
          "C’est Léa qui appelle Paul.",
          "It is Léa who is calling Paul.",
          [["C’est Léa qui", "sujet"]],
        ),
      },
      {
        conceptId: "objet",
        title: "Qui Léa appelle-t-elle ?",
        meaning: "On met Paul en avant comme complément direct.",
        example: S(
          "C’est Paul que Léa appelle.",
          "It is Paul whom Léa is calling.",
          [["C’est Paul que", "objet"]],
        ),
      },
    ],
    "Le choix entre qui et que dépend de la fonction de l’élément mis en relief.",
  ),
  rule: [
    "Dans le modèle étudié, c’est… qui met le sujet en relief. C’est… que met le complément direct en relief.",
    "Retrouvez la phrase de base pour identifier la fonction. Ne décidez pas seulement selon que l’élément désigne une personne ou une chose.",
  ],
  build: [
    transformation(
      "Retrouver le sujet",
      [
        {
          instruction: "Mettre Léa en relief comme personne qui appelle.",
          before: S("Léa appelle Paul.", "Léa is calling Paul.", [
            ["Léa", "sujet"],
            ["Paul", "objet"],
          ]),
          after: S(
            "C’est Léa qui appelle Paul.",
            "It is Léa who is calling Paul.",
            [["C’est Léa qui", "sujet"]],
          ),
        },
      ],
      "meaning-change",
      "L’événement est conservé ; le sujet est mis au premier plan.",
    ),
  ],
  checks: [
    choice(
      "Pour mettre Paul en relief dans Léa appelle Paul, quelle forme convient ?",
      [
        [
          "C’est Paul que Léa appelle.",
          "Paul est le complément direct de appelle.",
        ],
        [
          "C’est Paul qui Léa appelle.",
          "Qui ferait de Paul le sujet de la relative, alors que Léa occupe déjà cette fonction.",
        ],
      ],
      0,
      "Retrouvez qui effectue l’action.",
    ),
    gap(
      "Mettez Léa en relief comme sujet.",
      "C’est Léa ___ parle.",
      "qui",
      S("C’est Léa qui parle.", "It is Léa who is speaking.", [
        ["C’est Léa qui", "sujet"],
      ]),
      "Léa est le sujet de parle : qui.",
      "Qui fait l’action ?",
    ),
    transform(
      "Mettez le livre en relief comme complément direct.",
      "Léa lit le livre.",
      "C’est le livre que Léa lit.",
      "Le livre est le complément direct ; on utilise c’est… que.",
      "Gardez Léa comme sujet de lit.",
    ),
  ],
  recap: [
    "Retrouvez la phrase de base.",
    "Identifiez la fonction de l’élément mis en relief.",
    "Sujet : qui. Complément direct dans ce modèle : que.",
  ],
});

const verbConstruction = fixture({
  id: "verb-construction",
  title: "Attendre ou répondre : construire le complément",
  english: "Verbs and their complements",
  level: "A2",
  summary: "Apprenez le verbe avec son complément avant de choisir un pronom.",
  objective:
    "Distinguer un complément direct d’un complément en À dans les constructions travaillées.",
  concepts: [
    concept(
      "direct",
      "ATTENDRE quelqu’un",
      "Le complément est direct.",
      "verb",
    ),
    concept(
      "indirect",
      "RÉPONDRE À quelqu’un",
      "Le verbe introduit le complément avec à.",
      "verb",
    ),
  ],
  scene: comparison(
    "La même personne, deux constructions",
    [
      {
        conceptId: "direct",
        title: "Un lien direct",
        meaning: "Attendre se construit sans à devant cette personne.",
        example: S("J’attends Léa.", "I am waiting for Léa.", [
          ["attends Léa", "direct"],
        ]),
      },
      {
        conceptId: "indirect",
        title: "Un lien avec À",
        meaning: "Répondre introduit la personne avec à.",
        example: S("Je réponds à Léa.", "I am replying to Léa.", [
          ["réponds à Léa", "indirect"],
        ]),
      },
    ],
    "La construction dépend du verbe, même si la personne reste la même.",
  ),
  rule: [
    "Apprenez attendre quelqu’un, sans préposition dans ce modèle. Apprenez répondre à quelqu’un, avec à.",
    "Ces constructions peuvent conduire à des pronoms différents : je l’attends ; je lui réponds. Une traduction mot à mot depuis l’anglais ne permet pas de décider la préposition française.",
  ],
  build: [
    replacement("Reprendre la personne", [
      {
        before: S("J’attends Léa.", "I am waiting for Léa.", [
          ["Léa", "direct"],
        ]),
        after: S("Je l’attends.", "I am waiting for her.", [["l’", "direct"]]),
        from: "Léa",
        to: "l’",
        conceptId: "direct",
        explanation:
          "Le complément direct féminin devient la, élidé en l’ devant attends.",
        retained: [],
      },
      {
        before: S("Je réponds à Léa.", "I am replying to Léa.", [
          ["à Léa", "indirect"],
        ]),
        after: S("Je lui réponds.", "I am replying to her.", [
          ["lui", "indirect"],
        ]),
        from: "à Léa",
        to: "lui",
        conceptId: "indirect",
        explanation:
          "Répondre à quelqu’un permet de reprendre la personne avec lui.",
        retained: [],
      },
    ]),
  ],
  checks: [
    choice(
      "Quelle construction convient avec attendre une personne ?",
      [
        [
          "J’attends Paul.",
          "Attendre prend ici directement le nom de la personne.",
        ],
        [
          "J’attends à Paul.",
          "La préposition à est inutile dans attendre quelqu’un.",
        ],
      ],
      0,
      "Rappelez-vous la construction complète du verbe.",
    ),
    gap(
      "Complétez la construction de répondre.",
      "Je réponds ___ Paul.",
      "à",
      S("Je réponds à Paul.", "I am replying to Paul.", [
        ["à Paul", "indirect"],
      ]),
      "Répondre à quelqu’un demande à dans cette phrase.",
      "L’accent de la préposition compte.",
    ),
    {
      kind: "matching",
      prompt: "Associez chaque construction à sa reprise pronominale.",
      pairs: [
        {
          left: "J’attends Léa.",
          right: "Je l’attends.",
          feedback: "Léa est un complément direct.",
        },
        {
          left: "Je réponds à Léa.",
          right: "Je lui réponds.",
          feedback: "À Léa est le complément de répondre à.",
        },
      ],
      explanation:
        "L’attendre reprend un complément direct ; lui répondre reprend répondre à une personne.",
      hint: "Identifiez le lien entre le verbe et la personne.",
    },
  ],
  recap: [
    "Apprenez le verbe avec sa construction.",
    "Ne transportez pas automatiquement une préposition depuis l’anglais.",
    "Choisissez le pronom d’après cette construction.",
  ],
});

export const LAB_DEMOS = [
  past,
  yen,
  dont,
  adjective,
  participle,
  subjunctive,
  articles,
  prepositions,
  imperative,
  negation,
  questions,
  present,
  future,
  connectors,
  conditions,
  comparatives,
  passive,
  reported,
  nonfinite,
  ne,
  register,
  emphasis,
  verbConstruction,
];
export function demoLesson(id: string) {
  return LAB_DEMOS.find((d) => d.id === id);
}
export type LabDemo = { id: string; lesson: GrammarLabLesson };
