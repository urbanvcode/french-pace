// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import WordCardNext from "@/components/vocabulary/WordCardNext";
import type { CollectionWord } from "@/components/vocabulary/WordCard";
import { PronunciationModeControl, PronunciationModeProvider } from "@/components/vocabulary/PronunciationToggle";
import ControlButton from "@/components/ui/ControlButton";
import Chip, { ChipRow } from "@/components/ui/Chip";
import SearchField from "@/components/ui/SearchField";
import { WordIcon, iconSize } from "@/components/ui/icons";
import s from "./Lab.module.css";

/** The sample's frame: pick one of the learner's words, then try the card. Nothing is saved. */
export default function Lab({
  word,
  query,
  missing,
  suggestions,
}: {
  word: CollectionWord | null;
  query: string;
  missing: string;
  suggestions: string[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const show = (french: string) => {
    setOpen(true);
    router.push(`/design/word-card/v3?q=${encodeURIComponent(french)}`, { scroll: false });
  };
  return (
    <PronunciationModeProvider>
    <main className={s.lab} data-expanded={expanded || undefined}>
      <header className={s.head}>
        <div>
          <h1 className={s.title}>Fiche de mot · aperçu</h1>
          <p className={s.note}>Vos vrais mots : la fiche fonctionne comme l’actuelle, vos changements sont enregistrés.</p>
        </div>
        <form
          className={s.search}
          onSubmit={(event) => {
            event.preventDefault();
            const value = new FormData(event.currentTarget).get("q");
            if (typeof value === "string" && value.trim()) show(value.trim());
          }}
        >
          <SearchField label="Chercher un mot du dictionnaire" name="q" placeholder="Chercher un mot…" defaultValue={query} />
        </form>
        <PronunciationModeControl />
      </header>
      {suggestions.length > 0 && (
        <ChipRow label="Essayer un autre mot">
          {suggestions.map((french) => (
            <Chip key={french} onClick={() => show(french)}>
              {french}
            </Chip>
          ))}
        </ChipRow>
      )}
      {missing && (
        <p className={s.note} role="status">
          « {missing} » n’est pas dans votre dictionnaire : voici un autre mot.
        </p>
      )}
      {!word ? (
        <p className={s.note}>Votre dictionnaire ne contient pas encore de fiche complète.</p>
      ) : open ? (
        <WordCardNext
          key={word.id}
          word={word}
          expanded={expanded}
          onToggleExpand={() => setExpanded(!expanded)}
          onClose={() => setOpen(false)}
          onDeleted={() => router.push("/design/word-card/v3")}
          onTagClick={(tag) => router.push(`/vocabulary?q=${encodeURIComponent(tag)}`)}
        />
      ) : (
        <div>
          <ControlButton variant="primary" size="comfortable" icon={<WordIcon size={iconSize.md} />} onClick={() => setOpen(true)}>
            Rouvrir la fiche
          </ControlButton>
        </div>
      )}
    </main>
    </PronunciationModeProvider>
  );
}
