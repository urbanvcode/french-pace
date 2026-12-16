// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import Badge from "@/components/ui/Badge";
import SurfaceButton from "@/components/ui/SurfaceButton";
import type { CollectionWord } from "@/components/vocabulary/WordCard";
import s from "./Dashboard.module.css";
const WordCard = dynamic(() => import("@/components/vocabulary/WordCard"), {
  ssr: false,
});

/** A glance at the review: the saved words waiting longest, each opening its word card. */
export default function DueWords({ words }: { words: CollectionWord[] }) {
  const [selected, setSelected] = useState<CollectionWord | null>(null);
  if (!words.length) return null;
  return (
    <div className={s.dueWords}>
      <span className={s.dueNote}>Les plus anciens</span>
      <div className={s.dueChips}>
        {words.map((word) => (
          <SurfaceButton
            key={word.id}
            className={`${s.dueChip} motion-lift`}
            aria-label={`Ouvrir la fiche : ${word.french}`}
            title={word.english}
            onClick={() => setSelected(word)}
          >
            <Badge tone="word">{word.french}</Badge>
          </SurfaceButton>
        ))}
      </div>
      {selected &&
        createPortal(
          <WordCard
            key={selected.id}
            word={selected}
            modalOnly
            initialOpen
            onClose={() => setSelected(null)}
          />,
          document.body,
        )}
    </div>
  );
}
