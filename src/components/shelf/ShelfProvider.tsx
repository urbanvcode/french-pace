// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState, type ReactNode } from "react";
import { MarkLook } from "@/components/ui/ActivityMarks";
import { readMarkLook, subscribeMarkLook, type MarkLookName } from "@/lib/mark-look";

/** How the app's marks are drawn, as chosen in Réglages. The row itself is Row.tsx. */
export default function ShelfProvider({ children }: { children: ReactNode }) {
  const [look, setLook] = useState<MarkLookName>("lottie");
  useEffect(() => {
    setLook(readMarkLook());
    return subscribeMarkLook(setLook);
  }, []);
  return <MarkLook.Provider value={look}>{children}</MarkLook.Provider>;
}
