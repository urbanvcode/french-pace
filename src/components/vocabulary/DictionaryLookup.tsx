"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import { useId, useMemo, useRef, useState } from "react";
import { openWordCard } from "@/lib/open-word-card";
import {
  ArrowRight,
  BookOpen,
  Check,
  Loader2,
  Search,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import { ErrorMessage, ManualExchange, post } from "@/components/ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import { playFrenchAudio } from "@/lib/audioSettings";
import {
  FREQUENCY_WORDS,
  normalizeCatalogueWord,
  frequencyLabel,
  frequencyRank,
} from "@/lib/frequency";
import type { WordDetails } from "@/lib/vocabulary";
import InteractiveText from "./InteractiveText";
import styles from "./DictionaryLookup.module.css";
import VocabularyProgress from "./VocabularyProgress";

function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(
        next[j - 1] + 1,
        row[j] + 1,
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    row = next;
  }
  return row[b.length];
}
export default function DictionaryLookup({
  initialQuery = "",
}: {
  initialQuery?: string;
}) {
  const { provider, ready } = useAIProvider();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [query, setQuery] = useState(initialQuery);
  const [searched, setSearched] = useState("");
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [prompt, setPrompt] = useState("");
  const [response, setResponse] = useState("");
  const [preview, setPreview] = useState<WordDetails | null>(null);
  const [familyEntries, setFamilyEntries] = useState<WordDetails[]>([]);
  const [correctedFrom, setCorrectedFrom] = useState<string | null>(null);
  const suggestions = useMemo(() => {
    const key = normalizeCatalogueWord(searched);
    if (key.length < 3) return [];
    const limit = key.length < 6 ? 1 : 2;
    return FREQUENCY_WORDS.filter(
      (item) =>
        Math.abs(normalizeCatalogueWord(item.french).length - key.length) <=
        limit,
    )
      .map((item) => ({
        ...item,
        distance: distance(key, normalizeCatalogueWord(item.french)),
      }))
      .filter(
        (item) =>
          item.distance > 0 &&
          item.distance <= limit &&
          normalizeCatalogueWord(item.french) !==
            normalizeCatalogueWord(preview?.french || ""),
      )
      .sort((a, b) => a.distance - b.distance || a.rank - b.rank)
      .slice(0, 4);
  }, [searched, preview?.french]);
  function updateQuery(value: string) {
    setQuery(value);
    window.dispatchEvent(
      new CustomEvent("vocabulary:live-search", { detail: { query: value } }),
    );
  }
  async function lookup(value = query, submitResponse = false) {
    if (!value.trim() || busy || !ready) return;
    const searchedQuery = value.trim();
    setSearched(searchedQuery);
    setBusy(true);
    setError("");
    setPreview(null);
    setFamilyEntries([]);
    setCorrectedFrom(null);
    if (!submitResponse) {
      setPrompt("");
      setResponse("");
    }
    dialog.current?.showModal();
    try {
      const result = await post("/api/vocabulary/search", {
        query: searchedQuery,
        provider,
        response: submitResponse ? response : undefined,
        previewOnly: true,
      });
      if (result.prompt) {
        setPrompt(result.prompt);
        return;
      }
      setPrompt("");
      setResponse("");
      if (result.word?.id) {
        dialog.current?.close();
        openWordCard(result.word.id);
        window.dispatchEvent(new Event("frenchprep:vocabulary-changed"));
        return;
      }
      if (
        result.didYouMean &&
        result.didYouMean.trim().toLocaleLowerCase() !==
          searchedQuery.toLocaleLowerCase()
      )
        setCorrectedFrom(searchedQuery);
      setPreview(result.preview);
      setFamilyEntries(result.familyEntries || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "La recherche a échoué.");
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (!preview || saving) return;
    setSaving(true);
    setError("");
    try {
      const result = await post("/api/vocabulary/search", {
        query: preview.french,
        provider,
        saveWord: preview,
        familyEntries,
      });
      dialog.current?.close();
      openWordCard(result.word.id);
      window.dispatchEvent(new Event("frenchprep:vocabulary-changed"));
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Impossible d'enregistrer ce mot.",
      );
    } finally {
      setSaving(false);
    }
  }
  const rank = preview ? frequencyRank(preview.french) : undefined;
  return formatQuotedNodes(
    <section className="dictionary-lookup panel">
      <div className="dictionary-lookup-copy">
        <div className="lookup-icon">
          <Sparkles size={21} />
        </div>
        <div>
          <span className="eyebrow">DICTIONNAIRE INTELLIGENT</span>
          <h2>Quel mot cherchez-vous ?</h2>
          <p>
            Entrez un mot, une forme conjuguée ou une orthographe approximative.
            Découvrez son sens et les mots proches.
          </p>
        </div>
      </div>
      <form
        className="dictionary-search-box"
        onSubmit={(e) => {
          e.preventDefault();
          void lookup();
        }}
      >
        <Search size={20} />
        <input
          aria-label="Mot à chercher"
          maxLength={100}
          value={query}
          onChange={(e) => updateQuery(e.target.value)}
          placeholder="Ex. accueillir, démarche, se débrouiller…"
        />
        <button
          className="button primary dictionary-lookup-button app-tooltip-trigger"
          aria-label={busy ? "Recherche…" : "Rechercher"}
          data-tooltip="Rechercher un mot"
          disabled={!ready || busy || !query.trim()}
        >
          {busy ? (
            <>
              <Loader2 size={16} className={styles.spin} />
            </>
          ) : (
            <>
              <ArrowRight size={18} />
            </>
          )}
        </button>
      </form>
      <div className="lookup-examples">
        <span>Idées de recherche</span>
        {["accueillir", "démarche", "pourtant", "se débrouiller"].map(
          (item) => (
            <button key={item} onClick={() => updateQuery(item)}>
              {item}
            </button>
          ),
        )}
      </div>
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-labelledby={titleId}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <div className={styles.shell}>
          <header className={styles.top}>
            <span>
              <Sparkles size={16} /> EXPLORER UN MOT
            </span>
            <button
              autoFocus
              aria-label="Fermer l’aperçu"
              onClick={() => dialog.current?.close()}
            >
              <X size={20} />
            </button>
          </header>
          <div className={styles.body}>
            {busy ? (
              <div className={styles.loading} role="status">
                <div className={styles.orbit}>
                  <Search size={30} />
                  <span />
                </div>
                <span className={styles.eyebrow}>UN INSTANT, ON EXPLORE…</span>
                <h2 id={titleId}>« {searched} »</h2>
                <p>Recherche du mot, de son sens et de ses usages.</p>
                <VocabularyProgress
                  busy
                  label="Recherche et préparation de la fiche…"
                />
                <div className={styles.skeleton} />
                <div className={styles.skeleton} />
              </div>
            ) : (
              <>
                {preview ? (
                  <>
                    <div className={styles.badges}>
                      <span>
                        <BookOpen size={13} /> Nouveau dans votre collection
                      </span>
                      <span>{preview.cefrLevel}</span>
                      {rank && <span>{frequencyLabel(rank)}</span>}
                    </div>
                    {correctedFrom && (
                      <div className={styles.correction}>
                        <Sparkles size={18} />
                        <div>
                          <strong>
                            Vous vouliez dire « {preview.french} » ?
                          </strong>
                          <p>
                            Suggestion pour « {correctedFrom} ». Vérifiez le
                            sens ci-dessous.
                          </p>
                        </div>
                      </div>
                    )}
                    <div className={styles.wordHeading}>
                      <div>
                        <h2 id={titleId} lang="fr">
                          {preview.french}
                        </h2>
                        <p lang="en">{preview.english}</p>
                      </div>
                      <button
                        className={styles.audio}
                        aria-label="Écouter le mot"
                        onClick={() =>
                          void playFrenchAudio(preview.french, { source: { title: "Dictionnaire" } }).catch((e) =>
                            setError(
                              e instanceof Error
                                ? e.message
                                : "Lecture audio impossible.",
                            ),
                          )
                        }
                      >
                        <Volume2 size={22} />
                      </button>
                    </div>
                    <div className={styles.definition}>
                      <span className={styles.eyebrow}>LE SENS</span>
                      <p lang="fr">
                        <InteractiveText
                          text={preview.definitionFrench}
                          clickToOpen
                        />
                      </p>
                    </div>
                    <div className={styles.examples}>
                      <span className={styles.eyebrow}>EN QUELQUES MOTS</span>
                      {preview.examples.slice(0, 2).map((example, i) => (
                        <article key={i}>
                          <span>{String(i + 1).padStart(2, "0")}</span>
                          <div>
                            <p lang="fr">
                              <InteractiveText
                                text={example.french}
                                targetWord={preview.french}
                                clickToOpen
                              />
                            </p>
                            <p lang="en">{example.english}</p>
                          </div>
                        </article>
                      ))}
                    </div>
                  </>
                ) : (
                  <h2 id={titleId}>
                    {prompt
                      ? "Préparez votre aperçu"
                      : "La recherche n’a pas abouti"}
                  </h2>
                )}
                {prompt && (
                  <div className={styles.manual}>
                    <ManualExchange
                      prompt={prompt}
                      response={response}
                      setResponse={setResponse}
                    />
                    <button
                      className="button primary"
                      disabled={!response || busy}
                      onClick={() => void lookup(searched, true)}
                    >
                      Afficher l’aperçu
                    </button>
                  </div>
                )}
                {!!suggestions.length && (
                  <div className={styles.suggestions}>
                    <span className={styles.eyebrow}>ORTHOGRAPHES PROCHES</span>
                    <p>Vous pensiez à un autre mot ?</p>
                    <div>
                      {suggestions.map((item) => (
                        <button
                          key={item.french}
                          disabled={saving}
                          onClick={() => {
                            updateQuery(item.french);
                            void lookup(item.french);
                          }}
                        >
                          <span>
                            <strong>{item.french}</strong>
                            <small>{item.english}</small>
                          </span>
                          <ArrowRight size={15} />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
            <ErrorMessage message={error} />
            {error && !preview && !busy && (
              <button className="button" onClick={() => void lookup(searched)}>
                Réessayer
              </button>
            )}
          </div>
          {!busy && preview && (
            <footer className={styles.footer}>
              <span>Un nouveau mot à faire vôtre.</span>
              <button
                className="button primary"
                disabled={saving}
                onClick={() => void save()}
              >
                {saving ? (
                  <Loader2 size={16} className={styles.spin} />
                ) : (
                  <Check size={16} />
                )}
                {saving ? "Enregistrement…" : "Ajouter à ma collection"}
              </button>
            </footer>
          )}
        </div>
      </dialog>
    </section>,
  );
}
