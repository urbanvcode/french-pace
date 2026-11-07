"use client";

import VisualSelect from "@/components/ui/VisualSelect";
import Link from "next/link";
import { useMemo, useState } from "react";
import { FRENCH_CORPUS } from "@/lib/corpus";
import { FREQUENCY_WORDS, frequencyLabel, normalizeCatalogueWord, type FrequencyWord } from "@/lib/frequency";
import { post } from "@/components/ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import { playFrenchAudio } from "@/lib/audioSettings";

type CatalogueItem = FrequencyWord & { definitionFrench?: string; contextSentence?: string; contextSentenceEnglish?: string; cefrLevel?: string };
const rankedKeys = new Set(FREQUENCY_WORDS.map(w => normalizeCatalogueWord(w.french)));
const CATALOGUE: CatalogueItem[] = [
  ...FREQUENCY_WORDS,
  ...FRENCH_CORPUS.filter(w => !rankedKeys.has(normalizeCatalogueWord(w.french))).map(w => ({ rank: 0, french: w.french, english: w.english, categories: [w.partOfSpeech], partOfSpeech: w.partOfSpeech, definitionFrench: w.definitionFrench, contextSentence: w.contextSentence, contextSentenceEnglish: w.contextSentenceEnglish, cefrLevel: w.cefrLevel })),
];
const POS = ["tous", "verbe", "adjectif", "adverbe", "connecteur", "nom", "pronom", "préposition", "déterminant", "autre"];
const POS_LABEL: Record<string, string> = { tous: "Tous", verbe: "Verbes", adjectif: "Adjectifs", adverbe: "Adverbes", connecteur: "Connecteurs", nom: "Noms", pronom: "Pronoms", préposition: "Prépositions", déterminant: "Déterminants", autre: "Autres" };

export default function FrequencyBrowser({ savedWords }: { savedWords: { id: string; french: string }[] }) {
  const { provider, ready } = useAIProvider();
  const [query, setQuery] = useState("");
  const [band, setBand] = useState(0);
  const [pos, setPos] = useState("tous");
  const [page, setPage] = useState(0);
  const [saved, setSaved] = useState(() => new Map(savedWords.map(w => [normalizeCatalogueWord(w.french), w.id])));
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState("");
  const filtered = useMemo(() => CATALOGUE.filter(w => (!band || w.rank > band - 500 && w.rank <= band) && (pos === "tous" || w.categories.includes(pos)) && (!query || `${w.french} ${w.english} ${w.definitionFrench || ""}`.toLocaleLowerCase("fr").includes(query.toLocaleLowerCase("fr")))), [query, band, pos]);
  const current = filtered.slice(page * 40, page * 40 + 40);
  const counts = useMemo(() => Object.fromEntries(POS.map(category => [category, category === "tous" ? CATALOGUE.length : CATALOGUE.filter(w => w.categories.includes(category)).length])), []);
  function updateFilter(next: () => void) { next(); setPage(0); }
  async function add(w: CatalogueItem, busyKey: number) {
    setBusy(busyKey); setError("");
    try {
      const result = await post("/api/vocabulary/quick-add", { french: w.french, english: w.english, definitionFrench: w.definitionFrench, contextSentence: w.contextSentence, contextSentenceEnglish: w.contextSentenceEnglish, partOfSpeech: w.partOfSpeech, cefrLevel: w.cefrLevel || "—", tags: ["fréquent", ...(w.rank ? [`rang ${w.rank}`] : [])] });
      setSaved(old => new Map(old).set(normalizeCatalogueWord(w.french), result.item.id));
      if (ready && provider !== "manual" && result.item?.id) void post("/api/vocabulary/enrich", { id: result.item.id, provider }).catch(() => {});
    } catch (e) { setError(e instanceof Error ? e.message : "Ajout impossible."); }
    finally { setBusy(null); }
  }
  return <section className="panel frequency-browser stack">
    <div><span className="eyebrow">DICTIONNAIRE ET RÉPERTOIRE</span><h2>5 000 mots classés par fréquence</h2><p className="small muted">Fréquence basée sur Lexique 3.83. Le répertoire inclut aussi des mots et expressions thématiques, classés par catégorie lorsqu’ils ne font pas partie des 5 000 rangs. Aucun symbole IPA : utilisez l’audio pour entendre la prononciation.</p></div>
    <div className="row gap-xs frequency-categories">{POS.map(category => <button key={category} className={`button small ${pos === category ? "primary" : "ghost"}`} onClick={() => updateFilter(() => setPos(category))}>{POS_LABEL[category]} <span className="muted">{counts[category]}</span></button>)}</div>
    <div className="frequency-controls"><input aria-label="Chercher dans les mots fréquents" placeholder="Chercher un mot français ou anglais…" value={query} onChange={e => updateFilter(() => setQuery(e.target.value))} /><VisualSelect aria-label="Filtrer par fréquence" value={band} onChange={e => updateFilter(() => setBand(Number(e.target.value)))}><option value={0}>Tous les rangs</option>{Array.from({ length: 10 }, (_, i) => <option key={i} value={(i + 1) * 500}>{i ? `${i * 500 + 1}–${(i + 1) * 500}` : "Top 500"}</option>)}</VisualSelect></div>
    <p className="small muted">{filtered.length} entrées · page {page + 1} sur {Math.max(1, Math.ceil(filtered.length / 40))}</p>
    <div className="frequency-grid">{current.map((w, index) => { const id = saved.get(normalizeCatalogueWord(w.french)); const busyKey = w.rank || -(page * 40 + index + 1); return <article className="frequency-word" key={`${w.rank}-${w.french}`}><div><span className="frequency-rank">{frequencyLabel(w.rank || undefined)}</span><h3 lang="fr">{w.french}</h3><p>{w.english}</p>{w.contextSentence && <p className="small muted">{w.contextSentence}</p>}</div><div className="frequency-actions"><button type="button" aria-label={`Écouter ${w.french}`} className="button small ghost" onClick={() => void playFrenchAudio(w.french, { source: { title: "Mots fréquents" } })}>🔊</button>{id ? <Link className="button small" href={`/vocabulary?mode=dictionary&open=${id}`}>Ouvrir la fiche →</Link> : <button type="button" className="button small" disabled={busy === busyKey} onClick={() => void add(w, busyKey)}>{busy === busyKey ? "Ajout…" : "+ Ajouter"}</button>}</div></article>; })}</div>
    <div className="row between"><button className="button small" disabled={page === 0} onClick={() => setPage(page - 1)}>← Précédent</button><button className="button small" disabled={(page + 1) * 40 >= filtered.length} onClick={() => setPage(page + 1)}>Suivant →</button></div>
    {error && <p role="alert" className="error">{error}</p>}
    <p className="small muted">Source : <a href="https://www.linguafolks.com/articles/most-common-words/fr/5000" target="_blank" rel="noreferrer">linguafolks</a> (rang et sens anglais, CC BY-SA 4.0) et <a href="https://lexique.org/databases/Lexique383/" target="_blank" rel="noreferrer">Lexique 3.83</a> (catégories grammaticales, CC BY-SA 4.0).</p>
  </section>;
}
