// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { French } from "@/components/quiz-system/ChoiceQuestion";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { AllCategoriesIcon, ArgumentIcon, CloseIcon, ConversationIcon, ExpressionIcon, SearchIcon, TopicDailyIcon, TopicTravelIcon, TopicWorkIcon, TrainTaskIcon, iconSize, vocabularyThemeIcons } from "@/components/ui/icons";
import { FRENCH_CORPUS } from "@/lib/corpus";
import { USEFUL_EXPRESSIONS } from "@/lib/expression-packs";
import { expressionCategory as expressionCategoryOf } from "@/lib/expressions";
import { English, Listen, Main, useSound } from "./Bits";
import { plain } from "./model";
import ExercisePanel from "./ExercisePanel";
import s from "./Words.module.css";
import m from "./Series.module.css";

type Phrase = { phrase: string; english: string; context: string; contextEnglish: string; category: string; level: string };
const PHRASES: Phrase[] = [
  ...new Map(
    [...USEFUL_EXPRESSIONS, ...FRENCH_CORPUS.flatMap((word) => word.collocations.map((phrase) => ({ phrase, english: word.english, context: word.contextSentence, contextEnglish: word.contextSentenceEnglish, category: expressionCategoryOf(word.tags, word.partOfSpeech), level: word.cefrLevel })))]
      .reverse().map((item) => [item.phrase.toLocaleLowerCase("fr"), item] as const),
  ).values(),
].reverse();
const THEMES = [["Tous", AllCategoriesIcon], ["Vie quotidienne", TopicDailyIcon], ["Restaurants et achats", vocabularyThemeIcons.food], ["Travail et rendez-vous", TopicWorkIcon], ["Logement et transport", TopicTravelIcon], ["Clarifier et échanger", ConversationIcon], ["Donner son avis", ExpressionIcon], ["Argumentation", ArgumentIcon], ["Autres", vocabularyThemeIcons.culture]] as const;
const iconOf = (category: string) => THEMES.find(([label]) => label === category)?.[1] ?? ExpressionIcon;

/** An expression, and someone saying it: its sentence is in a speech bubble. */
function Card({ item, theme, onPractise }: { item: Phrase; theme: boolean; onPractise: () => void }) {
  const phrase = useSound(item.phrase);
  const sentence = useSound(item.context);
  const Icon = iconOf(item.category);
  return (
    <article className={m.phrase}>
      <header><span><Icon size={iconSize.md} aria-hidden="true" />{theme ? `${item.category} · ${item.level}` : item.level}</span><Listen sound={phrase} name={item.phrase} /></header>
      <h3 lang="fr" data-long={item.phrase.length > 26 || undefined}><French text={item.phrase} /></h3>
      <English>{item.english}</English>
      <div className={m.bubble}>
        <div><p lang="fr"><French text={item.context} /></p><English>{item.contextEnglish}</English></div>
        <Listen sound={sentence} name={item.context} />
      </div>
      <SurfaceButton className={s.act} onClick={onPractise}><TrainTaskIcon size={iconSize.md} />M’entraîner</SurfaceButton>
    </article>
  );
}
/** Expressions: pieces of real sentences to hear, understand and practise. */
export default function ExpressionsScreen() {
  const [theme, setTheme] = useState<string>("Tous");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(24);
  const [practice, setPractice] = useState<string | null>(null);
  const end = useRef<HTMLSpanElement>(null);
  const found = useMemo(() => PHRASES.filter((item) => (theme === "Tous" || item.category === theme) && plain(`${item.phrase} ${item.english} ${item.context}`).includes(plain(query.trim()))), [theme, query]);
  const left = found.length > limit;
  useEffect(() => {
    if (!left || !end.current) return;
    const seen = new IntersectionObserver((entries) => entries[0].isIntersecting && setLimit((old) => old + 24), { rootMargin: "700px" });
    seen.observe(end.current);
    return () => seen.disconnect();
  }, [left, limit]);
  return (
    <>
      <div className={s.desk}>
        <form className={s.search} role="search" onSubmit={(event) => event.preventDefault()}>
          <label><SearchIcon size={iconSize.xl} aria-hidden="true" /><input type="search" value={query} aria-label="Chercher une expression" placeholder="Que voulez-vous dire, en français ou en anglais ?" onChange={(event) => { setQuery(event.target.value); setLimit(24); }} />{query && <SurfaceButton aria-label="Effacer la recherche" onClick={() => setQuery("")}><CloseIcon size={iconSize.md} /></SurfaceButton>}</label>
        </form>
        <Main icon={<TrainTaskIcon size={iconSize.lg} />} onClick={() => setPractice("")}>S’entraîner</Main>
      </div>
      <nav className={m.marks} aria-label="Thèmes des expressions">
        {THEMES.map(([label, Icon]) => <SurfaceButton key={label} aria-pressed={theme === label} onClick={() => { setTheme(label); setLimit(24); }}><i><Icon size={iconSize.lg} /></i>{label === "Tous" ? "Toutes" : label}<small>{label === "Tous" ? PHRASES.length : PHRASES.filter((item) => item.category === label).length}</small></SurfaceButton>)}
      </nav>
      {practice !== null && <ExercisePanel key={practice + theme} source="expression" expressionCategory={theme} target={practice} onClose={() => setPractice(null)} />}
      {found.length ? <div className={s.grid}>{found.slice(0, limit).map((item) => <Card key={item.phrase} item={item} theme={theme === "Tous"} onPractise={() => setPractice(item.phrase)} />)}</div>
        : <div className={m.empty}><h3>Aucune expression pour « {query} »</h3><p>Essayez un mot plus court, ou un autre thème.</p></div>}
      {left && <span ref={end} className={s.end} />}
    </>
  );
}
