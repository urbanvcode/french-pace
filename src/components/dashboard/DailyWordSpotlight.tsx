"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  ArrowUpRight,
} from "lucide-react";
import { AiIcon, ListenIcon, LoadingIcon } from "@/components/ui/icons";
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
    <section
      className={`home-panel ${s.wordPanel}`}
      aria-label="Le mot du jour"
    >
      <div className={s.featureHeading}>
        <span>
          <AiIcon size={15} /> LE MOT DU JOUR
        </span>
        <small>À redécouvrir dans vos mots</small>
      </div>
      {featured ? (
        <>
          <div className={s.wordHero}>
            <span className={s.wordMonogram} aria-hidden="true">
              {featured.french.charAt(0)}
            </span>
            <div
              className={s.wordTitleRow}
              style={{ "--word-length": featured.french.length } as React.CSSProperties}
            >
              <button
                type="button"
                className={s.featuredWord}
                aria-label={`Ouvrir la fiche : ${featured.french}`}
                onClick={() => setSelected(featured)}
              >
                {featured.french}
                <ArrowUpRight size={24} />
              </button>
              <button
                type="button"
                className={s.wordAudio}
                aria-label={`Écouter : ${featured.french}`}
                disabled={speaking}
                onClick={() => void listen()}
              >
                {speaking ? <LoadingIcon size={19} /> : <ListenIcon size={19} />}
              </button>
            </div>
            <span className={s.wordMeta}>
              {featured.partOfSpeech || "Mot ou expression"}
              <span>{featured.cefrLevel}</span>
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
              <span>EN CONTEXTE</span>
              <p>
                <QuotedText
                  text={example?.french || featured.contextSentence || ""}
                />
              </p>
              {example?.english && <small>{example.english}</small>}
            </blockquote>
          )}
          {audioError && (
            <p className={s.note} role="status">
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
                  <span>UN AUTRE CONTEXTE</span>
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
                      <span>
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
              <span>Et si vous retrouviez aussi…</span>
              <div className={s.wordChips}>
                {others.map((word) => (
                  <button
                    type="button"
                    key={word.id}
                    aria-label={`Ouvrir la fiche : ${word.french}`}
                    onClick={() => setSelected(word)}
                  >
                    <b>{word.french}</b>
                    <small>{word.english}</small>
                    <ArrowUpRight size={15} />
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      ) : (
        <p className={s.note}>
          Une nouvelle découverte chaque jour, parmi vos mots enregistrés.{" "}
          <Link href="/vocabulary">Ajouter des mots</Link>
        </p>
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
    </section>
  );
}
