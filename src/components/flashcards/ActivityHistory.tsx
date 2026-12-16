// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import Popover from "@/components/ui/Popover";
import SurfaceButton from "@/components/ui/SurfaceButton";
import t from "@/components/ui/Type.module.css";
import { AddIcon, DeleteIcon, HistoryIcon, RepeatExerciseIcon, StartOverIcon, iconSize } from "@/components/ui/icons";
import s from "./ActivityHistory.module.css";

export type HistoryItem = {
  id: string;
  title: string;
  createdAt: string | Date;
  status: string;
  helpUsed?: boolean;
  format?: string;
};

const statusOf = (status: string) => (status === "completed" ? "Corrigée" : status === "failed" ? "À réessayer" : "À reprendre");

/**
 * « Vos pratiques » (12.15): an activity's attempts, in the shared Popover. Each row opens its attempt;
 * it can be done again as it was, or deleted. A new practice and a start from zero sit in the head.
 * Every action closes the popover first, so a confirmation opens on the page, not under it.
 */
export default function ActivityHistory({
  history,
  canCreate,
  busy,
  ready,
  onOpen,
  onRepeat,
  onDelete,
  onNew,
  onStartOver,
}: {
  history: HistoryItem[];
  canCreate: boolean;
  busy: boolean;
  ready: boolean;
  onOpen: (id: string) => void;
  onRepeat: (id: string) => void;
  onDelete: (id: string) => void;
  onNew: () => void;
  onStartOver: () => void;
}) {
  const count = history.length;
  return (
    <Popover
      label="Historique de cette activité"
      className={s.popover}
      trigger={(props) => (
        <ControlButton {...props} variant="icon" tooltip={`Historique (${count})`} aria-label={`Historique (${count})`} disabled={busy}>
          <HistoryIcon size={iconSize.md} />
        </ControlButton>
      )}
    >
      {(close) => (
        <div className={s.menu} role="region" aria-label="Historique de cette activité">
          <div className={s.head}>
            <div className={s.headText}>
              <span className={t.panelTitle}>Vos pratiques</span>
              <span className={t.meta}>
                {count} essai{count === 1 ? "" : "s"}
              </span>
            </div>
            {canCreate && (
              <ControlGroup aria-label="Nouvelle pratique ou départ de zéro">
                <ControlButton
                  variant="icon"
                  tooltip="Nouvelle pratique"
                  aria-label="Nouvelle pratique"
                  disabled={busy || !ready}
                  onClick={() => {
                    close();
                    onNew();
                  }}
                >
                  <AddIcon size={iconSize.md} />
                </ControlButton>
                {count > 0 && (
                  <ControlButton
                    variant="icon"
                    tooltip="Recommencer à zéro"
                    aria-label="Recommencer à zéro"
                    disabled={busy || !ready}
                    onClick={() => {
                      close();
                      onStartOver();
                    }}
                  >
                    <StartOverIcon size={iconSize.md} />
                  </ControlButton>
                )}
              </ControlGroup>
            )}
          </div>
          {count ? (
            <ul className={s.list}>
              {history.map((item) => (
                <li key={item.id} className={s.row}>
                  <SurfaceButton
                    className={s.open}
                    disabled={busy}
                    onClick={() => {
                      close();
                      onOpen(item.id);
                    }}
                  >
                    <span className={`${t.body} ${s.title}`}>{item.title}</span>
                    <span className={t.meta}>
                      {new Date(item.createdAt).toLocaleString("fr-FR")} · {statusOf(item.status)}
                      {item.helpUsed ? " · Avec aide" : ""}
                    </span>
                  </SurfaceButton>
                  {item.format && canCreate && (
                    <ControlButton
                      variant="icon"
                      tooltip="Refaire ce même exercice"
                      aria-label={`Refaire ce même exercice : ${item.title}`}
                      disabled={busy || !ready}
                      onClick={() => {
                        close();
                        onRepeat(item.id);
                      }}
                    >
                      <RepeatExerciseIcon size={iconSize.md} />
                    </ControlButton>
                  )}
                  <ControlButton
                    variant="icon"
                    danger
                    tooltip="Supprimer cette pratique"
                    aria-label={`Supprimer cette pratique : ${item.title}`}
                    disabled={busy || ["generating", "evaluating"].includes(item.status)}
                    onClick={() => {
                      close();
                      onDelete(item.id);
                    }}
                  >
                    <DeleteIcon size={iconSize.md} />
                  </ControlButton>
                </li>
              ))}
            </ul>
          ) : (
            <p className={`${t.meta} ${s.empty}`}>Votre première pratique apparaîtra ici.</p>
          )}
        </div>
      )}
    </Popover>
  );
}
