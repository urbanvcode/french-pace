// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useMemo, useState, type CSSProperties } from "react";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { AiIcon, AlphabeticalIcon, CloseIcon, DisclosureIcon, LessonIcon, LevelIcon, MyLessonsIcon, NextIcon, NotionIcon, SearchIcon, iconSize } from "@/components/ui/icons";
import { grammarCategoryIcons } from "@/components/grammar-lab/grammar-marks";
import h from "@/components/vocabulary/words/Head.module.css";
import { LAB_LEVELS, filterLabTopics } from "@/lib/grammar-lab/catalogue";
import type { LabHistoryItem } from "@/lib/grammar-lab/history";
import { GRAMMAR_CATEGORIES, GRAMMAR_TOPICS, normalizeTopicText } from "@/lib/grammar-topics";
import { Example, Index, Lessons, MyLessons, NotionWindow, day, familyOf, type Lesson, type Met, type Shown } from "./Grammar";
import shared from "./page.module.css";
import s from "./Notions.module.css";

type Place = "notions" | "lessons" | "index";
const STEP = 9, md = { size: iconSize.md, "aria-hidden": true } as const;
/** French keeps its question mark on the same line. */
const tight = (title: string) => title.replace(/ ([?:!»])/g, "\u00a0$1");

export default function Notions({ shelf, lessons, met, today }: { shelf: LabHistoryItem[]; lessons: Lesson[]; met: Record<string, Met>; today: string }) {
  const lessonOf = (id: string) => lessons.find((lesson) => lesson.topicIds.includes(id));
  const coming = Object.entries(met).filter(([, one]) => one.next).sort((a, b) => a[1].next!.localeCompare(b[1].next!)).slice(0, 3).map(([id, one]) => ({ topic: GRAMMAR_TOPICS.find((topic) => topic.id === id)!, next: one.next!, times: one.times }));
  // The list opens on the level being studied: nobody at B1 wants « être et avoir » first.
  const [place, setPlace] = useState<Place>("notions"), [query, setQuery] = useState(""), [family, setFamily] = useState("all"), [level, setLevel] = useState<string>(coming[0]?.topic.level ?? "all"), [sort, setSort] = useState<"level" | "az">("level"), [limit, setLimit] = useState(STEP), [shown, setShown] = useState<Shown | null>(null);
  const key = normalizeTopicText(query.trim()), searching = key.length > 1;
  const topics = useMemo(() => filterLabTopics(searching ? query : "", searching ? "all" : family, searching ? "all" : level, sort), [query, searching, family, level, sort]);
  const mine = shelf.filter((item) => !searching || normalizeTopicText(`${item.title} ${item.topic} ${item.summary} ${item.concepts.map((c) => c.label).join(" ")}`).includes(key));
  const when = (date: string) => (date === today ? "aujourd’hui" : new Date(date).getTime() - new Date(today).getTime() < 6.5 * 864e5 ? day(date, { weekday: "long" }) : `le ${day(date, { day: "numeric", month: "long" })}`);
  const go = (next: Place) => { setPlace(next); setQuery(""); };
  const narrow = (f: string, l: string) => { setFamily(f); setLevel(l); setLimit(STEP); };
  const concept = (name: string) => { setPlace("index"); setQuery(name); };
  const count = (f: string) => GRAMMAR_TOPICS.filter((topic) => (f === "all" || topic.category === f) && (level === "all" || topic.level === level)).length;
  const cards = (
    <div className={s.cards} key={`${family}${level}${sort}${searching}`}>
      {topics.slice(0, limit).map((topic, at) => {
        const ready = lessonOf(topic.id), seen = met[topic.id], Icon = grammarCategoryIcons[topic.category];
        return (
          <SurfaceButton key={topic.id} style={{ "--n": at % STEP } as CSSProperties} onClick={() => setShown({ topic })}>
            <b><Example id={topic.id} /></b>
            <h3>{tight(topic.title)}</h3>
            <small><Icon {...md} />{familyOf(topic.category)?.shortTitle} · {topic.level}<em data-ready={ready ? true : undefined}>{ready ? <><LessonIcon {...md} />Leçon prête</> : seen?.next ? `Prévu ${when(seen.next)}` : ""}</em></small>
          </SurfaceButton>
        );
      })}
    </div>
  );
  const more = topics.length > limit && <SurfaceButton className={shared.more} onClick={() => setLimit(limit + STEP)}><DisclosureIcon {...md} />Voir {Math.min(STEP, topics.length - limit)} notions de plus</SurfaceButton>;
  return (
    <div className={`${shared.page} ${s.page}`}>
      <header className={h.head}>
        <h1>Grammaire</h1>
        <div role="navigation" aria-label="Espaces de grammaire">
          {([["notions", "Notions", NotionIcon], ["lessons", "Mes leçons", MyLessonsIcon], ["index", "Index", AlphabeticalIcon]] as const).map(([id, label, Icon]) => <SurfaceButton key={id} href={`#${id}`} aria-current={place === id ? "page" : undefined} onClick={(event) => { event.preventDefault(); go(id); }}><i><Icon size={iconSize.xl} /></i>{label}</SurfaceButton>)}
        </div>
        <SurfaceButton className={h.review} onClick={() => setShown({ subject: "" })}><i><AiIcon size={iconSize.lg} /></i>Créer une leçon</SurfaceButton>
      </header>
      <label className={shared.search}>
          <SearchIcon size={iconSize.xl} aria-hidden="true" />
          <input value={query} maxLength={300} onChange={(event) => { setQuery(event.target.value); setLimit(STEP); }} placeholder="Une notion, un mot, ou votre question : « quand dit-on j’y vais ? »" aria-label="Chercher une notion ou une leçon" />
          {query && <TooltipButton tooltip="Effacer" aria-label="Effacer" onClick={() => setQuery("")}><CloseIcon size={iconSize.lg} /></TooltipButton>}
        </label>

      {place === "index" ? <Index items={shelf} query={key} />
        : searching ? (
          <>
            {mine.length > 0 && <section className={shared.part}><h2>Dans mes leçons <small>{mine.length}</small></h2><Lessons items={mine.slice(0, 3)} onConcept={concept} /></section>}
            {topics.length > 0 && <section className={shared.part}><h2>Notions <small>{topics.length}</small></h2>{cards}{more}</section>}
            <SurfaceButton className={shared.make} onClick={() => setShown({ subject: query.trim() })}><i><AiIcon size={iconSize.xl} /></i><span><b>Une leçon sur « {query.trim()} »</b><small>Elle répondra à cette question, même si elle n’est pas dans la liste.</small></span><NextIcon size={iconSize.lg} /></SurfaceButton>
          </>
        ) : place === "lessons" ? <MyLessons items={mine} onConcept={concept} /> : (
          <>
            {coming.length > 0 && (
              <section className={s.next} aria-label="Dans votre parcours">
                {coming.map(({ topic, next, times }, at) => (
                  <SurfaceButton key={topic.id} style={{ "--n": at } as CSSProperties} onClick={() => setShown({ topic })}>
                    <small>{at === 0 ? `Dans votre parcours, ${when(next)}` : when(next)}</small>
                    <b><Example id={topic.id} /></b>
                    <span>{tight(topic.title)}{times > 0 ? " · on y revient" : " · nouveau"}</span>
                  </SurfaceButton>
                ))}
              </section>
            )}
            <section className={shared.part}>
              <div className={s.choose}>
                <div role="group" aria-label="Familles">{[{ id: "all", shortTitle: "Tout" }, ...GRAMMAR_CATEGORIES].map((one) => <SurfaceButton key={one.id} aria-pressed={family === one.id} onClick={() => narrow(one.id, level)}>{one.shortTitle}<small>{count(one.id)}</small></SurfaceButton>)}</div>
                <div role="group" aria-label="Niveaux">{["all", ...LAB_LEVELS].map((l) => <SurfaceButton key={l} aria-pressed={level === l} onClick={() => narrow(family, l)}>{l === "all" ? "Tous" : l}</SurfaceButton>)}<TooltipButton tooltip={sort === "level" ? "Ranger de A à Z" : "Ranger par niveau"} aria-label={sort === "level" ? "Ranger de A à Z" : "Ranger par niveau"} className={shared.mark} onClick={() => setSort(sort === "level" ? "az" : "level")}>{sort === "level" ? <AlphabeticalIcon size={iconSize.lg} /> : <LevelIcon size={iconSize.lg} />}</TooltipButton></div>
              </div>
              {cards}
              {!topics.length && <p className={shared.none}>Aucune notion de cette famille à ce niveau.</p>}
              {more}
            </section>
          </>
        )}
      <NotionWindow shown={shown} lesson={shown?.topic && lessonOf(shown.topic.id)} seen={shown?.topic && met[shown.topic.id]} when={when} onClose={() => setShown(null)} />
    </div>
  );
}
