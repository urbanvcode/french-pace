// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type CSSProperties } from "react";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { AiIcon, AlphabeticalIcon, BackIcon, CloseIcon, LessonIcon, MyLessonsIcon, NextIcon, NotionIcon, PreviousIcon, SearchIcon, iconSize } from "@/components/ui/icons";
import h from "@/components/vocabulary/words/Head.module.css";
import { LAB_LEVELS, filterLabTopics } from "@/lib/grammar-lab/catalogue";
import type { LabHistoryItem } from "@/lib/grammar-lab/history";
import { GRAMMAR_CATEGORIES, GRAMMAR_TOPICS, normalizeTopicText, type GrammarTopic } from "@/lib/grammar-topics";
import { Example, Index, MyLessons, NotionWindow, day, familyOf, lessonHref, type Lesson, type Met, type Shown } from "./Grammar";
import { FACES, NAMES, Picture } from "./names";
import shared from "./page.module.css";
import s from "./Calm.module.css";

type Place = "notions" | "lessons" | "index";
const md = { size: iconSize.md, "aria-hidden": true } as const, lg = { size: iconSize.lg, "aria-hidden": true } as const;
const nameOf = (topic: GrammarTopic) => (NAMES[topic.id] ?? topic.title).replace(/ ([?:!;»])/g, "\u00a0$1").replace(/« /g, "«\u00a0");

