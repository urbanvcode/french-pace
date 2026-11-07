"use client";
import { useState, type CSSProperties } from "react";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import Badge from "@/components/ui/Badge";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import {
  AddIcon,
  GoIcon,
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
import PanelHeading from "./PanelHeading";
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
      className={`${s.panel} ${s.wordPanel}`}
      aria-label="Le mot du jour"
    >
      <PanelHeading
        kicker="LE MOT DU JOUR"
        title="À redécouvrir dans vos mots"
        mark={<WordIcon size={iconSize.lg} />}
      />
      {featured ? (
        <>
          <div className={s.wordHero}>
            <div
              className={s.wordTitleRow}
              style={{ "--word-length": featured.french.length } as CSSProperties}
            >
              <SurfaceButton
                className={s.featuredWord}
                aria-label={`Ouvrir la fiche : ${featured.french}`}
                onClick={() => setSelected(featured)}
              >
                {featured.french}
                <GoIcon size={iconSize.lg} />
              </SurfaceButton>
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
              <span>{featured.partOfSpeech || "Mot ou expression"}</span>
              {featured.cefrLevel && <Badge>{featured.cefrLevel}</Badge>}
            </span>
            <p className={s.wordMeaning}>
              <QuotedText text={definition || featured.english} />
            </p>
            {definition && featured.english && (
              <p className={s.wordTranslation}>{featured.english}</p>
            )}
          </div>
          {(example?.french || featured.contextSentence) && (
            <blockquote className={s.wordExample}>
              <span className={s.kicker}>EN CONTEXTE</span>
              <p>
                <QuotedText
                  text={example?.french || featured.contextSentence || ""}
                />
              </p>
              {example?.english && <small>{example.english}</small>}
            </blockquote>
          )}
          {audioError && (
            <p className={s.problem} role="status">
              <WarningIcon size={iconSize.md} />
              {audioError}
            </p>
          )}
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
                  <span className={s.kicker}>UN AUTRE CONTEXTE</span>
                  <p>
                    <QuotedText text={featured.details.examples[1].french} />
                  </p>
                  <small>{featured.details.examples[1].english}</small>
                </div>
              )}
              <div className={s.wordRelations}>
                {(["synonyms", "antonyms"] as const).map((kind) => {
                  const relations = featured.details?.[kind]?.slice(0, 2);
                  return relations?.length ? (
                    <div key={kind}>
                      <span className={s.kicker}>
                        {kind === "synonyms" ? "SENS PROCHES" : "SENS OPPOSÉS"}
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
            <div className={s.moreWords}>
              <span className={s.kicker}>Et si vous retrouviez aussi…</span>
              <div className={s.wordChips}>
                {others.map((word) => (
                  <SurfaceButton
                    key={word.id}
                    className={s.wordChip}
                    aria-label={`Ouvrir la fiche : ${word.french}`}
                    onClick={() => setSelected(word)}
                  >
                    <b>{word.french}</b>
                    <small>{word.english}</small>
                    <GoIcon size={iconSize.sm} />
                  </SurfaceButton>
                ))}
              </div>
            </div>
          )}
        </>
      ) : (
        <div className={s.emptyPlan}>
          <p>Une nouvelle découverte chaque jour, parmi vos mots enregistrés.</p>
          <ControlLink
            href="/vocabulary"
            size="row"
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
