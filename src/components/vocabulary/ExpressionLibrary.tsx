"use client";
import { useMemo, useState } from "react";
import { FRENCH_CORPUS } from "@/lib/corpus";
import InteractiveText from "./InteractiveText";
import { playFrenchAudio } from "@/lib/audioSettings";
import { expressionCategory } from "@/lib/expressions";
import { USEFUL_EXPRESSIONS } from "@/lib/expression-packs";

const curatedPhrases = new Set(USEFUL_EXPRESSIONS.map(item => item.phrase.toLocaleLowerCase("fr")));
const expressions = Array.from(new Map([
  ...FRENCH_CORPUS.flatMap(word => word.collocations.map(phrase => [phrase.toLocaleLowerCase("fr"), { phrase, english: word.english, context: word.contextSentence, contextEnglish: word.contextSentenceEnglish, category: expressionCategory(word.tags, word.partOfSpeech), level: word.cefrLevel }] as const)),
  ...USEFUL_EXPRESSIONS.map(item => [item.phrase.toLocaleLowerCase("fr"), { phrase: item.phrase, english: item.english, context: item.context, contextEnglish: item.contextEnglish, category: item.category, level: item.level }] as const),
]).values()).sort((a, b) => Number(curatedPhrases.has(b.phrase.toLocaleLowerCase("fr"))) - Number(curatedPhrases.has(a.phrase.toLocaleLowerCase("fr"))));
const categories = ["Tous", "Vie quotidienne", "Restaurants et achats", "Travail et rendez-vous", "Logement et transport", "Clarifier et échanger", "Donner son avis", "Argumentation", "Autres"];
export default function ExpressionLibrary({ selected, onSelect }: { selected: string; onSelect: (category: string) => void }) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const filtered = useMemo(() => expressions.filter(({ phrase, category, english }) => (selected === "Tous" || category === selected) && (!query || `${phrase} ${english}`.toLocaleLowerCase("fr").includes(query.toLocaleLowerCase("fr")))), [query, selected]);
  return <section className="panel expression-library stack"><div><span className="eyebrow">PHRASES À RÉUTILISER</span><h2>{expressions.length} expressions et associations naturelles</h2><p className="small muted">Explorez des morceaux de phrases en contexte, écoutez-les, puis pratiquez leur emploi dans l'atelier IA ci-dessous.</p><button className="button small primary" onClick={() => document.getElementById("expression-practice")?.scrollIntoView({ behavior: "smooth" })}>Pratiquer {selected === "Tous" ? "les expressions" : "ce thème"} ↓</button></div>
    <div className="expression-controls"><input aria-label="Chercher une expression" placeholder="Chercher une expression ou une idée…" value={query} onChange={e => { setQuery(e.target.value); setPage(0); }} /><div className="row gap-xs">{categories.map(c => <button key={c} className={`button small ${selected === c ? "primary" : "ghost"}`} onClick={() => { onSelect(c); setPage(0); }}>{c}</button>)}</div></div>
    <div className="expression-grid">{filtered.slice(page * 24, page * 24 + 24).map(({ phrase, english, context, contextEnglish, category, level }) => <article className="expression-card" key={phrase}><span className="eyebrow">{category} · {level}</span><h3><InteractiveText text={phrase} /></h3><p className="small muted">{english}</p><p className="small"><InteractiveText text={context} /></p><p className="small muted">{contextEnglish}</p><button className="button small ghost" onClick={() => void playFrenchAudio(phrase, { source: { title: "Expressions" } })}>🔊 Écouter</button></article>)}</div>
    <div className="row between"><span className="small muted">{filtered.length} expressions</span><div className="row gap-xs"><button className="button small" disabled={page === 0} onClick={() => setPage(page - 1)}>←</button><button className="button small" disabled={(page + 1) * 24 >= filtered.length} onClick={() => setPage(page + 1)}>→</button></div></div>
  </section>;
}
