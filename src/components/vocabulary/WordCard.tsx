// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { CollectionWord } from "@/lib/word-card-data";
import { refreshWords } from "@/lib/word-changes";
import type { WordForm } from "./WordFormAnalysis";
import Fiche from "./words/Fiche";
import MiniCard from "./words/MiniCard";
import { toWord, type Word } from "./words/model";

export type { CollectionWord } from "@/lib/word-card-data";
export type WordCardProps = {
  word: CollectionWord;
  /** The card alone, with no tile behind it. */
  modalOnly?: boolean;
  initialOpen?: boolean;
  formAnalysis?: WordForm | null;
  onClose?: () => void;
  onTagClick?: (tag: string) => void;
};

/** A saved word: its mini card, and the word card (`Fiche`) it opens. */
export default function WordCard({ word, modalOnly = false, initialOpen = false, formAnalysis, onClose, onTagClick }: WordCardProps) {
  const router = useRouter();
  const [open, setOpen] = useState(initialOpen);
  const [changed, setChanged] = useState<Partial<Word>>({});
  useEffect(() => { if (initialOpen) setOpen(true); }, [initialOpen]);
  // The page's own answer replaces what was changed here.
  useEffect(() => setChanged({}), [word]);
  const pickTag = onTagClick ?? ((tag: string) => router.push(`/vocabulary?mode=dictionary&q=${encodeURIComponent(tag)}`));
  const change = async (what: Partial<Word>) => {
    setChanged((old) => ({ ...old, ...what }));
    const response = await fetch("/api/vocabulary/status", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: word.id, ...what }) }).catch(() => null);
    if (!response?.ok) setChanged({});
    else refreshWords(router);
  };
  return (
    <>
      {!modalOnly && <MiniCard word={{ ...toWord(word), ...changed }} onOpen={() => setOpen(true)} onChange={(what) => void change(what)} onTag={pickTag} />}
      {open && <Fiche word={{ ...word, favorite: changed.favorite ?? word.favorite }} formAnalysis={formAnalysis} onTagClick={onTagClick} onClose={() => { setOpen(false); onClose?.(); }} />}
    </>
  );
}
