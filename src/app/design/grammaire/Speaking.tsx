// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type CSSProperties } from "react";
import ControlButton from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { AiIcon, BackIcon, CloseIcon, DeleteIcon, LessonIcon, MyLessonsIcon, NextIcon, PlannerIcon, PreviousIcon, RefreshIcon, SearchIcon, iconSize } from "@/components/ui/icons";
import { filterLabTopics } from "@/lib/grammar-lab/catalogue";
import type { LabHistoryItem } from "@/lib/grammar-lab/history";
import { GRAMMAR_TOPICS, normalizeTopicText, type GrammarTopic } from "@/lib/grammar-topics";
import { AIMS, Drawing } from "./aims";
import { Example, Index, NotionWindow, lessonHref, type Lesson, type Met, type Shown } from "./Grammar";
import shared from "./page.module.css";
import s from "./Speaking.module.css";

const topicOf = new globalThis.Map(GRAMMAR_TOPICS.map((topic) => [topic.id, topic]));
/** French keeps its question mark on the same line. */
const tight = (title: string) => title.replace(/ ([?:!»])/g, "\u00a0$1");
const md = { size: iconSize.md, "aria-hidden": true } as const;
const date = (key: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("fr-FR", options).format(new Date(`${key.slice(0, 10)}T12:00:00`));

/** Grammar from what one wants to say: the point of the day as a sentence, then twelve things to do with French. */
export default function Speaking({ shelf, lessons, met, today }: { shelf: LabHistoryItem[]; lessons: Lesson[]; met: Record<string, Met>; today: string }) {
  const [aim, setAim] = useState<string | null>(null), [mine, setMine] = useState(false), [points, setPoints] = useState(false), [query, setQuery] = useState(""), [shown, setShown] = useState<Shown | null>(null), [lead, setLead] = useState(0);
  const lessonOf = (id: string) => lessons.find((lesson) => lesson.topicIds.includes(id));
  const when = (key: string) => (key === today ? "aujourd’hui" : new Date(key).getTime() - new Date(today).getTime() < 6.5 * 864e5 ? date(key, { weekday: "long" }) : `le ${date(key, { day: "numeric", month: "long" })}`);
  const key = normalizeTopicText(query.trim()), searching = key.length > 1;
  const coming = Object.entries(met).filter(([, one]) => one.next).sort((a, b) => a[1].next!.localeCompare(b[1].next!)).slice(0, 3).map(([id, one]) => ({ topic: topicOf.get(id)!, next: one.next! }));
  const open = AIMS.find((one) => one.id === aim), at = AIMS.findIndex((one) => one.id === aim), first = coming[lead];
  const home = () => { setAim(null); setMine(false); setQuery(""); };
  const line = (topic: GrammarTopic, index: number) => {
    const ready = lessonOf(topic.id), seen = met[topic.id];
    return (
      <li key={topic.id} style={{ "--n": index } as CSSProperties}>
        <SurfaceButton onClick={() => setShown({ topic })}>
          <b><Example id={topic.id} /></b>
          <span>{tight(topic.title)}<small>{topic.level}{seen?.next ? ` · prévu ${when(seen.next)}` : ""}</small></span>
          <i data-ready={ready ? true : undefined}>{ready ? <LessonIcon {...md} /> : <AiIcon {...md} />}{ready ? "Ouvrir" : "Créer"}</i>
        </SurfaceButton>
      </li>
    );
  };
  const rows = (items: LabHistoryItem[]) => (
    <ul className={s.shelf}>
      {items.map((item, index) => (
        <li key={item.id} style={{ "--n": Math.min(index, 12) } as CSSProperties}>
          <SurfaceButton href={lessonHref(item)}><b>{tight(item.title)}</b><small>{item.level}{item.minutes ? ` · ${item.minutes} min` : ""} · {date(item.updatedAt, { day: "numeric", month: "short" })}{item.format === "original" ? " · ancienne version, à refaire" : ""}</small></SurfaceButton>
          <TooltipButton tooltip="Refaire la leçon" aria-label={`Refaire ${item.title}`} className={shared.mark}><RefreshIcon size={iconSize.lg} /></TooltipButton>
          <TooltipButton tooltip="Supprimer la leçon" aria-label={`Supprimer ${item.title}`} className={shared.mark}><DeleteIcon size={iconSize.lg} /></TooltipButton>
        </li>
      ))}
    </ul>
  );
  const found = searching ? filterLabTopics(query, "all", "all", "level") : [];
  const foundLessons = searching ? shelf.filter((item) => normalizeTopicText(`${item.title} ${item.topic} ${item.concepts.map((c) => c.label).join(" ")}`).includes(key)) : [];
  return (
    <div className={`${shared.page} ${s.page}`}>
      <header className={s.head}>
        <SurfaceButton onClick={home} aria-label="Grammaire, accueil"><h1>Grammaire</h1></SurfaceButton>
        <label><SearchIcon size={iconSize.lg} aria-hidden="true" /><input value={query} maxLength={300} onChange={(event) => setQuery(event.target.value)} placeholder="Une notion, ou votre question" aria-label="Chercher une notion ou poser une question" />{query && <TooltipButton tooltip="Effacer" aria-label="Effacer" onClick={() => setQuery("")}><CloseIcon {...md} /></TooltipButton>}</label>
        <ControlButton size="row" icon={<MyLessonsIcon {...md} />} aria-pressed={mine && !searching} onClick={() => { setQuery(""); setAim(null); setMine(!mine || searching); }}>Mes leçons</ControlButton>
      </header>

      {searching ? (
        <section className={s.sheet} key="search">
          {foundLessons.length > 0 && <><h2>Vos leçons</h2>{rows(foundLessons.slice(0, 3))}</>}
          {found.length > 0 && <><h2>Les notions</h2><ul className={s.lines}>{found.slice(0, 8).map(line)}</ul></>}
          <SurfaceButton className={s.own} onClick={() => setShown({ subject: query.trim() })}><AiIcon size={iconSize.xl} aria-hidden="true" /><span><b>« {query.trim()} »</b><small>Faire une leçon qui répond exactement à ça</small></span><NextIcon size={iconSize.lg} aria-hidden="true" /></SurfaceButton>
        </section>
      ) : mine ? (
        <section className={s.sheet} key="mine">
          <header><ControlButton variant="icon" size="row" tooltip="Retour" onClick={home}><BackIcon {...md} /></ControlButton><h2>{points ? "Les points expliqués" : "Mes leçons"}</h2><SurfaceButton className={shared.tool} onClick={() => setPoints(!points)}>{points ? "Voir par leçon" : "Voir de A à Z"}</SurfaceButton></header>
          {points ? <Index items={shelf} query="" /> : rows(shelf)}
        </section>
      ) : open ? (
        <section className={s.open} key={open.id}>
          <aside>
            <ControlButton variant="icon" size="row" tooltip="Retour" onClick={home}><BackIcon {...md} /></ControlButton>
            <Drawing id={open.id} />
            <h2>{open.name}</h2>
            <nav aria-label="Autres envies">
              <TooltipButton tooltip={AIMS[(at + 11) % 12].name} aria-label={AIMS[(at + 11) % 12].name} className={shared.mark} onClick={() => setAim(AIMS[(at + 11) % 12].id)}><PreviousIcon size={iconSize.lg} /></TooltipButton>
              <TooltipButton tooltip={AIMS[(at + 1) % 12].name} aria-label={AIMS[(at + 1) % 12].name} className={shared.mark} onClick={() => setAim(AIMS[(at + 1) % 12].id)}><NextIcon size={iconSize.lg} /></TooltipButton>
            </nav>
          </aside>
          <ul className={s.lines}>{open.topics.map((id, index) => line(topicOf.get(id)!, index))}</ul>
        </section>
      ) : (
        <>
          {first && (
            <section className={s.lead}>
              <div key={first.topic.id}>
                <small><PlannerIcon {...md} />Dans votre parcours, {when(first.next)}</small>
                <SurfaceButton onClick={() => setShown({ topic: first.topic })}><strong><Example id={first.topic.id} /></strong></SurfaceButton>
                <footer><span>{first.topic.title}</span>{lessonOf(first.topic.id) ? <ControlButton variant="primary" icon={<LessonIcon {...md} />} onClick={() => setShown({ topic: first.topic })}>Revoir la leçon</ControlButton> : <ControlButton variant="primary" icon={<AiIcon {...md} />} onClick={() => setShown({ topic: first.topic })}>Créer la leçon</ControlButton>}</footer>
              </div>
              {coming.length > 1 && <ol>{coming.map(({ topic, next }, index) => <li key={topic.id}><SurfaceButton aria-pressed={index === lead} onClick={() => setLead(index)}><i /><span><small>{when(next)}</small>{tight(topic.title)}</span></SurfaceButton></li>)}</ol>}
            </section>
          )}
          <h2 className={s.ask}>Vous voulez…</h2>
          <div className={s.aims}>
            {AIMS.map((one, index) => <SurfaceButton key={one.id} style={{ "--n": index } as CSSProperties} onClick={() => { setAim(one.id); scrollTo({ top: 0 }); }}><Drawing id={one.id} /><b>{one.name.charAt(0).toLocaleLowerCase("fr") + one.name.slice(1)}</b></SurfaceButton>)}
          </div>
        </>
      )}
      <NotionWindow shown={shown} lesson={shown?.topic && lessonOf(shown.topic.id)} seen={shown?.topic && met[shown.topic.id]} when={when} onClose={() => setShown(null)} />
    </div>
  );
}
