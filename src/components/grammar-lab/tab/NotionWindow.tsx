// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ErrorMessage } from "@/components/ui";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { AiIcon, CloseIcon, LessonIcon, LoadingIcon, iconSize } from "@/components/ui/icons";
import h from "@/components/vocabulary/words/Head.module.css";
import { LAB_LEVELS, topicTags } from "@/lib/grammar-lab/catalogue";
import { grammarCategoryIcons } from "../grammar-marks";
import { Example, familyOf, lessonHref, md, plain, tight, type Shown } from "./shared";
import type { Grammar } from "./useGrammar";
import s from "./Grammar.module.css";

const EMPTY = new Set(["le", "la", "les", "l", "de", "du", "des", "d", "un", "une", "et"]);
const terms = (text: string) => plain(text).replace(/[’']/g, " ").split(/[^\p{L}\p{N}]+/u).filter((term) => term && !EMPTY.has(term));

/** Has a lesson made: on a notion, or on a question written by hand. It can be closed while the lesson is written. */
export default function NotionWindow({ g, shown, onClose }: { g: Grammar; shown: Shown | null; onClose: () => void }) {
  const frame = useRef<HTMLDialogElement>(null), request = useRef(""), current = useRef<Shown | null>(null);
  const [level, setLevel] = useState("B1"), [subject, setSubject] = useState(""), [need, setNeed] = useState(""), [making, setMaking] = useState(false), [error, setError] = useState("");
  const topic = shown?.topic, Icon = topic ? grammarCategoryIcons[topic.category] : AiIcon;
  useEffect(() => {
    current.current = shown;
    if (!shown) return void frame.current?.close();
    setLevel(shown.level ?? shown.topic?.level ?? "B1"); setSubject(shown.subject ?? ""); setNeed(""); setMaking(false); setError("");
    request.current = crypto.randomUUID();
    frame.current?.showModal();
  }, [shown]);
  const asked = topic ? [] : terms(subject), known = asked.length ? g.lessons.find((lesson) => { const words = terms(`${lesson.title} ${lesson.topic}`); return asked.every((term) => words.includes(term)); }) : undefined;
  const make = async () => {
    const mine = shown;
    setMaking(true); setError("");
    try {
      const id = await g.create({ topic: topic?.title ?? subject.trim(), topicId: topic?.id, level, context: need, requestId: request.current });
      // Closed meanwhile: the lesson joins the others without taking the learner away.
      if (current.current === mine) window.location.assign(`/grammar?lesson=${encodeURIComponent(id)}`);
      else void g.refresh();
    } catch (cause) {
      if (current.current === mine) { setError(cause instanceof Error ? cause.message : "La leçon n’a pas pu être créée."); setMaking(false); }
    }
  };
  return (
    <dialog ref={frame} className={s.window} aria-label={topic ? `Une leçon : ${topic.title}` : "Une leçon sur mesure"} onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => event.target === event.currentTarget && onClose()}>
      {shown && (
        <div>
          <TooltipButton tooltip="Fermer" aria-label="Fermer" className={`${s.mark} ${s.close}`} onClick={onClose}><CloseIcon size={iconSize.lg} /></TooltipButton>
          <div className={s.about}>
            <small><Icon {...md} />{topic ? `${familyOf(topic.category)?.title} · ${topic.level}` : "Votre question"}</small>
            {topic ? <><b className={s.example}><Example id={topic.id} /></b><h2>{tight(topic.title)}</h2><p>{tight(topic.description)}</p><p className={s.tags}>{topicTags(topic).join(" · ")}</p></> : <textarea value={subject} maxLength={300} rows={4} autoFocus disabled={making} onChange={(event) => setSubject(event.target.value)} placeholder="Quand dit-on « j’y vais » ?" aria-label="Votre question de grammaire" />}
            {known && !making && <SurfaceButton className={s.known} href={lessonHref(known)}><LessonIcon {...md} />Déjà dans vos leçons : {tight(known.title)}</SurfaceButton>}
          </div>
          <div className={s.side} key={making ? "making" : "make"}>
            {making ? (
              <div className={s.preparing} role="status"><LoadingIcon size={iconSize.xl} className="motion-turn" aria-hidden="true" /><h3>Votre leçon s’écrit…</h3><p>Vous pouvez fermer cette fenêtre : la leçon vous attendra dans « Mes leçons ».</p></div>
            ) : (
              <form aria-label="Créer une leçon" onSubmit={(event) => { event.preventDefault(); void make(); }}>
                <section><h3>À quel niveau ?</h3><div className={s.steps} role="radiogroup" aria-label="Niveau de la leçon">{LAB_LEVELS.map((l, at) => <SurfaceButton key={l} type="button" role="radio" aria-checked={level === l} data-under={LAB_LEVELS.indexOf(level) > at || undefined} style={{ "--n": at } as CSSProperties} onClick={() => setLevel(l)}><i />{l}</SurfaceButton>)}</div></section>
                <section><h3>Qu’est-ce qui vous gêne ? <small>si vous voulez</small></h3><textarea value={need} maxLength={1200} rows={3} onChange={(event) => setNeed(event.target.value)} placeholder="Je ne sais jamais où placer le pronom quand il y a deux verbes." aria-label="Ce qui vous gêne" /><ErrorMessage message={error} report="Grammar: create a lesson" /></section>
                <SurfaceButton type="submit" className={h.review} disabled={!g.ready || (!topic && subject.trim().length < 2)}><i><AiIcon size={iconSize.lg} /></i>Créer ma leçon</SurfaceButton>
              </form>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
