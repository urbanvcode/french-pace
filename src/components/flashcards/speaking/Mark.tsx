// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { CSSProperties } from "react";
import type { LucideIcon } from "lucide-react";
import ListeningAvatar from "../ListeningAvatar";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { SwapRoleIcon, iconSize } from "@/components/ui/icons";
import type { Speaker } from "./model";
import s from "./Speaking.module.css";

/** A round mark with its name under it, as in the writing panel. */
export default function Mark({ name, icon: Icon, onClick, current, tone }: { name: string; icon: LucideIcon; onClick: () => void; current?: boolean; tone: string }) {
  return <SurfaceButton className={s.mark} aria-current={current ? "true" : undefined} style={{ "--tone": tone } as CSSProperties} onClick={onClick}><i><Icon size={iconSize.lg} aria-hidden="true" /></i>{name}</SurfaceButton>;
}

/** Who you play now, with a way to trade places without leaving the step. */
export function RoleMark({ by, swapped, tip, onClick }: { by: Speaker; swapped: boolean; tip: string; onClick: () => void }) {
  return <TooltipButton className={`${s.mark} ${s.role}`} tooltip={`Changer de rôle : ${tip.charAt(0).toLocaleLowerCase("fr")}${tip.slice(1)}`} aria-label={`Changer de rôle : ${tip}`} aria-pressed={swapped} onClick={onClick}><i><ListeningAvatar small seed={by.seed} gender={by.gender} /><em><SwapRoleIcon size={iconSize.sm} aria-hidden="true" /></em></i>Mon rôle</TooltipButton>;
}
