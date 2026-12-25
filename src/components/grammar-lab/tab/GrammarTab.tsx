// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState, type CSSProperties } from "react";
import PageWash from "@/components/ui/PageWash";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { AiIcon, AlphabeticalIcon, DisclosureIcon, LessonIcon, LoadingIcon, MyLessonsIcon, NextIcon, NotionIcon, PlannerIcon, PreviousIcon, SelectedIcon, iconSize } from "@/components/ui/icons";
import h from "@/components/vocabulary/words/Head.module.css";
import { LAB_LEVELS, filterLabTopics } from "@/lib/grammar-lab/catalogue";
import { GRAMMAR_CATEGORIES, GRAMMAR_TOPICS, type GrammarTopic } from "@/lib/grammar-topics";
import type { GrammarHome } from "@/lib/server/grammar-home";
import { grammarCategoryIcons } from "../grammar-marks";
import MyLessons, { Index, holds } from "./MyLessons";
import NotionWindow from "./NotionWindow";
import { Example, Find, dateText, familyOf, lessonHref, lg, md, nameOf, plain, studioId, tight, type Shown } from "./shared";
import { useGrammar } from "./useGrammar";
import shared from "./Grammar.module.css";
import s from "./Book.module.css";

type Place = "notions" | "lessons" | "index";
/** A chapter shows five notions, then turns its page: the book never grows. */
const PAGE = 5;

