// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { fromActivityQuestion, type ActivityQuestion } from "@/lib/quiz/activity-adapter";
import type { QuizItem } from "@/lib/quiz/schema";
import {
  toBuildQuestion,
  toClassifyQuestion,
  toGapTextQuestion,
  toLegacyTypedQuestion,
  toMatchQuestion,
  toOrderQuestion,
  toRepeatQuestion,
  type FormatKind,
  type FormatQuestionData,
} from "@/components/quiz-system/formats";
import samples from "./format-samples.json";
import type { FormatSampleEntry, FormatSampleSet, FormatSampleStored } from "./format-sample-adapter";

/**
 * Server side only: the stored questions go through the 5.1 adapter, which a browser bundle can't
 * hold. The page turns them into plain entries and hands those to the sample, so the browser gets
 * data and the adapter's own keys, as the sample page for the choice question does.
 */
function publicQuestion(item: QuizItem, key: string): FormatQuestionData {
  switch (item.kind) {
    case "order":
      return toOrderQuestion(item, key);
    case "classify":
      return toClassifyQuestion(item, key);
    case "match":
      return toMatchQuestion(item, key);
    case "gapText":
      return toGapTextQuestion(item, key);
    case "build":
      return toBuildQuestion(item, key);
    case "repeat":
      return toRepeatQuestion(item, key);
    case "legacyTyped":
      return toLegacyTypedQuestion(item, key);
    case "choice":
      throw new Error("A choice question belongs to the choice sample.");
  }
}

export const formatEntries: FormatSampleEntry[] = (samples as unknown as (ActivityQuestion & { key: string })[]).map((stored) => {
  const item = fromActivityQuestion({ ...stored, id: stored.key });
  return {
    key: stored.key,
    kind: item.kind as FormatKind,
    stored: stored as unknown as FormatSampleStored,
    item,
    question: publicQuestion(item, stored.key),
  };
});

export const entriesFor = (set: FormatSampleSet, only: string[], kind?: string) => {
  const inSet = formatEntries.filter((entry) => (set === "all" ? true : set === "legacy" ? entry.kind === "legacyTyped" : entry.kind !== "legacyTyped"));
  const picked = only.length ? only.flatMap((key) => formatEntries.filter((entry) => entry.key === key)) : inSet;
  return kind ? picked.filter((entry) => entry.kind === kind) : picked;
};
