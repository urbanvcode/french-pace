// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { CSSProperties } from "react";
import type { LucideIcon } from "lucide-react";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { ConfirmIcon, CorrectIcon, PartialIcon, WrongIcon, iconSize } from "@/components/ui/icons";
import s from "./WorkshopPath.module.css";

const sm = { size: iconSize.sm, "aria-hidden": true } as const;
export type Turn = { id: string; state: "right" | "partial" | "wrong" | "now" | "todo"; open: boolean; /** The question on the page, answered or not. */ here: boolean };
export type Stage = { id: string; label: string; icon: LucideIcon; done: boolean; current: boolean; locked: boolean; turns: Turn[] };
const SAID = { right: "juste", partial: "en partie juste", wrong: "à revoir", now: "en cours", todo: "à faire" };

/** The whole workshop on one line: a large stop for each stage, and the open stage unfolds its questions. */
export default function Path({ stages, onStage, onTurn }: { stages: Stage[]; onStage: (id: string) => void; onTurn: (id: string) => void }) {
  return (
    <ol className={s.path} data-many={stages.some((stage) => stage.current && stage.turns.length > 5) || undefined} aria-label="Le déroulement de l’atelier">
      {stages.map((stage) => {
        const Icon = stage.done && !stage.current ? ConfirmIcon : stage.icon;
        return (
          <li key={stage.id} data-current={stage.current || undefined} data-done={stage.done || undefined} style={{ "--turns": stage.current ? stage.turns.length : 0 } as CSSProperties}>
            <TooltipButton tooltip={stage.locked ? `${stage.label} : terminez d’abord ce qui précède` : stage.label} disabled={stage.locked} aria-current={stage.current ? "step" : undefined} aria-label={`${stage.label} : ${stage.done ? "terminé" : stage.current ? "en cours" : "à faire"}`} onClick={() => onStage(stage.id)}><i><Icon size={iconSize.lg} aria-hidden="true" /></i><b>{stage.label}</b></TooltipButton>
            {stage.current && stage.turns.length > 0 && (
              <ol aria-label="Les questions" className="motion-fade-in">
                {stage.turns.map((turn, index) => <li key={turn.id}><SurfaceButton data-state={turn.state} aria-current={turn.here ? "true" : undefined} disabled={!turn.open} aria-label={`Question ${index + 1} : ${SAID[turn.state]}`} onClick={() => onTurn(turn.id)}>{turn.state === "right" ? <CorrectIcon {...sm} /> : turn.state === "partial" ? <PartialIcon {...sm} /> : turn.state === "wrong" ? <WrongIcon {...sm} /> : index + 1}</SurfaceButton></li>)}
              </ol>
            )}
          </li>
        );
      })}
    </ol>
  );
}
