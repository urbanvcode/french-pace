// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import {
  BookOpen,
  Files,
  ListChecks,
  Focus,
  Timer,
  Layers,
  Mail,
  Type,
  TextCursorInput,
  LayoutGrid,
  ChartLine,
  Briefcase,
  Newspaper,
} from "lucide-react";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { ConfirmIcon } from "@/components/ui/icons";
import { taskTypes, taskLabels, type ExamConfig } from "@/lib/reading-exam";
import styles from "./ReadingExamOptions.module.css";

export type ReadingFormatOptions = {
  format: "passage" | "exam";
  scope: ExamConfig["scope"];
  focus: ExamConfig["focus"];
};
export const defaultReadingOptions: ReadingFormatOptions = {
  format: "passage",
  scope: "short",
  focus: "everyday",
};
const taskIcons = {
  everyday: Mail,
  sentence_cloze: Type,
  text_cloze: TextCursorInput,
  comparison: LayoutGrid,
  graph: ChartLine,
  professional: Briefcase,
  press: Newspaper,
};

export default function ReadingExamOptions({
  value,
  onChange,
  exam,
  disabled = false,
}: {
  value: ReadingFormatOptions;
  onChange: (value: ReadingFormatOptions) => void;
  exam: string;
  disabled?: boolean;
}) {
  return (
    <div className={styles.options}>
      <fieldset disabled={disabled} className={styles.group}>
        <legend>Format de lecture</legend>
        <p className={styles.hint}>
          Un texte à explorer ou une série de documents à comprendre.
        </p>
        <div className={styles.formats}>
          {(
            [
              {
                id: "passage",
                title: "Lecture approfondie",
                detail: "Un texte, son vocabulaire et un quiz de compréhension",
                icon: BookOpen,
              },
              {
                id: "exam",
                title: "Format examen",
                detail: "Documents indépendants et tâches variées TCF / TEF",
                icon: Files,
              },
            ] as const
          ).map((option) => {
            const Icon = option.icon,
              selected = value.format === option.id;
            return (
              <SurfaceButton
                type="button"
                key={option.id}
                aria-pressed={selected}
                className={[styles.card, selected ? styles.selected : ""].join(
                  " ",
                )}
                disabled={option.id === "exam" && exam === "general"}
                onClick={() => onChange({ ...value, format: option.id })}
              >
                <span className={styles.icon}>
                  <Icon size={21} />
                </span>
                <span className={styles.copy}>
                  <b>{option.title}</b>
                  <small>{option.detail}</small>
                  {option.id === "exam" && exam === "general" && (
                    <small>Choisissez un parcours TCF ou TEF.</small>
                  )}
                </span>
                <span className={styles.check}>
                  {selected && <ConfirmIcon size={13} />}
                </span>
              </SurfaceButton>
            );
          })}
        </div>
      </fieldset>
      {value.format === "exam" && (
        <>
          <fieldset disabled={disabled} className={styles.group}>
            <legend>Étendue de la série</legend>
            <div className={styles.scopes}>
              {(
                [
                  {
                    id: "short",
                    title: "Série courte",
                    count: "12",
                    detail: "questions · tâches variées",
                    icon: ListChecks,
                  },
                  {
                    id: "medium",
                    title: "Série mixte",
                    count: "20",
                    detail: "questions · davantage de pratique",
                    icon: Layers,
                  },
                  {
                    id: "targeted",
                    title: "Entraînement ciblé",
                    count: "12",
                    detail: "questions · une compétence précise",
                    icon: Focus,
                  },
                  {
                    id: "full",
                    title: "Examen complet",
                    count: exam === "tef" ? "40" : "39",
                    detail: "questions · 60 minutes",
                    icon: Timer,
                  },
                ] as const
              ).map((option) => {
                const Icon = option.icon,
                  selected = value.scope === option.id;
                return (
                  <SurfaceButton
                    type="button"
                    key={option.id}
                    aria-pressed={selected}
                    className={[
                      styles.scopeCard,
                      selected ? styles.selected : "",
                    ].join(" ")}
                    onClick={() => onChange({ ...value, scope: option.id })}
                  >
                    <span className={styles.scopeTop}>
                      <Icon size={18} />
                      <span className={styles.check}>
                        {selected && <ConfirmIcon size={13} />}
                      </span>
                    </span>
                    <b>{option.title}</b>
                    <strong>{option.count}</strong>
                    <small>{option.detail}</small>
                  </SurfaceButton>
                );
              })}
            </div>
          </fieldset>
          {value.scope === "targeted" && (
            <fieldset disabled={disabled} className={styles.group}>
              <legend>Compétence à travailler</legend>
              <div className={styles.tasks}>
                {taskTypes
                  .filter(
                    (type) =>
                      exam === "tef" ||
                      ["everyday", "professional", "press"].includes(type),
                  )
                  .map((type) => {
                    const Icon = taskIcons[type],
                      selected = value.focus === type;
                    return (
                      <SurfaceButton
                        type="button"
                        key={type}
                        aria-pressed={selected}
                        className={[
                          styles.task,
                          selected ? styles.selected : "",
                        ].join(" ")}
                        onClick={() => onChange({ ...value, focus: type })}
                      >
                        <Icon size={17} />
                        <span>{taskLabels[type]}</span>
                        {selected && <ConfirmIcon size={14} />}
                      </SurfaceButton>
                    );
                  })}
              </div>
            </fieldset>
          )}
          <div className={styles.note}>
            <BookOpen size={17} />
            <p>
              Quatre choix par question. Survol et menu des mots disponibles
              dans tous les modes. La pratique accompagnée ou la simulation se
              choisit après la création.
              {value.scope === "full" &&
                " Difficulté progressive sur plusieurs niveaux."}
            </p>
          </div>
        </>
      )}
    </div>
  );
}
