// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type CSSProperties } from "react";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import { French } from "@/components/quiz-system/ChoiceQuestion";
import AnimatedWord from "@/components/ui/AnimatedWord";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import QuotedText from "@/components/ui/QuotedText";
import SoundBars from "@/components/ui/SoundBars";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { AddIcon, ListenIcon, WordIcon, iconSize } from "@/components/ui/icons";
import type { CollectionWord } from "@/components/vocabulary/WordCard";
import { playFrenchAudio } from "@/lib/audioSettings";
import s from "./Dashboard.module.css";

const WordCard = dynamic(() => import("@/components/vocabulary/WordCard"), { ssr: false });

/** The word of the day, large on a card of its own colour. The day's other words take its place on a click. */
export default function WordOfDay({ words }: { words: CollectionWord[] }) {
  const [opened, setOpened] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [problem, setProblem] = useState(false);
  const [shown, setShown] = useState(0);
  const word = words[shown] ?? words[0];
  if (!word)
    return (
      <section className={`${s.word} motion-enter`} aria-label="Le mot du jour" style={{ "--motion-order": 3 } as CSSProperties}>
        <div>
          <span className={s.over}>
            <b>Le mot du jour</b>
          </span>
          <p className={s.meaning}>Une nouvelle découverte chaque jour, parmi vos mots enregistrés.</p>
        </div>
        <ControlLink href="/vocabulary" size="comfortable" className={s.wordAdd} icon={<AddIcon size={iconSize.md} aria-hidden="true" />}>
          Ajouter des mots
        </ControlLink>
      </section>
    );
  // The French meaning leads on its side; without one, the English takes its place there.
  const french = word.definitionFrench || word.details?.definitionFrench;
  // An example that shows the word itself, when there is one.
  const examples = word.details?.examples ?? [];
  const stem = word.french.toLocaleLowerCase("fr").slice(0, 5);
  const example = (examples.find((item) => item.french.toLocaleLowerCase("fr").includes(stem)) ?? examples[0])?.french || word.contextSentence;
  async function listen() {
    setSpeaking(true);
    setProblem(false);
    try {
      await playFrenchAudio(word.french, { source: { title: "Mot du jour" } });
    } catch {
      setProblem(true);
    } finally {
      setSpeaking(false);
    }
  }
  return (
    <section className={`${s.word} motion-enter`} aria-label="Le mot du jour" style={{ "--motion-order": 3 } as CSSProperties}>
      <div className={s.wordHead}>
        <span className={s.over}>
          <b>{word === words[0] ? "Le mot du jour" : "Et aussi"}</b>
          {word.partOfSpeech || "Mot ou expression"}
          {word.cefrLevel ? ` · ${word.cefrLevel}` : ""}
        </span>
        <h2 aria-label={word.french} data-fitted-type style={{ "--letters": Math.max(6, word.french.length) } as CSSProperties}>
          <AnimatedWord key={word.id} text={word.french} lit={speaking} />
        </h2>
        {french && word.english && (
          <p className={s.english} lang="en">
            {word.english}
          </p>
        )}
        {words.length > 1 && (
          <div className={s.words} role="group" aria-label="Les mots du jour">
            {words.map((item, index) => (
              <SurfaceButton
                key={item.id}
                className={s.otherWord}
                aria-pressed={item === word}
                onClick={() => {
                  setProblem(false);
                  setShown(index);
                }}
              >
                {item.french}
              </SurfaceButton>
            ))}
          </div>
        )}
      </div>
      <div className="motion-step-forward" key={word.id}>
        <p className={s.meaning}>
          <QuotedText text={french || word.english} />
        </p>
        {example && (
          <p className={s.example}>
            <French text={example} />
          </p>
        )}
        <div className={s.wordTools}>
          <ControlButton variant="icon" size="row" tooltip="Écouter" aria-label={`Écouter : ${word.french}`} disabled={speaking} onClick={() => void listen()}>
            {speaking ? <SoundBars /> : <ListenIcon size={iconSize.md} aria-hidden="true" />}
          </ControlButton>
          <ControlButton variant="icon" size="row" tooltip="Ouvrir la fiche" aria-label={`Ouvrir la fiche : ${word.french}`} onClick={() => setOpened(true)}>
            <WordIcon size={iconSize.md} aria-hidden="true" />
          </ControlButton>
          {problem && <small role="status">L’audio est indisponible pour le moment.</small>}
        </div>
      </div>
      {opened && createPortal(<WordCard key={word.id} word={word} modalOnly initialOpen onClose={() => setOpened(false)} />, document.body)}
    </section>
  );
}
