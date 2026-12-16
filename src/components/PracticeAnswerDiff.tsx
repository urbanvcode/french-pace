// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { Fragment } from "react";
import { answerWordDiff, answerWordDiffHunks } from "@/lib/answer-diff";

export default function PracticeAnswerDiff({
  submitted,
  corrected,
  side,
  forgiving = false,
  reminderWords = [],
  showInlineReplacement = true,
}: {
  submitted: string;
  corrected: string;
  side: "submitted" | "corrected";
  forgiving?: boolean;
  reminderWords?: string[];
  showInlineReplacement?: boolean;
}) {
  const text = side === "submitted" ? submitted : corrected;
  const diff = answerWordDiff(submitted, corrected);
  const changes = diff[side];
  const replacementsAt = new Map<number, typeof diff.corrected>();
  if (side === "submitted" && showInlineReplacement) {
    for (const hunk of answerWordDiffHunks(submitted, corrected)) {
      if (hunk.submitted.length === hunk.corrected.length) {
        hunk.submitted.forEach((word, index) =>
          replacementsAt.set(word.start, [hunk.corrected[index]]),
        );
      } else {
        const lastWrongWord = hunk.submitted.at(-1);
        if (lastWrongWord && hunk.corrected.length)
          replacementsAt.set(lastWrongWord.start, hunk.corrected);
      }
    }
  }
  const key = (value: string) =>
    value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr");
  let cursor = 0;
  return (
    <>
      {changes.map((change, index) => {
        const before = text.slice(cursor, change.start);
        cursor = change.end;
        const reminder =
          forgiving ||
          reminderWords.some((word) => key(word) === key(change.text));
        const replacementWords = replacementsAt.get(change.start) || [];
        return (
          <Fragment key={index}>
            {before}
            <mark
              className={
                reminder
                  ? "practice-spelling-highlight"
                  : side === "submitted"
                    ? "practice-grammar-error"
                    : "practice-grammar-correction"
              }
            >
              {change.text}
            </mark>
            {replacementWords.length > 0 && (
              <>
                <span className="practice-diff-arrow" aria-hidden="true">
                  {" "}
                  →{" "}
                </span>
                {replacementWords.map((word, wordIndex) => (
                  <Fragment key={wordIndex}>
                    {wordIndex > 0 ? " " : ""}
                    <mark className="practice-grammar-correction">
                      {word.text}
                    </mark>
                  </Fragment>
                ))}
              </>
            )}
          </Fragment>
        );
      })}
      {text.slice(cursor)}
    </>
  );
}
