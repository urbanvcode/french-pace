// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useMemo, useState, type CSSProperties } from "react";
import Badge from "@/components/ui/Badge";
import Chip, { ChipRow } from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import FilterGroup from "@/components/ui/FilterGroup";
import SearchField from "@/components/ui/SearchField";
import { RowMark } from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import t from "@/components/ui/Type.module.css";
import {
  AllCategoriesIcon,
  FrequencyIcon,
  GoIcon,
  ListenIcon,
  LoadingIcon,
  NextIcon,
  PreviousIcon,
  SaveWordIcon,
  SelectedIcon,
  WordKindIcon,
  iconSize,
  partOfSpeechIcons,
} from "@/components/ui/icons";
import { FRENCH_CORPUS } from "@/lib/corpus";
import { FREQUENCY_WORDS, frequencyLabel, normalizeCatalogueWord, type FrequencyWord } from "@/lib/frequency";
import { post } from "@/components/ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import { playFrenchAudio } from "@/lib/audioSettings";
import { openWordCard } from "@/lib/open-word-card";
import s from "./FrequencyBrowser.module.css";

type CatalogueItem = FrequencyWord & { definitionFrench?: string; contextSentence?: string; contextSentenceEnglish?: string; cefrLevel?: string };
const rankedKeys = new Set(FREQUENCY_WORDS.map((w) => normalizeCatalogueWord(w.french)));
const CATALOGUE: CatalogueItem[] = [
  ...FREQUENCY_WORDS,
  ...FRENCH_CORPUS.filter((w) => !rankedKeys.has(normalizeCatalogueWord(w.french))).map((w) => ({
    rank: 0,
    french: w.french,
    english: w.english,
    categories: [w.partOfSpeech],
    partOfSpeech: w.partOfSpeech,
    definitionFrench: w.definitionFrench,
    contextSentence: w.contextSentence,
    contextSentenceEnglish: w.contextSentenceEnglish,
    cefrLevel: w.cefrLevel,
  })),
];
const POS = ["tous", "verbe", "adjectif", "adverbe", "connecteur", "nom", "pronom", "préposition", "déterminant", "autre"];
const POS_LABEL: Record<string, string> = { tous: "Tous", verbe: "Verbes", adjectif: "Adjectifs", adverbe: "Adverbes", connecteur: "Connecteurs", nom: "Noms", pronom: "Pronoms", préposition: "Prépositions", déterminant: "Déterminants", autre: "Autres" };
const PAGE = 40;
const order = (n: number) => ({ "--motion-order": n }) as CSSProperties;

/**
 * « Répertoire fréquent » (12.9, "Keep layout, restyle"): the same places and order. One panel
 * holds the title, the search with the rank filter and the categories; the words follow as glass
 * tiles on the wash, each with its frequency, listen, and a round rose button to add it. A word
 * already in the collection recedes to quiet ink with a filled tick and opens its card.
 */
