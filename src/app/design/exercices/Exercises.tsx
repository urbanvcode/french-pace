// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import g from "@/components/grammar-lab/guide/Guide.module.css";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { AddIcon, AiIcon, AskQuizIcon, BackIcon, CloseIcon, CorrectIcon, DeleteIcon, FlagIcon, LessonIcon, ListenIcon, NextIcon, PlayIcon, RefreshIcon, TaskIcon, TranslateIcon, iconSize } from "@/components/ui/icons";
import h from "@/components/vocabulary/words/Head.module.css";
import { bare, joined, type Guide } from "@/lib/grammar-guide/format";
import s from "./Exercises.module.css";

const lg = { size: iconSize.lg, "aria-hidden": true } as const, md = { size: iconSize.md, "aria-hidden": true } as const;
const tight = (text: string) => bare(text).replace(/ ([?:!;»])/g, "\u00a0$1").replace(/« /g, "«\u00a0").replace(/'/g, "’");
type Item = { ask: string; why: string } & ({ kind: "choice"; options: string[]; answer: number } | { kind: "order"; pieces: string[]; answer: string } | { kind: "match"; left: string[]; right: string[]; answer: number[] });
type Series = { id: string; title: string; items: Item[]; tries: number[]; at?: number };
type Data = Pick<Guide, "bank" | "build" | "uses">;

/** The ways to work, each shown by what one does in it. */
const KINDS: [string, string, ReactNode][] = [
  ["choice", "Choisir", <><rect x="4" y="4" width="56" height="9" rx="4.5" /><rect x="4" y="17" width="56" height="9" rx="4.5" data-main="" /><rect x="4" y="30" width="56" height="9" rx="4.5" /></>],
  ["builder", "Assembler", <><rect x="2" y="8" width="17" height="12" rx="4" data-main="" /><rect x="23" y="8" width="13" height="12" rx="4" /><rect x="40" y="8" width="22" height="12" rx="4" /><path d="M4 33h56" data-line="" /></>],
  ["match", "Associer", <><circle cx="10" cy="10" r="6" data-main="" /><circle cx="10" cy="33" r="6" /><circle cx="54" cy="10" r="6" /><circle cx="54" cy="33" r="6" data-main="" /><path d="M16 12 48 31" data-line="main" /></>],
  ["repeat", "Écouter et répéter", <><path d="M6 17v9M14 11v21M22 6v31M30 13v17" data-line="main" /><path d="M42 10h12a6 6 0 0 1 6 6v8a6 6 0 0 1-6 6h-3l-6 6v-6h-3a6 6 0 0 1-6-6v-8a6 6 0 0 1 6-6z" /></>],
  ["dictate", "Écouter et assembler", <><path d="M6 13v9M14 7v21M22 3v29M30 10v15" data-line="main" /><rect x="38" y="6" width="22" height="11" rx="4" /><rect x="38" y="22" width="16" height="11" rx="4" data-main="" /></>],
  ["talk", "Dialoguer", <><rect x="2" y="3" width="38" height="15" rx="7" /><rect x="24" y="24" width="38" height="15" rx="7" data-main="" /></>],
];
const PACES: [number, string][] = [[4, "court"], [6, "bien"], [8, "plus long"], [10, "à fond"]];

const seriesOf = ({ bank, build, uses }: Data): Series[] => {
  const choice = (from: number, many: number): Item[] => bank.slice(from, from + many).map((one) => ({ kind: "choice", ask: one.context, options: one.options, answer: one.answer, why: one.why.fr }));
  const order = build.map((one): Item => ({ kind: "order", ask: one.goal.fr, pieces: one.pieces, answer: bare(one.answer), why: "" }));
  const match: Item = { kind: "match", ask: "Retrouvez chaque situation.", left: uses.slice(0, 3).map((use) => use.example.fr), right: [uses[2], uses[0], uses[1]].map((use) => use.when.fr), answer: [1, 2, 0], why: "" };
  return [
    { id: "first", title: "Première série", items: [...choice(0, 3), order[0], ...choice(3, 2), match, ...choice(5, 1)], tries: [5, 7] },
    { id: "work", title: "Au travail", items: [...choice(6, 4), order[1], ...choice(10, 1)], tries: [], at: 2 },
    { id: "travel", title: "En voyage", items: [order[2], ...choice(11, 5)], tries: [] },
    { id: "mix", title: "Un peu de tout", items: [match, ...choice(0, 4), order[0]], tries: [6] },
  ];
};
type Screen = { is: "cover" } | { is: "play"; items: Item[] } | { is: "end"; items: Item[]; right: boolean[] } | { is: "new" };

export default function Exercises({ title, ...data }: { title: string } & Data) {
  const [all] = useState(() => seriesOf(data)), [id, setId] = useState("first"), [screen, setScreen] = useState<Screen>({ is: "cover" }), one = all.find((series) => series.id === id)!;
  return (
    <div className={`${g.page} ${s.page}`}>
      <header className={h.head}>
        <span className={g.title}><h1>{title}</h1></span>
        <div role="navigation" aria-label="Parties de la leçon">{([["Comprendre", PlayIcon], ["La fiche", LessonIcon], ["Exercices", TaskIcon]] as const).map(([label, Icon], at) => <SurfaceButton key={label} href="#" aria-current={at === 2 ? "page" : undefined} onClick={(event: { preventDefault: () => void }) => event.preventDefault()}><i><Icon size={iconSize.xl} /></i>{label}</SurfaceButton>)}</div>
        <span className={g.side}><SurfaceButton className={h.review}><i><TranslateIcon size={iconSize.lg} /></i>English</SurfaceButton></span>
      </header>
      <section className={g.book} aria-label="Exercices">
        <nav aria-label="Mes séries" className={s.list}>
          <SurfaceButton className={s.add} aria-current={screen.is === "new" ? "true" : undefined} onClick={() => setScreen({ is: "new" })}><i><AddIcon {...lg} /></i>Nouvelle série</SurfaceButton>
          <div><p>Mes séries</p>{all.map((series) => <SurfaceButton key={series.id} aria-current={screen.is !== "new" && series.id === id ? "true" : undefined} onClick={() => { setId(series.id); setScreen({ is: "cover" }); }}><Ring series={series} /><span>{series.title}</span></SurfaceButton>)}</div>
        </nav>
        <article key={`${screen.is}${id}`} className={s.leaf}>
          {screen.is === "new" ? <Composer onMade={() => { setId("mix"); setScreen({ is: "cover" }); }} />
            : screen.is === "play" ? <Play title={one.title} items={screen.items} from={screen.items === one.items ? (one.at ?? 0) : 0} onEnd={(right) => setScreen({ is: "end", items: screen.items, right })} />
            : screen.is === "end" ? <End items={screen.items} right={screen.right} onAgain={(items) => setScreen({ is: "play", items })} onNew={() => setScreen({ is: "new" })} />
            : <Cover one={one} onPlay={() => setScreen({ is: "play", items: one.items })} />}
        </article>
      </section>
    </div>
  );
}

/** How far one is, or how well it went, without a word. */
function Ring({ series }: { series: Series }) {
  const best = series.tries.at(-1), share = best !== undefined ? best / series.items.length : (series.at ?? 0) / series.items.length;
  return <svg viewBox="0 0 24 24" className={s.ring} data-done={best !== undefined || undefined} aria-label={best !== undefined ? `${best} sur ${series.items.length}` : series.at ? "En cours" : "Pas commencée"}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="9" pathLength="100" strokeDasharray={`${share * 100} 100`} /></svg>;
}
function Cover({ one, onPlay }: { one: Series; onPlay: () => void }) {
  const last = one.tries.at(-1), total = one.items.length;
  return (
    <div className={s.cover}>
      <header><h2>{one.title}</h2><TooltipButton tooltip="Supprimer la série" aria-label="Supprimer la série" className={g.round}><DeleteIcon {...lg} /></TooltipButton></header>
      <div>
        <strong className={s.score}>{last !== undefined ? <><b>{last}</b>/{total}</> : <b>{total}</b>}</strong>
        <p className={g.text}>{last !== undefined ? "votre dernier essai" : one.at ? `questions, vous en êtes à la ${one.at + 1}e` : "questions"}</p>
        {one.tries.length > 0 && <ol className={s.tries} aria-label="Mes essais">{one.tries.map((score, at) => <li key={at}><SurfaceButton style={{ "--share": score / total } as CSSProperties} aria-label={`Essai ${at + 1} : ${score} sur ${total}. Voir les résultats`}><i /><b>{score}</b></SurfaceButton></li>)}</ol>}
      </div>
      <footer><SurfaceButton className={g.go} onClick={onPlay}>{one.at ? "Reprendre" : last !== undefined ? "Nouvel essai" : "Commencer"}<i><PlayIcon {...lg} /></i></SurfaceButton></footer>
    </div>
  );
}

function Play({ title, items, from, onEnd }: { title: string; items: Item[]; from: number; onEnd: (right: boolean[]) => void }) {
  const [at, setAt] = useState(from), [done, setDone] = useState<(boolean | undefined)[]>(() => items.map((_, index) => (index < from ? true : undefined))), [flags, setFlags] = useState<number[]>([]), item = items[at], right = done[at];
  const mark = (ok: boolean) => setDone((all) => all.map((one, index) => (index === at ? ok : one)));
  return (
    <div className={s.play}>
      <header>
        <div role="group" aria-label={`${title} : les questions`} className={s.bars}>{items.map((_, index) => <TooltipButton key={index} tooltip={`Question ${index + 1}${flags.includes(index) ? ", à revoir" : ""}`} aria-label={`Question ${index + 1}`} aria-current={index === at || undefined} data-state={done[index] === undefined ? undefined : done[index] ? "right" : "wrong"} data-flag={flags.includes(index) || undefined} onClick={() => setAt(index)}><i /></TooltipButton>)}</div>
        <TooltipButton tooltip="Marquer pour y revenir" aria-label="Marquer pour y revenir" aria-pressed={flags.includes(at)} className={g.round} onClick={() => setFlags(flags.includes(at) ? flags.filter((one) => one !== at) : [...flags, at])}><FlagIcon {...lg} fill={flags.includes(at) ? "currentColor" : "none"} /></TooltipButton>
      </header>
      <div className={s.question} key={at}>
        {item.kind === "choice" ? <Choice item={item} done={right} onDone={mark} /> : item.kind === "order" ? <Order item={item} done={right} onDone={mark} /> : <Match item={item} done={right} onDone={mark} />}
      </div>
      <footer>
        {right !== undefined && item.why ? <p aria-live="polite" className={g.text}>{tight(item.why)}</p> : <span />}
        {right !== undefined && <span className={s.after}>{!right && <TooltipButton tooltip="Demander au tuteur" aria-label="Demander au tuteur" className={g.round}><AskQuizIcon {...lg} /></TooltipButton>}<SurfaceButton className={g.go} onClick={() => (at < items.length - 1 ? setAt(at + 1) : onEnd(done.map(Boolean)))}>{at < items.length - 1 ? "Continuer" : "Voir le bilan"}<i><NextIcon {...lg} /></i></SurfaceButton></span>}
      </footer>
    </div>
  );
}
type Answering<K> = { item: Extract<Item, { kind: K }>; done?: boolean; onDone: (right: boolean) => void };
function Choice({ item, done, onDone }: Answering<"choice">) {
  const [picked, setPicked] = useState<number | null>(null), open = done === undefined;
  // One key, one answer.
  useEffect(() => { const press = (event: KeyboardEvent) => { const at = Number(event.key) - 1; if (open && at >= 0 && at < item.options.length) { setPicked(at); onDone(at === item.answer); } }; window.addEventListener("keydown", press); return () => window.removeEventListener("keydown", press); });
  return (
    <>
      <h2 lang="fr">{tight(item.ask).split("___").map((part, at) => <span key={at}>{at > 0 && <u data-filled={!open || undefined}>{open ? "\u2003\u2003" : tight(item.options[item.answer])}</u>}{part}</span>)}<TooltipButton tooltip="Écouter" aria-label="Écouter" className={g.hear}><ListenIcon {...lg} /></TooltipButton></h2>
      <div className={s.options} role="group" aria-label="Réponses">{item.options.map((option, at) => <SurfaceButton key={option} lang="fr" disabled={!open} data-state={open ? undefined : at === item.answer ? "right" : at === picked ? "wrong" : "off"} onClick={() => { setPicked(at); onDone(at === item.answer); }}><kbd>{at + 1}</kbd>{tight(option)}{!open && at === item.answer ? <CorrectIcon {...lg} /> : picked === at && !open ? <CloseIcon {...lg} /> : null}</SurfaceButton>)}</div>
    </>
  );
}
function Order({ item, done, onDone }: Answering<"order">) {
  const [placed, setPlaced] = useState<number[]>([]), open = done === undefined;
  const put = (index: number) => { const next = [...placed, index]; setPlaced(next); if (next.length === item.pieces.length) onDone(joined(next.map((one) => item.pieces[one])) === item.answer); };
  return (
    <>
      <h2 data-small="">{tight(item.ask)}</h2>
      <div className={s.line} data-state={open ? undefined : done ? "right" : "wrong"} lang="fr">{placed.map((index) => <SurfaceButton key={index} disabled={!open} onClick={() => setPlaced(placed.filter((one) => one !== index))}>{tight(item.pieces[index])}</SurfaceButton>)}</div>
      {open ? <div className={s.pieces} lang="fr">{item.pieces.map((piece, index) => <SurfaceButton key={index} disabled={placed.includes(index)} onClick={() => put(index)}>{tight(piece)}</SurfaceButton>)}</div> : !done && <p className={s.answer} data-state="right" lang="fr"><CorrectIcon {...lg} />{tight(item.answer)}</p>}
    </>
  );
}
function Match({ item, done, onDone }: Answering<"match">) {
  const [held, setHeld] = useState<number | null>(null), [pairs, setPairs] = useState<Record<number, number>>({}), open = done === undefined;
  const join = (right: number) => { if (held === null) return; const next: Record<number, number> = { ...Object.fromEntries(Object.entries(pairs).filter(([, to]) => to !== right)), [held]: right }; setPairs(next); setHeld(null); if (Object.keys(next).length === item.left.length) onDone(item.left.every((_, at) => next[at] === item.answer[at])); };
  const state = (left: number) => (open ? undefined : pairs[left] === item.answer[left] ? "right" : "wrong"), of = (right: number) => Number(Object.entries(pairs).find(([, to]) => to === right)?.[0] ?? -1);
  return (
    <>
      <h2 data-small="">{tight(item.ask)}</h2>
      <div className={s.match}>
        <ul lang="fr">{item.left.map((text, at) => <li key={at}><SurfaceButton disabled={!open} aria-pressed={held === at} data-pair={pairs[at] !== undefined ? at + 1 : undefined} data-state={state(at)} onClick={() => setHeld(at)}>{tight(text)}</SurfaceButton></li>)}</ul>
        <ul>{item.right.map((text, at) => { const from = of(at); return <li key={at}><SurfaceButton disabled={!open || (held === null && from < 0)} data-pair={from >= 0 ? from + 1 : undefined} data-state={from >= 0 ? state(from) : undefined} onClick={() => join(at)}>{tight(text)}</SurfaceButton></li>; })}</ul>
      </div>
    </>
  );
}
const answerOf = (item: Item) => (item.kind === "choice" ? tight(item.ask).replace("___", tight(item.options[item.answer])) : item.kind === "order" ? tight(item.answer) : tight(item.left[0]));
function End({ items, right, onAgain, onNew }: { items: Item[]; right: boolean[]; onAgain: (items: Item[]) => void; onNew: () => void }) {
  const missed = items.filter((_, at) => !right[at]), score = right.filter(Boolean).length;
  return (
    <div className={s.cover}>
      <header><h2>Le bilan</h2></header>
      <div>
        <strong className={s.score}><b>{score}</b>/{items.length}</strong>
        {missed.length ? <><p className={g.text}>À revoir</p><ul className={s.missed} lang="fr">{missed.slice(0, 4).map((item, at) => <li key={at}><b>{answerOf(item)}</b>{item.why && <span>{tight(item.why)}</span>}</li>)}</ul></> : <p className={g.text}>Tout est juste.</p>}
      </div>
      <footer>{missed.length > 0 && <SurfaceButton className={g.go} onClick={() => onAgain(missed)}>Refaire mes erreurs<i><RefreshIcon {...lg} /></i></SurfaceButton>}<SurfaceButton className={g.quiet} onClick={onNew}><AddIcon {...md} />Nouvelle série</SurfaceButton></footer>
    </div>
  );
}
function Composer({ onMade }: { onMade: () => void }) {
  const [kinds, setKinds] = useState<string[]>([]), [many, setMany] = useState(6), [about, setAbout] = useState("");
  return (
    <form className={s.composer} onSubmit={(event) => { event.preventDefault(); onMade(); }} aria-label="Nouvelle série">
      <header><h2>{kinds.length ? "Une série à votre goût" : "Un peu de tout"}</h2></header>
      <div>
        <div className={s.kinds} role="group" aria-label="Types d’exercices">{KINDS.map(([id, name, drawing], at) => <SurfaceButton key={id} type="button" style={{ "--n": at } as CSSProperties} aria-pressed={kinds.includes(id)} onClick={() => setKinds((all) => (all.includes(id) ? all.filter((one) => one !== id) : [...all, id]))}><svg viewBox="0 0 64 43" aria-hidden="true">{drawing}</svg>{name}</SurfaceButton>)}</div>
        <div className={s.many} role="radiogroup" aria-label="Nombre de questions">{PACES.map(([count, name]) => <SurfaceButton key={count} type="button" role="radio" aria-checked={many === count} onClick={() => setMany(count)}><b>{count}</b>{name}</SurfaceButton>)}</div>
        <label className={s.about}><input value={about} maxLength={600} onChange={(event) => setAbout(event.target.value)} placeholder="Sur quoi ? Un rendez-vous chez le médecin…" aria-label="Une situation" /></label>
        <div className={s.ideas}>{["Au quotidien", "Au travail", "En voyage", "Le TCF"].map((idea) => <SurfaceButton key={idea} type="button" aria-pressed={about === idea} onClick={() => setAbout(about === idea ? "" : idea)}>{idea}</SurfaceButton>)}</div>
      </div>
      <footer><SurfaceButton type="submit" className={g.go}>Créer {many} questions<i><AiIcon {...lg} /></i></SurfaceButton></footer>
    </form>
  );
}
