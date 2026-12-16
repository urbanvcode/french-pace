// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState } from "react";
import ControlButton from "@/components/ui/ControlButton";
import TickBloom from "@/components/ui/TickBloom";
import { AddToTodayIcon, CorrectIcon, PlayIcon, RestartIcon, iconSize } from "@/components/ui/icons";
import SkillMark from "@/components/ui/SkillMark";
import SurfaceButton from "@/components/ui/SurfaceButton";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { formatMinutes, type Activity } from "@/lib/schedule/planner";
import { skills, type SkillId } from "@/lib/skill-appearance";
import s from "./DayRow.module.css";

/** Goes on the row's own element, which ActivityBoard owns because a click on it opens the details. */
export const dayRowClass = s.row;

/**
 * One line of the home page's schedule: a ring to tick, the title, the time. The next activity is
 * larger and opens to show « Commencer ». Starting and the details stay in ActivityBoard, so the
 * home and the Planifier can't drift apart.
 */
export default function DayRow({
  activity,
  heading,
  skillLabel,
  next,
  launch,
  pending,
  onDetails,
  onLaunch,
  onToggle,
  onAddToday,
}: {
  activity: Activity;
  heading: string;
  skillLabel: string;
  next: boolean;
  launch: { resumed: boolean; label: string };
  pending?: boolean;
  onDetails: () => void;
  onLaunch: () => void;
  onToggle?: () => void;
  /** « À rattraper »: moves this missed activity into today's session. */
  onAddToday?: () => void;
}) {
  const skill = (activity.skill in skills ? activity.skill : "reading") as SkillId;
  const minutes = formatMinutes(activity.minutes);
  // The tick blooms when the activity becomes done, which is after a save that worked.
  const [blooms, setBlooms] = useState(0);
  const wasChecked = useRef(!!activity.checked);
  useEffect(() => {
    if (activity.checked && !wasChecked.current) setBlooms((count) => count + 1);
    wasChecked.current = !!activity.checked;
  }, [activity.checked]);
  return (
    <>
      {onToggle && (
        <span className={s.tickPlace}>
          <ControlButton
            variant="icon"
            className={s.tick}
            tooltip={activity.checked ? "Annuler la validation" : "Valider après votre pratique"}
            aria-label={`${activity.checked ? "Décocher" : "Terminer"} : ${activity.title}`}
            aria-pressed={!!activity.checked}
            disabled={pending}
            onClick={onToggle}
          >
            <CorrectIcon size={iconSize.md} className={activity.checked ? "motion-mark" : ""} />
          </ControlButton>
          <TickBloom trigger={blooms} />
        </span>
      )}
      <div className={s.body}>
        <SurfaceButton
          className={s.title}
          aria-label={`Voir les consignes : ${activity.title}`}
          title={activity.title}
          onClick={(event) => {
            // A word in the title opens its own menu, not the details.
            if ((event.target as Element).closest(".global-word-menu,.interactive-word")) return;
            onDetails();
          }}
        >
          <InteractiveText text={heading} />
        </SurfaceButton>
        <div className={s.more}>
          <div className={s.moreInner}>
            <span className={s.meta}>
              <SkillMark skill={skill} size="sm" />
              {skillLabel}
              {activity.cefrLevel ? ` · ${activity.cefrLevel}` : ""} · {minutes}
            </span>
            <ControlButton
              variant="primary"
              size="row"
              tabIndex={next ? undefined : -1}
              icon={
                launch.resumed ? <RestartIcon size={iconSize.md} /> : <PlayIcon size={iconSize.md} />
              }
              aria-label={`${launch.resumed ? "Reprendre" : "Commencer"} : ${activity.title}`}
              onClick={onLaunch}
            >
              {launch.resumed ? "Reprendre" : "Commencer"}
            </ControlButton>
          </div>
        </div>
      </div>
      {!next && (
        <div className={s.side}>
          {onAddToday && (
            <ControlButton
              variant="icon"
              className={s.start}
              tooltip="Ajouter à aujourd’hui"
              aria-label={`Ajouter à aujourd’hui : ${activity.title}`}
              disabled={pending}
              onClick={onAddToday}
            >
              <AddToTodayIcon size={iconSize.md} />
            </ControlButton>
          )}
          <ControlButton
            variant="icon"
            className={s.start}
            tooltip={launch.label}
            aria-label={`${launch.label} : ${activity.title}`}
            onClick={onLaunch}
          >
            {launch.resumed ? <RestartIcon size={iconSize.md} /> : <PlayIcon size={iconSize.md} />}
          </ControlButton>
          <span className={s.time}>
            <SkillMark skill={skill} size="sm" title={skillLabel} />
            {minutes}
          </span>
        </div>
      )}
    </>
  );
}
