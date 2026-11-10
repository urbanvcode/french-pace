"use client";

import PageWash from "@/components/ui/PageWash";
import { useTutorBackdrop } from "@/lib/tutor/look";
import TutorSurface from "./TutorSurface";
import s from "./TutorPage.module.css";

/** The tutor as a full page, over the flag wash: it belongs to no one competence. */
export default function TutorPage() {
  const [backdrop] = useTutorBackdrop();
  return (
    <div className={s.root} data-tutor-page>
      {backdrop === "wash" && <PageWash />}
      <TutorSurface form="full" />
    </div>
  );
}
