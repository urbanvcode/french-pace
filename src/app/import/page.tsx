// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { Suspense } from "react";
import { LoadingRow } from "@/components/ui/Progress";
import PageNotice from "@/components/ui/PageNotice";
import OpenLessonCreator from "@/components/lesson-creator/OpenLessonCreator";

export default function ImportLesson() {
  return <Suspense fallback={<PageNotice page="import" role="status" title="Créer une leçon"><LoadingRow>Ouverture du créateur de leçon…</LoadingRow></PageNotice>}><OpenLessonCreator /></Suspense>;
}
