// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useContext, type ReactNode } from "react";
import { QuizNumberContext } from "./quiz-look";
import s from "./StageNumber.module.css";

/** The question's number, very large, with its part of the activity or how it is answered beside it. The shell already says it to a screen reader. */
export default function StageNumber({ section, children }: { section?: string; children?: ReactNode }) {
  const number = useContext(QuizNumberContext);
  return number ? (
    <p className={s.number} data-stage-number>
      <strong aria-hidden="true">{number}</strong>
      {(section || children) && <span>{section ?? children}</span>}
    </p>
  ) : null;
}
