// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { Config, PublicUnit } from "@/lib/competency-exam";
import type { AttemptState } from "@/lib/exams/session";
import ExpressionExamPlayer from "./ExpressionExamPlayer";
import ListeningExamPlayer from "./ListeningExamPlayer";

type Reply = {
  sessionId: string;
  state: AttemptState;
  serverNow: number;
  review?: PublicUnit[];
};

/**
 * A TCF or TEF exam of one competence (13.7, 13.8): listening is a comprehension exam on the shared
 * quiz, writing and speaking are expression exams with their own tasks.
 */
export default function CompetencyExamPlayer(props: {
  setId: string;
  config: Config;
  units: PublicUnit[];
  title: string;
  initial?: Reply;
  forceOverview?: boolean;
}) {
  return props.config.skill === "listening" ? <ListeningExamPlayer {...props} /> : <ExpressionExamPlayer {...props} />;
}
