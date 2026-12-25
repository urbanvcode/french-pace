// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type CSSProperties } from "react";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { AiIcon, AlphabeticalIcon, CloseIcon, DisclosureIcon, LessonIcon, MyLessonsIcon, NextIcon, NotionIcon, PlannerIcon, PreviousIcon, SearchIcon, SelectedIcon, iconSize } from "@/components/ui/icons";
import { grammarCategoryIcons } from "@/components/grammar-lab/grammar-marks";
import h from "@/components/vocabulary/words/Head.module.css";
import { LAB_LEVELS, filterLabTopics, topicTags } from "@/lib/grammar-lab/catalogue";
import type { LabHistoryItem } from "@/lib/grammar-lab/history";
import { GRAMMAR_CATEGORIES, GRAMMAR_TOPICS, normalizeTopicText, type GrammarTopic } from "@/lib/grammar-topics";
import { Example, Index, MyLessons, NotionWindow, day, familyOf, lessonHref, type Lesson, type Met, type Shown } from "./Grammar";
import { NAMES } from "./names";
import shared from "./page.module.css";
import s from "./Book.module.css";

type Place = "notions" | "lessons" | "index";
/** A chapter shows five notions, then turns its page: the book never grows. */
const PAGE = 5;
const md = { size: iconSize.md, "aria-hidden": true } as const;
/** French keeps its question mark on the same line. */
const tight = (text: string) => text.replace(/ ([?:!;»])/g, "\u00a0$1").replace(/« /g, "«\u00a0");
const nameOf = (topic: GrammarTopic) => tight(NAMES[topic.id] ?? topic.title);

