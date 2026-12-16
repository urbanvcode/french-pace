// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { QuizMode } from "@/components/quiz-system";
import FormatsSample from "./FormatsSample";
import type { FormatSampleFault, FormatSampleSet } from "./format-sample-adapter";
import { entriesFor, formatEntries } from "./format-sample-data";

const modes: QuizMode[] = ["practice-immediate", "practice-batch", "exam", "review"];
const knownFaults: FormatSampleFault[] = ["save", "conflict", "grade", "finish", "load"];
const sets: FormatSampleSet[] = ["click", "legacy", "all"];
const kinds = ["order", "classify", "match", "gapText", "build", "repeat", "legacyTyped"];

/**
 * The quiz shell with the order, classify, match, gap text, build, repeat and old-typed renderers,
 * on real stored questions. `?mode=` picks the mode, `&set=click|legacy|all` the group, `&only=a,b`
 * picks questions by key (see `format-samples.json`), `&kind=order` keeps one format, `&delay=`
 * slows the fake server (ms), `&fail=save,grade` starts with those faults on, `&retry=1` offers
 * another try, `&english=1` opens with translations on and `&look=deck` shows the activities' card look.
 */
export default async function FormatsPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; delay?: string; fail?: string; retry?: string; set?: string; only?: string; kind?: string; english?: string; look?: string }>;
}) {
  const { mode, delay, fail, retry, set, only, kind, english, look } = await searchParams;
  const keys = new Set(formatEntries.map((entry) => entry.key));
  const group = sets.includes(set as FormatSampleSet) ? (set as FormatSampleSet) : "click";
  const picked = (only ?? "").split(",").filter((key) => keys.has(key));
  const format = kinds.includes(kind ?? "") ? (kind as string) : "";
  return (
    <FormatsSample
      mode={modes.includes(mode as QuizMode) ? (mode as QuizMode) : "practice-immediate"}
      delay={Math.max(Number(delay) || 0, 0)}
      initialFaults={knownFaults.filter((fault) => fail?.split(",").includes(fault))}
      retryable={retry === "1"}
      set={group}
      entries={entriesFor(group, picked, format || undefined)}
      name={`${group}:${picked.join(",")}:${format}`}
      english={english === "1"}
      deck={look === "deck"}
    />
  );
}
