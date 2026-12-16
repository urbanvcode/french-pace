// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { lesson } from "./content";
import s from "./sample.module.css";

const selectedSentence = "Bien que la réforme séduise de nombreux salariés";

/** The page the mini window opens over. */
export default function LessonBackdrop({ docked = false }: { docked?: boolean }) {
  return (
    <article className={s.lesson} data-docked={docked || undefined} data-lesson>
      <span className={s.lessonSkill}>{lesson.skill}</span>
      <h1 className={s.lessonTitle}>{lesson.title}</h1>
      {lesson.paragraphs.map((paragraph, index) =>
        index === 1 ? (
          <p key={index}>
            <mark className={s.selected}>{selectedSentence}</mark>
            {paragraph.slice(selectedSentence.length)}
          </p>
        ) : (
          <p key={index}>{paragraph}</p>
        ),
      )}
    </article>
  );
}
