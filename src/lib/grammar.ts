// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { InteractiveQuestion } from "./interactive-practice";
export type PracticeQuestion = InteractiveQuestion & {
  id: string;
  questionType?: string;
  question: string;
  questionEnglish?: string;
  correctedSentence?: string;
  errorSpan?: string;
  feedbackRules?: {
    answer: string;
    explanation: string;
    explanationEnglish: string;
  }[];
  options: string[];
  optionsEnglish?: string[];
  correctIndex: number;
  explanation: string;
  explanationEnglish?: string;
  wordId?: string;
};
export type GrammarUnit = {
  id: string;
  title: string;
  level: string;
  summary: string;
  rule: string;
  examples: { french: string; english: string }[];
  pitfall: string;
  questions: PracticeQuestion[];
};
const q = (
  id: string,
  question: string,
  options: string[],
  correctIndex: number,
  explanation: string,
): PracticeQuestion => ({ id, question, options, correctIndex, explanation });
export const grammarUnits: GrammarUnit[] = [
  {
    id: "articles",
    title: "Articles & gender",
    level: "A1",
    summary: "Un café, une idée, des projets. Give every noun its partner.",
    rule: "Use un/une/des to introduce an unspecified noun; le/la/les for something identified or general. Le and la become l’ before a vowel sound or silent h. Learn a noun with its article: endings can help but do not always predict gender. After a simple negative with avoir, un/une/des usually become de/d’.",
    examples: [
      {
        french: "J’ai une voiture. La voiture est bleue.",
        english: "I have a car. The car is blue.",
      },
      { french: "Je n’ai pas de voiture.", english: "I do not have a car." },
    ],
    pitfall:
      "L’ does not tell you the gender: l’homme is masculine; l’idée is feminine. After être, the indefinite article stays: ce n’est pas une erreur.",
    questions: [
      q(
        "a1-1",
        "J’ai ___ idée pour notre projet.",
        ["un", "une", "de", "des"],
        1,
        "Idée is feminine singular: une idée.",
      ),
      q(
        "a1-2",
        "Je n’ai pas ___ vélo.",
        ["un", "le", "de", "des"],
        2,
        "The unspecified object of avoir becomes de after ne…pas.",
      ),
      q(
        "a1-3",
        "C’est ___ ami de Paul.",
        ["un", "une", "des", "de"],
        0,
        "Ami is a masculine singular noun.",
      ),
      q(
        "a1-4",
        "Choisissez la phrase correcte.",
        [
          "Ce n’est pas de erreur.",
          "Ce n’est pas un erreur.",
          "Ce n’est pas une erreur.",
          "Ce n’est pas des erreur.",
        ],
        2,
        "Erreur is feminine. With être, une remains after negation.",
      ),
    ],
  },
  {
    id: "present",
    title: "Present tense & agreement",
    level: "A1",
    summary: "Build reliable sentences with the right verb ending.",
    rule: "For regular -er verbs, remove -er and add -e, -es, -e, -ons, -ez, -ent. The subject controls the ending. Être, avoir and aller are irregular and must be learned separately. On takes the same verb form as il/elle, even when it means “we”.",
    examples: [
      {
        french: "Nous parlons français ; ils parlent anglais.",
        english: "We speak French; they speak English.",
      },
      { french: "On va au marché.", english: "We are going to the market." },
    ],
    pitfall:
      "The -ent ending of ils parlent is silent. Do not confuse a written ending with a pronounced syllable.",
    questions: [
      q(
        "p1",
        "Nous ___ à Montréal.",
        ["habite", "habitez", "habitent", "habitons"],
        3,
        "Nous takes -ons: nous habitons.",
      ),
      q(
        "p2",
        "On ___ au cinéma ce soir.",
        ["allons", "va", "vont", "allez"],
        1,
        "On takes third-person singular: va.",
      ),
      q(
        "p3",
        "Vous ___ une question ?",
        ["avez", "avons", "ont", "as"],
        0,
        "Avoir: vous avez.",
      ),
      q(
        "p4",
        "Elles ___ contentes.",
        ["est", "êtes", "sommes", "sont"],
        3,
        "Être: elles sont. The adjective also agrees in the feminine plural.",
      ),
    ],
  },
  {
    id: "past-tenses",
    title: "Passé composé or imparfait?",
    level: "A2",
    summary: "Separate background from the event that moves the story.",
    rule: "Use imparfait to describe a past situation, habit or ongoing background. Use passé composé for a bounded event viewed as complete. These are choices of perspective, not simply “long” versus “short” actions. Both commonly appear in the same story.",
    examples: [
      {
        french: "Il pleuvait quand le bus est arrivé.",
        english: "It was raining when the bus arrived.",
      },
      {
        french: "Chaque été, nous allions chez ma tante.",
        english: "Every summer, we used to go to my aunt’s.",
      },
    ],
    pitfall:
      "A long action can use passé composé if presented as a completed whole: j’ai travaillé pendant dix ans dans cette entreprise.",
    questions: [
      q(
        "past1",
        "Hier, je lisais quand le téléphone ___.",
        ["sonnait chaque jour", "a sonné", "sonnera", "sonne demain"],
        1,
        "A sonné presents the interruption as a completed event against the background je lisais.",
      ),
      q(
        "past2",
        "Quand elle était petite, elle ___ souvent chez sa grand-mère.",
        ["ira", "va", "allait", "irait demain"],
        2,
        "Souvent and the childhood frame describe a repeated past habit.",
      ),
      q(
        "past3",
        "De 2010 à 2020, il ___ dans cette entreprise, puis il a changé de métier.",
        ["a travaillé", "travaillera", "travaille", "travaillerait demain"],
        0,
        "The ten-year period is bounded and viewed as complete. Duration alone does not require imparfait.",
      ),
      q(
        "past4",
        "Choisissez le récit qui oppose un décor et un événement.",
        [
          "Il fera beau et nous sortirons.",
          "Il fait beau et nous sortons.",
          "Il ferait beau si nous sortions.",
          "Il faisait beau quand nous sommes sortis.",
        ],
        3,
        "Faisait supplies background; sommes sortis narrates the event.",
      ),
    ],
  },
  {
    id: "depuis",
    title: "Depuis, pendant & il y a",
    level: "A2",
    summary:
      "Say when something started, how long it lasted, and whether it continues.",
    rule: "Depuis marks the starting point or elapsed duration of a situation still true at a reference time. Use the present for a situation continuing now. Pendant gives the duration of a bounded period. Il y a locates a past event relative to now.",
    examples: [
      {
        french: "J’habite ici depuis deux ans.",
        english: "I have lived here for two years and still do.",
      },
      {
        french: "J’ai habité ici pendant deux ans, puis j’ai déménagé.",
        english: "I lived here for two years, then moved away.",
      },
    ],
    pitfall:
      "English “have lived for” often corresponds to French present + depuis, not passé composé, when the situation continues.",
    questions: [
      q(
        "d1",
        "J’habite à Québec ___ 2024 et j’y habite toujours.",
        ["pendant", "il y a", "depuis", "en deux"],
        2,
        "Depuis introduces the start of a situation that continues.",
      ),
      q(
        "d2",
        "Elle est partie ___ trois jours.",
        ["depuis que", "il y a", "pendant que", "pour que"],
        1,
        "Il y a places the departure three days ago.",
      ),
      q(
        "d3",
        "J’ai travaillé là ___ six mois, puis j’ai démissionné.",
        ["pendant", "depuis que", "il y a que", "dès que"],
        0,
        "Pendant gives the duration of a completed period.",
      ),
      q(
        "d4",
        "Quelle phrase exprime une situation qui continue maintenant ?",
        [
          "J’y ai vécu pendant un an.",
          "J’y vivrai dans un an.",
          "J’y suis arrivé il y a un an.",
          "J’y vis depuis un an.",
        ],
        3,
        "Present + depuis explicitly presents an ongoing situation. Arrival alone does not prove continued residence.",
      ),
    ],
  },
  {
    id: "relative",
    title: "Qui, que, où & dont",
    level: "B1",
    summary: "Join ideas without repeating the same noun.",
    rule: "Qui is the subject of the relative clause; que is its direct object. Où refers to a place or time. Dont replaces a complement introduced by de: parler de, avoir besoin de, être fier de. Choose from the grammar of the following clause, not whether the antecedent is a person.",
    examples: [
      {
        french: "Voici le livre dont je t’ai parlé.",
        english: "Here is the book I told you about.",
      },
      {
        french: "La personne que tu vois est celle qui dirige le projet.",
        english: "The person you see is the one who leads the project.",
      },
    ],
    pitfall:
      "Do not double de after dont: le livre dont je parle, not “dont je parle de”. Que can refer to a person.",
    questions: [
      q(
        "r1",
        "C’est une collègue ___ connaît bien le dossier.",
        ["que", "dont", "qui", "où"],
        2,
        "The relative pronoun is the subject of connaît: qui.",
      ),
      q(
        "r2",
        "Le film ___ nous avons vu était passionnant.",
        ["qui", "que", "dont", "où"],
        1,
        "Nous is the subject. Le film is the direct object of avons vu, so que.",
      ),
      q(
        "r3",
        "Voilà le document ___ j’ai besoin.",
        ["dont", "que", "qui", "où"],
        0,
        "Avoir besoin de requires dont.",
      ),
      q(
        "r4",
        "C’est la ville ___ je suis né.",
        ["dont", "que", "qui", "où"],
        3,
        "The missing complement indicates location: où.",
      ),
    ],
  },
  {
    id: "y-en",
    title: "The pronouns y & en",
    level: "B1",
    summary: "Replace places and quantities without losing the meaning.",
    rule: "Y often replaces a location or à + a thing/idea. En replaces de + a thing/idea and quantities; retain the number if one is specified. Most object pronouns come before the conjugated verb, or before the infinitive that governs them. For people, stressed pronouns may be needed depending on the verb.",
    examples: [
      {
        french: "Tu vas à la bibliothèque ? Oui, j’y vais.",
        english: "Are you going to the library? Yes, I am.",
      },
      {
        french: "Tu as trois billets ? Oui, j’en ai trois.",
        english: "Do you have three tickets? Yes, I have three.",
      },
    ],
    pitfall:
      "Keep the quantity: j’en ai trois, not merely j’en ai when you want to say how many.",
    questions: [
      q(
        "y1",
        "Tu penses à ce problème ? Oui, ___.",
        ["j’en pense", "j’y pense", "je le pense à", "j’y en pense"],
        1,
        "Penser à an idea uses y.",
      ),
      q(
        "y2",
        "Vous voulez deux cafés ? Oui, ___.",
        [
          "nous y voulons deux",
          "nous en voulons deux",
          "nous les voulons de",
          "nous voulons en deux",
        ],
        1,
        "En replaces cafés while deux states the quantity.",
      ),
      q(
        "y3",
        "Elle revient de Paris. Elle ___.",
        ["y revient de", "la revient", "en revient", "revient le"],
        2,
        "En replaces de Paris, a place of origin.",
      ),
      q(
        "y4",
        "Je vais aller au marché. Je ___.",
        ["vais y aller", "y vais aller au", "vais en aller au", "vais aller y"],
        0,
        "Y comes before the infinitive aller that governs the location.",
      ),
    ],
  },
  {
    id: "subjunctive",
    title: "When the subjunctive matters",
    level: "B2",
    summary: "Express necessity, wishes and concession with precision.",
    rule: "Expressions such as il faut que, vouloir que and bien que introduce the subjunctive. Use the indicative for a straightforward assertion of fact, for example je sais que. When the subject is the same, an infinitive is often simpler: je veux partir. The subjunctive is not a blanket marker of uncertainty; the construction matters.",
    examples: [
      {
        french: "Il faut que nous soyons prêts.",
        english: "We need to be ready.",
      },
      {
        french: "Bien qu’il soit fatigué, il continue.",
        english: "Although he is tired, he continues.",
      },
    ],
    pitfall:
      "Après que takes the indicative in standard usage. Avoid copying the subjunctive pattern of avant que.",
    questions: [
      q(
        "s1",
        "Il faut que tu ___ à l’heure.",
        ["es", "seras", "sois", "étais"],
        2,
        "Il faut que triggers the subjunctive: que tu sois.",
      ),
      q(
        "s2",
        "Bien qu’elle ___ raison, elle reste calme.",
        ["a", "ait", "aura", "avait eu demain"],
        1,
        "Bien que introduces a concession with the subjunctive.",
      ),
      q(
        "s3",
        "Je sais qu’il ___ disponible maintenant.",
        ["soit", "être", "sera hier", "est"],
        3,
        "Je sais que asserts a fact; use indicative est.",
      ),
      q(
        "s4",
        "Choisissez la formulation la plus simple pour un seul sujet.",
        [
          "Je veux que je parte.",
          "Je veux partir.",
          "Je veux que je partir.",
          "Je veux que partir.",
        ],
        1,
        "With the same subject, vouloir + infinitive is the natural construction.",
      ),
    ],
  },
  {
    id: "condition",
    title: "Si clauses & hypothetical situations",
    level: "B2",
    summary: "Make your conditions and consequences agree.",
    rule: "Common patterns are si + present → present/future/imperative; si + imparfait → conditional present; si + plus-que-parfait → conditional past. In these conditional clauses, do not put conditional directly after si. Other uses of si, such as an indirect question, follow different rules.",
    examples: [
      {
        french: "Si j’avais plus de temps, je voyagerais.",
        english: "If I had more time, I would travel.",
      },
      {
        french: "Si j’avais su, je serais venu.",
        english: "If I had known, I would have come.",
      },
    ],
    pitfall:
      "“Si j’aurais” is not standard for a hypothetical condition. Say si j’avais.",
    questions: [
      q(
        "c1",
        "Si j’avais les moyens, je ___ ce projet.",
        ["finançais", "financerai", "financerais", "finance demain"],
        2,
        "Si + imparfait pairs with the conditional: financerais.",
      ),
      q(
        "c2",
        "Si tu viens demain, nous ___ ensemble.",
        ["mangerons", "mangerions hier", "aurions mangé", "avions mangé"],
        0,
        "An open future condition uses si + present, then future.",
      ),
      q(
        "c3",
        "Si elle avait révisé, elle ___ l’examen.",
        ["réussira", "a réussi demain", "réussissait demain", "aurait réussi"],
        3,
        "An unreal past condition pairs plus-que-parfait with conditionnel passé.",
      ),
      q(
        "c4",
        "Quelle proposition conditionnelle est correcte ?",
        [
          "Si j’aurais su",
          "Si je saurais",
          "Si j’avais su",
          "Si j’aurai su hier",
        ],
        2,
        "Use plus-que-parfait after si for the unreal past condition.",
      ),
    ],
  },
  {
    id: "concession",
    title: "Concession without contradiction",
    level: "C1",
    summary: "Recognize a point while defending a more nuanced position.",
    rule: "Bien que + subjunctive and malgré + noun phrase introduce concessions. Certes… mais… acknowledges an argument and then limits its significance. En revanche usually contrasts two aspects; it does not automatically mean that the second follows unexpectedly from the first.",
    examples: [
      {
        french:
          "Certes, la mesure est coûteuse, mais ses bénéfices sont durables.",
        english: "Admittedly, the measure is expensive, but its benefits last.",
      },
      {
        french: "Malgré les difficultés, le projet avance.",
        english: "Despite the difficulties, the project is progressing.",
      },
    ],
    pitfall:
      "Avoid “malgré que” in formal exam writing; use malgré + noun or bien que + subjunctive.",
    questions: [
      q(
        "co1",
        "___ les critiques, la réforme a été adoptée.",
        ["Bien que", "Malgré", "Puisque", "Quoique"],
        1,
        "Malgré takes the noun phrase les critiques.",
      ),
      q(
        "co2",
        "Bien que ce choix ___ risqué, il reste défendable.",
        ["est", "sera", "soit", "était donc"],
        2,
        "Bien que requires the subjunctive: soit.",
      ),
      q(
        "co3",
        "Quel connecteur reconnaît explicitement un argument avant de le nuancer ?",
        ["Donc", "Car", "Par conséquent", "Certes"],
        3,
        "Certes acknowledges the point; a following mais can qualify it.",
      ),
      q(
        "co4",
        "Quel enchaînement exprime une conséquence, plutôt qu’une concession ?",
        [
          "Il pleut ; pourtant, nous sortons.",
          "Il pleut ; nous restons donc à l’intérieur.",
          "Malgré la pluie, nous sortons.",
          "Bien qu’il pleuve, nous sortons.",
        ],
        1,
        "Donc makes staying inside the consequence of the rain.",
      ),
    ],
  },
  {
    id: "reported-condition",
    title: "Reported claims & past counterfactuals",
    level: "C2",
    summary: "Distinguish a reported claim from an unreal consequence.",
    rule: "The conditional can present information as unconfirmed, particularly in journalism: le ministre aurait démissionné. The same form can express an unreal past consequence when a condition is supplied. Context distinguishes evidential distance from counterfactual meaning. Do not interpret every conditional as doubt about a future event.",
    examples: [
      {
        french: "Selon plusieurs sources, le ministre aurait démissionné.",
        english:
          "According to several sources, the minister has reportedly resigned.",
      },
      {
        french: "Sans votre aide, nous aurions échoué.",
        english: "Without your help, we would have failed.",
      },
    ],
    pitfall:
      "Do not turn a reported claim into an established fact when summarizing it. Preserve attribution and the degree of certainty.",
    questions: [
      q(
        "rc1",
        "« Selon la presse, un accord aurait été signé. » Quel sens domine ?",
        [
          "Une certitude assumée par le journaliste.",
          "Une interdiction de signer.",
          "Une information rapportée sans confirmation pleine.",
          "Un ordre adressé aux négociateurs.",
        ],
        2,
        "Attribution and the conditional mark reported, not fully endorsed, information.",
      ),
      q(
        "rc2",
        "« Sans cette aide, ils auraient échoué. » Le conditionnel exprime…",
        [
          "une conséquence irréelle dans le passé",
          "une consigne présente",
          "un futur certain",
          "une habitude passée",
        ],
        0,
        "The implicit condition is if they had not received that help.",
      ),
      q(
        "rc3",
        "Quelle reformulation préserve la prudence de « La société aurait perdu un contrat » ?",
        [
          "La perte est certaine.",
          "La société n’a perdu aucun contrat.",
          "La société perdra forcément un contrat.",
          "D’après des informations non confirmées, la société a perdu un contrat.",
        ],
        3,
        "The attribution retains the original epistemic reservation.",
      ),
      q(
        "rc4",
        "« Si la demande avait été déposée à temps, elle aurait été examinée. » Que peut-on conclure du seul énoncé ?",
        [
          "La demande a été acceptée.",
          "L’examen est présenté comme la conséquence d’une condition passée non réalisée.",
          "La demande sera examinée demain.",
          "L’examen a nécessairement déjà eu lieu.",
        ],
        1,
        "The counterfactual concerns examination, not acceptance; do not invent an outcome.",
      ),
    ],
  },
];
