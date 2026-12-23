// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { CSSProperties } from "react";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import Popover from "@/components/ui/Popover";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { AddIcon, ConfirmIcon, DeleteIcon, HistoryIcon, PlayIcon, RepeatExerciseIcon, StartOverIcon, WarningIcon, EditIcon, iconSize } from "@/components/ui/icons";
import type { AttemptProgress } from "@/lib/server/attempt-progress";
import { skillColors, type SkillId } from "@/lib/skill-appearance";
import s from "./ActivityHistory.module.css";

export type HistoryItem = {
  id: string;
  title: string;
  createdAt: string | Date;
  status: string;
  helpUsed?: boolean;
  format?: string;
  progress?: AttemptProgress;
};
/** What the window shows at once; past it the list scrolls, and fades at its foot. */
const ROWS = 6;
/** The one on the page is in sight when the list opens, however far down it is. */
const intoView = (row: HTMLElement | null) => void (row && requestAnimationFrame(() => row.scrollIntoView({ block: "nearest" })));
const md = { size: iconSize.md, "aria-hidden": true } as const;
type State = "done" | "going" | "new" | "making" | "correcting" | "failed";
const turnsOf = (item: HistoryItem) => item.progress?.turns ?? [];
const answeredOf = (item: HistoryItem) => turnsOf(item).filter(Boolean).length;
function stateOf(item: HistoryItem): State {
  if (item.status === "completed") return "done";
  if (item.status === "failed") return "failed";
  if (item.status === "evaluating") return "correcting";
  if (["generating", "pending"].includes(item.status)) return "making";
  return answeredOf(item) || item.progress?.words?.written ? "going" : "new";
}
/** Where it stands, in as few words as it takes: the ring says the rest. */
function said(item: HistoryItem) {
  const state = stateOf(item), { score, words } = item.progress ?? {};
  if (state === "failed") return "Préparation arrêtée";
  if (state === "making") return "En préparation";
  if (state === "correcting") return "Correction en cours";
  if (state === "new") return "Pas commencée";
  if (state === "going") return words ? `${words.written} mot${words.written > 1 ? "s" : ""}${words.asked ? ` sur ${words.asked}` : ""}` : `${answeredOf(item)} sur ${turnsOf(item).length} faites`;
  return words?.level ? `Niveau ${words.level}` : score ? `${score.right} sur ${score.total}` : "Terminée";
}
/** « aujourd’hui à 18 h 20 », « hier à 1 h 41 », « 19 décembre ». */
export function whenOf(value: string | Date, now = new Date()) {
  const date = new Date(value), day = (one: Date) => new Date(one.getFullYear(), one.getMonth(), one.getDate()).getTime(), ago = Math.round((day(now) - day(date)) / 86_400_000);
  const hour = `${date.getHours()} h ${String(date.getMinutes()).padStart(2, "0")}`;
  return ago === 0 ? `aujourd’hui à ${hour}` : ago === 1 ? `hier à ${hour}` : date.toLocaleDateString("fr-FR", { day: "numeric", month: "long", ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }) });
}
/** How far it is, from 0 to 1: what is answered, then what was right. */
function shareOf(item: HistoryItem) {
  const { score, words } = item.progress ?? {}, turns = turnsOf(item).length;
  if (stateOf(item) === "done") return score?.total ? score.right / score.total : 1;
  return words ? (words.asked ? Math.min(1, words.written / words.asked) : 0) : turns ? answeredOf(item) / turns : 0;
}
/** The ring: full of colour once finished, with the score in it; open while there is some way to go. */
function Ring({ item }: { item: HistoryItem }) {
  const state = stateOf(item), { score, words } = item.progress ?? {};
  return (
    <i aria-hidden="true">
      <svg viewBox="0 0 72 72"><circle cx="36" cy="36" r="32" pathLength={1} /><circle cx="36" cy="36" r="32" pathLength={1} data-share /></svg>
      {state === "done" ? <em data-long={!!words?.level || undefined}>{words?.level ?? score?.right ?? <ConfirmIcon {...md} />}</em>
        : state === "going" ? <em>{words ? <EditIcon {...md} /> : answeredOf(item)}</em>
        : state === "failed" ? <WarningIcon {...md} />
        : state === "new" ? <PlayIcon {...md} /> : null}
    </i>
  );
}

