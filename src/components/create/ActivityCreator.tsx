// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import type { SkillId } from "@/lib/skill-appearance";
import { CREATE_ACTIVITY_EVENT } from "./events";

const OnDemandActivity = dynamic(() => import("@/components/flashcards/OnDemandActivity"), { ssr: false });

/** One creator for the whole app, beside the lesson's: any page opens it with `openCreator("activity")`. */
export default function ActivityCreator() {
  const [asked, setAsked] = useState<{ id: number; skill?: SkillId } | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<{ skill?: SkillId }>).detail;
      // Each opening is a fresh one.
      setAsked((previous) => ({ id: (previous?.id ?? 0) + 1, skill: detail?.skill }));
      setOpen(true);
    };
    window.addEventListener(CREATE_ACTIVITY_EVENT, listener);
    return () => window.removeEventListener(CREATE_ACTIVITY_EVENT, listener);
  }, []);
  if (!asked) return null;
  return <OnDemandActivity key={asked.id} open={open} initialSkill={asked.skill} onClose={() => setOpen(false)} />;
}