export default function FrequencyBrowser({ savedWords }: { savedWords: { id: string; french: string }[] }) {
  const { provider, ready } = useAIProvider();
  const [query, setQuery] = useState("");
  const [band, setBand] = useState(0);
  const [pos, setPos] = useState("tous");
  const [page, setPage] = useState(0);
  const [saved, setSaved] = useState(() => new Map(savedWords.map((w) => [normalizeCatalogueWord(w.french), w.id])));
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState("");
  const filtered = useMemo(
    () =>
      CATALOGUE.filter(
        (w) =>
          (!band || (w.rank > band - 500 && w.rank <= band)) &&
          (pos === "tous" || w.categories.includes(pos)) &&
          (!query || `${w.french} ${w.english} ${w.definitionFrench || ""}`.toLocaleLowerCase("fr").includes(query.toLocaleLowerCase("fr"))),
      ),
    [query, band, pos],
  );
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const current = filtered.slice(page * PAGE, page * PAGE + PAGE);
  const counts = useMemo(
    () => Object.fromEntries(POS.map((category) => [category, category === "tous" ? CATALOGUE.length : CATALOGUE.filter((w) => w.categories.includes(category)).length])),
    [],
  );
  function updateFilter(next: () => void) {
    next();
    setPage(0);
  }
  async function add(w: CatalogueItem, busyKey: number) {
    setBusy(busyKey);
    setError("");
    try {
      const result = await post("/api/vocabulary/quick-add", { french: w.french, english: w.english, definitionFrench: w.definitionFrench, contextSentence: w.contextSentence, contextSentenceEnglish: w.contextSentenceEnglish, partOfSpeech: w.partOfSpeech, cefrLevel: w.cefrLevel || "—", tags: ["fréquent", ...(w.rank ? [`rang ${w.rank}`] : [])] });
      setSaved((old) => new Map(old).set(normalizeCatalogueWord(w.french), result.item.id));
      if (ready && provider !== "manual" && result.item?.id) void post("/api/vocabulary/enrich", { id: result.item.id, provider }).catch(() => {});
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ajout impossible.");
    } finally {
      setBusy(null);
    }
  }
  const pager = (
    <span className={s.pager}>
      <span className={`${t.meta} ${s.muted}`} role="status">
        {filtered.length.toLocaleString("fr-FR")} entrées · page {page + 1} sur {pages}
      </span>
      <ControlButton variant="icon" size="row" tooltip="Page précédente" disabled={page === 0} onClick={() => setPage(page - 1)}>
        <PreviousIcon size={iconSize.md} />
      </ControlButton>
      <ControlButton variant="icon" size="row" tooltip="Page suivante" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>
        <NextIcon size={iconSize.md} />
      </ControlButton>
    </span>
  );
  return (
    <section className={s.root} aria-labelledby="frequency-title">
      <Surface as="div" material="panel" padding="none" tint="vocabulary" className={`${s.panel} motion-enter`} style={order(0)}>
        <div className={s.head}>
          <RowMark icon={FrequencyIcon} tone="vocabulary" size="lg" />
          <div className={s.stack}>
            <h3 id="frequency-title" className={t.panelTitle}>
              5 000 mots classés par fréquence
            </h3>
            <p className={`${t.meta} ${s.muted}`}>
              Fréquence basée sur Lexique 3.83, avec des mots et expressions thématiques classés par catégorie. Écoutez chaque mot pour entendre sa prononciation.
            </p>
          </div>
        </div>
        <div className={s.controls}>
          <SearchField
            label="Chercher dans les mots fréquents"
            placeholder="Chercher un mot français ou anglais…"
            value={query}
            onChange={(e) => updateFilter(() => setQuery(e.target.value))}
            className={s.search}
          />
          <FilterGroup
            label="Fréquence"
            allLabel="Tous les rangs"
            icon={<FrequencyIcon size={iconSize.md} aria-hidden="true" />}
            value={band ? String(band) : ""}
            onChange={(value) => updateFilter(() => setBand(Number(value) || 0))}
            options={Array.from({ length: 10 }, (_, i) => ({
              value: String((i + 1) * 500),
              label: i ? `Rangs ${i * 500 + 1}–${(i + 1) * 500}` : "Top 500",
            }))}
          />
        </div>
        <ChipRow label="Catégorie" className={s.categories}>
          {POS.map((category) => {
            const Icon = category === "tous" ? AllCategoriesIcon : partOfSpeechIcons[category] || WordKindIcon;
            return (
              <Chip
                key={category}
                selected={pos === category}
                icon={<Icon size={iconSize.sm} aria-hidden="true" />}
                count={counts[category]}
                onClick={() => updateFilter(() => setPos(category))}
              >
                {POS_LABEL[category]}
              </Chip>
            );
          })}
        </ChipRow>
      </Surface>

      <div className={s.bar}>{pager}</div>

      <div className={s.grid}>
        {current.map((w, index) => {
          const id = saved.get(normalizeCatalogueWord(w.french));
          const busyKey = w.rank || -(page * PAGE + index + 1);
          return (
            <div key={`${page}-${w.rank}-${w.french}`} className="motion-enter motion-release" style={order(Math.min(index, 10))}>
              <Surface as="article" material="panel" padding="none" className={`${s.word} ${id ? s.saved : ""} motion-lift`}>
                <span className={s.wordTop}>
                  <Badge icon={<FrequencyIcon size={iconSize.xs} aria-hidden="true" />}>
                    {frequencyLabel(w.rank || undefined)}
                  </Badge>
                  {!!w.rank && <span className={`${t.meta} ${s.rank}`}>n° {w.rank}</span>}
                </span>
                <span className={s.wordText}>
                  <span lang="fr" className={s.french}>
                    {w.french}
                  </span>
                  <span lang="en" className={`${t.meta} ${s.muted}`}>
                    {w.english}
                  </span>
                  {w.contextSentence && (
                    <span lang="fr" className={`${t.meta} ${s.context}`}>
                      {w.contextSentence}
                    </span>
                  )}
                </span>
                <span className={s.wordFoot}>
                  <ControlButton
                    variant="icon"
                    size="row"
                    tooltip={`Écouter ${w.french}`}
                    onClick={() => void playFrenchAudio(w.french, { source: { title: "Mots fréquents" } })}
                  >
                    <ListenIcon size={iconSize.md} />
                  </ControlButton>
                  {id ? (
                    <SurfaceButton className={s.open} aria-label={`Ouvrir la fiche ${w.french}`} onClick={() => openWordCard(id)}>
                      <SelectedIcon size={iconSize.md} aria-hidden="true" className={s.tick} />
                      <span className={t.meta}>Enregistré</span>
                      <GoIcon size={iconSize.sm} aria-hidden="true" />
                    </SurfaceButton>
                  ) : (
                    <ControlButton
                      variant="icon"
                      size="row"
                      tooltip={`Ajouter ${w.french} à ma collection`}
                      className={s.add}
                      disabled={busy === busyKey}
                      onClick={() => void add(w, busyKey)}
                    >
                      {busy === busyKey ? <LoadingIcon size={iconSize.md} className="motion-turn" /> : <SaveWordIcon size={iconSize.md} />}
                    </ControlButton>
                  )}
                </span>
              </Surface>
            </div>
          );
        })}
      </div>

      <div className={s.bar}>{pager}</div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <p className={`${t.meta} ${s.source}`}>
        Source :{" "}
        <a href="https://www.linguafolks.com/articles/most-common-words/fr/5000" target="_blank" rel="noreferrer">
          linguafolks
        </a>{" "}
        (rang et sens anglais, CC BY-SA 4.0) et{" "}
        <a href="https://lexique.org/databases/Lexique383/" target="_blank" rel="noreferrer">
          Lexique 3.83
        </a>{" "}
        (catégories grammaticales, CC BY-SA 4.0).
      </p>
    </section>
  );
}
