// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function GrammarViewTracker({ lessonId }: { lessonId: string }) {
  const router = useRouter();

  useEffect(() => {
    let active = true;
    void fetch(`/api/grammar/${encodeURIComponent(lessonId)}/viewed`, { method: "POST" })
      .then(response => {
        if (active && response.ok) router.refresh();
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [lessonId, router]);

  return null;
}
