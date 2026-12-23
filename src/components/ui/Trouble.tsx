// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { ReactNode } from "react";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import { ReportFailureButton } from "@/components/ui/ProblemReport";
import { BackIcon, CorrectIcon, RefreshIcon, SettingsIcon, iconSize } from "@/components/ui/icons";
import { SAFE, problemOf, type During, type ProblemKind } from "@/lib/problem";
import s from "./Trouble.module.css";

const md = { size: iconSize.md, "aria-hidden": true } as const;
/** One quiet drawing per problem, in the strokes of the skills' own drawings: what happened, seen at a glance. */
const drawings: Record<ProblemKind, ReactNode> = {
  // A sheet that was handed back.
  quality: <><rect x={104} y={2} width={92} height={116} rx={18} className={s.soft} />{[52, 60, 38].map((width, index) => <rect key={width} className={s.paper} x={122} y={24 + index * 20} width={width} height={9} rx={4.5} />)}<circle cx={192} cy={92} r={27} /><path className={s.mark} d="m182 82 20 20M202 82l-20 20" /></>,
  // A gauge, full.
  limit: <><path className={`${s.line} ${s.soft}`} d="M80 104a72 72 0 1 1 140 0" /><path className={s.line} d="M80 104a72 72 0 1 1 140 0" pathLength={1} data-fill /><circle cx={150} cy={86} r={9} /><path className={s.line} d="m150 86 38-26" data-needle /></>,
  // A clock whose hand has gone past.
  slow: <><circle className={`${s.line} ${s.soft}`} cx={150} cy={60} r={50} /><path className={s.line} d="M150 28v32l22 14" /><path className={s.line} d="M208 30a66 66 0 0 1 6 50" /></>,
  // A long queue before a small door.
  busy: <>{[40, 82, 124, 166].map((x, index) => <circle key={x} className={index < 3 ? s.soft : ""} cx={x} cy={60} r={17} />)}<rect x={208} y={22} width={52} height={76} rx={14} className={s.soft} /><circle cx={246} cy={62} r={5} /></>,
  // A plug out of its socket.
  connection: <><path className={s.line} d="M20 60h66" /><rect x={84} y={34} width={42} height={52} rx={12} /><path className={s.line} d="M126 48h18M126 72h18" /><rect x={182} y={30} width={46} height={60} rx={14} className={s.soft} /><path className={`${s.line} ${s.soft}`} d="M228 60h52" /></>,
  // A cloud out of reach.
  offline: <><path className={s.soft} d="M96 104a34 34 0 0 1-4-67.8A48 48 0 0 1 184 44a30 30 0 0 1 14 60Z" /><circle cx={204} cy={92} r={27} /><path className={s.mark} d="m194 82 20 20M214 82l-20 20" /></>,
  // Pieces that don't fit.
  reply: <><rect x={36} y={30} width={70} height={64} rx={16} className={s.soft} /><rect x={122} y={16} width={70} height={64} rx={16} transform="rotate(16 157 48)" /><rect x={208} y={44} width={56} height={52} rx={14} className={s.soft} transform="rotate(-14 236 70)" /></>,
  // A square: stopped.
  stopped: <><circle className={s.soft} cx={150} cy={60} r={52} /><rect x={130} y={40} width={40} height={40} rx={10} className={s.paper} /></>,
  // A line that ends in dots.
  interrupted: <><path className={s.line} d="M26 60h118" />{[172, 204, 236, 268].map((x, index) => <circle key={x} className={s.soft} cx={x} cy={60} r={7 - index} />)}<circle cx={144} cy={60} r={13} /></>,
  // The same window twice.
  elsewhere: <><rect x={52} y={14} width={128} height={78} rx={16} className={s.soft} /><rect x={118} y={32} width={128} height={78} rx={16} /><rect x={136} y={50} width={60} height={9} rx={4.5} className={s.paper} /><rect x={136} y={68} width={88} height={9} rx={4.5} className={s.paper} /></>,
  // A loose thread.
  other: <><path className={s.line} d="M28 78c30-70 60-70 62-14s-40 40-22-6 78-34 74 12 30 34 48 4 40-20 82 2" /></>,
};

/**
 * Something that didn't work (23 Dec 2026): what happened, what is safe, and the one thing to do next.
 * The technical words are folded away; the bug button sends them.
 */
export default function Trouble({ message, during, where, onRetry, onClose, retryLabel = "Réessayer", closeLabel = "Revenir à l’activité" }: { message: string; during: During; /** For the bug report, in English. */ where: string; onRetry?: () => void; onClose?: () => void; retryLabel?: string; closeLabel?: string }) {
  const { kind, mood, title, text, settings } = problemOf(message);
  return (
    <section className={s.trouble} data-mood={mood} data-problem={kind} role="alert">
      <figure aria-hidden="true"><svg viewBox="0 0 300 120">{drawings[kind]}</svg></figure>
      <div>
        <h3>{title}</h3>
        <p>{text}</p>
        <p className={s.safe}><CorrectIcon {...md} />{SAFE[during]}</p>
        <details><summary>Détails techniques</summary><p>{message}</p></details>
      </div>
      <div className={s.row}>
          {onRetry && <ControlButton variant="primary" size="row" icon={<RefreshIcon {...md} />} onClick={onRetry}>{retryLabel}</ControlButton>}
          {settings && <ControlLink size="row" href="/settings?tab=ai" icon={<SettingsIcon {...md} />}>Mes IA</ControlLink>}
          {onClose && <ControlButton size="row" variant={onRetry ? "secondary" : "primary"} icon={<BackIcon {...md} />} onClick={onClose}>{closeLabel}</ControlButton>}
          <ReportFailureButton where={where} error={message} />
      </div>
    </section>
  );
}
