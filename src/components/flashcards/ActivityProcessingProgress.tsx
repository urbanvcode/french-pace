// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useState } from "react";
import type { SkillId } from "@/lib/skill-appearance";
import Making from "./Making";

/** The learner's answers being read, or their progress being saved. */
export default function ActivityProcessingProgress({ correction = false, skill }: { correction?: boolean; skill?: SkillId }) {
  const [startedAt] = useState(() => Date.now());
  return correction ? (
    <Making name="Analyse de vos réponses" skill={skill} startedAt={startedAt} title="Votre bilan prend forme" text="Vos réponses sont lues une à une. Votre bilan comprendra :" steps={["Vos réponses", "Les explications", "Votre bilan"]} />
  ) : (
    <Making name="Enregistrement de votre progression" skill={skill} startedAt={startedAt} title="Votre progression s’enregistre" text="Vous pourrez reprendre là où vous en êtes." />
  );
}
