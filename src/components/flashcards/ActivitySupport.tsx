// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import dynamic from "next/dynamic";
import { SeriesOverlay } from "@/components/vocabulary/SeriesDialog";
import ActivityResourcePreview from "./ActivityResourcePreview";

/** The lesson's code is only read when a lesson opens. */
const StudioLessonOverlay = dynamic(() => import("@/components/grammar-lab/StudioViewer").then((module) => module.StudioLessonOverlay));

/** What « Voir la série » and « Voir la leçon complète » open: always over the exercise. */
export default function ActivitySupport({
  skill,
  support,
  onClose,
}: {
  skill: string;
  support: { id: string; title: string; href: string; open: boolean };
  onClose: () => void;
}) {
  if (skill === "vocabulary") return <SeriesOverlay id={support.id} title={support.title} open={support.open} onClose={onClose} />;
  const lesson = new URLSearchParams(support.href.split("?")[1]).get("lesson");
  return lesson ? (
    <StudioLessonOverlay id={lesson} title={support.title} open={support.open} onClose={onClose} />
  ) : (
    <ActivityResourcePreview href={support.href} title={support.title} open={support.open} onClose={onClose} />
  );
}
