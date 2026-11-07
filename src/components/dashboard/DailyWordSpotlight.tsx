"use client";
import { useState, type CSSProperties } from "react";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import {
  AddIcon,
  ListenIcon,
  LoadingIcon,
  WarningIcon,
  WordIcon,
  iconSize,
} from "@/components/ui/icons";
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
  const [featured, ...others] = words;
  const example = featured?.details?.examples[0];
  const definition =
    featured?.definitionFrench || featured?.details?.definitionFrench;
  async function listen() {
    if (!featured || speaking) return;
    setSpeaking(true);
    setAudioError("");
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
      className={`${s.panel} ${s.word} motion-enter`}
      aria-label="Le mot du jour"
    >
      <span className={s.kicker}>Le mot du jour</span>
      {featured ? (
        <>
          <div
            className={s.wordLine}
            data-speaking={speaking || undefined}
            style={{ "--word-length": featured.french.length } as CSSProperties}
          >
            <h2 aria-label={featured.french} data-word-title>
              {[...featured.french].map((letter, index) => (
                <span
                  key={index}
                  aria-hidden="true"
                  className={s.letter}
                  style={{ "--motion-order": index } as CSSProperties}
                >
                  <span className={s.letterInk}>
                    {letter === " " ? " " : letter}
                  </span>
                </span>
              ))}
            </h2>
            <ControlButton
              variant="icon"
              tooltip="Écouter"
              aria-label={`Écouter : ${featured.french}`}
              disabled={speaking}
              onClick={() => void listen()}
            >
              {speaking ? (
                <LoadingIcon size={iconSize.lg} className="motion-turn" />
              ) : (
                <ListenIcon size={iconSize.lg} />
              )}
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
