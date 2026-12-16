// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * « Mes leçons » (12.22): one library of what the learner has saved or made. Each item stays where
 * it lives (its own table and screen); this only says how the library names, groups and links it.
 * Shared by the server reader and the screen, so nothing here touches the database.
 */
import type { ActivityTask } from "@/components/flashcards/ActivityCard";
import {
  ActivityIcon,
  ConversationIcon,
  ExamIcon,
  LessonIcon,
  SeriesIcon,
} from "@/components/ui/icons";
import { skillIcons } from "@/components/ui/skill-icons";

export type LibraryKind =
  | "listening"
  | "reading"
  | "writing"
  | "grammar"
  | "vocabulary"
  | "speaking"
  | "daily-french";

export type LibraryEntity =
  | "lesson"
  | "writingPrompt"
  | "grammarLesson"
  | "dailyWordSet"
  | "vocabularyPack"
  | "speakingPrompt"
  | "dailyConversation"
  | "examSet"
  | "scheduledActivity";

export type LibraryItem = {
  id: string;
  kind: LibraryKind;
  entity: LibraryEntity;
  title: string;
  typeLabel: string;
  level: string;
  date: string;
  href: string;
  tags: string[];
  summary: string;
  activity: string;
  activityCount: number;
  format?: "lesson" | "exam";
  exam?: string;
  scope?: string;
  tasks?: string[];
  /** An activity's card data, so the library shows it with the Activités card. */
  task?: ActivityTask;
};

/** The library's shelves: what kind of thing an item is, whatever its competence. */
export type LibraryShelf =
  | "activities"
  | "lessons"
  | "series"
  | "grammar"
  | "writing"
  | "conversations"
  | "exams";

export const shelfOrder: LibraryShelf[] = [
  "activities",
  "lessons",
  "series",
  "grammar",
  "writing",
  "conversations",
  "exams",
];

export const shelfLabels: Record<
  LibraryShelf,
  { title: string; short: string; line: string }
> = {
  activities: {
    title: "Activités",
    short: "Activités",
    line: "Celles que vous avez créées ou déjà pratiquées.",
  },
  lessons: {
    title: "Leçons",
    short: "Leçons",
    line: "Documents, audios et leçons orales.",
  },
  series: {
    title: "Séries de vocabulaire",
    short: "Séries",
    line: "Vos séries de mots à réviser.",
  },
  grammar: {
    title: "Grammaire",
    short: "Grammaire",
    line: "Vos leçons de grammaire et leurs quiz.",
  },
  writing: {
    title: "Sujets d’écriture",
    short: "Écriture",
    line: "Les consignes que vous avez générées.",
  },
  conversations: {
    title: "Conversations",
    short: "Conversations",
    line: "Vos scènes de Daily French.",
  },
  exams: {
    title: "Examens",
    short: "Examens",
    line: "Séries et épreuves au format TCF et TEF.",
  },
};

/** Each shelf's icon, used by the kind tabs and the Genre column. */
export const shelfIcons: Record<LibraryShelf, typeof ActivityIcon> = {
  activities: ActivityIcon,
  lessons: LessonIcon,
  series: SeriesIcon,
  grammar: skillIcons.grammar,
  writing: skillIcons.writing,
  conversations: ConversationIcon,
  exams: ExamIcon,
};

export function shelfOf(
  item: Pick<LibraryItem, "entity" | "format">,
): LibraryShelf {
  if (item.format === "exam" || item.entity === "examSet") return "exams";
  switch (item.entity) {
    case "scheduledActivity":
      return "activities";
    case "dailyWordSet":
    case "vocabularyPack":
      return "series";
    case "grammarLesson":
      return "grammar";
    case "writingPrompt":
      return "writing";
    case "dailyConversation":
      return "conversations";
    default:
      return "lessons";
  }
}

export const libraryKeyOf = (item: Pick<LibraryItem, "entity" | "id">) =>
  `${item.entity}:${item.id}`;
