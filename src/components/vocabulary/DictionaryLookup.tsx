// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import { useId, useMemo, useState, type CSSProperties } from "react";
import { openWordCard } from "@/lib/open-word-card";
import Badge from "@/components/ui/Badge";
import Chip, { ChipRow } from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import Dialog from "@/components/ui/Dialog";
import SearchField from "@/components/ui/SearchField";
import { RowMark } from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import t from "@/components/ui/Type.module.css";
import {
  ContinueIcon,
  FrequencyIcon,
  ListenIcon,
  LoadingIcon,
  RestartIcon,
  RevealIcon,
  SaveWordIcon,
  SearchIcon,
  WordIcon,
  iconSize,
} from "@/components/ui/icons";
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
  const headingId = useId();
  const [open, setOpen] = useState(false);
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
    setOpen(true);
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
        setOpen(false);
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
      setOpen(false);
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
  const close = () => {
    if (!saving) setOpen(false);
  };
  return formatQuotedNodes(
    <Surface
      as="section"
      material="panel"
      padding="none"
      tint="vocabulary"
      className={`${styles.panel} motion-enter`}
      style={{ "--motion-order": 5 } as CSSProperties}
      aria-labelledby={headingId}
    >
      <div className={styles.copy}>
        <RowMark icon={SearchIcon} tone="vocabulary" size="lg" />
        <div className={styles.copyText}>
          <h2 id={headingId} className={t.panelTitle}>
            Quel mot cherchez-vous ?
          </h2>
          <p className={`${t.meta} ${styles.muted}`}>
            Entrez un mot, une forme conjuguée ou une orthographe approximative.
            Découvrez son sens et les mots proches.
          </p>
        </div>
      </div>
      <form
        className={styles.search}
        onSubmit={(e) => {
          e.preventDefault();
          void lookup();
        }}
      >
        <SearchField
          label="Mot à chercher"
          maxLength={100}
          value={query}
          onChange={(e) => updateQuery(e.target.value)}
          placeholder="Ex. accueillir, démarche, se débrouiller…"
          className={styles.field}
        >
          <ControlButton
            type="submit"
            variant="icon"
            size="row"
            tooltip={busy ? "Recherche…" : "Rechercher un mot"}
            aria-label={busy ? "Recherche…" : "Rechercher"}
            className={styles.go}
            disabled={!ready || busy || !query.trim()}
          >
            {busy ? (
              <LoadingIcon size={iconSize.md} className="motion-turn" />
            ) : (
              <ContinueIcon size={iconSize.md} />
            )}
          </ControlButton>
        </SearchField>
      </form>
      <ChipRow label="Idées de recherche" className={styles.examples}>
        <span className={`${t.meta} ${styles.muted}`}>Idées de recherche</span>
        {["accueillir", "démarche", "pourtant", "se débrouiller"].map((item) => (
          <Chip
            key={item}
            lang="fr"
            selected={query === item}
            icon={<WordIcon size={iconSize.sm} aria-hidden="true" />}
            onClick={() => updateQuery(item)}
          >
            {item}
          </Chip>
        ))}
      </ChipRow>
      <Dialog
        open={open}
        onClose={close}
        dismissible={!saving}
        size="wide"
        closeButton
        className={styles.dialog}
        icon={<RowMark icon={busy ? SearchIcon : WordIcon} tone="vocabulary" size="lg" />}
        title={
          busy ? (
            <>Un instant, on explore « {searched} »</>
          ) : preview ? (
            <span lang="fr">{preview.french}</span>
          ) : prompt ? (
            "Préparez votre aperçu"
          ) : (
            "La recherche n’a pas abouti"
          )
        }
        description={
          busy
            ? "Recherche du mot, de son sens et de ses usages."
            : preview
              ? <span lang="en">{preview.english}</span>
              : undefined
        }
        actions={
          !busy && preview ? (
            <>
              <span className={`${t.meta} ${styles.muted}`}>
                Un nouveau mot à faire vôtre.
              </span>
              <ControlButton
                variant="primary"
                size="comfortable"
                disabled={saving}
                icon={
                  saving ? (
                    <LoadingIcon size={iconSize.md} className="motion-turn" />
                  ) : (
                    <SaveWordIcon size={iconSize.md} />
                  )
                }
                onClick={() => void save()}
              >
                {saving ? "Enregistrement…" : "Ajouter à ma collection"}
              </ControlButton>
            </>
          ) : error && !preview && !busy ? (
            <ControlButton
              variant="secondary"
              size="comfortable"
              icon={<RestartIcon size={iconSize.md} />}
              onClick={() => void lookup(searched)}
            >
              Réessayer
            </ControlButton>
          ) : undefined
        }
      >
        <div className={styles.body}>
          {busy ? (
            <div className={styles.loading}>
              <VocabularyProgress
                busy
                label="Recherche et préparation de la fiche…"
              />
            </div>
          ) : (
            <>
              {preview && (
                <>
                  <div className={styles.badges}>
                    <Badge tone="word" icon={<SaveWordIcon size={iconSize.xs} aria-hidden="true" />}>
                      Nouveau dans votre collection
                    </Badge>
                    <Badge>{preview.cefrLevel}</Badge>
                    {rank && (
                      <Badge icon={<FrequencyIcon size={iconSize.xs} aria-hidden="true" />}>
                        {frequencyLabel(rank)}
                      </Badge>
                    )}
                    <ControlButton
                      variant="icon"
                      size="row"
                      tooltip="Écouter le mot"
                      aria-label="Écouter le mot"
                      className={styles.listen}
                      onClick={() =>
                        void playFrenchAudio(preview.french, {
                          source: { title: "Dictionnaire" },
                        }).catch((e) =>
                          setError(
                            e instanceof Error
                              ? e.message
                              : "Lecture audio impossible.",
                          ),
                        )
                      }
                    >
                      <ListenIcon size={iconSize.md} />
                    </ControlButton>
                  </div>
                  {correctedFrom && (
                    <div className={styles.correction}>
                      <SearchIcon size={iconSize.md} aria-hidden="true" />
                      <span className={styles.stack}>
                        <span className={t.label}>
                          Vous vouliez dire « {preview.french} » ?
                        </span>
                        <span className={`${t.meta} ${styles.muted}`}>
                          Suggestion pour « {correctedFrom} ». Vérifiez le sens
                          ci-dessous.
                        </span>
                      </span>
                    </div>
                  )}
                  <section className={styles.section}>
                    <h3 className={styles.sectionTitle}>Le sens</h3>
                    <p lang="fr" className={t.body}>
                      <InteractiveText
                        text={preview.definitionFrench}
                        clickToOpen
                      />
                    </p>
                  </section>
                  <section className={styles.section}>
                    <h3 className={styles.sectionTitle}>En quelques mots</h3>
                    <ol className={styles.examples2}>
                      {preview.examples.slice(0, 2).map((example, i) => (
                        <li key={i}>
                          <span className={styles.number} aria-hidden="true">
                            {i + 1}
                          </span>
                          <span className={styles.stack}>
                            <span lang="fr" className={t.body}>
                              <InteractiveText
                                text={example.french}
                                targetWord={preview.french}
                                clickToOpen
                              />
                            </span>
                            <span lang="en" className={`${t.meta} ${styles.muted}`}>
                              {example.english}
                            </span>
                          </span>
                        </li>
                      ))}
                    </ol>
                  </section>
                </>
              )}
              {prompt && (
                <div className={styles.manual}>
                  <ManualExchange
                    prompt={prompt}
                    response={response}
                    setResponse={setResponse}
                  />
                  <ControlButton
                    variant="primary"
                    size="comfortable"
                    icon={<RevealIcon size={iconSize.md} />}
                    disabled={!response || busy}
                    onClick={() => void lookup(searched, true)}
                  >
                    Afficher l’aperçu
                  </ControlButton>
                </div>
              )}
              {!!suggestions.length && (
                <section className={styles.section}>
                  <h3 className={styles.sectionTitle}>Orthographes proches</h3>
                  <p className={`${t.meta} ${styles.muted}`}>
                    Vous pensiez à un autre mot ?
                  </p>
                  <div className={styles.near}>
                    {suggestions.map((item) => (
                      <SurfaceButton
                        key={item.french}
                        className={styles.nearRow}
                        disabled={saving}
                        onClick={() => {
                          updateQuery(item.french);
                          void lookup(item.french);
                        }}
                      >
                        <span className={styles.stack}>
                          <span lang="fr" className={styles.nearWord}>
                            {item.french}
                          </span>
                          <span lang="en" className={`${t.meta} ${styles.muted}`}>
                            {item.english}
                          </span>
                        </span>
                        <ContinueIcon size={iconSize.md} aria-hidden="true" />
                      </SurfaceButton>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
          <ErrorMessage message={error} report="Vocabulary: dictionary search" />
        </div>
      </Dialog>
    </Surface>,
  );
}
