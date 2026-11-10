"use client";
import type { CSSProperties } from "react";
import type { LucideIcon } from "lucide-react";
import { ProgressBar } from "@/components/ui/Progress";
import SectionHeading, { RowMark } from "@/components/ui/SectionHeading";
import SurfaceButton from "@/components/ui/SurfaceButton";
import {
  AddIcon,
  ChartIcon,
  CompareIcon,
  EverydayDocumentIcon,
  NewsIcon,
  ProfessionalDocumentIcon,
  SentenceClozeIcon,
  TaskIcon,
  TextClozeIcon,
  iconSize,
} from "@/components/ui/icons";
import { taskLabels, type TaskType } from "@/lib/reading-exam";
import s from "./TaskBreakdown.module.css";

const taskIcons: Record<TaskType, LucideIcon> = {
  everyday: EverydayDocumentIcon,
  sentence_cloze: SentenceClozeIcon,
  text_cloze: TextClozeIcon,
  comparison: CompareIcon,
  graph: ChartIcon,
  professional: ProfessionalDocumentIcon,
  press: NewsIcon,
};

/**
 * A finished reading series, task by task (quiz results catch-up): each kind of task as a glass card
 * with its own mark, how many were right as a bar in the reading colour, and a round button in that
 * colour. The whole card creates a targeted training on that task.
 */
export default function TaskBreakdown({
  breakdown,
  onTrain,
}: {
  breakdown: Record<string, { correct: number; total: number }>;
  onTrain: (type: TaskType) => void;
}) {
  const entries = Object.entries(breakdown) as [TaskType, { correct: number; total: number }][];
  if (!entries.length) return null;
  return (
    <section className={s.breakdown} aria-labelledby="task-breakdown-title" data-task-breakdown>
      <SectionHeading icon={TaskIcon} tone="reading" className={s.title}>
        <span id="task-breakdown-title">Par type de tâche : créer un entraînement ciblé</span>
      </SectionHeading>
      <ul className={s.grid}>
        {entries.map(([type, value], order) => {
          const label = taskLabels[type] ?? type;
          const Icon = taskIcons[type] ?? TaskIcon;
          const all = value.total > 0 && value.correct === value.total;
          return (
            <li key={type} className="motion-enter" style={{ "--motion-order": order } as CSSProperties}>
              <SurfaceButton
                className={`material-panel ${s.card}`}
                onClick={() => onTrain(type)}
                aria-label={`Créer un entraînement ciblé : ${label}, ${value.correct} sur ${value.total} bonnes réponses`}
                data-tint="reading"
                data-task-type={type}
                data-all-right={all || undefined}
              >
                <RowMark icon={Icon} tone="reading" />
                <span className={s.copy}>
                  <span className={s.name}>{label}</span>
                  <span className={s.count}>
                    {value.correct} sur {value.total} bonnes réponses
                  </span>
                  <ProgressBar
                    arrive
                    value={value.correct}
                    max={value.total}
                    label={`${label} : ${value.correct} sur ${value.total}`}
                    colour="var(--skill-reading)"
                    className={s.bar}
                  />
                </span>
                <span className={s.go} aria-hidden="true">
                  <AddIcon size={iconSize.md} />
                </span>
              </SurfaceButton>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
