// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useMemo } from "react";
import { French } from "@/components/quiz-system/ChoiceQuestion";
import { markedCorrection } from "@/lib/answer-diff";
import s from "./MarkedText.module.css";

/** The learner's own text with each mistake struck out and its correction beside it. */
export default function MarkedText({ before, after }: { before: string; after: string }) {
  const parts = useMemo(() => markedCorrection(before, after), [before, after]);
  if (!parts) return <French text={after} />;
  return (
    <span className={s.marked}>
      {parts.map((part, index) =>
        part.kind === "removed" ? <del key={index}>{part.text}</del> : part.kind === "added" ? <ins key={index}><French text={part.text} context={after} /></ins> : <French key={index} text={part.text} context={after} />,
      )}
    </span>
  );
}