/** The grammar as an open book: its contents on the left, the notion being looked at on the right. */
export default function GrammarTab({ home }: { home: GrammarHome }) {
  const g = useGrammar(home), { shelf, lessons, met, today } = g;
  const lessonOf = (id: string) => lessons.find((lesson) => lesson.topicIds.includes(id));
  const coming = Object.entries(met).filter(([, one]) => one.next).sort((a, b) => a[1].next!.localeCompare(b[1].next!)).slice(0, 5).map(([id]) => GRAMMAR_TOPICS.find((topic) => topic.id === id)!);
  const [place, setPlace] = useState<Place>("notions"), [query, setQuery] = useState(""), [pointed, setPointed] = useState("");
  const [chapter, setChapter] = useState<string>(coming.length ? "week" : "temps"), [level, setLevel] = useState<string>(coming[0]?.level ?? "all"), [chosen, setChosen] = useState<GrammarTopic>(coming[0] ?? GRAMMAR_TOPICS[0]), [shown, setShown] = useState<Shown | null>(null), [page, setPage] = useState(0);
  const key = plain(query), searching = key.length > 1;
  const when = (date: string) => (date === today ? "aujourd’hui" : new Date(date).getTime() - new Date(today).getTime() < 6.5 * 864e5 ? dateText(date, { weekday: "long" }) : `le ${dateText(date, { day: "numeric", month: "long" })}`);
  const inside = (id: string) => (id === "week" ? coming : filterLabTopics("", id, level, "level"));
  const mine = searching ? shelf.filter((item) => holds(item, key)).slice(0, 3) : [];
  // A notion is found by its short name first, then by what the catalogue says of it.
  const found = searching ? [...new Set([...GRAMMAR_TOPICS.filter((topic) => plain(nameOf(topic)).includes(key)), ...filterLabTopics(query, "all", "all", "level")])].slice(0, 9 - mine.length) : [];
  const around = searching ? found : inside(chapter), at = around.findIndex((topic) => topic.id === chosen.id);
  const walk = (to: number) => { setChosen(around[to]); setPage(Math.floor(to / PAGE)); };
  const openAt = (id: string, l = level) => { const list = id === "week" ? coming : filterLabTopics("", id, l, "level"); setChapter(id); setPage(0); if (list.length) setChosen(list[0]); };
  const narrow = (l: string) => { const here = chapter === "week" ? "temps" : chapter, full = [here, ...GRAMMAR_CATEGORIES.map((one) => one.id as string)].find((id) => filterLabTopics("", id, l, "level").length)!; setLevel(l); openAt(full, l); };
  // A link opens the page on a notion, or on a question: an activity's grammar step, « Recréer » on an old lesson.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search), asked = params.get("topicId") || params.get("topic") || "", topic = GRAMMAR_TOPICS.find((one) => one.id === asked), at = params.get("level") ?? undefined, wanted = at && LAB_LEVELS.includes(at) ? at : undefined;
    if (params.get("place") === "lessons" || params.get("place") === "index") setPlace(params.get("place") as Place);
    if (topic) {
      const list = filterLabTopics("", topic.category, topic.level, "level");
      setLevel(topic.level); setChapter(topic.category); setChosen(topic); setPage(Math.floor(list.indexOf(topic) / PAGE));
      if (params.get("create") === "1" && !lessonOf(topic.id)) setShown({ topic, level: wanted });
    } else if (params.get("create") === "1") setShown({ subject: params.get("topic") || "", level: wanted });
    else if (params.get("q")) setQuery(params.get("q")!);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for the address the page was opened with
  }, []);
  const go = (next: Place) => { setPlace(next); setPointed(""); window.history.replaceState(null, "", next === "notions" ? "/grammar" : `/grammar?place=${next}`); };
  const line = (topic: GrammarTopic, index: number) => (
    <li key={topic.id} style={{ "--n": index } as CSSProperties}>
      <SurfaceButton data-topic-id={topic.id} aria-pressed={chosen.id === topic.id} onClick={() => setChosen(topic)}>
        <span>{nameOf(topic)}</span>
        <small>{chapter === "week" && !searching ? <em>{when(met[topic.id].next!)}</em> : topic.level}{lessonOf(topic.id) && <LessonIcon size={iconSize.sm} aria-label="Leçon prête" />}</small>
      </SurfaceButton>
    </li>
  );
  const chapters = [...(coming.length ? [{ id: "week", name: "Dans votre parcours", Icon: PlannerIcon }] : []), ...GRAMMAR_CATEGORIES.map((one) => ({ id: one.id as string, name: one.title, Icon: grammarCategoryIcons[one.id] }))];
  const lesson = lessonOf(chosen.id), saved = lesson && shelf.find((item) => studioId(item.id) === lesson.id), seen = met[chosen.id];
  const near = GRAMMAR_TOPICS.filter((topic) => topic.category === chosen.category && topic.id !== chosen.id).sort((a, b) => Math.abs(LAB_LEVELS.indexOf(a.level) - LAB_LEVELS.indexOf(chosen.level)) - Math.abs(LAB_LEVELS.indexOf(b.level) - LAB_LEVELS.indexOf(chosen.level))).slice(0, 3);
  return (
    <div className={`${shared.page} ${s.page}`} data-page="grammar" data-skill="grammar">
      <PageWash skill="grammar" />
      <header className={h.head}>
        <h1>Grammaire</h1>
        <div role="navigation" aria-label="Espaces de grammaire">
          {([["notions", "Notions", NotionIcon], ["lessons", "Mes leçons", MyLessonsIcon], ["index", "Index", AlphabeticalIcon]] as const).map(([id, label, Icon]) => <SurfaceButton key={id} href={id === "notions" ? "/grammar" : `/grammar?place=${id}`} aria-current={place === id ? "page" : undefined} onClick={(event: { preventDefault: () => void }) => { event.preventDefault(); go(id); }}><i><Icon size={iconSize.xl} /></i>{label}</SurfaceButton>)}
        </div>
        <SurfaceButton className={h.review} onClick={() => setShown({ subject: "" })}><i>{g.preparing ? <LoadingIcon size={iconSize.lg} className="motion-turn" /> : <AiIcon size={iconSize.lg} />}</i><span aria-live="polite">{g.preparing ? "Une leçon s’écrit…" : "Créer une leçon"}</span></SurfaceButton>
      </header>

      {place === "lessons" ? <MyLessons g={g} onConcept={(name) => { go("index"); setPointed(name); }} /> : place === "index" ? <Index key={pointed} items={shelf} first={pointed} /> : (
        <section className={s.book}>
          <nav className={s.contents} aria-label="Sommaire">
            <Find label="Chercher une notion ou poser une question" placeholder="Une notion, ou votre question" value={query} onChange={setQuery} />
            {searching ? (
              <div key="found">
                {mine.length > 0 && <><h3>Vos leçons</h3><ul aria-label="Vos leçons">{mine.map((item, index) => <li key={item.id} style={{ "--n": index } as CSSProperties}><SurfaceButton href={lessonHref(item)}><LessonIcon {...md} /><span>{tight(item.title)}</span></SurfaceButton></li>)}</ul></>}
                {found.length > 0 && <><h3>Notions</h3><ul aria-label="Notions">{found.map(line)}</ul></>}
                {!found.length && !mine.length && <p>Rien de ce nom.</p>}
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
              <small>{familyOf(chosen.category)?.title} · {chosen.level}{seen?.next ? <b><PlannerIcon {...md} />{when(seen.next)}</b> : seen?.last ? <b><SelectedIcon {...md} />{dateText(seen.last, { day: "numeric", month: "long" })}</b> : null}</small>
              {around.length > 1 && <span><TooltipButton tooltip="Notion précédente" aria-label="Notion précédente" className={shared.mark} disabled={at < 1} onClick={() => walk(at - 1)}><PreviousIcon size={iconSize.lg} /></TooltipButton><TooltipButton tooltip="Notion suivante" aria-label="Notion suivante" className={shared.mark} disabled={at < 0 || at >= around.length - 1} onClick={() => walk(at + 1)}><NextIcon size={iconSize.lg} /></TooltipButton></span>}
            </header>
            <strong className={s.sentence}><Example id={chosen.id} /></strong>
            <div className={s.say}>
              <h2>{tight(chosen.title)}</h2>
              <div>
                {lesson && <TooltipButton tooltip="Une autre leçon, faite pour moi" aria-label="Une autre leçon, faite pour moi" className={shared.mark} onClick={() => setShown({ topic: chosen })}><AiIcon size={iconSize.lg} /></TooltipButton>}
                {lesson ? <SurfaceButton className={s.go} href={lessonHref(lesson)}><i><LessonIcon {...lg} /></i>Ouvrir la leçon</SurfaceButton> : <SurfaceButton className={s.go} onClick={() => setShown({ topic: chosen })}><i><AiIcon size={iconSize.lg} aria-hidden="true" /></i>Créer la leçon</SurfaceButton>}
              </div>
              <p>{tight(chosen.description)}</p>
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
      <NotionWindow g={g} shown={shown} onClose={() => setShown(null)} />
      {g.confirmDialog}
    </div>
  );
}
