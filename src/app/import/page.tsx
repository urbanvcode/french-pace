import { Suspense } from "react";
import OpenLessonCreator from "@/components/lesson-creator/OpenLessonCreator";

export default function ImportLesson() {
  return <Suspense fallback={<div className="empty"><h2>Ouverture du créateur de leçon…</h2></div>}><OpenLessonCreator /></Suspense>;
}
