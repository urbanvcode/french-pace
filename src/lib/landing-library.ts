// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { matchesLibrarySearch } from "@/lib/library-search";
import type { LandingItem, LandingStatus } from "@/lib/server/skill-landing";

/** The library's choices, in one object, so a landing can keep them and clear them at once. */
export type LibraryQuery = {
  text: string;
  exam: string;
  level: string;
  task: string;
  format: "" | "lesson" | "exam";
  /** Exam sets only: a complete exam, or a series or extract. */
  scope: "" | "full" | "series";
  sort: "newest" | "oldest" | "title";
};

export const emptyQuery: LibraryQuery = { text: "", exam: "", level: "", task: "", format: "", scope: "", sort: "newest" };

const levels = ["A1", "A2", "B1", "B2", "C1", "C2"];
const levelRank = (level: string) => {
  const at = levels.indexOf(level.toUpperCase());
  return at < 0 ? levels.length : at;
};

export const statusLabel: Record<LandingStatus, string> = {
  new: "À faire",
  started: "En cours",
  done: "Faite",
  preparing: "En préparation",
  partial: "Prête en partie",
  failed: "Préparation arrêtée",
};

/** What the server knows about a lesson's build (7.6): its parts, its text, and whether it runs now. */
export type BuildFacts = {
  analysisStatus: string;
  hasText: boolean;
  /** Something is running for it right now. */
  building: boolean;
  /** Only lessons made through the build have rows; older lessons have none. */
  parts: Array<{ part: string; status: string }>;
};

const finished = (status: string) => status === "done" || status === "too_short";

/**
 * Where a lesson stands (12.2). A lesson made through the build is « en préparation » while it runs;
 * stopped or failed before its text or questions, it can't be studied, so it is « arrêtée » with a
 * retry; stopped later, it is « prête en partie » and can still be retried. An older lesson marked
 * pending is analysed when opened, so it is simply « à faire ».
 */
export function lessonStanding(facts: BuildFacts, quizDone: boolean): { status: LandingStatus; retry: boolean } {
  if (facts.parts.length) {
    if (facts.building) return { status: "preparing", retry: false };
    const essential = facts.parts.filter((p) => p.part === "source" || p.part === "questions");
    if (!facts.hasText || essential.some((p) => !finished(p.status))) return { status: "failed", retry: true };
    if (facts.parts.some((p) => !finished(p.status)))
      return { status: quizDone ? "done" : "partial", retry: true };
  }
  if (quizDone) return { status: "done", retry: false };
  return { status: facts.analysisStatus === "partial" ? "partial" : "new", retry: false };
}

/** The options a filter can offer, from what the library holds. */
export function libraryOptions(items: LandingItem[]) {
  const uniq = (values: (string | undefined)[]) => [...new Set(values.filter((v): v is string => !!v))];
  return {
    exams: uniq(items.map((item) => item.exam)).sort(),
    levels: uniq(items.map((item) => item.level)).sort((a, b) => levelRank(a) - levelRank(b) || a.localeCompare(b)),
    tasks: uniq(items.flatMap((item) => [item.task, ...(item.tasks ?? [])])),
    hasExams: items.some((item) => item.format === "exam"),
  };
}

export function filterLibrary(items: LandingItem[], query: LibraryQuery) {
  return items
    .filter(
      (item) =>
        matchesLibrarySearch(
          query.text,
          `${item.title} ${item.kind} ${item.exam ?? ""} ${item.task ?? ""} ${item.tasks?.join(" ") ?? ""} ${item.level} ${item.detail} ${item.searchText}`,
        ) &&
        (!query.exam || item.exam === query.exam) &&
        (!query.level || item.level.toUpperCase() === query.level.toUpperCase()) &&
        (!query.task || item.task === query.task || !!item.tasks?.includes(query.task)) &&
        (!query.format || item.format === query.format) &&
        (!query.scope || (item.format === "exam" && (query.scope === "full") === (item.scope === "full"))),
    )
    .sort((a, b) => {
      if (query.sort === "title")
        return a.title.localeCompare(b.title, "fr", { sensitivity: "base", numeric: true }) || a.id.localeCompare(b.id);
      const difference = a.createdAt.localeCompare(b.createdAt);
      return (query.sort === "newest" ? -difference : difference) || a.id.localeCompare(b.id);
    });
}

export const isActive = (query: LibraryQuery) =>
  !!(query.text.trim() || query.exam || query.level || query.task || query.format || query.scope);

/** What to pick up first: work in progress, then the newest ready item not yet done. */
export function resumeList(items: LandingItem[], count = 3) {
  const started = items.filter((item) => item.status === "started").sort((a, b) => b.touchedAt.localeCompare(a.touchedAt));
  const fresh = items
    .filter((item) => item.status === "new" || item.status === "partial")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return [...started, ...fresh].slice(0, count);
}

export { levelRank };