/** The grammar as an open book: its contents on the left, the notion being looked at on the right. */
export default function Book({ shelf, lessons, met, today }: { shelf: LabHistoryItem[]; lessons: Lesson[]; met: Record<string, Met>; today: string }) {
  const lessonOf = (id: string) => lessons.find((lesson) => lesson.topicIds.includes(id));
  const coming = Object.entries(met).filter(([, one]) => one.next).sort((a, b) => a[1].next!.localeCompare(b[1].next!)).slice(0, 5).map(([id]) => GRAMMAR_TOPICS.find((topic) => topic.id === id)!);
  const [place, setPlace] = useState<Place>("notions"), [query, setQuery] = useState(""), [pointed, setPointed] = useState("");
  const [chapter, setChapter] = useState<string>(coming.length ? "week" : "temps"), [level, setLevel] = useState<string>(coming[0]?.level ?? "all"), [chosen, setChosen] = useState<GrammarTopic>(coming[0] ?? GRAMMAR_TOPICS[0]), [shown, setShown] = useState<Shown | null>(null), [page, setPage] = useState(0);
  const searching = normalizeTopicText(query.trim()).length > 1;
  const when = (date: string) => (date === today ? "aujourd’hui" : new Date(date).getTime() - new Date(today).getTime() < 6.5 * 864e5 ? day(date, { weekday: "long" }) : `le ${day(date, { day: "numeric", month: "long" })}`);
  const inside = (id: string) => (id === "week" ? coming : filterLabTopics("", id, level, "level"));
  const found = searching ? filterLabTopics(query, "all", "all", "level").slice(0, 9) : [];
  const around = searching ? found : inside(chapter), at = around.findIndex((topic) => topic.id === chosen.id);
  const walk = (to: number) => { setChosen(around[to]); setPage(Math.floor(to / PAGE)); };
  const openAt = (id: string, l = level) => { const list = id === "week" ? coming : filterLabTopics("", id, l, "level"); setChapter(id); setPage(0); if (list.length) setChosen(list[0]); };
  const narrow = (l: string) => { const here = chapter === "week" ? "temps" : chapter, full = [here, ...GRAMMAR_CATEGORIES.map((one) => one.id as string)].find((id) => filterLabTopics("", id, l, "level").length)!; setLevel(l); openAt(full, l); };
  const line = (topic: GrammarTopic, index: number) => (
    <li key={topic.id} style={{ "--n": index } as CSSProperties}>
      <SurfaceButton aria-pressed={chosen.id === topic.id} onClick={() => setChosen(topic)}>
        <span>{nameOf(topic)}</span>
        <small>{chapter === "week" && !searching ? <em>{when(met[topic.id].next!)}</em> : topic.level}{lessonOf(topic.id) && <LessonIcon size={iconSize.sm} aria-label="Leçon prête" />}</small>
      </SurfaceButton>
    </li>
  );
  const chapters = [...(coming.length ? [{ id: "week", name: "Dans votre parcours", Icon: PlannerIcon }] : []), ...GRAMMAR_CATEGORIES.map((one) => ({ id: one.id as string, name: one.title, Icon: grammarCategoryIcons[one.id] }))];
  const lesson = lessonOf(chosen.id), saved = lesson && shelf.find((item) => item.id === lesson.id || item.id === `studio:${lesson.id}`), seen = met[chosen.id];
  const near = GRAMMAR_TOPICS.filter((topic) => topic.category === chosen.category && topic.id !== chosen.id).sort((a, b) => Math.abs(LAB_LEVELS.indexOf(a.level) - LAB_LEVELS.indexOf(chosen.level)) - Math.abs(LAB_LEVELS.indexOf(b.level) - LAB_LEVELS.indexOf(chosen.level))).slice(0, 3);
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
        <section className={s.book}>
          <nav className={s.contents} aria-label="Sommaire">
            <label><SearchIcon size={iconSize.lg} aria-hidden="true" /><input value={query} maxLength={300} onChange={(event) => setQuery(event.target.value)} placeholder="Une notion, ou votre question" aria-label="Chercher une notion ou poser une question" />{query && <TooltipButton tooltip="Effacer" aria-label="Effacer" onClick={() => setQuery("")}><CloseIcon {...md} /></TooltipButton>}</label>
            {searching ? (
              <div key="found">
                <ul>{found.map(line)}</ul>
                {!found.length && <p>Aucune notion de ce nom.</p>}
                <SurfaceButton className={s.own} onClick={() => setShown({ subject: query.trim() })}><AiIcon size={iconSize.lg} aria-hidden="true" /><span>Une leçon sur <b>« {query.trim()} »</b></span></SurfaceButton>
              </div>
            ) : (
              <>
                <div className={s.levels} role="group" aria-label="Niveaux">{["all", ...LAB_LEVELS].map((l) => <SurfaceButton key={l} aria-pressed={level === l} onClick={() => narrow(l)}>{l === "all" ? "Tous" : l}</SurfaceButton>)}</div>
                {chapters.map(({ id, name, Icon }) => {
                  const open = chapter === id, list = inside(id), pages = Math.ceil(list.length / PAGE);
                  return (
                    <div key={id} className={s.chapter} data-open={open || undefined}>
                      <SurfaceButton aria-expanded={open} disabled={!list.length} onClick={() => !open && openAt(id)}><Icon size={iconSize.lg} aria-hidden="true" /><h2>{name}</h2>{!(open && pages > 1) && <small>{list.length}</small>}{!open && <DisclosureIcon {...md} />}</SurfaceButton>
                      {open && pages > 1 && <span className={s.pages}><TooltipButton tooltip="Notions précédentes" aria-label="Notions précédentes" disabled={!page} onClick={() => setPage(page - 1)}><PreviousIcon {...md} /></TooltipButton>{page + 1}/{pages}<TooltipButton tooltip="Notions suivantes" aria-label="Notions suivantes" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}><NextIcon {...md} /></TooltipButton></span>}
                      {open && <ul key={page}>{list.slice(page * PAGE, (page + 1) * PAGE).map(line)}</ul>}
                    </div>
                  );
                })}
              </>
            )}
          </nav>

          <article className={s.leaf} key={chosen.id} aria-live="polite">
            <header>
              <small>{familyOf(chosen.category)?.title} · {chosen.level}</small>
              {around.length > 1 && <span><TooltipButton tooltip="Notion précédente" aria-label="Notion précédente" className={shared.mark} disabled={at < 1} onClick={() => walk(at - 1)}><PreviousIcon size={iconSize.lg} /></TooltipButton><TooltipButton tooltip="Notion suivante" aria-label="Notion suivante" className={shared.mark} disabled={at < 0 || at >= around.length - 1} onClick={() => walk(at + 1)}><NextIcon size={iconSize.lg} /></TooltipButton></span>}
            </header>
            <strong className={s.sentence}><Example id={chosen.id} /></strong>
            <div className={s.say}>
              <h2>{tight(chosen.title)}</h2>
              <p>{tight(chosen.description)}</p>
              <footer>
                {lesson ? (
                  <>
                    <ControlLink variant="primary" href={saved ? lessonHref(saved) : `/grammar?lesson=${encodeURIComponent(lesson.id)}`} icon={<LessonIcon {...md} />}>Ouvrir la leçon{saved?.minutes ? ` · ${saved.minutes} min` : ""}</ControlLink>
                    <ControlButton variant="quiet" icon={<AiIcon {...md} />} onClick={() => setShown({ topic: chosen })}>Une autre, faite pour moi</ControlButton>
                  </>
                ) : <ControlButton variant="primary" icon={<AiIcon {...md} />} onClick={() => setShown({ topic: chosen })}>Créer ma leçon</ControlButton>}
                <span>{seen?.next ? <><PlannerIcon {...md} />Prévu {when(seen.next)}</> : seen?.last ? <><SelectedIcon {...md} />Travaillé le {day(seen.last, { day: "numeric", month: "long" })}</> : topicTags(chosen).slice(0, 2).join(" · ")}</span>
              </footer>
            </div>
            <div className={s.below}>
              {saved?.concepts.some((concept) => concept.description) ? (
                <><h3>Ce que la leçon explique</h3><ul>{saved.concepts.slice(0, 3).map((concept) => <li key={concept.label}><b>{tight(concept.label.split(" · ")[0])}</b><p>{tight(concept.description)}</p></li>)}</ul></>
              ) : (
                <><h3>Tout près</h3><ul>{near.map((topic) => <li key={topic.id}><SurfaceButton onClick={() => setChosen(topic)}><b><Example id={topic.id} /></b><p>{tight(topic.title)}</p></SurfaceButton></li>)}</ul></>
              )}
            </div>
          </article>
        </section>
      )}
      <NotionWindow shown={shown} lesson={undefined} seen={shown?.topic && met[shown.topic.id]} when={when} onClose={() => setShown(null)} />
    </div>
  );
}
