// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { Mission, MissionPurpose } from "./missions";

/**
 * A study day as it is written (the user, 24 Dec 2026: the plans « felt very weak »): one thing that happens to
 * somebody, the document it brings, the task it asks for, the expressions and the grammar that task needs. The
 * engine keeps the dates, the minutes, the reviews and every id; it only builds its activities around this.
 */
export const READ_KINDS = ["courriel", "échange de messages", "annonce", "page d’un service", "article", "témoignage", "deux avis"] as const;
export const HEARD_KINDS = ["conversation", "appel", "message vocal", "annonce", "interview", "avis à une voix"] as const;
export type DayDocument = { kind: string; who: string; facts: string[] };
export type DayTitles = { input: string; vocabulary: string; grammar: string; output: string };
export type DayStory = {
  date: string;
  topic: string;
  setting?: string;
  situation: string;
  document: DayDocument;
  task: string;
  /** What the other person will say and the learner doesn’t know: for the activity that plays them, never shown. */
  twist?: string;
  words: string[];
  grammarTopicId?: string;
  /** What it takes from the days before, or prepares. */
  link?: string;
  titles?: Partial<DayTitles>;
};

/** The document in one description, for the activities that write it. */
export const describeDocument = ({ kind, who, facts }: DayDocument) => `${kind} : ${who.replace(/[.\s]+$/u, "")}. Ce qu’on y apprend : ${facts.map((fact) => fact.trim().replace(/[.;\s]+$/u, "")).join(" ; ")}.`;
export const storyMission = (story: DayStory, purpose: MissionPurpose): Mission => ({
  purpose,
  topic: story.topic,
  input: describeDocument(story.document),
  situation: story.situation,
  task: story.task,
  document: story.document,
  ...(story.setting ? { setting: story.setting } : {}),
  ...(story.twist ? { twist: story.twist } : {}),
  ...(story.link ? { link: story.link } : {}),
});

/** One expression whatever its article, its capitals and its accents. */
export const wordKey = (word: string) =>
  word.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr").replace(/[’‘]/gu, "'").replace(/^(?:(?:un|une|des|le|la|les|se|s'|l')\s*)(?=\p{L})/u, "").replace(/[^\p{L}\p{N}' ]+/gu, " ").replace(/\s+/gu, " ").trim();
