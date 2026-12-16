// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import TutorSurface from "./TutorSurface";
import s from "./TutorPage.module.css";

/** The tutor as a full page: a plain chat, with the flag colours only on a new chat's start. */
export default function TutorPage() {
  return (
    <div className={s.root} data-tutor-page>
      <TutorSurface form="full" />
    </div>
  );
}
