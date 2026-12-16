// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Fixed sample content for /design/dock. No job runs, no sound plays and no AI is called. */
export type JobStatus = "running" | "queued" | "failed" | "done";
export type Step = { label: string; state: "done" | "running" | "failed" | "todo" };
export type Job = {
  id: string;
  title: string;
  kind: string;
  status: JobStatus;
  steps: Step[];
  elapsed?: string;
  reason?: string;
  ended?: string;
};

const steps = (reached: number, failed = false): Step[] =>
  ["Plan", "Rédaction", "Vérification", "Audio"].map((label, index) => ({
    label,
    state:
      index < reached ? "done" : index === reached ? (failed ? "failed" : "running") : "todo",
  }));

export const running: Job = {
  id: "ecoute",
  title: "Le télétravail en France",
  kind: "Activité d’écoute",
  status: "running",
  steps: steps(1),
  elapsed: "1 min 12 s",
};
export const queuedLesson: Job = {
  id: "lecon",
  title: "Le subjonctif présent",
  kind: "Leçon",
  status: "queued",
  steps: [],
};
export const queuedWord: Job = {
  id: "mot",
  title: "bouleverser",
  kind: "Mot",
  status: "queued",
  steps: [],
};
export const failed: Job = {
  id: "analyse",
  title: "L’éditorial de lundi",
  kind: "Analyse de texte",
  status: "failed",
  steps: steps(2, true),
  elapsed: "2 min 40 s",
  reason:
    "La connexion à l’IA s’est coupée pendant la vérification. Les deux premières étapes sont gardées : Réessayer reprend ici, sans les refaire.",
};
export const justDone: Job = {
  id: "fini",
  title: "Le subjonctif présent",
  kind: "Leçon",
  status: "done",
  steps: steps(4),
  elapsed: "3 min 05 s",
};

export const recent: Job[] = [
  { id: "h1", title: "Vie de bureau", kind: "Série", status: "done", steps: [], ended: "il y a 4 min" },
  { id: "h2", title: "s’engager à", kind: "Mot", status: "done", steps: [], ended: "il y a 18 min" },
  { id: "h3", title: "Les pronoms relatifs", kind: "Leçon", status: "done", steps: [], ended: "il y a 1 h" },
  { id: "h4", title: "La réforme des retraites", kind: "Activité de lecture", status: "failed", steps: [], ended: "il y a 2 h" },
  { id: "h5", title: "Décrire un graphique", kind: "Expression écrite", status: "done", steps: [], ended: "hier" },
];

export const sound = {
  title: "Le télétravail en France",
  kind: "Activité d’écoute",
  sentence:
    "Bien que le télétravail séduise de nombreux salariés, certains regrettent le contact avec leurs collègues.",
  duration: 204,
  position: 72,
};

export const lesson = {
  skill: "Écoute · Niveau B2",
  title: "Le télétravail en France",
  paragraphs: [
    "Depuis quelques années, le télétravail s’est installé dans de nombreuses entreprises françaises. Ce qui passait autrefois pour un avantage réservé à quelques cadres concerne désormais des salariés de tous les secteurs.",
    "Bien que le télétravail séduise de nombreux salariés, certains regrettent le contact avec leurs collègues. Les syndicats rappellent qu’il faut encadrer cette pratique pour éviter que la frontière entre vie professionnelle et vie privée ne disparaisse.",
    "Les employeurs, eux, y voient une occasion de réduire leurs dépenses de bureaux, à condition que les équipes continuent de se réunir régulièrement. Plusieurs études montrent que deux ou trois jours par semaine à la maison constituent un bon équilibre.",
    "Dans les petites villes, cette évolution redonne vie aux commerces de proximité. Certaines communes ouvrent même des espaces partagés pour accueillir ceux qui ne peuvent pas travailler chez eux.",
    "Reste une question : tout le monde peut-il en profiter ? Les métiers du soin, du commerce et de l’industrie restent largement exclus de ce mouvement, ce qui nourrit un sentiment d’inégalité chez de nombreux travailleurs.",
  ],
};

export const directions = [
  { id: "island", label: "A · L’îlot" },
  { id: "rail", label: "B · Le rail" },
  { id: "shelf", label: "C · L’étagère" },
] as const;
export type Direction = (typeof directions)[number]["id"];

export const scenes = [
  { id: "idle", label: "Au repos" },
  { id: "one", label: "Un travail" },
  { id: "notice", label: "Travail prêt" },
  { id: "several", label: "Plusieurs, un échec" },
  { id: "details", label: "Détails" },
  { id: "history", label: "Historique" },
  { id: "settings", label: "Réglages" },
  { id: "audio", label: "Lecture" },
  { id: "popup", label: "Fenêtre ouverte" },
  { id: "mini", label: "Tuteur ouvert" },
  { id: "hidden", label: "Menu masqué" },
  { id: "moments", label: "Mouvements" },
] as const;
export type Scene = (typeof scenes)[number]["id"];

/** What each scene starts with. Everything can then be clicked and changed. */
export function sceneState(scene: Scene) {
  const several = [running, queuedLesson, queuedWord, failed];
  return {
    jobs:
      scene === "idle" || scene === "moments"
        ? []
        : scene === "one"
          ? [running]
          : scene === "notice"
            ? [justDone]
            : several,
    audio: ["audio", "popup", "mini", "hidden"].includes(scene),
    panel: (["several", "details", "history", "settings"].includes(scene)
      ? "jobs"
      : scene === "audio"
        ? "sound"
        : null) as "jobs" | "sound" | null,
    tab: (scene === "history" ? "history" : scene === "settings" ? "settings" : "now") as Tab,
    openRows: scene === "details" ? [running.id, failed.id] : [],
    // Only after the page has loaded, as a modal can't be drawn on the server.
    popup: false,
    popupOnLoad: scene === "popup",
    mini: scene === "mini",
    notice: scene === "notice",
  };
}
export type Tab = "now" | "history" | "settings";
