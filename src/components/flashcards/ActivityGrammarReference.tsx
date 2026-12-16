// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { BookOpen, ChevronDown } from "lucide-react";
import SurfaceButton from "@/components/ui/SurfaceButton";
import s from "./ScheduledActivities.module.css";

type Lesson = { id: string; title: string; levels?: string[] };

export default function ActivityGrammarReference({
  lessons,
  selectedId,
  busy,
  onOpen,
}: {
  lessons: Lesson[];
  selectedId?: string;
  busy: boolean;
  onOpen: (id: string) => void;
}) {
  const selected = lessons.find((lesson) => lesson.id === selectedId);
  return (
    <details className={s.grammarReference}>
      <summary>
        <BookOpen size={18} />
        <span>
          <strong>Leçon de référence</strong>
          <small>
            {selected?.title ||
              `${lessons.length} leçon${lessons.length > 1 ? "s" : ""} enregistrée${lessons.length > 1 ? "s" : ""}`}
          </small>
        </span>
        <ChevronDown size={17} className={s.referenceChevron} />
      </summary>
      <div className={s.referenceLessons}>
        {lessons.map((lesson) => (
          <SurfaceButton
            key={lesson.id}
            type="button"
            disabled={busy}
            onClick={(event) => {
              event.currentTarget.closest("details")?.removeAttribute("open");
              onOpen(lesson.id);
            }}
          >
            <BookOpen size={15} />
            <span>{lesson.title}</span>
            <small>{lesson.levels?.join(" · ")}</small>
          </SurfaceButton>
        ))}
      </div>
    </details>
  );
}
