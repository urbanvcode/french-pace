// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { CSSProperties, MouseEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Badge from "@/components/ui/Badge";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import RingMeter from "@/components/ui/RingMeter";
import SkillMark from "@/components/ui/SkillMark";
import Surface from "@/components/ui/Surface";
import t from "@/components/ui/Type.module.css";
import {
  ContinueIcon,
  DateIcon,
  DeleteIcon,
  DurationIcon,
  PlayIcon,
  QuestionsIcon,
  ReportIcon,
  SelectedIcon,
  iconSize,
} from "@/components/ui/icons";
import { skillIcons } from "@/components/ui/skill-icons";
import { skills } from "@/lib/skill-appearance";
import type { ExamSetRow } from "@/lib/server/exam-overview";
import { attemptShare, examLabel, shortDate } from "./exam-overview-format";
import s from "./ExamSetCard.module.css";

/** The grid the cards sit in, so its spacing lives with the card. */
export const examSetGrid = s.grid;

/**
 * One exam set (13.9), in the Activités card's manner (12.15): its competence gives it its identity
 * (the panel's tint, the SkillMark, the competence's icon large and faint in a corner). The name leads;
 * the exam and format sit above it, its size, time and date below. The foot shows the last finished
 * attempt's score as a ring and how many were finished. One round action (start, or take up the open
 * attempt); the last bilan and delete wait in a capsule shown on hover and focus. In selection mode the
 * level badge gives way to a selection button and a click on the card selects it.
 */
export default function ExamSetCard({
  set,
  order,
  selecting,
  selected,
  onSelect,
  onDelete,
  busy,
}: {
  set: ExamSetRow;
  order: number;
  selecting: boolean;
  selected: boolean;
  onSelect: () => void;
  onDelete: () => void;
  busy: boolean;
}) {
  const router = useRouter();
  const Motif = skillIcons[set.skill];
  const share = attemptShare(set.last);
  const open = set.open ? set.open.href : set.href;
  const action = set.open ? { label: "Reprendre", Icon: ContinueIcon } : { label: "Commencer", Icon: PlayIcon };
  return (
    // The arrival is on the wrapper: motion-enter's fill holds a transform that would cancel the lift.
    <div className={`${s.place} motion-enter`} style={{ "--motion-order": Math.min(order, 11) } as CSSProperties}>
      <Surface
        as="article"
        material="panel"
        padding="none"
        tint={set.skill}
        className={`${s.card} motion-lift`}
        data-skill={set.skill}
        data-state={set.open ? "progress" : undefined}
        data-selected={selected || undefined}
        data-exam-set={set.id}
        aria-label={set.title}
        onClick={(event: MouseEvent) => {
          const target = event.target as Element;
          if (target.closest("button,a") || window.getSelection()?.toString().trim()) return;
          if (selecting) onSelect();
          else router.push(set.href);
        }}
      >
        <Motif className={s.motif} aria-hidden="true" />
        <div className={s.top}>
          <SkillMark skill={set.skill} size="md" />
          <span className={s.kind}>
            <span className={t.label}>{examLabel(set.exam)}</span>
            <span className={t.meta}>
              {skills[set.skill].shortLabel} · {set.scopeLabel}
            </span>
          </span>
          <span className={s.corner}>
            {selecting ? (
              <ControlButton
                variant="icon"
                className={selected ? s.chosen : undefined}
                tooltip={selected ? "Retirer de la sélection" : "Sélectionner"}
                aria-label={`${selected ? "Retirer de la sélection" : "Sélectionner"} : ${set.title}`}
                aria-pressed={selected}
                onClick={onSelect}
              >
                <SelectedIcon size={iconSize.md} />
              </ControlButton>
            ) : (
              <Badge>{set.level}</Badge>
            )}
          </span>
        </div>
        <h3 className={`${t.panelTitle} ${s.name}`}>
          <Link href={set.href} className={s.nameLink}>
            {set.title}
          </Link>
        </h3>
        <span className={`${t.meta} ${s.marks}`}>
          <span className={s.markItem}>
            <QuestionsIcon size={iconSize.sm} aria-hidden="true" />
            {set.size}
          </span>
          {set.minutes && (
            <span className={s.markItem}>
              <DurationIcon size={iconSize.sm} aria-hidden="true" />
              {set.minutes} min
            </span>
          )}
          <span className={s.markItem}>
            <DateIcon size={iconSize.sm} aria-hidden="true" />
            {shortDate(set.date)}
          </span>
        </span>
        <footer className={s.foot}>
          <span className={s.last}>
            {share !== null && (
              <RingMeter share={share} tone={set.skill} size="sm">
                {Math.round(share * 100)}%
              </RingMeter>
            )}
            <span className={t.meta}>
              {set.attempts === 0
                ? "Pas encore tentée"
                : `${set.completed} sur ${set.attempts} ${set.attempts > 1 ? "tentatives terminées" : "tentative terminée"}`}
            </span>
          </span>
          <span className={s.actions}>
            {!selecting && (
              <ControlGroup className={s.more} aria-label={`Outils : ${set.title}`}>
                {set.last && (
                  <ControlButton
                    variant="icon"
                    tooltip="Voir le dernier bilan"
                    aria-label={`Voir le dernier bilan : ${set.title}`}
                    onClick={() => router.push(set.last!.href)}
                  >
                    <ReportIcon size={iconSize.md} />
                  </ControlButton>
                )}
                <ControlButton
                  variant="icon"
                  danger
                  disabled={busy}
                  tooltip="Supprimer la série"
                  aria-label={`Supprimer la série : ${set.title}`}
                  onClick={onDelete}
                >
                  <DeleteIcon size={iconSize.md} />
                </ControlButton>
              </ControlGroup>
            )}
            <ControlButton
              variant="icon"
              size="row"
              className={s.go}
              tooltip={action.label}
              aria-label={`${action.label} : ${set.title}`}
              onClick={() => router.push(open)}
            >
              <action.Icon size={iconSize.md} />
            </ControlButton>
          </span>
        </footer>
      </Surface>
    </div>
  );
}
