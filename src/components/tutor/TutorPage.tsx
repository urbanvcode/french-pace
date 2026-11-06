"use client";

import TutorSurface from "./TutorSurface";
import s from "./TutorPage.module.css";

/** The tutor as a full page, in direction A · Le fil: one conversation column. */
export default function TutorPage() {
  return (
    <div className={s.root} data-tutor-page>
      <TutorSurface form="full" />
    </div>
  );
}
