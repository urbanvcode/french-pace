// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import { useState } from "react";
import { ErrorMessage, ManualExchange, post } from "../ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import { playFrenchAudio } from "@/lib/audioSettings";
import ControlButton from "@/components/ui/ControlButton";
import IconMark from "@/components/ui/IconMark";
import {
  AiIcon,
  LoadingIcon,
  RefreshIcon,
  iconSize,
} from "@/components/ui/icons";
import { wordActionTone } from "@/lib/word-action-tones";
import InteractiveText from "./InteractiveText";
import WordExampleRow from "./WordExampleRow";
import styles from "./WordSentences.module.css";

type Sentence = { french: string; english: string; noteFrench: string };

/**
 * « Nouvelles phrases » on the word card's Exemples tab (12.19): the AI writes five more sentences,
 * each with what to remember, in the same rows as the card's own examples.
 */
export default function WordSentences({
  id,
  word,
  targetWordForms = [],
  onWordClick,
}: {
  id: string;
  word: string;
  targetWordForms?: string[];
  onWordClick?: (word: string) => void;
}) {
  const { provider, ready } = useAIProvider();
  const [items, setItems] = useState<Sentence[]>([]),
    [prompt, setPrompt] = useState(""),
    [response, setResponse] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [playing, setPlaying] = useState<number | null>(null);
  async function run(submitResponse = false) {
    setBusy(true);
    setError("");
    try {
      const result = await post("/api/vocabulary/sentences", {
        id,
        provider,
        response: submitResponse ? response : undefined,
      });
      if (result.prompt) {
        setPrompt(result.prompt);
        setResponse("");
      } else {
        setItems(result.sentences);
        setPrompt("");
        setResponse("");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "La génération a échoué.");
    } finally {
      setBusy(false);
    }
  }
  const label = busy
    ? "Création en cours…"
    : items.length
      ? "Actualiser avec l’IA"
      : "Générer cinq phrases";
  return (
    <section className={styles.studio} aria-label="Nouvelles phrases">
      <header className={styles.head}>
        <div>
          <h3>
            <IconMark tint={wordActionTone.examples} size="bare">
              <AiIcon size={iconSize.md} />
            </IconMark>
            Cinq nouvelles phrases
          </h3>
          <p>
            {formatQuotedNodes(
              `L’IA écrit cinq phrases avec « ${word} », et ce qu’il faut retenir de chacune.`,
            )}
          </p>
        </div>
        <ControlButton
          size="comfortable"
          tinted
          className={styles.generate}
          disabled={!ready || busy}
          aria-label={label}
          onClick={() => void run()}
          icon={
            busy ? (
              <LoadingIcon size={iconSize.md} className="spin" />
            ) : items.length ? (
              <RefreshIcon size={iconSize.md} />
            ) : (
              <AiIcon size={iconSize.md} />
            )
          }
        >
          {busy ? "Création…" : items.length ? "Actualiser" : "Générer"}
        </ControlButton>
      </header>
      {prompt && (
        <div className={styles.manual}>
          <ManualExchange
            prompt={prompt}
            response={response}
            setResponse={setResponse}
          />
          <ControlButton
            size="comfortable"
            tinted
            disabled={!response || busy}
            onClick={() => void run(true)}
            icon={<AiIcon size={iconSize.md} />}
          >
            Valider les cinq phrases
          </ControlButton>
        </div>
      )}
      <div role="status" className={styles.status}>
        {busy ? "L’IA prépare cinq nouveaux exemples…" : ""}
      </div>
      {items.length > 0 && (
        <div className={styles.list} aria-busy={busy}>
          {items.map((item, index) => (
            <WordExampleRow
              key={`${index}-${item.french}`}
              number={index + 1}
              listenLabel={`Écouter la phrase ${index + 1}`}
              playing={playing === index}
              onListen={() => {
                setPlaying(index);
                void playFrenchAudio(item.french, {
                  source: { title: "Phrases du mot" },
                  onEnded: () => setPlaying(null),
                  onStop: () => setPlaying(null),
                }).catch((e) => {
                  setPlaying(null);
                  setError(
                    e instanceof Error ? e.message : "Lecture audio impossible.",
                  );
                });
              }}
              sentence={
                <InteractiveText
                  text={item.french}
                  targetWord={word}
                  targetWordForms={targetWordForms}
                  onWordClick={onWordClick}
                />
              }
              english={item.english}
              note={item.noteFrench}
            />
          ))}
        </div>
      )}
      <ErrorMessage message={error} report="Word card: sentences" />
    </section>
  );
}
