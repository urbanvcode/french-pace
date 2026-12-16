// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { LoadingRow } from "@/components/ui/Progress";
import PageNotice from "@/components/ui/PageNotice";
import type { LessonSkill } from "./LessonCreator";

export default function OpenLessonCreator() {
  const router = useRouter();
  const search = useSearchParams();
  useEffect(() => {
    const requested = search.get("skill");
    const skill: LessonSkill =
      requested === "reading" ||
      requested === "writing" ||
      requested === "speaking"
        ? requested
        : "listening";
    const exam = search.get("exam") || undefined;
    const step = Number(search.get("step")) || 1;
    const timer = window.setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent("frenchprep:create-lesson", {
          detail: { skill, exam, step, chooseSkill: !requested },
        }),
      );
      router.replace(`/${skill}`);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [router, search]);
  return (
    <PageNotice page="import" role="status" title="Créer une leçon">
      <LoadingRow>Ouverture du créateur de leçon…</LoadingRow>
    </PageNotice>
  );
}
