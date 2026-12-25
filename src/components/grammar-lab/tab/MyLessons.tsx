// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { ErrorMessage } from "@/components/ui";
import DemoBadge from "@/components/ui/DemoBadge";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { DeleteIcon, DisclosureIcon, GoIcon, LessonIcon, LoadingIcon, RefreshIcon, iconSize } from "@/components/ui/icons";
import { LAB_LEVELS } from "@/lib/grammar-lab/catalogue";
import type { LabHistoryItem } from "@/lib/grammar-lab/history";
import { NOTION_NAMES } from "@/lib/grammar-lab/notions";
import { GRAMMAR_TOPICS } from "@/lib/grammar-topics";
import { grammarCategoryIcons } from "../grammar-marks";
import { Find, dateText, familyOf, lessonHref, lg, md, plain, tight } from "./shared";
import type { Grammar } from "./useGrammar";
import s from "./Grammar.module.css";

const STEP = 9;
export const holds = (item: LabHistoryItem, key: string) => plain(`${item.title} ${item.topic} ${item.summary} ${item.concepts.map((concept) => concept.label).join(" ")}`).includes(key);
const short = (label: string) => tight(label.split(" · ")[0]);

/** Every saved lesson, the newest first, with what can be done to it. */
export default function MyLessons({ g, onConcept }: { g: Grammar; onConcept: (name: string) => void }) {
  const [level, setLevel] = useState("all"), [query, setQuery] = useState(""), [limit, setLimit] = useState(STEP);
  const list = g.shelf.filter((item) => (level === "all" || item.level === level) && holds(item, plain(query)));
  return (
    <section className={s.part} id="mes-lecons" aria-label="Mes leçons">
      <header>
        <h2>Mes leçons <small>{list.length}</small></h2>
        <Find label="Rechercher dans mes leçons" placeholder="Un titre, une notion" value={query} onChange={(value) => { setQuery(value); setLimit(STEP); }} />
        <div className={s.levels} role="group" aria-label="Niveau des leçons">{["all", ...LAB_LEVELS.filter((l) => g.shelf.some((item) => item.level === l))].map((l) => <SurfaceButton key={l} aria-pressed={level === l} onClick={() => { setLevel(l); setLimit(STEP); }}>{l === "all" ? "Toutes" : l}</SurfaceButton>)}</div>
      </header>
      <ErrorMessage message={g.error} report="Grammar: my lessons" />
      <div className={s.lessons}>
        {list.slice(0, limit).map((item, at) => {
          const Icon = grammarCategoryIcons[item.category], doing = g.working[item.id];
          return (
            <article key={item.id} data-history-lesson={item.id} aria-busy={!!doing} className={s.lesson} style={{ "--n": at % STEP } as CSSProperties}>
              <small><Icon {...md} />{familyOf(item.category)?.shortTitle} · {item.level}{item.minutes ? ` · ${item.minutes} min` : ""}<time>{dateText(item.updatedAt, { day: "numeric", month: "short" })}</time></small>
              <SurfaceButton href={lessonHref(item)}><h3>{tight(item.title)}</h3></SurfaceButton>
              <p>{tight(item.summary)}</p>
              {item.format === "original" ? <strong><RefreshIcon size={iconSize.sm} aria-hidden="true" />Ancienne version, à refaire</strong> : <div>{item.concepts.slice(0, 3).map((concept) => <SurfaceButton key={concept.label} onClick={() => onConcept(concept.label)}>{short(concept.label)}</SurfaceButton>)}</div>}
              <footer>
                <TooltipButton tooltip="Refaire la leçon" aria-label={`Refaire ${item.title}`} className={s.mark} disabled={!g.ready || !!doing} onClick={() => void g.remake(item)}>{doing === "again" ? <LoadingIcon {...lg} className="motion-turn" /> : <RefreshIcon {...lg} />}</TooltipButton>
                <TooltipButton tooltip="Supprimer la leçon" aria-label={`Supprimer ${item.title}`} className={s.mark} disabled={!!doing} onClick={() => void g.remove(item)}><DeleteIcon {...lg} /></TooltipButton>
                <DemoBadge kind="grammarLessons" id={item.id} />
                <SurfaceButton className={s.open} href={lessonHref(item)}>Ouvrir<GoIcon {...md} /></SurfaceButton>
              </footer>
            </article>
          );
        })}
      </div>
      {!list.length && <p className={s.none}>{g.shelf.length ? "Aucune leçon pour cette recherche." : "Vos leçons prendront place ici."}</p>}
      {list.length > limit && <SurfaceButton className={s.more} onClick={() => setLimit(limit + STEP)}><DisclosureIcon {...md} />Voir {Math.min(STEP, list.length - limit)} leçons de plus</SurfaceButton>}
    </section>
  );
}

