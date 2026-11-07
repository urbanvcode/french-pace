"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import { useState } from "react";
import {
  ArrowUpRight,
  Lightbulb,
  Loader2,
  RefreshCw,
  Sparkles,
  Volume2,
} from "lucide-react";
import { ErrorMessage, ManualExchange, post } from "../ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import { playFrenchAudio } from "@/lib/audioSettings";
import InteractiveText from "./InteractiveText";
import styles from "./WordSentences.module.css";

type Sentence = { french: string; english: string; noteFrench: string };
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
    [error, setError] = useState("");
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
  return formatQuotedNodes(
    <div className={styles.studio}>
      <div className={styles.banner}>
        <div className={styles.emblem}>
          <Sparkles size={25} />
        </div>
        <div className={styles.intro}>
          <span className={styles.eyebrow}>ATELIER DE PHRASES · IA</span>
          <h4>Un mot, cinq nouvelles façons de le dire.</h4>
          <p>
            Explorez « {word} » en contexte, avec une explication pour chaque
            phrase.
          </p>
        </div>
        <button
          type="button"
          className={styles.generate}
          disabled={!ready || busy}
          aria-label={
            busy
              ? "Création en cours…"
              : items.length
                ? "Actualiser avec l’IA"
                : "Générer cinq phrases"
          }
          title={
            items.length ? "Régénérer les exemples" : "Générer cinq phrases"
          }
          onClick={() => void run()}
        >
          {busy ? (
            <Loader2 size={17} className={styles.spin} />
          ) : items.length ? (
            <RefreshCw size={17} />
          ) : (
            <Sparkles size={17} />
          )}
          <span className="word-card-action-text">
            {busy
              ? "Création en cours…"
              : items.length
                ? "Actualiser avec l’IA"
                : "Générer cinq phrases"}
          </span>
          {!busy && !items.length && <ArrowUpRight size={16} />}
        </button>
      </div>
      {prompt && (
        <div className={styles.manual}>
          <ManualExchange
            prompt={prompt}
            response={response}
            setResponse={setResponse}
          />
          <button
            type="button"
            className="button small primary"
            disabled={!response || busy}
            onClick={() => void run(true)}
          >
            Valider les cinq phrases
          </button>
        </div>
      )}
      <div role="status" className={styles.status}>
        {busy
          ? "L’IA prépare cinq nouveaux exemples…"
          : items.length
            ? `${items.length} phrases à explorer · Le mot étudié est surligné`
            : ""}
      </div>
      <div className={styles.cards} aria-busy={busy}>
        {items.map((item, index) => (
          <article className={styles.card} key={`${index}-${item.french}`}>
            <div className={styles.cardHead}>
              <span className={styles.number}>
                {String(index + 1).padStart(2, "0")}
              </span>
              <span className={styles.cardLabel}>EN CONTEXTE</span>
              <button
                type="button"
                className={styles.audio}
                aria-label={`Écouter la phrase ${index + 1}`}
                title="Écouter la phrase"
                onClick={() =>
                  void playFrenchAudio(item.french, { source: { title: "Phrases du mot" } }).catch((e) =>
                    setError(
                      e instanceof Error
                        ? e.message
                        : "Lecture audio impossible.",
                    ),
                  )
                }
              >
                <Volume2 size={17} />
              </button>
            </div>
            <p className={styles.sentence} lang="fr">
              <InteractiveText
                text={item.french}
                targetWord={word}
                targetWordForms={targetWordForms}
                onWordClick={onWordClick}
              />
            </p>
            <div className={styles.note}>
              <Lightbulb size={17} />
              <div>
                <span>LE DÉTAIL À RETENIR</span>
                <p lang="fr">{item.noteFrench}</p>
              </div>
            </div>
            <details className={styles.translation}>
              <summary>
                Voir la traduction <span>EN</span>
              </summary>
              <p lang="en">{item.english}</p>
            </details>
          </article>
        ))}
      </div>
      <ErrorMessage message={error} />
    </div>,
  );
}
