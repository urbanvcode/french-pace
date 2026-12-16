// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { LucideIcon } from "lucide-react";
import { ArgumentIcon, DialogueIcon, InterviewIcon, PhoneTaskIcon, iconSize } from "@/components/ui/icons";
import { speakingTasks, speakingThemes, taskChoice, type Exam } from "./catalog";
import { facts } from "./draft";
import { Option, Options, examFormatQuestion, examQuestion, levelQuestion, themeQuestion, type Question, type SetupContext } from "./SkillSetup";

const taskIcons: Record<string, LucideIcon> = {
  "tcf:task1": InterviewIcon,
  "tcf:task2": DialogueIcon,
  "tcf:task3": ArgumentIcon,
  "tef:sectionA": PhoneTaskIcon,
  "tef:sectionB": ArgumentIcon,
  "general:dialogue": DialogueIcon,
  "general:opinion": ArgumentIcon,
};

/** Expression orale: one task with its roles and timing, or the whole exam. */
export function speakingSetup(ctx: SetupContext): Question[] {
  const { draft: d } = ctx;
  const f = facts(d);
  const questions: Question[] = [examQuestion(ctx)];
  if (d.exam !== "general") questions.push(examFormatQuestion(ctx));
  if (!f.competencyExam) {
    const chosen = taskChoice("speaking", d.exam, d.task);
    const Icon = taskIcons[`${d.exam}:${d.task}`] || DialogueIcon;
    questions.push({
      id: "task",
      title: "Quelle épreuve orale ?",
      name: "Épreuve choisie",
      answer: chosen ? `${chosen.label} · ${chosen.name}` : d.task,
      detail: chosen?.hint,
      mark: <Icon size={iconSize.md} aria-hidden="true" />,
      body: (
        <Options label="Type d’épreuve orale">
          {speakingTasks[d.exam as Exam].map((task) => (
            <Option
              key={task.id}
              icon={taskIcons[`${d.exam}:${task.id}`]}
              name={`${task.label} · ${task.name}`}
              hint={task.hint}
              selected={d.task === task.id}
              onClick={() => ctx.pick({ task: task.id })}
            />
          ))}
        </Options>
      ),
    });
  }
  if (!f.fullExam) questions.push(levelQuestion(ctx));
  if (!f.competencyExam) questions.push(themeQuestion(ctx, speakingThemes(d.exam, d.task), "Un sujet du format d’examen ?"));
  return questions;
}