const bare = (label: string) => { const name = label.split(" · ")[0].replace(/^(?:le |la |les |l[’'])/i, "").trim(); return name.charAt(0).toLocaleUpperCase("fr") + name.slice(1); };
/** The point's own lesson says what it means; failing that the catalogue; a passing mention comes last. */
function points(items: LabHistoryItem[]) {
  const found = new Map<string, { name: string; meaning: string; sure: boolean; lessons: LabHistoryItem[] }>();
  for (const item of items)
    for (const concept of item.concepts) {
      const name = bare(concept.label), key = plain(name);
      if (!key) continue;
      const one = found.get(key) ?? { name, meaning: concept.description, sure: false, lessons: [] };
      if (!one.lessons.includes(item)) one.lessons.push(item);
      if (!one.sure && concept.description && plain(bare(item.title)).startsWith(key)) { one.meaning = concept.description; one.sure = true; one.lessons = [item, ...one.lessons.filter((other) => other !== item)]; }
      one.meaning ||= concept.description;
      found.set(key, one);
    }
  for (const [key, one] of found) {
    const topic = !one.sure && GRAMMAR_TOPICS.find((topic) => key === plain(NOTION_NAMES[topic.id] ?? "") || key === plain(bare(topic.title)));
    if (topic) one.meaning = topic.description;
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name, "fr"));
}
/** The index at the end of a book: every point my lessons explain, and the lessons to open for it. */
export function Index({ items, first }: { items: LabHistoryItem[]; first: string }) {
  const [query, setQuery] = useState(""), [chosen, setChosen] = useState(first ? plain(bare(first)) : ""), all = useMemo(() => points(items), [items]);
  const key = plain(query), list = all.filter((one) => plain(`${one.name} ${one.meaning}`).includes(key)), one = list.find((item) => plain(item.name) === chosen) ?? (key ? list[0] : undefined);
  const initial = (name: string) => plain(name).charAt(0).toUpperCase(), letters = [...new Set(list.map((item) => initial(item.name)))];
  return (
    <section className={s.part} aria-label="Index">
      <header><h2>Index <small>{list.length}</small></h2><Find label="Rechercher dans l’index" placeholder="Un point de grammaire" value={query} onChange={setQuery} /></header>
      <div className={s.index} data-open={one ? true : undefined}>
        <div role="navigation" aria-label="Index des notions">
          {letters.map((letter) => (
            <div key={letter}>
              <b>{letter}</b>
              <ul>{list.filter((item) => initial(item.name) === letter).map((item) => <li key={item.name}><SurfaceButton aria-pressed={one === item} onClick={() => setChosen(plain(item.name))}><span>{tight(item.name)}</span><i /><small>{item.lessons.length}</small></SurfaceButton></li>)}</ul>
            </div>
          ))}
          {!list.length && <p className={s.none}>{all.length ? "Vos leçons n’expliquent pas encore ce point." : "Les points de vos leçons prendront place ici."}</p>}
        </div>
        {one && (
          <aside key={one.name} aria-live="polite">
            <h2>{tight(one.name)}</h2>
            <p>{tight(one.meaning)}</p>
            <small>{one.lessons.length > 1 ? `${one.lessons.length} leçons l’expliquent` : "Une leçon l’explique"}</small>
            {one.lessons.map((item) => <SurfaceButton key={item.id} href={lessonHref(item)}><LessonIcon {...lg} /><span><b>{tight(item.title)}</b><small>{item.level}{item.minutes ? ` · ${item.minutes} min` : ""}</small></span><GoIcon {...md} /></SurfaceButton>)}
          </aside>
        )}
      </div>
    </section>
  );
}
