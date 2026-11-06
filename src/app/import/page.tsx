import { Suspense } from "react";
import { LoadingRow } from "@/components/ui/Progress";
import OpenLessonCreator from "@/components/lesson-creator/OpenLessonCreator";

export default function ImportLesson() {
  return <Suspense fallback={<LoadingRow>Ouverture du créateur de leçon…</LoadingRow>}><OpenLessonCreator /></Suspense>;
}
