// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import AnimatedWord from "@/components/ui/AnimatedWord";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import SoundBars from "@/components/ui/SoundBars";
import {
  AddIcon,
  ListenIcon,
  WarningIcon,
  WordIcon,
  iconSize,
} from "@/components/ui/icons";
import SectionHeading from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import type { CollectionWord } from "@/components/vocabulary/WordCard";
import QuotedText from "@/components/ui/QuotedText";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { playFrenchAudio } from "@/lib/audioSettings";
import s from "./Dashboard.module.css";
const WordCard = dynamic(() => import("@/components/vocabulary/WordCard"), {
  ssr: false,
});
export default function DailyWordSpotlight({
  words,
}: {
  words: CollectionWord[];
}) {
  const [selected, setSelected] = useState<CollectionWord | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [audioError, setAudioError] = useState("");
  // The letters light once for each press, however long the sound itself takes to arrive.
  const [lit, setLit] = useState(false);
  const litTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (litTimer.current && clearTimeout(litTimer.current)), []);
  const [featured, ...others] = words;
  const example = featured?.details?.examples[0];
  const definition =
    featured?.definitionFrench || featured?.details?.definitionFrench;
  async function listen() {
    if (!featured || speaking) return;
    setSpeaking(true);
    setAudioError("");
    setLit(true);
    if (litTimer.current) clearTimeout(litTimer.current);
    litTimer.current = setTimeout(() => setLit(false), 2200);
    try {
      await playFrenchAudio(featured.french, { source: { title: "Mot du jour" } });
    } catch {
      setAudioError("L’audio est indisponible pour le moment.");
    } finally {
      setSpeaking(false);
    }
  }
  return (
    <Surface
      as="section"
      material="panel"
      padding="none"
      tint="vocabulary"
      className={`${s.panel} ${s.word} motion-enter`}
      aria-label="Le mot du jour"
    >
      <SectionHeading as="span" icon={WordIcon} tone="vocabulary">
        Le mot du jour
      </SectionHeading>
      {featured ? (
        <>
          <div
            className={s.wordLine}
            style={{ "--word-length": featured.french.length } as CSSProperties}
          >
            <h2 aria-label={featured.french} data-word-title data-fitted-type>
              <AnimatedWord text={featured.french} lit={lit} />
            </h2>
            <ControlButton
              variant="icon"
              tooltip="Écouter"
              aria-label={`Écouter : ${featured.french}`}
              disabled={speaking}
              onClick={() => void listen()}
            >
              {speaking ? <SoundBars /> : <ListenIcon size={iconSize.lg} />}
            </ControlButton>
          </div>
          <span className={s.wordMeta}>
            {featured.partOfSpeech || "Mot ou expression"}
            {featured.cefrLevel ? ` · ${featured.cefrLevel}` : ""}
            {definition && featured.english ? ` · ${featured.english}` : ""}
          </span>
          <p className={s.definition}>
            <QuotedText text={definition || featured.english} />
          </p>
          {(example?.french || featured.contextSentence) && (
            <div className={s.example}>
              <span>
                <QuotedText
                  text={example?.french || featured.contextSentence || ""}
                />
              </span>
              {example?.english && <small>{example.english}</small>}
            </div>
          )}
          {audioError && (
            <p className={s.problem} role="status">
              <WarningIcon size={iconSize.md} />
              {audioError}
            </p>
          )}
          <div className={s.wordActions}>
            <ControlButton
              size="comfortable"
              icon={<WordIcon size={iconSize.md} />}
              aria-label={`Ouvrir la fiche : ${featured.french}`}
              onClick={() => setSelected(featured)}
            >
              Ouvrir la fiche
            </ControlButton>
          </div>
          {/* Fills spare height beside a long schedule; it takes no room when there is none. */}
          <div className={s.wordExtraSpace}>
            <div
              className={s.wordExtras}
              data-has-relations={
                !!(
                  featured.details?.synonyms.length ||
                  featured.details?.antonyms.length
                )
              }
            >
              {featured.details?.examples[1] && (
                <div className={s.extraExample}>
                  <span>
                    <QuotedText text={featured.details.examples[1].french} />
                  </span>
                  <small>{featured.details.examples[1].english}</small>
                </div>
              )}
              <div className={s.wordRelations}>
                {(["synonyms", "antonyms"] as const).map((kind) => {
                  const relations = featured.details?.[kind]?.slice(0, 2);
                  return relations?.length ? (
                    <div key={kind}>
                      <span className={s.kicker}>
                        {kind === "synonyms" ? "Sens proches" : "Sens opposés"}
                      </span>
                      <div>
                        {relations.map((relation) => (
                          <InteractiveText
                            key={relation.form}
                            text={relation.form}
                            contextText={definition || featured.french}
                          />
                        ))}
                      </div>
                    </div>
                  ) : null;
                })}
              </div>
            </div>
          </div>
          {others.length > 0 && (
            <div className={s.others}>
              <span>Et aussi :</span>
              {others.map((word) => (
                <SurfaceButton
                  key={word.id}
                  className={s.otherWord}
                  aria-label={`Ouvrir la fiche : ${word.french}`}
                  title={word.english}
                  onClick={() => setSelected(word)}
                >
                  {word.french}
                </SurfaceButton>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className={s.empty}>
          <p>Une nouvelle découverte chaque jour, parmi vos mots enregistrés.</p>
          <ControlLink
            href="/vocabulary"
            size="comfortable"
            icon={<AddIcon size={iconSize.md} />}
          >
            Ajouter des mots
          </ControlLink>
        </div>
      )}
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
    </Surface>
  );
}
