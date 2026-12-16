// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { CSSProperties, ReactNode } from "react";
import Badge from "@/components/ui/Badge";
import Chip, { ChipRow } from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import { ContinueIcon, DeleteIcon, LoadingIcon, WarningIcon } from "@/components/ui/icons";
import SkillMark from "@/components/ui/SkillMark";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Surface from "@/components/ui/Surface";
import type { SkillId } from "@/lib/skill-appearance";
import { StateGraphic } from "./skill-graphics";
import s from "./HistoryList.module.css";

export type HistoryStatus = "ready" | "partial" | "running" | "failed";

export type HistoryEntry = {
  id: string;
  title: string;
  /** « Niveau B2 · 12 questions »: whatever helps tell two entries apart. */
  meta?: string;
  /** « Aujourd’hui », « Hier », « 3 novembre ». The caller formats it. */
  when?: string;
  status?: HistoryStatus;
  /** Only needed when one list mixes competences. */
  skill?: SkillId;
};

export type HistoryFilter = { id: string; label: string; count?: number };

const badges: Record<
  Exclude<HistoryStatus, "ready">,
  { tone: "neutral" | "partial" | "warn"; label: string; icon: ReactNode }
> = {
  running: {
    tone: "neutral",
    label: "En cours",
    icon: <LoadingIcon className="motion-turn" />,
  },
  partial: { tone: "partial", label: "À reprendre", icon: <WarningIcon /> },
  failed: { tone: "warn", label: "Pas abouti", icon: <WarningIcon /> },
};

/**
 * What a learner has already made in a competence, newest first as the caller orders it. The whole
 * row opens the entry; deleting is a separate round button with a tooltip. With no entries it shows
 * the shared empty illustration and one way to start.
 */
export default function HistoryList({
  skill,
  label = "Historique",
  heading,
  entries,
  onOpen,
  onRemove,
  filters,
  filter,
  onFilter,
  empty,
}: {
  /** The competence the list belongs to: colours the marks and the empty illustration. */
  skill: SkillId;
  /** What assistive technology calls the list. */
  label?: string;
  heading?: string;
  entries: HistoryEntry[];
  onOpen: (id: string) => void;
  onRemove?: (id: string) => void;
  filters?: HistoryFilter[];
  filter?: string;
  onFilter?: (id: string) => void;
  /** What to say when there is nothing yet. */
  empty: { title: string; note: string; action?: ReactNode };
}) {
  return (
    <section
      className={s.history}
      style={{ "--skill": `var(--skill-${skill})` } as CSSProperties}
      data-history-list
    >
      {(heading || (filters && filters.length > 0)) && (
        <div className={s.top}>
          {heading && <h2 className={s.heading}>{heading}</h2>}
          {filters && filters.length > 0 && (
            <ChipRow label="Filtrer l’historique" className={s.filters}>
              {filters.map((item) => (
                <Chip
                  key={item.id}
                  selected={filter === item.id}
                  count={item.count}
                  onClick={() => onFilter?.(item.id)}
                >
                  {item.label}
                </Chip>
              ))}
            </ChipRow>
          )}
        </div>
      )}

      {entries.length === 0 ? (
        <Surface padding="roomy" className={`${s.empty} motion-enter`} data-history-empty>
          <div className={s.emptyArt}>
            <StateGraphic state="empty" />
          </div>
          <div className={s.emptyText}>
            <h3 className={s.emptyTitle}>{empty.title}</h3>
            <p className={s.emptyNote}>{empty.note}</p>
            {empty.action}
          </div>
        </Surface>
      ) : (
        <ul className={s.list} aria-label={label}>
          {entries.map((entry, index) => {
            const badge =
              entry.status && entry.status !== "ready"
                ? badges[entry.status]
                : null;
            return (
              <li
                key={entry.id}
                className={`${s.entry} motion-enter`}
                style={{ "--motion-order": Math.min(index, 8) } as CSSProperties}
                data-entry={entry.id}
                data-status={entry.status ?? "ready"}
              >
                <SurfaceButton
                  className={s.open}
                  onClick={() => onOpen(entry.id)}
                >
                  <SkillMark skill={entry.skill ?? skill} size="md" />
                  <span className={s.text}>
                    <span className={s.name}>{entry.title}</span>
                    {(entry.meta || entry.when) && (
                      <span className={s.meta}>
                        {[entry.when, entry.meta].filter(Boolean).join(" · ")}
                      </span>
                    )}
                  </span>
                  {badge && (
                    <Badge tone={badge.tone} className={s.badge}>
                      {badge.icon}
                      {badge.label}
                    </Badge>
                  )}
                  <ContinueIcon size={16} className={s.go} aria-hidden="true" />
                </SurfaceButton>
                {onRemove && (
                  <ControlButton
                    variant="icon"
                    tooltip={`Supprimer : ${entry.title}`}
                    onClick={() => onRemove(entry.id)}
                  >
                    <DeleteIcon size={16} />
                  </ControlButton>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