/** One notion at a time: its picture, its sentence, its lesson. Beside it, six pictures to go elsewhere. */
export default function Calm({ shelf, lessons, met, today }: { shelf: LabHistoryItem[]; lessons: Lesson[]; met: Record<string, Met>; today: string }) {
  const lessonOf = (id: string) => lessons.find((lesson) => lesson.topicIds.includes(id));
  const coming = Object.entries(met).filter(([, one]) => one.next).sort((a, b) => a[1].next!.localeCompare(b[1].next!)).slice(0, 5).map(([id]) => GRAMMAR_TOPICS.find((topic) => topic.id === id)!);
  const [place, setPlace] = useState<Place>("notions"), [pointed, setPointed] = useState(""), [query, setQuery] = useState(""), [family, setFamily] = useState(""), [level, setLevel] = useState<string>(coming[0]?.level ?? "all"), [chosen, setChosen] = useState<GrammarTopic>(coming[0] ?? GRAMMAR_TOPICS[0]), [shown, setShown] = useState<Shown | null>(null);
  const when = (date: string) => (date === today ? "aujourd’hui" : new Date(date).getTime() - new Date(today).getTime() < 6.5 * 864e5 ? day(date, { weekday: "long" }) : day(date, { day: "numeric", month: "long" }));
  const key = normalizeTopicText(query.trim()), searching = key.length > 1;
  const list = searching ? [...new Set([...GRAMMAR_TOPICS.filter((topic) => normalizeTopicText(nameOf(topic)).includes(key)), ...filterLabTopics(query, "all", "all", "level")])].slice(0, 8) : family ? filterLabTopics("", family, level, "level") : coming;
  const at = list.findIndex((topic) => topic.id === chosen.id), lesson = lessonOf(chosen.id), saved = lesson && shelf.find((item) => item.id === lesson.id || item.id === `studio:${lesson.id}`), next = met[chosen.id]?.next;
  const enter = (id: string) => { const inside = filterLabTopics("", id, level, "level"), all = inside.length ? inside : filterLabTopics("", id, "all", "level"); if (!inside.length) setLevel("all"); setFamily(id); setChosen(all[0]); };
  const home = () => { setFamily(""); setQuery(""); if (coming[0]) setChosen(coming[0]); };
  const names = <ul key={`${family}${level}${searching}`}>{list.map((topic, index) => <li key={topic.id} style={{ "--n": index } as CSSProperties}><SurfaceButton aria-pressed={chosen.id === topic.id} onClick={() => setChosen(topic)}>{nameOf(topic)}{lessonOf(topic.id) && <LessonIcon size={iconSize.md} aria-label="Leçon prête" />}</SurfaceButton></li>)}</ul>;
  return (
    <div className={`${shared.page} ${s.page}`}>
      <header className={h.head}>
        <h1>Grammaire</h1>
        <div role="navigation" aria-label="Espaces de grammaire">
          {([["notions", "Notions", NotionIcon], ["lessons", "Mes leçons", MyLessonsIcon], ["index", "Index", AlphabeticalIcon]] as const).map(([id, label, Icon]) => <SurfaceButton key={id} href={`#${id}`} aria-current={place === id ? "page" : undefined} onClick={(event) => { event.preventDefault(); setPlace(id); setPointed(""); }}><i><Icon size={iconSize.xl} /></i>{label}</SurfaceButton>)}
        </div>
        <SurfaceButton className={h.review} onClick={() => setShown({ subject: "" })}><i><AiIcon size={iconSize.lg} /></i>Créer une leçon</SurfaceButton>
      </header>

      {place === "lessons" ? <MyLessons items={shelf} onConcept={(name) => { setPointed(normalizeTopicText(name)); setPlace("index"); }} /> : place === "index" ? <Index items={shelf} query={pointed} /> : (
        <section className={s.board}>
          <article className={s.one} aria-live="polite">
            <header>
              <small>{next ? when(next) : chosen.level}</small>
              {list.length > 1 && <span><TooltipButton tooltip="Notion précédente" aria-label="Notion précédente" className={shared.mark} disabled={at < 1} onClick={() => setChosen(list[at - 1])}><PreviousIcon {...lg} /></TooltipButton><TooltipButton tooltip="Notion suivante" aria-label="Notion suivante" className={shared.mark} disabled={at < 0 || at >= list.length - 1} onClick={() => setChosen(list[at + 1])}><NextIcon {...lg} /></TooltipButton></span>}
            </header>
            <div key={chosen.id}>
              <Picture id={chosen.id} />
              <strong><Example id={chosen.id} /></strong>
            </div>
            <footer>
              <h2>{nameOf(chosen)}</h2>
              {lesson && <TooltipButton tooltip="Une autre leçon, faite pour moi" aria-label="Une autre leçon, faite pour moi" className={shared.mark} onClick={() => setShown({ topic: chosen })}><AiIcon {...lg} /></TooltipButton>}
              {lesson ? <ControlLink variant="primary" size="comfortable" href={saved ? lessonHref(saved) : `/grammar?lesson=${encodeURIComponent(lesson.id)}`} icon={<LessonIcon {...md} />}>Ouvrir la leçon</ControlLink> : <ControlButton variant="primary" size="comfortable" icon={<AiIcon {...md} />} onClick={() => setShown({ topic: chosen })}>Créer ma leçon</ControlButton>}
            </footer>
          </article>

          <aside className={s.elsewhere}>
            <label><SearchIcon {...lg} /><input value={query} maxLength={300} onChange={(event) => setQuery(event.target.value)} placeholder="Chercher" aria-label="Chercher une notion ou poser une question" />{query && <TooltipButton tooltip="Effacer" aria-label="Effacer" onClick={() => setQuery("")}><CloseIcon {...md} /></TooltipButton>}</label>
            {searching ? (
              <div className={s.names}>{names}<SurfaceButton className={s.own} onClick={() => setShown({ subject: query.trim() })}><AiIcon {...lg} />Une leçon sur ça</SurfaceButton></div>
            ) : family ? (
              <div className={s.names}>
                <header><ControlButton variant="icon" size="row" tooltip="Retour" onClick={home}><BackIcon {...md} /></ControlButton><h2>{familyOf(family)?.shortTitle}</h2></header>
                <div role="group" aria-label="Niveaux">{["all", ...LAB_LEVELS].map((l) => { const inside = filterLabTopics("", family, l, "level"); return <SurfaceButton key={l} aria-pressed={level === l} disabled={!inside.length} onClick={() => { setLevel(l); setChosen(inside[0]); }}>{l === "all" ? "Tous" : l}</SurfaceButton>; })}</div>
                {names}
              </div>
            ) : (
              <div className={s.families}>{GRAMMAR_CATEGORIES.map((one, index) => <SurfaceButton key={one.id} style={{ "--n": index } as CSSProperties} onClick={() => enter(one.id)}><Picture id={FACES[one.id]} />{one.shortTitle}</SurfaceButton>)}</div>
            )}
          </aside>
        </section>
      )}
      <NotionWindow shown={shown} lesson={undefined} seen={shown?.topic && met[shown.topic.id]} when={when} onClose={() => setShown(null)} />
    </div>
  );
}