/**
 * « Vos pratiques » (redrawn 23 Dec 2026): each try with its whole title and a ring for where it
 * stands, whatever the activity. One slim row each: the user asked for thinner twice. A row opens its try; it can be done again as it was, or
 * deleted. Every action closes the popover first, so a confirmation opens on the page, not under it.
 */
export default function ActivityHistory({ history, current, skill, canCreate, busy, ready, onLook, onOpen, onRepeat, onDelete, onNew, onStartOver }: {
  history: HistoryItem[];
  /** The one on the page. */
  current?: string;
  skill?: SkillId;
  canCreate: boolean;
  busy: boolean;
  ready: boolean;
  /** The list is being opened: what was answered since is read again. */
  onLook?: () => void;
  onOpen: (id: string) => void;
  onRepeat: (id: string) => void;
  onDelete: (id: string) => void;
  onNew: () => void;
  onStartOver: () => void;
}) {
  const count = history.length, done = history.filter((item) => stateOf(item) === "done").length;
  return (
    <Popover
      label="Historique de cette activité"
      className={s.popover}
      trigger={({ onClick, ...props }) => (
        <ControlButton {...props} onClick={() => { if (!props["aria-expanded"]) onLook?.(); onClick(); }} variant="icon" tooltip={`Historique (${count})`} aria-label={`Historique (${count})`} disabled={busy}>
          <HistoryIcon size={iconSize.md} />
        </ControlButton>
      )}
    >
      {(close) => {
        const act = (what: () => void) => () => { close(); what(); };
        return (
          <div className={s.menu} role="region" aria-label="Historique de cette activité" style={skill ? ({ "--tone": skillColors[skill], "--control-tint": skillColors[skill] } as CSSProperties) : undefined}>
            <header>
              <div><h2>Vos pratiques</h2>{count > 0 && <p>{done} sur {count} terminée{done > 1 ? "s" : ""}</p>}</div>
              {canCreate && (
                <ControlGroup aria-label="Nouvelle pratique ou départ de zéro">
                  <ControlButton variant="icon" tooltip="Nouvelle pratique" aria-label="Nouvelle pratique" disabled={busy || !ready} onClick={act(onNew)}><AddIcon {...md} /></ControlButton>
                  {count > 0 && <ControlButton variant="icon" tooltip="Recommencer à zéro" aria-label="Recommencer à zéro" disabled={busy || !ready} onClick={act(onStartOver)}><StartOverIcon {...md} /></ControlButton>}
                </ControlGroup>
              )}
            </header>
            {count ? (
              <ul data-long={count > ROWS || undefined}>
                {history.map((item) => (
                  <li key={item.id} ref={item.id === current && count > ROWS ? intoView : undefined} data-state={stateOf(item)} data-current={item.id === current || undefined} style={{ "--share": shareOf(item) } as CSSProperties}>
                    <SurfaceButton disabled={busy} aria-current={item.id === current || undefined} onClick={act(() => onOpen(item.id))}>
                      <Ring item={item} />
                      <span><b>{item.title}</b><small>{said(item)} · {whenOf(item.createdAt)}{item.helpUsed ? " · avec aide" : ""}</small></span>
                    </SurfaceButton>
                    <ControlGroup bare className={s.acts} aria-label={`Actions : ${item.title}`}>
                      {item.format && canCreate && <ControlButton variant="icon" tooltip="Refaire ce même exercice" aria-label={`Refaire ce même exercice : ${item.title}`} disabled={busy || !ready} onClick={act(() => onRepeat(item.id))}><RepeatExerciseIcon {...md} /></ControlButton>}
                      <ControlButton variant="icon" tooltip="Supprimer cette pratique" aria-label={`Supprimer cette pratique : ${item.title}`} disabled={busy || ["generating", "evaluating"].includes(item.status)} onClick={act(() => onDelete(item.id))}><DeleteIcon {...md} /></ControlButton>
                    </ControlGroup>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={s.empty}>Votre première pratique apparaîtra ici.</p>
            )}
          </div>
        );
      }}
    </Popover>
  );
}
