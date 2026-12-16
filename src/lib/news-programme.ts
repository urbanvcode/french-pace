// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
export const NEWS_IDENTITY_VERSION = "journal-v1";
export const NEWS_WELCOME =
  "Bonjour et bienvenue dans votre journal en français facile. Voici les principales informations.";
export const NEWS_SIGNOFF =
  "Voilà l’essentiel de cette édition. Merci de nous avoir suivis.";
export const NEWS_IDENTITY_SCRIPT = `${NEWS_WELCOME}\n\n${NEWS_SIGNOFF}`;
export type NewsSoundStyle = "voice" | "journal" | "immersive";
export type NewsProgrammePhase =
  "opening" | "welcome" | "bulletin" | "signoff" | "ending" | "complete";
export const NEWS_MUSIC = {
  opening: "/audio/news/journal-v1/opening.wav",
  bed: "/audio/news/journal-v1/bed.wav",
  transition: "/audio/news/journal-v1/transition.wav",
  ending: "/audio/news/journal-v1/ending.wav",
};
export function newsMusicLevel(
  style: NewsSoundStyle,
  phase: NewsProgrammePhase,
  speaking: boolean,
  report: boolean,
  volume: number,
) {
  if (style === "voice" || phase === "complete") return 0;
  const level =
    phase === "opening" || phase === "ending"
      ? 0.5
      : phase === "welcome" || phase === "signoff"
        ? 0.08
        : report
          ? style === "immersive"
            ? 0.08
            : 0
          : speaking
            ? 0.055
            : 0.1;
  return level * Math.max(0, Math.min(1, volume));
}
