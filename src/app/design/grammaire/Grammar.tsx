// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { AiIcon, AlphabeticalIcon, CloseIcon, DeleteIcon, DisclosureIcon, GoIcon, LessonIcon, LevelIcon, LoadingIcon, MyLessonsIcon, NextIcon, NotionIcon, PlannerIcon, RefreshIcon, SearchIcon, SelectedIcon, iconSize } from "@/components/ui/icons";
import { grammarCategoryIcons } from "@/components/grammar-lab/grammar-marks";
import { LAB_LEVELS, filterLabTopics, topicTags } from "@/lib/grammar-lab/catalogue";
import type { LabHistoryItem } from "@/lib/grammar-lab/history";
import { GRAMMAR_CATEGORIES, GRAMMAR_TOPICS, normalizeTopicText, type GrammarTopic } from "@/lib/grammar-topics";
import h from "@/components/vocabulary/words/Head.module.css";
import { EXAMPLES } from "./examples";
import s from "./page.module.css";

/** What the programme has done with a notion: how many times, when last, and when it comes back. */
export type Met = { times: number; last: string | null; next: string | null };
export type Lesson = { id: string; title: string; level: string; format: string; topicIds: string[] };
type Place = "notions" | "lessons" | "index";
export type Shown = { topic?: GrammarTopic; subject?: string };
const STEP = 12;
export const familyOf = (id: string) => GRAMMAR_CATEGORIES.find((family) => family.id === id);
export const day = (key: string, options: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric" }) => new Intl.DateTimeFormat("fr-FR", options).format(new Date(`${key.slice(0, 10)}T12:00:00`));
export const lessonHref = (item: LabHistoryItem) => (item.format === "original" ? `/grammar/${item.id}` : item.id.startsWith("studio:") ? `/grammar?lesson=${encodeURIComponent(item.id.slice(7))}` : `/grammar-lab/${item.id}`);

/** A sentence with what it teaches lit. */
export const Example = ({ id }: { id: string }) => <span lang="fr">{EXAMPLES[id].split("*").map((part, at) => (at % 2 ? <mark key={at} style={part.includes(" ") ? undefined : { whiteSpace: "nowrap" }}>{part}</mark> : part))}</span>;

export default function Grammar({ shelf, lessons, met, today }: { shelf: LabHistoryItem[]; lessons: Lesson[]; met: Record<string, Met>; today: string }) {
  const [place, setPlace] = useState<Place>("notions"), [query, setQuery] = useState(""), [family, setFamily] = useState("all"), [level, setLevel] = useState("all"), [sort, setSort] = useState<"level" | "az">("level"), [limit, setLimit] = useState(STEP), [shown, setShown] = useState<Shown | null>(null);
  const lessonOf = (id: string) => lessons.find((lesson) => lesson.topicIds.includes(id));
  const key = normalizeTopicText(query.trim()), searching = key.length > 1;
  const topics = useMemo(() => filterLabTopics(searching ? query : "", searching ? "all" : family, searching ? "all" : level, sort), [query, searching, family, level, sort]);
  const mine = shelf.filter((item) => !searching || normalizeTopicText(`${item.title} ${item.topic} ${item.summary} ${item.concepts.map((c) => c.label).join(" ")}`).includes(key));
  useEffect(() => setLimit(STEP), [query, family, level, sort]);
  const coming = Object.entries(met).filter(([, one]) => one.next).sort((a, b) => a[1].next!.localeCompare(b[1].next!)).slice(0, 3).map(([id, one]) => ({ topic: GRAMMAR_TOPICS.find((topic) => topic.id === id)!, ...one }));
  const when = (key: string) => (key === today ? "aujourd’hui" : new Date(key).getTime() - new Date(today).getTime() < 6.5 * 864e5 ? day(key) : `le ${day(key, { day: "numeric", month: "long" })}`);
  const go = (next: Place) => { setPlace(next); setQuery(""); };
  const cards = (list: GrammarTopic[]) => (
    <div className={s.cards} key={`${family}${level}${sort}${searching}`}>
      {list.map((topic, at) => {
        const lesson = lessonOf(topic.id), seen = met[topic.id], Icon = grammarCategoryIcons[topic.category];
        return (
          <SurfaceButton key={topic.id} className={s.card} style={{ "--n": at % STEP } as CSSProperties} onClick={() => setShown({ topic })}>
            <small><Icon size={iconSize.md} aria-hidden="true" />{familyOf(topic.category)?.shortTitle} · {topic.level}</small>
            <b className={s.example}><Example id={topic.id} /></b>
            <h3>{topic.title}</h3>
            <p>{topic.description}</p>
            <footer>{lesson ? <><LessonIcon size={iconSize.md} aria-hidden="true" /><span><b>Leçon prête</b></span></> : <><AiIcon size={iconSize.md} aria-hidden="true" /><span>Leçon à créer</span></>}<em>{seen?.next ? `Prévu ${when(seen.next)}` : seen?.last ? `Travaillé le ${day(seen.last, { day: "numeric", month: "short" })}` : ""}</em></footer>
          </SurfaceButton>
        );
      })}
    </div>
  );
  const make = <SurfaceButton className={s.make} onClick={() => setShown({ subject: query.trim() })}><i><AiIcon size={iconSize.xl} /></i><span><b>Une leçon sur « {query.trim()} »</b><small>Elle répondra à cette question, même si elle n’est pas dans la liste.</small></span><NextIcon size={iconSize.lg} /></SurfaceButton>;
  return (
    <div className={s.page}>
      <header className={h.head}>
        <h1>Grammaire</h1>
        <div role="navigation" aria-label="Espaces de grammaire">
          {([["notions", "Notions", NotionIcon], ["lessons", "Mes leçons", MyLessonsIcon], ["index", "Index", AlphabeticalIcon]] as const).map(([id, label, Icon]) => <SurfaceButton key={id} href={`#${id}`} aria-current={place === id ? "page" : undefined} onClick={(event) => { event.preventDefault(); go(id); }}><i><Icon size={iconSize.xl} /></i>{label}</SurfaceButton>)}
        </div>
        <SurfaceButton className={h.review} onClick={() => setShown({ subject: "" })}><i><AiIcon size={iconSize.lg} /></i>Créer une leçon</SurfaceButton>
      </header>
      <label className={s.search}>
        <SearchIcon size={iconSize.xl} aria-hidden="true" />
        <input value={query} maxLength={300} onChange={(event) => setQuery(event.target.value)} placeholder="Une notion, un mot, ou votre question : « quand dit-on j’y vais ? »" aria-label="Chercher une notion ou une leçon" />
        {query && <TooltipButton tooltip="Effacer" aria-label="Effacer" onClick={() => setQuery("")}><CloseIcon size={iconSize.lg} /></TooltipButton>}
      </label>

      {searching && place !== "index" ? (
        <>
          {mine.length > 0 && <section className={s.part}><h2>Dans mes leçons <small>{mine.length}</small></h2><Lessons items={mine.slice(0, 3)} onConcept={(name) => { setPlace("index"); setQuery(name); }} /></section>}
          {topics.length > 0 && <section className={s.part}><h2>Notions <small>{topics.length}</small></h2>{cards(topics.slice(0, limit))}</section>}
          {make}
        </>
      ) : place === "notions" ? (
        <>
          <section className={s.top}>
            <Map family={family} level={level} onPick={(f, l) => { setFamily(f); setLevel(l); }} onOpen={(topic) => setShown({ topic })} lessonOf={lessonOf} met={met} />
            {coming.length > 0 && (
              <aside className={s.coming}>
                <h2><PlannerIcon size={iconSize.lg} aria-hidden="true" />Dans votre parcours</h2>
                {coming.map(({ topic, next, times }, at) => (
                  <SurfaceButton key={topic.id} onClick={() => setShown({ topic })} style={{ "--n": at } as CSSProperties}>
                    <small>{when(next!)}{times > 0 ? " · on y revient" : " · nouveau"}</small>
                    <b><Example id={topic.id} /></b>
                    <span>{topic.title}</span>
                  </SurfaceButton>
                ))}
              </aside>
            )}
          </section>
          <section className={s.part}>
            <header><h2>{family === "all" ? "Toutes les notions" : familyOf(family)?.title}{level !== "all" && `, niveau ${level}`} <small>{topics.length}</small></h2><SurfaceButton className={s.tool} onClick={() => setSort(sort === "level" ? "az" : "level")}>{sort === "level" ? <LevelIcon size={iconSize.md} /> : <AlphabeticalIcon size={iconSize.md} />}{sort === "level" ? "Par niveau" : "De A à Z"}</SurfaceButton></header>
            {cards(topics.slice(0, limit))}
            {!topics.length && <p className={s.none}>Aucune notion ici. Choisissez une autre case de la carte.</p>}
            {topics.length > limit && <SurfaceButton className={s.more} onClick={() => setLimit(limit + STEP)}><DisclosureIcon size={iconSize.md} />Voir {Math.min(STEP, topics.length - limit)} notions de plus</SurfaceButton>}
          </section>
        </>
      ) : place === "lessons" ? <MyLessons items={mine} onConcept={(name) => { setPlace("index"); setQuery(name); }} /> : <Index items={shelf} query={key} />}
      <NotionWindow shown={shown} lesson={shown?.topic && lessonOf(shown.topic.id)} seen={shown?.topic && met[shown.topic.id]} when={when} onClose={() => setShown(null)} />
    </div>
  );
}

/** Every notion is a dot, at the crossing of its family and its level. A name keeps its row or its column. */
function Map({ family, level, onPick, onOpen, lessonOf, met }: { family: string; level: string; onPick: (family: string, level: string) => void; onOpen: (topic: GrammarTopic) => void; lessonOf: (id: string) => Lesson | undefined; met: Record<string, Met> }) {
  const lit = (f: string, l: string) => (family === "all" || family === f) && (level === "all" || level === l);
  return (
    <div className={s.map} role="group" aria-label="La carte des notions">
      <SurfaceButton className={s.all} aria-pressed={family === "all" && level === "all"} onClick={() => onPick("all", "all")}><b>{GRAMMAR_TOPICS.length}</b> notions</SurfaceButton>
      {LAB_LEVELS.map((l) => <SurfaceButton key={l} className={s.column} aria-pressed={level === l} aria-label={`Niveau ${l}`} onClick={() => onPick(family, level === l ? "all" : l)}>{l}</SurfaceButton>)}
      {GRAMMAR_CATEGORIES.map((row) => {
        const Icon = grammarCategoryIcons[row.id];
        return [
          <SurfaceButton key={row.id} className={s.row} aria-pressed={family === row.id} onClick={() => onPick(family === row.id ? "all" : row.id, level)}><i><Icon size={iconSize.lg} /></i>{row.shortTitle}<small>{GRAMMAR_TOPICS.filter((topic) => topic.category === row.id).length}</small></SurfaceButton>,
          ...LAB_LEVELS.map((l) => (
            <span key={row.id + l} className={s.cell} data-lit={lit(row.id, l) || undefined}>
              {GRAMMAR_TOPICS.filter((topic) => topic.category === row.id && topic.level === l).map((topic) => { const state = lessonOf(topic.id) ? "ready" : met[topic.id]?.times ? "seen" : met[topic.id]?.next ? "next" : undefined; return <TooltipButton key={topic.id} tooltip={topic.title} aria-label={topic.title} data-state={state} onClick={() => onOpen(topic)}><i /></TooltipButton>; })}
            </span>
          )),
        ];
      })}
      <p><span data-state="ready"><i />Leçon prête</span><span data-state="seen"><i />Travaillée dans votre parcours</span><span data-state="next"><i />À venir</span><span><i />À découvrir</span></p>
    </div>
  );
}

export function Lessons({ items, onConcept }: { items: LabHistoryItem[]; onConcept?: (name: string) => void }) {
  return (
    <div className={s.lessons}>
      {items.map((item, at) => {
        const Icon = grammarCategoryIcons[item.category];
        return (
          <article key={item.id} className={s.lesson} style={{ "--n": at % STEP } as CSSProperties}>
            <small><Icon size={iconSize.md} aria-hidden="true" />{familyOf(item.category)?.shortTitle} · {item.level}{item.minutes ? ` · ${item.minutes} min` : ""}<time>{day(item.updatedAt, { day: "numeric", month: "short" })}</time></small>
            <SurfaceButton href={lessonHref(item)}><h3>{item.title}</h3></SurfaceButton>
            <p>{item.summary}</p>
            {item.format === "original" && <strong><RefreshIcon size={iconSize.sm} aria-hidden="true" />Ancienne version, à refaire</strong>}
            {onConcept && <div>{item.concepts.slice(0, 3).map((concept) => <SurfaceButton key={concept.label} onClick={() => onConcept(concept.label.split(" · ")[0])}>{concept.label.split(" · ")[0]}</SurfaceButton>)}</div>}
            <footer>
              <TooltipButton tooltip="Refaire la leçon" aria-label={`Refaire ${item.title}`} className={s.mark}><RefreshIcon size={iconSize.lg} /></TooltipButton>
              <TooltipButton tooltip="Supprimer la leçon" aria-label={`Supprimer ${item.title}`} className={s.mark}><DeleteIcon size={iconSize.lg} /></TooltipButton>
              <SurfaceButton className={s.open} href={lessonHref(item)}>Ouvrir<GoIcon size={iconSize.md} /></SurfaceButton>
            </footer>
          </article>
        );
      })}
    </div>
  );
}
export function MyLessons({ items, onConcept }: { items: LabHistoryItem[]; onConcept: (name: string) => void }) {
  const [level, setLevel] = useState("all"), list = items.filter((item) => level === "all" || item.level === level);
  return (
    <section className={s.part}>
      <header>
        <h2>Mes leçons <small>{list.length}</small></h2>
        <div className={s.levels} role="group" aria-label="Niveau">{["all", ...LAB_LEVELS.filter((l) => items.some((item) => item.level === l))].map((l) => <SurfaceButton key={l} aria-pressed={level === l} onClick={() => setLevel(l)}>{l === "all" ? "Toutes" : l}</SurfaceButton>)}</div>
      </header>
      <Lessons items={list} onConcept={onConcept} key={level} />
    </section>
  );
}

const bare = (label: string) => { const name = label.split(" · ")[0].replace(/^(?:le |la |les |l[’'])/i, "").trim(); return name.charAt(0).toLocaleUpperCase("fr") + name.slice(1); };
/** The index at the end of a book: every point my lessons explain, and which lesson to open for it. */
export function Index({ items, query }: { items: LabHistoryItem[]; query: string }) {
  const [chosen, setChosen] = useState("");
  const all = useMemo(() => {
    const found = new globalThis.Map<string, { name: string; meaning: string; lessons: LabHistoryItem[] }>();
    for (const item of items) for (const concept of item.concepts) { const name = bare(concept.label), id = normalizeTopicText(name), one = found.get(id); if (!one) found.set(id, { name, meaning: concept.description, lessons: [item] }); else if (!one.lessons.includes(item)) { one.lessons.push(item); const about = (lesson: LabHistoryItem) => normalizeTopicText(lesson.title).replace(/^(?:le |la |les |l[’'])/, "").startsWith(id); if (about(item) && !about(one.lessons[0])) { one.meaning = concept.description; one.lessons.unshift(one.lessons.pop()!); } } }
    return [...found.values()].sort((a, b) => a.name.localeCompare(b.name, "fr"));
  }, [items]);
  const plain = normalizeTopicText(bare(query)), list = all.filter((one) => !query || normalizeTopicText(`${one.name} ${one.meaning}`).includes(plain)), one = list.find((item) => item.name === chosen) ?? (query ? list[0] : undefined);
  const letters = [...new Set(list.map((item) => normalizeTopicText(item.name)[0].toUpperCase()))];
  return (
    <section className={s.book} data-open={one ? true : undefined}>
      <div>
        {letters.map((letter) => (
          <div key={letter}>
            <b>{letter}</b>
            <ul>{list.filter((item) => normalizeTopicText(item.name)[0].toUpperCase() === letter).map((item) => <li key={item.name}><SurfaceButton aria-pressed={one === item} onClick={() => setChosen(item.name)}><span>{item.name}</span><i /><small>{item.lessons.length}</small></SurfaceButton></li>)}</ul>
          </div>
        ))}
        {!list.length && <p className={s.none}>Vos leçons n’expliquent pas encore ce point.</p>}
      </div>
      {one && (
        <aside key={one.name}>
          <h2>{one.name}</h2>
          <p>{one.meaning}</p>
          <small>{one.lessons.length > 1 ? `${one.lessons.length} leçons l’expliquent` : "Une leçon l’explique"}</small>
          {one.lessons.map((item) => <SurfaceButton key={item.id} href={lessonHref(item)}><LessonIcon size={iconSize.lg} aria-hidden="true" /><span><b>{item.title}</b><small>{item.level}{item.minutes ? ` · ${item.minutes} min` : ""}</small></span><GoIcon size={iconSize.md} /></SurfaceButton>)}
        </aside>
      )}
    </section>
  );
}

/** One notion, or a question of one's own: open its lesson, or have one made. */
export function NotionWindow({ shown, lesson, seen, when, onClose }: { shown: Shown | null; lesson?: Lesson; seen?: Met; when: (key: string) => string; onClose: () => void }) {
  const frame = useRef<HTMLDialogElement>(null), [level, setLevel] = useState("B1"), [subject, setSubject] = useState(""), [need, setNeed] = useState(""), [own, setOwn] = useState(false), [making, setMaking] = useState(false), topic = shown?.topic;
  useEffect(() => {
    if (shown) { setLevel(shown.topic?.level ?? "B1"); setSubject(shown.subject ?? ""); setNeed(""); setOwn(false); setMaking(false); frame.current?.showModal(); } else frame.current?.close();
  }, [shown]);
  const Icon = topic ? grammarCategoryIcons[topic.category] : AiIcon, ready = lesson && !own;
  let side: ReactNode = null;
  if (shown) side = making ? (
    <div className={s.preparing} role="status"><LoadingIcon size={iconSize.xl} className="motion-turn" aria-hidden="true" /><h3>Votre leçon s’écrit…</h3><p>Vous pouvez fermer cette fenêtre : la leçon vous attendra dans « Mes leçons ».</p></div>
  ) : ready ? (
    <div className={s.ready}>
      <h3>Votre leçon est prête</h3>
      <SurfaceButton href={lesson.format === "original" ? `/grammar/${lesson.id}` : `/grammar?lesson=${encodeURIComponent(lesson.id)}`}><LessonIcon size={iconSize.xl} aria-hidden="true" /><span><b>{lesson.title}</b><small>Niveau {lesson.level}</small></span><GoIcon size={iconSize.lg} /></SurfaceButton>
      <SurfaceButton className={s.tool} onClick={() => setOwn(true)}><AiIcon size={iconSize.md} />Une autre leçon, faite pour moi</SurfaceButton>
    </div>
  ) : (
    <form onSubmit={(event) => { event.preventDefault(); setMaking(true); }}>
      <section><h3>À quel niveau ?</h3><div className={s.steps} role="radiogroup" aria-label="Niveau de la leçon">{LAB_LEVELS.map((l, at) => <SurfaceButton key={l} type="button" role="radio" aria-checked={level === l} data-under={LAB_LEVELS.indexOf(level) > at || undefined} style={{ "--n": at } as CSSProperties} onClick={() => setLevel(l)}><i />{l}</SurfaceButton>)}</div></section>
      <section><h3>Qu’est-ce qui vous gêne ? <small>si vous voulez</small></h3><textarea value={need} maxLength={1200} rows={3} onChange={(event) => setNeed(event.target.value)} placeholder="Je ne sais jamais où placer le pronom quand il y a deux verbes." aria-label="Ce qui vous gêne" /></section>
      <SurfaceButton type="submit" className={h.review} disabled={!topic && subject.trim().length < 2}><i><AiIcon size={iconSize.lg} /></i>Créer ma leçon</SurfaceButton>
    </form>
  );
  return (
    <dialog ref={frame} className={s.window} aria-label={topic?.title ?? "Une leçon sur mesure"} onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => event.target === event.currentTarget && onClose()}>
      {shown && (
        <div>
          <TooltipButton tooltip="Fermer" aria-label="Fermer" className={`${s.mark} ${s.close}`} onClick={onClose}><CloseIcon size={iconSize.lg} /></TooltipButton>
          <div className={s.about}>
            <small><Icon size={iconSize.md} aria-hidden="true" />{topic ? `${familyOf(topic.category)?.title} · ${topic.level}` : "Votre question"}</small>
            {topic ? <><b className={s.example}><Example id={topic.id} /></b><h2>{topic.title}</h2><p>{topic.description}</p><p className={s.tags}>{topicTags(topic).join(" · ")}</p></> : <textarea value={subject} maxLength={300} rows={4} autoFocus onChange={(event) => setSubject(event.target.value)} placeholder="Quand dit-on « j’y vais » ?" aria-label="Votre question de grammaire" />}
            {seen && <ul>{seen.times > 0 && <li><SelectedIcon size={iconSize.md} aria-hidden="true" />Travaillée {seen.times > 1 ? `${seen.times} fois` : "une fois"}, le {day(seen.last!, { day: "numeric", month: "long" })}</li>}{seen.next && <li><PlannerIcon size={iconSize.md} aria-hidden="true" />Prévue {when(seen.next)}</li>}</ul>}
          </div>
          <div className={s.side} key={making ? "making" : ready ? "ready" : "make"}>{side}</div>
        </div>
      )}
    </dialog>
  );
}
