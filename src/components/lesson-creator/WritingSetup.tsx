// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { LucideIcon } from "lucide-react";
import { ArgumentIcon, CompareIcon, MessageTaskIcon, StoryTaskIcon, SummaryTaskIcon, iconSize } from "@/components/ui/icons";
import { writingBounds } from "@/lib/generated-content";
import { commonThemes, taskChoice, writingTasks, type Exam } from "./catalog";
import { facts } from "./draft";
import { Option, Options, examFormatQuestion, examQuestion, levelQuestion, themeQuestion, type Question, type SetupContext } from "./SkillSetup";

const taskIcons: Record<string, LucideIcon> = {
  "tcf:task1": MessageTaskIcon,
  "tcf:task2": StoryTaskIcon,
  "tcf:task3": CompareIcon,
  "tef:sectionA": StoryTaskIcon,
  "tef:sectionB": ArgumentIcon,
  "general:opinion": ArgumentIcon,
  "general:email": MessageTaskIcon,
  "general:summary": SummaryTaskIcon,
};

/** How long the text is: a range, or a minimum when the exam sets only that. */
export function wordsOf(exam: string, task: string) {
  const bounds = writingBounds(exam, task);
  const range = bounds.max ? `${bounds.min}–${bounds.max} mots` : `${bounds.min} mots minimum`;
  // Without an exam, the range is a guide to practise with, not a rule.
  return exam === "general" ? `${range}, fourchette de pratique` : range;
}

/** Expression écrite: one task with its length and criteria, or the whole exam. */
export function writingSetup(ctx: SetupContext): Question[] {
  const { draft: d } = ctx;
  const f = facts(d);
  const questions: Question[] = [examQuestion(ctx)];
  if (d.exam !== "general") questions.push(examFormatQuestion(ctx));
  if (!f.competencyExam) {
    const chosen = taskChoice("writing", d.exam, d.task);
    const Icon = taskIcons[`${d.exam}:${d.task}`] || ArgumentIcon;
    questions.push({
      id: "task",
      title: "Quel type d’écrit ?",
      name: "Épreuve choisie",
      answer: chosen ? `${chosen.label} · ${chosen.name}` : d.task,
      detail: wordsOf(d.exam, d.task),
      mark: <Icon size={iconSize.md} aria-hidden="true" />,
      body: (
        <Options label="Type d’exercice d’écriture">
          {writingTasks[d.exam as Exam].map((task) => (
            <Option
              key={task.id}
              icon={taskIcons[`${d.exam}:${task.id}`]}
              name={`${task.label} · ${task.name}`}
              hint={`${wordsOf(d.exam, task.id)}${task.minutes ? ` · ${task.minutes} min` : ""} · ${task.hint}`}
              selected={d.task === task.id}
              onClick={() => ctx.pick({ task: task.id })}
            />
          ))}
        </Options>
      ),
    });
  }
  if (!f.fullExam) questions.push(levelQuestion(ctx));
  if (!f.competencyExam) questions.push(themeQuestion(ctx, commonThemes.writing));
  return questions;
}
