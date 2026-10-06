export type LearningResource = {
  title: string;
  source: string;
  url: string;
  levels: string;
  format: string;
  description: string;
  routine: string;
};
// Publisher pages, checked September 2026. Level ranges are our study recommendations.
export const listeningResources: LearningResource[] = [
  {
    title: "Real-world videos, at your level",
    source: "TV5MONDE · Apprendre",
    url: "https://apprendre.tv5monde.com/",
    levels: "A1–B2",
    format: "Videos + exercises",
    description:
      "Short reports and everyday situations with exercises organized by level.",
    routine:
      "Watch once for the main idea. Watch again for three details. Compare with the exercise feedback.",
  },
  {
    title: "Le journal en français facile",
    source: "RFI",
    url: "https://francaisfacile.rfi.fr/fr/podcasts/journal-en-fran%C3%A7ais-facile/",
    levels: "B1–B2",
    format: "News audio + transcript",
    description:
      "A news bulletin with a published transcript. Import an episode link for your own lesson and quiz.",
    routine:
      "Listen to one story before opening the transcript. Identify who, what, where, and the speaker’s source.",
  },
  {
    title: "A little longer, a little deeper",
    source: "innerFrench",
    url: "https://innerfrench.com/podcast/",
    levels: "B1–B2",
    format: "Podcasts",
    description:
      "Intermediate French conversations and stories on culture, society, and everyday life.",
    routine:
      "Choose a five-minute excerpt. Take notes in French, then summarize the argument in three sentences.",
  },
  {
    title: "7 jours sur la planète",
    source: "TV5MONDE",
    url: "https://apprendre.tv5monde.com/fr/exercices/7-jours",
    levels: "B1–B2 · C1 stretch",
    format: "News videos",
    description:
      "News reports with learning activities for understanding contemporary topics.",
    routine:
      "Spot one fact, one opinion, and one implied consequence. Explain which words helped you distinguish them.",
  },
];
export const speakingResources: LearningResource[] = [
  {
    title: "Pronunciation in small steps",
    source: "TV5MONDE · pronunciation videos",
    url: "https://apprendre.tv5monde.com/en/node/23991",
    levels: "A1–B2",
    format: "Short video lessons",
    description:
      "Publisher-selected videos exploring French sounds, pronunciation and grammar.",
    routine:
      "Watch a short explanation, pause after a model sentence, and repeat it three times. Focus on one sound rather than speed.",
  },
  {
    title: "Borrow a natural rhythm",
    source: "innerFrench",
    url: "https://innerfrench.com/podcast/",
    levels: "B1–B2",
    format: "Audio for shadowing",
    description:
      "Use a short passage of clear spoken French as a model for phrasing and rhythm.",
    routine:
      "Listen to 20 seconds, repeat with the speaker, then say the same idea without the audio. Do not try to copy a whole episode.",
  },
  {
    title: "Describe, then take a position",
    source: "TV5MONDE · 7 jours",
    url: "https://apprendre.tv5monde.com/fr/exercices/7-jours",
    levels: "B2–C2 practice",
    format: "Video discussion prompts",
    description:
      "Use a report as the starting point for increasingly nuanced spoken opinions.",
    routine:
      "Speak for one minute: summarize the issue, give your position, add an example, and acknowledge a counterargument.",
  },
  {
    title: "Explore the TCF speaking format",
    source: "France Éducation international",
    url: "https://www.france-education-international.fr/en/test/exemples-epreuves-tcf?langue=en",
    levels: "Exam preparation",
    format: "Official examples",
    description:
      "Explore the test provider’s examples before practicing introductions, questions, and opinions.",
    routine:
      "Use the examples to understand the task. Practice aloud with a partner; focus on completing the communicative goal.",
  },
];
