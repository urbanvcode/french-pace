// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";

/**
 * « Français libre » (30 Nov 2026): French the learner chooses outside the programme. Shared by the
 * server (feeds, the day's pick, logs) and the screens (the card, the sources editor).
 */
export const freeKinds = ["listen", "watch", "read", "speak"] as const;
export type FreeKind = (typeof freeKinds)[number];
export const FREE_KIND_LABELS: Record<FreeKind, string> = {
  listen: "Écouter",
  watch: "Regarder",
  read: "Lire",
  speak: "Parler",
};

/**
 * Where options come from: RFI's « Journal en français facile » page, any RSS or Atom feed (a
 * podcast, a news site), a YouTube channel (read through its public video feed), a page with no feed
 * (opened as it is), or a screen of the app.
 */
export const freeSourceTypes = ["rfi", "rss", "youtube", "link", "app"] as const;
export const freeSourceSchema = z.object({
  id: z.string().trim().min(1).max(60),
  name: z.string().trim().min(1).max(80),
  kind: z.enum(freeKinds),
  type: z.enum(freeSourceTypes),
  url: z.string().trim().min(1).max(500),
  level: z.string().trim().max(12).optional(),
  /** Typical length when the feed doesn't say. */
  minutes: z.number().int().min(1).max(180).optional(),
  enabled: z.boolean().default(true),
});
export type FreeSource = z.infer<typeof freeSourceSchema>;
export const freeSourcesSchema = z.array(freeSourceSchema).max(40);

export type FreeOption = {
  id: string;
  kind: FreeKind;
  sourceId: string;
  source: string;
  title: string;
  minutes: number;
  level?: string;
  href?: string;
  prompt?: string;
};
export type FreePick = { id: string; reason: string; by: "ai" | "match" };
export type FreeLog = {
  id: string;
  date: string;
  kind: FreeKind;
  source: string;
  title: string;
  minutes: number;
  note: string;
};

/** The sources a learner starts with; all editable in Réglages. */
export const DEFAULT_FREE_SOURCES: FreeSource[] = [
  { id: "rfi-facile", name: "RFI · Journal en français facile", kind: "listen", type: "rfi", url: "https://francaisfacile.rfi.fr/fr/podcasts/journal-en-fran%C3%A7ais-facile/", level: "B1", minutes: 10, enabled: true },
  { id: "innerfrench", name: "InnerFrench", kind: "listen", type: "youtube", url: "https://www.youtube.com/@innerFrench", level: "B1–B2", minutes: 25, enabled: true },
  { id: "easy-french", name: "Easy French", kind: "watch", type: "youtube", url: "https://www.youtube.com/@EasyFrench", level: "B1", minutes: 12, enabled: true },
  { id: "francais-avec-pierre", name: "Français avec Pierre", kind: "watch", type: "youtube", url: "https://www.youtube.com/@Francaisavecpierre", level: "B1–B2", minutes: 15, enabled: true },
  { id: "tv5monde", name: "TV5Monde Apprendre", kind: "watch", type: "link", url: "https://apprendre.tv5monde.com/", level: "B1", minutes: 10, enabled: true },
  { id: "franceinfo", name: "franceinfo", kind: "read", type: "rss", url: "https://www.franceinfo.fr/titres.rss", level: "B2", minutes: 6, enabled: true },
  { id: "easy-news", name: "Easy News", kind: "read", type: "app", url: "/easy-news", level: "B1", minutes: 10, enabled: true },
  { id: "daily-french", name: "Daily French", kind: "speak", type: "app", url: "/daily-french", level: "B1", minutes: 10, enabled: true },
];

/** « Parler » needs nothing online: short things to do aloud, two a day, in turn. */
export const SPEAK_PROMPTS: { title: string; prompt: string; minutes: number }[] = [
  { title: "Racontez votre journée", prompt: "Cinq minutes sans vous arrêter : ce que vous avez fait, ce que vous ferez demain.", minutes: 5 },
  { title: "Shadowing", prompt: "Écoutez une phrase d’un épisode, mettez sur pause, répétez-la avec la même intonation.", minutes: 10 },
  { title: "Décrivez une photo", prompt: "Choisissez une photo de votre téléphone et décrivez-la pendant trois minutes.", minutes: 5 },
  { title: "Résumez à voix haute", prompt: "Résumez l’article ou l’épisode du jour comme si vous le racontiez à un ami.", minutes: 5 },
  { title: "Votre avis en une minute", prompt: "Donnez votre avis sur le thème du jour : une idée, un exemple, une conclusion.", minutes: 5 },
  { title: "Lisez à voix haute", prompt: "Lisez un paragraphe à voix haute, lentement, puis une deuxième fois plus naturellement.", minutes: 5 },
];
