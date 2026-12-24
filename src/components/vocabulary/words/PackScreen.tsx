// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useRouter } from "next/navigation";
import type { CollectionWord } from "@/lib/word-card-data";
import { PronunciationModeProvider } from "../PronunciationToggle";
import ExercisePanel from "./ExercisePanel";
import { toWord } from "./model";
import { Opened } from "./SeriesWindow";

/** The words of a saved course, from « Mes leçons »: the same window as a series, with exercises on them. */
export default function PackScreen({ id, title, level, words, back }: { id: string; title: string; level: string; words: CollectionWord[]; back: string }) {
  const router = useRouter();
  return (
    <PronunciationModeProvider>
      <Opened title={title} about={`${words.length} mots · niveau ${level}`} words={words.map(toWord)} scope={{}} back="Revenir à mes leçons" onBack={() => router.push(back)} actions={() => null} foot={<ExercisePanel source="set" setId={id} />} />
    </PronunciationModeProvider>
  );
}
