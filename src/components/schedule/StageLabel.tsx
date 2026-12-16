// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import {
  ScanSearch,
  PencilLine,
  ListChecks,
  Timer,
  type LucideIcon,
} from "lucide-react";
import { AiIcon, RestartIcon } from "@/components/ui/icons";
import { stageLabels } from "@/lib/schedule/engine";
import type { LearningStage } from "@/lib/schedule/engine";
import TooltipButton from "@/components/ui/TooltipButton";

export const stageIcons: Record<LearningStage, LucideIcon> = {
  discovery: AiIcon,
  recognition: ScanSearch,
  application: PencilLine,
  correction: ListChecks,
  recall: RestartIcon,
  simulation: Timer,
};

export default function StageLabel({
  stage,
  size = 14,
  level,
  iconOnly = false,
}: {
  stage?: LearningStage;
  size?: number;
  level?: string;
  iconOnly?: boolean;
}) {
  const Icon = stage ? stageIcons[stage] : PencilLine;
  if (iconOnly)
    return (
      <TooltipButton
        tooltip={stage ? stageLabels[stage] : "Pratique"}
        aria-label={stage ? stageLabels[stage] : "Pratique"}
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: 30,
          height: 30,
          border: 0,
          borderRadius: 8,
          background: "var(--soft)",
          color: "var(--green)",
        }}
      >
        <Icon size={size} aria-hidden="true" />
      </TooltipButton>
    );
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        lineHeight: 1.3,
      }}
    >
      <Icon size={size} aria-hidden="true" style={{ flexShrink: 0 }} />
      <span>{stage ? stageLabels[stage] : "Pratique"}</span>
      {level && <span>· {level}</span>}
    </span>
  );
}
