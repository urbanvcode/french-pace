/** Sample content for the landing. A real screen reads the learner's data. */
export type LandingSkill = "reading" | "listening";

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
