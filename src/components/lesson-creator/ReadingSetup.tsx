// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { LucideIcon } from "lucide-react";
import {
  ActivityListIcon,
  ChartIcon,
  CompareIcon,
  ExamIcon,
  FocusTaskIcon,
  ImmersiveIcon,
  LessonIcon,
  MessageTaskIcon,
  NewsIcon,
  QuestionsIcon,
  ReadingSheetIcon,
  SentenceGapIcon,
  TextGapIcon,
  TopicWorkIcon,
  iconSize,
} from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import { taskLabels, taskTypes, type TaskType } from "@/lib/reading-exam";
import { commonThemes, readingLengths } from "./catalog";
import { facts } from "./draft";
import {
  Option,
  Options,
  depthQuestion,
  examQuestion,
  levelQuestion,
  originQuestion,
  sourceQuestion,
  themeQuestion,
  type Question,
  type SetupContext,
} from "./SkillSetup";

const focusIcons: Record<TaskType, LucideIcon> = {
  everyday: MessageTaskIcon,
  sentence_cloze: SentenceGapIcon,
  text_cloze: TextGapIcon,
  comparison: CompareIcon,
  graph: ChartIcon,
  professional: TopicWorkIcon,
  press: NewsIcon,
};
const lengthIcons: Record<string, LucideIcon> = { standard: ReadingSheetIcon, long: LessonIcon, intense: ImmersiveIcon };
const md = (Icon: LucideIcon) => <Icon size={iconSize.md} aria-hidden="true" />;

/** Compréhension écrite: a text to explore or exam documents made for you, or your own text. */
export function readingSetup(ctx: SetupContext): Question[] {
  const { draft: d } = ctx;
  const f = facts(d);
  const options = d.readingOptions;
  const setOptions = (patch: Partial<typeof options>, move = true) =>
    (move ? ctx.pick : ctx.set)({ readingOptions: { ...options, ...patch } });
  const questions: Question[] = [
    examQuestion(ctx),
    originQuestion(ctx, { name: "Créé pour vous", hint: "Un texte original ou une série au format de l’examen" }),
  ];
  if (!f.ai) questions.push(sourceQuestion(ctx));
  if (f.ai) {
    const exam = options.format === "exam";
    questions.push({
      id: "format",
      title: "Quel format de lecture ?",
      name: "Format de lecture",
      answer: exam ? "Format examen" : "Lecture approfondie",
      detail: exam ? "Documents indépendants et tâches variées TCF / TEF" : "Un texte, son vocabulaire et un quiz de compréhension",
      mark: md(exam ? ExamIcon : ReadingSheetIcon),
      body: (
        <Options label="Format de lecture" columns={2}>
          <Option icon={ReadingSheetIcon} name="Lecture approfondie" hint="Un texte, son vocabulaire et un quiz de compréhension" selected={!exam} onClick={() => setOptions({ format: "passage" })} />
          <Option
            icon={ExamIcon}
            name="Format examen"
            hint={d.exam === "general" ? "Choisissez un parcours TCF ou TEF." : "Documents indépendants et tâches variées TCF / TEF"}
            selected={exam}
            disabled={d.exam === "general"}
            onClick={() => setOptions({ format: "exam" })}
          />
        </Options>
      ),
    });
    if (exam) {
      const scopes = [
        { id: "short", name: "Série courte", hint: "12 questions · tâches variées", icon: QuestionsIcon },
        { id: "medium", name: "Série mixte", hint: "20 questions · davantage de pratique", icon: ActivityListIcon },
        { id: "targeted", name: "Entraînement ciblé", hint: "12 questions · une compétence précise", icon: FocusTaskIcon },
        { id: "full", name: "Examen complet", hint: `${d.exam === "tef" ? 40 : 39} questions · 60 minutes`, icon: ExamIcon },
      ] as const;
      const scope = scopes.find((item) => item.id === options.scope) || scopes[0];
      questions.push({
        id: "scope",
        title: "Quelle étendue ?",
        name: "Étendue de la série",
        answer: scope.name,
        detail: scope.hint,
        mark: md(scope.icon),
        body: (
          <>
            <Options label="Étendue de la série" columns={2}>
              {scopes.map((item) => (
                <Option key={item.id} icon={item.icon} name={item.name} hint={item.hint} selected={options.scope === item.id} onClick={() => setOptions({ scope: item.id })} />
              ))}
            </Options>
            <span className={t.meta}>
              Quatre choix par question. Survol et menu des mots disponibles dans tous les modes. La pratique accompagnée ou la
              simulation se choisit après la création.
            </span>
          </>
        ),
      });
      if (options.scope === "targeted") {
        const kinds = taskTypes.filter((type) => d.exam === "tef" || ["everyday", "professional", "press"].includes(type));
        questions.push({
          id: "focus",
          title: "Quelle compétence travailler ?",
          name: "Compétence ciblée",
          answer: taskLabels[options.focus],
          mark: md(focusIcons[options.focus]),
          body: (
            <Options label="Compétence à travailler" columns={2}>
              {kinds.map((type) => (
                <Option key={type} icon={focusIcons[type]} name={taskLabels[type]} selected={options.focus === type} onClick={() => setOptions({ focus: type })} />
              ))}
            </Options>
          ),
        });
      }
    } else {
      const length = readingLengths.find((item) => item.id === d.length) || readingLengths[0];
      questions.push({
        id: "length",
        title: "Quelle profondeur de lecture ?",
        name: "Profondeur",
        answer: length.name,
        detail: length.hint,
        mark: md(lengthIcons[length.id]),
        body: (
          <>
            <Options label="Profondeur de lecture" columns={3}>
              {readingLengths.map((item) => (
                <Option key={item.id} icon={lengthIcons[item.id]} name={item.name} hint={item.hint} selected={d.length === item.id} onClick={() => ctx.pick({ length: item.id })} />
              ))}
            </Options>
            <span className={t.meta}>Une lecture plus longue permet davantage d’inférences et de vocabulaire.</span>
          </>
        ),
      });
    }
  }
  if (!f.fullExam) questions.push(levelQuestion(ctx, f.readingExam ? "Quel niveau d’entraînement ?" : undefined));
  if (f.ai && !f.fullExam) questions.push(themeQuestion(ctx, commonThemes.reading));
  if (f.quizShown) questions.push(depthQuestion(ctx));
  return questions;
}
