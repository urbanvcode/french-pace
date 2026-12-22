// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { CSSProperties, MouseEvent } from "react";
import { useRouter } from "next/navigation";
import ActivityTags from "./ActivityTags";
import ControlButton from "@/components/ui/ControlButton";
import SkillDrawing from "@/components/ui/SkillDrawing";
import TickRing from "@/components/ui/TickRing";
import { iconSize } from "@/components/ui/icons";
import { skillIcons } from "@/components/ui/skill-icons";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { stageLabels } from "@/lib/schedule/engine";
import { formatMinutes } from "@/lib/schedule/planner";
import { studentActivityCopy } from "@/lib/schedule/student-copy";
import { skillColors, skills, type SkillId } from "@/lib/skill-appearance";
import { ActivityTools, FILL, WORDS, actions, cardState, type ActivityTask, type CardSave } from "./ActivityCard";
import s from "./ActivityRow.module.css";

const hour = (value: string) => new Date(value).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

/**
 * One activity on one line: its card, laid flat. Its drawing, its competence and its name, then the tick
 * and the way in, coloured as far as it is done. Its day is the heading above, so it is only said where there is none.
 */
export default function ActivityRow({ task, today, pending, next = false, date, href, onToggle, onDelete, save }: { task: ActivityTask; today: string; pending: boolean; next?: boolean; date?: string; href: string; onToggle: () => void; onDelete?: () => void; save?: CardSave }) {
  const router = useRouter();
  const a = task.activity;
  const skill = (a.skill in skills ? a.skill : "reading") as SkillId;
  const { heading } = studentActivityCopy(a);
  const state = cardState(task, today);
  const { label, icon: ActionIcon } = actions[state];
  const Icon = skillIcons[skill];
  const word = state === "done" && task.checkedAt ? `Finie à ${hour(task.checkedAt)}` : (WORDS[state] ?? (next ? "À suivre" : ""));
  const about = [a.learningStage && stageLabels[a.learningStage], a.cefrLevel, formatMinutes(a.minutes), date].filter(Boolean).join(" · ");
  const toggleLabel = a.checked ? "Marquer comme non terminée" : "Marquer comme terminée";
  const run = state === "answered" ? onToggle : () => router.push(href);
  return (
    <article
      id={`activity-row-${task.scheduleId}-${a.id}${task.savedAttemptId ? `-${task.savedAttemptId}` : ""}`}
      className={s.row}
      style={{ "--tone": skillColors[skill] } as CSSProperties}
      data-skill={skill}
      data-state={state}
      data-fill={FILL[state]}
      data-next={next || undefined}
      data-custom={task.custom || undefined}
      aria-label={heading}
      onClick={(event: MouseEvent) => {
        if ((event.target as Element).closest("button,a,.interactive-word,.global-word-menu") || window.getSelection()?.toString().trim()) return;
        router.push(href);
      }}
    >
      <span className={s.picture} aria-hidden="true">
        <SkillDrawing skill={skill} />
      </span>
      <div className={s.text}>
        <span className={s.sign}>
          <Icon size={iconSize.sm} aria-hidden="true" /> {skills[skill].shortLabel}
        </span>
        <h3>
          <InteractiveText text={heading} />
        </h3>
        <p>
          <span>{about}</span>
          <ActivityTags task={task} />
        </p>
      </div>
      {word && <em>{word}</em>}
      <span className={s.more}>
        <ActivityTools task={task} pending={pending} save={save} onDelete={onDelete} />
      </span>
      <TickRing checked={!!a.checked} tooltip={toggleLabel} label={`${toggleLabel} : ${heading}`} disabled={pending} onToggle={onToggle} />
      <ControlButton variant="icon" size="row" className={s.go} tooltip={label} aria-label={`${label} : ${heading}`} disabled={state === "answered" && pending} onClick={run}>
        <ActionIcon size={iconSize.md} aria-hidden="true" />
      </ControlButton>
    </article>
  );
}
