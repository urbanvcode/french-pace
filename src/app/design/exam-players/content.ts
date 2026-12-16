// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Sample content only, for /design/exam-players. Written for the sample, not taken from a learner. */

export type SampleDoc = { id: string; label: string; title: string; heading?: string; body: string };
export type SampleQuestion = {
  id: string;
  unit: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  why: string;
  evidence: string;
};
export type SampleUnit = { id: string; task: string; docs: SampleDoc[] };

export const readingUnits: SampleUnit[] = [
  {
    id: "u1",
    task: "Documents de la vie quotidienne",
    docs: [
      {
        id: "d1",
        label: "Affiche",
        title: "Bibliothèque du quartier Saint-Roch",
        heading: "Nouveaux horaires à partir du 3 mars",
        body: "La bibliothèque ouvre désormais le mardi et le jeudi jusqu’à 21 heures.\n\nLe samedi, l’accueil se fait de 10 heures à 17 heures sans interruption. Les livres empruntés peuvent être rendus à toute heure dans la boîte située à droite de l’entrée.",
      },
    ],
  },
  {
    id: "u2",
    task: "Documents administratifs et professionnels",
    docs: [
      {
        id: "d2",
        label: "Courriel",
        title: "Gestion des archives numériques",
        heading: "Service informatique · procédure de tri",
        body: "Pour libérer de l’espace sur nos serveurs, chaque employé est prié de trier ses dossiers partagés avant le 30 novembre.\n\nLes fichiers de plus de deux ans qui n’ont plus d’utilité doivent être supprimés. Ceux qui doivent être gardés pour des raisons légales seront déplacés vers le serveur d’archives. Passé cette date, les fichiers anciens seront supprimés automatiquement.",
      },
    ],
  },
];

export const readingQuestions: SampleQuestion[] = [
  {
    id: "r1",
    unit: "u1",
    prompt: "Quand peut-on rendre un livre ?",
    options: ["Seulement le samedi.", "À n’importe quelle heure.", "Le mardi avant 21 heures.", "Uniquement à l’accueil."],
    correctIndex: 1,
    why: "L’affiche précise que la boîte à droite de l’entrée reçoit les livres à toute heure.",
    evidence: "à toute heure",
  },
  {
    id: "r2",
    unit: "u1",
    prompt: "Qu’est-ce qui change le mardi et le jeudi ?",
    options: ["La bibliothèque ferme plus tôt.", "L’accueil est fermé.", "La bibliothèque ferme plus tard.", "Les prêts sont limités."],
    correctIndex: 2,
    why: "Ces deux jours, elle ouvre désormais jusqu’à 21 heures.",
    evidence: "jusqu’à 21 heures",
  },
  {
    id: "r3",
    unit: "u2",
    prompt: "Que risque un employé qui ne trie pas ses dossiers à temps ?",
    options: [
      "Une sanction de son supérieur.",
      "Le blocage de son accès au serveur.",
      "La suppression automatique de ses fichiers anciens.",
      "Une formation obligatoire.",
    ],
    correctIndex: 2,
    why: "Le courriel dit qu’après le 30 novembre, les fichiers anciens seront supprimés automatiquement.",
    evidence: "supprimés automatiquement",
  },
  {
    id: "r4",
    unit: "u2",
    prompt: "Où vont les fichiers à garder pour des raisons légales ?",
    options: ["Dans la corbeille.", "Sur le serveur d’archives.", "Sur l’ordinateur de l’employé.", "Chez le service juridique."],
    correctIndex: 1,
    why: "Ils seront déplacés vers le serveur d’archives.",
    evidence: "serveur d’archives",
  },
];

export const listeningQuestion = {
  id: "l1",
  prompt: "Pourquoi la femme appelle-t-elle le cabinet ?",
  options: ["Pour annuler un rendez-vous.", "Pour déplacer un rendez-vous.", "Pour demander une ordonnance.", "Pour connaître les horaires."],
  correctIndex: 1,
  why: "Elle demande s’il est possible de venir jeudi plutôt que mardi.",
  evidence: "est-ce que je pourrais venir jeudi plutôt que mardi ?",
  transcript: [
    { start: 0, text: "Cabinet du docteur Martin, bonjour." },
    { start: 3, text: "Bonjour, j’ai un rendez-vous mardi à dix heures, mais est-ce que je pourrais venir jeudi plutôt que mardi ?" },
    { start: 10, text: "Je regarde… Jeudi à onze heures, ça vous irait ?" },
  ],
};

export const writingTasks = [
  {
    id: "w1",
    title: "Tâche 1 · Message à un ami",
    instructions:
      "Vous venez de participer à un atelier de cuisine dans votre quartier. Écrivez un message à votre ami Thomas pour lui raconter cette expérience et l’inviter au prochain atelier.",
    min: 60,
    max: 120,
  },
  {
    id: "w2",
    title: "Tâche 2 · Article de blog",
    instructions: "Racontez sur votre blog un changement récent dans votre ville et ce que vous en pensez.",
    min: 120,
    max: 150,
  },
  {
    id: "w3",
    title: "Tâche 3 · Deux opinions",
    instructions: "Lisez les deux documents, résumez leurs points de vue, puis donnez votre avis sur le télétravail.",
    min: 120,
    max: 180,
  },
];

export const writingDraft =
  "Salut Thomas,\n\nSamedi, j’ai participé à un atelier de cuisine au centre du quartier. Nous avons préparé une soupe de saison et un gâteau aux pommes. L’ambiance était très sympathique et j’ai rencontré des voisins.\n\nLe prochain atelier a lieu le 14 décembre. Tu veux venir avec moi ?";

export const speakingTask = {
  title: "Tâche 2 · Obtenir des informations",
  instructions:
    "Vous voulez vous inscrire à un club de randonnée. Vous posez des questions au responsable pour connaître les sorties, les prix et le matériel nécessaire.",
  prepSeconds: 120,
  talkSeconds: 330,
  turns: [
    { role: "examiner" as const, text: "Bonjour ! Vous vous intéressez à notre club de randonnée ?" },
    { role: "candidate" as const, text: "Oui, bonjour. Je voudrais savoir combien de sorties vous organisez par mois." },
    { role: "examiner" as const, text: "Nous partons deux samedis par mois, en général dans les Laurentides." },
  ],
};

export const markedTasks = [
  {
    id: "w1",
    title: "Tâche 1 · Message à un ami",
    level: "B1",
    criteria: [
      { label: "Réalisation de la tâche", band: "Satisfaisant", feedback: "Le récit et l’invitation sont présents ; la date est claire." },
      { label: "Cohérence", band: "Satisfaisant", feedback: "Les paragraphes suivent l’ordre du récit." },
    ],
  },
];
