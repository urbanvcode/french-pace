// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { SkillId } from "@/lib/skill-appearance";

/** Sample content for the landing. A real screen reads the learner's data. */
export type LandingSkill = SkillId;

export const landingContent: Record<
  LandingSkill,
  {
    begin: string;
    today: { title: string; excerpt: string; meta: string[] };
    stories: { kicker: string; title: string; time: string }[];
  }
> = {
  reading: {
    begin: "Lire maintenant",
    today: {
      title: "La bibliothèque sans horaires",
      excerpt:
        "Depuis septembre, les habitants y entrent avec leur carte, empruntent seuls et laissent un mot s’ils ne trouvent pas un livre.",
      meta: ["9 min", "Niveau B2", "12 questions"],
    },
    stories: [
      { kicker: "Texte court", title: "Règlement de la résidence", time: "10 min" },
      {
        kicker: "Article",
        title: "Le télétravail à la campagne",
        time: "20 min",
      },
      {
        kicker: "Épreuve type",
        title: "Quatre textes, comme au TCF",
        time: "60 min",
      },
    ],
  },
  speaking: {
    begin: "Parler maintenant",
    today: {
      title: "Un café avec la voisine",
      excerpt:
        "Elle vient d’emménager et vous pose quelques questions. Répondez à voix haute, puis comparez avec d’autres façons de le dire.",
      meta: ["6 min", "Niveau B2", "5 répliques"],
    },
    stories: [
      { kicker: "Tâche 1", title: "Se présenter en deux minutes", time: "5 min" },
      { kicker: "Jeu de rôle", title: "Réserver une table par téléphone", time: "8 min" },
      {
        kicker: "Épreuve type",
        title: "Trois tâches, comme au TCF",
        time: "12 min",
      },
    ],
  },
  writing: {
    begin: "Écrire maintenant",
    today: {
      title: "Une lettre à la mairie",
      excerpt:
        "Votre rue est en travaux depuis des mois. Écrivez au maire pour décrire le problème et proposer une solution.",
      meta: ["25 min", "Niveau B2", "180 mots"],
    },
    stories: [
      { kicker: "Message court", title: "Répondre à une invitation", time: "10 min" },
      { kicker: "Article", title: "Pour ou contre les écrans à l’école", time: "30 min" },
      { kicker: "Épreuve type", title: "Trois tâches, comme au TCF", time: "60 min" },
    ],
  },
  grammar: {
    begin: "Réviser maintenant",
    today: {
      title: "L’accord du participe passé",
      excerpt:
        "Avec être, avec avoir, et quand le complément arrive avant : la règle en trois exemples, puis à vous de jouer.",
      meta: ["12 min", "Niveau B2", "10 questions"],
    },
    stories: [
      { kicker: "Révision", title: "Le subjonctif après les conjonctions", time: "10 min" },
      { kicker: "Leçon", title: "Les pronoms relatifs composés", time: "15 min" },
      { kicker: "Quiz", title: "Vingt phrases à corriger", time: "20 min" },
    ],
  },
  vocabulary: {
    begin: "Apprendre maintenant",
    today: {
      title: "Au marché du samedi",
      excerpt:
        "Douze mots pour acheter, comparer et demander conseil, chacun dans une phrase qu’on entend vraiment.",
      meta: ["8 min", "Niveau B2", "12 mots"],
    },
    stories: [
      { kicker: "Série", title: "Les mots du logement", time: "10 min" },
      { kicker: "Révision", title: "Les mots qui reviennent aujourd’hui", time: "5 min" },
      { kicker: "Expressions", title: "Parler de son travail", time: "12 min" },
    ],
  },
  listening: {
    begin: "Écouter maintenant",
    today: {
      title: "Le journal de 8 heures",
      excerpt:
        "Trois nouvelles en français courant, à la vitesse de la radio, puis des questions sur ce que vous avez entendu.",
      meta: ["12 min", "Niveau B2", "10 questions"],
    },
    stories: [
      {
        kicker: "Message court",
        title: "Un répondeur de cabinet médical",
        time: "8 min",
      },
      { kicker: "Reportage", title: "Les marchés du dimanche", time: "15 min" },
      {
        kicker: "Épreuve type",
        title: "Vingt extraits, comme au TCF",
        time: "35 min",
      },
    ],
  },
};
