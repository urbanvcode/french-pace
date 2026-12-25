// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { createContext, useContext, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { AddIcon, BackIcon, ConfirmIcon, CloseIcon, CompareIcon, CorrectIcon, DialogueIcon, FormulaIcon, HintIcon, IdeaIcon, LessonIcon, ListenIcon, NextIcon, PlayIcon, PreviousIcon, RefreshIcon, RuleIcon, SentenceIcon, TenseIcon, TranslateIcon, TrapIcon, VerbConstructionIcon, iconSize } from "@/components/ui/icons";
import h from "@/components/vocabulary/words/Head.module.css";
import { playFrenchAudio } from "@/lib/audioSettings";
import type { LessonData, Question, Scene, Spot, Two } from "./format";
import s from "./Lesson.module.css";

const md = { size: iconSize.md, "aria-hidden": true } as const, lg = { size: iconSize.lg, "aria-hidden": true } as const;
const English = createContext(false);
const Shared = createContext<LessonData>(null!);
const useLesson = () => useContext(Shared);
const tight = (text: string) => text.replace(/ ([?:!;»])/g, "\u00a0$1").replace(/« /g, "«\u00a0").replace(/'/g, "’");

const lit = (text: string) => text.split(/([*~][^*~]+[*~])/).map((part, at) => (part[0] === "*" ? <mark key={at}>{part.slice(1, -1)}</mark> : part[0] === "~" ? <s key={at}>{part.slice(1, -1)}</s> : part));
const bareText = (text: string) => text.replace(/[*~]/g, "");
/** What the lesson says, in one language or the other, a line for each sentence. */
const Say = ({ t }: { t: Two }) => { const english = useContext(English), text = english ? t.en : tight(t.fr); return <span className={s.say} lang={english ? "en" : "fr"}>{text.split(/(?<=[.?!])\s+(?=[\p{Lu}«“])/u).map((line, at) => <span key={at}>{lit(line)}</span>)}</span>; };
/** A French sentence with what is taught lit; its English underneath when it is wanted, lit in the same place. */
function Fr({ t, size }: { t: Two; size?: "big" | "small" }) {
  const english = useContext(English);
  return <span className={s.fr} data-size={size}><b lang="fr">{lit(tight(t.fr))}</b>{english && t.en && <i lang="en">{lit(t.en)}</i>}</span>;
}
/** Where things stand on the line of time, beside the moment being told. */
const Line = ({ spot }: { spot: Spot }) => (
  <svg viewBox="0 0 240 40" className={s.line} aria-hidden="true">
    <path d="M6 20H230M223 13l8 7-8 7" /><path d="M130 4v32" data-now="" />
    {spot === "during" ? <rect x="92" y="12" width="76" height="16" rx="8" data-it="" /> : spot === "tilnow" ? <rect x="20" y="12" width="196" height="16" rx="8" data-it="" /> : <circle cx={spot === "before" ? 58 : 130} cy="20" r="9" data-it="" />}
  </svg>
);
const Pager = ({ at, of, go }: { at: number; of: number; go: (to: number) => void }) => <span className={s.pager}><TooltipButton tooltip="Précédent" aria-label="Précédent" disabled={!at} onClick={() => go(at - 1)}><PreviousIcon {...lg} /></TooltipButton>{at + 1}/{of}<TooltipButton tooltip="Suivant" aria-label="Suivant" disabled={at >= of - 1} onClick={() => go(at + 1)}><NextIcon {...lg} /></TooltipButton></span>;

export default function Lesson({ lesson, other }: { lesson: LessonData; other: string[] }) {
  const [part, setPart] = useState<"learn" | "sheet">("learn"), [english, setEnglish] = useState(false);
  return (
    <Shared.Provider value={lesson}><English.Provider value={english}>
      <div className={s.page}>
        <header className={h.head}>
          <h1>{lesson.title}</h1>
          <div role="navigation" aria-label="Parties de la leçon">
            {([["learn", "Comprendre", PlayIcon], ["sheet", "La fiche", LessonIcon]] as const).map(([id, label, Icon]) => <SurfaceButton key={id} href={`#${id}`} aria-current={part === id ? "page" : undefined} onClick={(event) => { event.preventDefault(); setPart(id); }}><i><Icon size={iconSize.xl} /></i>{label}</SurfaceButton>)}
          </div>
          <SurfaceButton className={h.review} role="switch" aria-checked={english} data-on={english || undefined} onClick={() => setEnglish(!english)}><i><TranslateIcon size={iconSize.lg} /></i>{english ? "English on" : "English"}</SurfaceButton>
        </header>
        <SurfaceButton href={other[0]} className={s.other}>Voir aussi : {other[1]}</SurfaceButton>
        {part === "learn" ? <Learn onSheet={() => setPart("sheet")} /> : <Sheet />}
      </div>
    </English.Provider></Shared.Provider>
  );
}

/* ---- Comprendre: seen, guessed, explained, tried. One idea on the screen at a time. ---- */
const draw = <T,>(from: T[], many: number) => [...from].sort(() => Math.random() - 0.5).slice(0, many);
function Learn({ onSheet }: { onSheet: () => void }) {
  const lesson = useLesson(), scenes: Scene[] = [lesson.scene, ...(lesson.renewed ? [lesson.renewed.scene] : [])];
  const [step, setStep] = useState(0), [which, setWhich] = useState(0), [guess, setGuess] = useState<number | null>(null), [asked, setAsked] = useState(lesson.bank.slice(0, 4));
  const scene = scenes[which];
  useEffect(() => setAsked(draw(lesson.bank, 4)), [lesson]);
  const renew = () => { setWhich((which + 1) % scenes.length); setGuess(null); setAsked(draw(lesson.bank, 4)); };
  const steps: { name: Two; body: ReactNode }[] = [
    { name: scene.place, body: <ol className={s.talk} key={which}>{scene.lines.map((line, at) => <li key={at} data-side={line.who === scene.lines[0].who ? "left" : "right"} style={{ "--n": at } as CSSProperties}><small>{line.who}</small><Fr t={line} size="small" /><Hear text={line.fr} /></li>)}</ol> },
    { name: scene.guess.question, body: <Choice key={which} options={scene.guess.options.map((option, at) => <Say key={at} t={option} />)} answer={scene.guess.answer} why={scene.guess.why} picked={guess} onPick={setGuess} /> },
    { name: { fr: "La règle", en: "The rule" }, body: <Story /> },
    { name: { fr: "Quelle différence ?", en: "What’s the difference?" }, body: <Pair pair={lesson.compare[0]} /> },
    { name: { fr: "On le construit", en: "How to build it" }, body: lesson.conjugation ? <Together /> : <Making part={lesson.formation[0]} /> },
    { name: { fr: "On fait des phrases", en: "Make sentences" }, body: <Sentences /> },
    { name: { fr: "Remettez dans l’ordre", en: "Put it in order" }, body: <Build tasks={lesson.build} /> },
    { name: { fr: "Choisissez", en: "Choose" }, body: <Quiz questions={asked} /> },
    { name: { fr: "Attention", en: "Watch out" }, body: <Trap trap={lesson.traps[0]} /> },
    { name: { fr: "À vous", en: "Your turn" }, body: <Turn task={lesson.situations[which % lesson.situations.length].task} model={lesson.situations[which % lesson.situations.length].model} onSheet={onSheet} key={which} /> },
  ];
  return (
    <section className={s.stage} aria-label="Comprendre">
      <header>
        <div role="progressbar" aria-label="Avancée" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={step + 1}>{steps.map((one, at) => <i key={at} data-done={at <= step || undefined} />)}</div>
        <SurfaceButton className={s.quiet} onClick={renew}><RefreshIcon {...md} />Nouvelle scène</SurfaceButton>
      </header>
      <div className={s.scene} key={step}><h2><Say t={steps[step].name} /></h2>{steps[step].body}</div>
      <footer>
        <TooltipButton tooltip="Retour" aria-label="Retour" className={s.round} disabled={!step} onClick={() => setStep(step - 1)}><BackIcon {...lg} /></TooltipButton>
        {step < steps.length - 1 && <SurfaceButton className={s.go} onClick={() => setStep(step + 1)}>Continuer<i><NextIcon {...lg} /></i></SurfaceButton>}
      </footer>
    </section>
  );
}
function Choice({ ask, options, answer, why, picked, onPick }: { ask?: ReactNode; options: ReactNode[]; answer: number; why: Two; picked: number | null; onPick: (at: number) => void }) {
  return (
    <div className={s.choice}>
      {ask}
      <div role="group">{options.map((option, at) => <SurfaceButton key={at} disabled={picked !== null} data-state={picked === null ? undefined : at === answer ? "right" : at === picked ? "wrong" : "off"} onClick={() => onPick(at)}>{option}{picked !== null && at === answer && <CorrectIcon {...lg} />}{picked === at && at !== answer && <CloseIcon {...lg} />}</SurfaceButton>)}</div>
      <p aria-live="polite">{picked !== null && <Say t={why} />}</p>
    </div>
  );
}
function Quiz({ questions }: { questions: Question[] }) {
  const [at, setAt] = useState(0), [picked, setPicked] = useState<Record<number, number>>({}), one = questions[at], done = picked[at];
  useEffect(() => { setAt(0); setPicked({}); }, [questions]);
  return <div className={s.quiz}><Choice key={at} ask={<p className={s.ask} lang="fr">{tight(one.context).split("___").map((part, index) => <span key={index}>{index > 0 && <u data-filled={done !== undefined || undefined}>{done !== undefined ? tight(one.options[one.answer]) : "\u2003\u2003\u2003"}</u>}{part}</span>)}</p>} options={one.options.map((option) => <span key={option} lang="fr">{tight(option)}</span>)} answer={one.answer} why={one.why} picked={done ?? null} onPick={(choice) => setPicked({ ...picked, [at]: choice })} /><Pager at={at} of={questions.length} go={setAt} /></div>;
}
function Build({ tasks }: { tasks: { goal: Two; pieces: string[]; answer: string }[] }) {
  const [at, setAt] = useState(0), [placed, setPlaced] = useState<number[]>([]), task = tasks[at], plain = bareText(task.answer), said = bareText(placed.map((index) => task.pieces[index]).join(" ")), full = placed.length === task.pieces.length, right = said === plain;
  return (
    <div className={s.build}>
      <p className={s.text}><Say t={task.goal} /></p>
      <div data-state={full ? (right ? "right" : "wrong") : undefined} aria-label="Votre phrase">{placed.map((index) => <SurfaceButton key={index} lang="fr" onClick={() => setPlaced(placed.filter((one) => one !== index))}>{lit(tight(task.pieces[index]))}</SurfaceButton>)}</div>
      <div aria-label="Morceaux">{task.pieces.map((piece, index) => <SurfaceButton key={index} lang="fr" disabled={placed.includes(index)} onClick={() => setPlaced([...placed, index])}>{lit(tight(piece))}</SurfaceButton>)}</div>
      <p aria-live="polite">{full && (right ? <><CorrectIcon {...md} />C’est ça.</> : <>Presque. Touchez un morceau pour le reprendre.</>)}</p>
      <Pager at={at} of={tasks.length} go={(to) => { setAt(to); setPlaced([]); }} />
    </div>
  );
}
function Turn({ task, model, onSheet }: { task: Two; model: Two; onSheet: () => void }) {
  const [open, setOpen] = useState(false);
  return <div className={s.turn}><p className={s.text}><Say t={task} /></p><p className={s.text} data-soft=""><Say t={{ fr: "Dites-le à voix haute.", en: "Say it out loud." }} /></p>{open ? <blockquote><Fr t={model} size="small" /></blockquote> : <SurfaceButton className={s.go} onClick={() => setOpen(true)}>Voir un exemple<i><SentenceIcon {...lg} /></i></SurfaceButton>}{open && <SurfaceButton className={s.go} onClick={onSheet}>Ouvrir la fiche<i><LessonIcon {...lg} /></i></SurfaceButton>}</div>;
}

/* ---- pieces both parts use ---- */
/** The rule before any word about it: two moments on a line, or what takes the place of what. */
function Story() {
  const { picture, example, oneLine } = useLesson(), english = useContext(English);
  return (
    <div className={s.story}>
      {picture.type === "time" ? <ol>{[picture.first, picture.then].map((step, at) => <li key={at} data-first={!at || undefined}><Say t={step} /><i /></li>)}</ol>
        : <ul className={s.swap}>{picture.pairs.map((pair) => <li key={pair.to} lang="fr"><span>{lit(tight(pair.from))}</span><NextIcon {...lg} className={s.plus} /><b>{lit(tight(pair.to))}</b>{english && <small lang="en">{lit(pair.en)}</small>}</li>)}</ul>}
      <Fr t={example} size="big" />
      <p className={s.text}><Say t={oneLine} /></p>
    </div>
  );
}
const Pair = ({ pair }: { pair: LessonData["compare"][number] }) => <div className={s.pair}>{([[pair.a, pair.aSpot, pair.aSays], [pair.b, pair.bSpot, pair.bSays]] as const).map(([sentence, spot, says], at) => <div key={at}><Fr t={sentence} />{spot ? <Line spot={spot} /> : <span />}<p className={s.text}><Say t={says} /></p></div>)}</div>;
const Trap = ({ trap }: { trap: LessonData["traps"][number] }) => <div className={s.trap}><p data-state="wrong" lang="fr"><CloseIcon {...lg} /><s>{tight(bareText(trap.wrong))}</s></p><p data-state="right" lang="fr"><CorrectIcon {...lg} />{tight(bareText(trap.right))}</p><p className={s.text}><Say t={trap.why} /></p>{trap.trick && <p className={s.text} data-trick=""><HintIcon {...lg} /><Say t={trap.trick} /></p>}</div>;

/** Says a French sentence with the learner's own voice settings. */
function Hear({ text }: { text: string }) {
  const [on, setOn] = useState(false);
  return <TooltipButton tooltip="Écouter" aria-label={`Écouter : ${bareText(text)}`} className={s.hear} data-playing={on || undefined} onClick={async () => { setOn(true); try { await playFrenchAudio(bareText(text), { source: { title: "Leçon" } }); } catch { /* the sentence is still there to read */ } finally { setOn(false); } }}><ListenIcon {...lg} /></TooltipButton>;
}

/* ---- Formation: how it is made, one move at a time. ---- */
type Part = LessonData["formation"][number];
const Plus = () => <NextIcon {...lg} className={s.plus} />;
/** Something goes, something comes; and below, what is simply learnt. */
function Making({ part }: { part: Part }) {
  const wide = part.moves.length > 3 || part.moves.some((move) => bareText(move.from).length > 13);
  return (
    <div className={s.make}>
      <p className={s.text}><Say t={part.say} /></p>
      <ul className={s.moves} data-wide={wide || undefined} data-one={part.moves.length === 1 || undefined} lang="fr">{part.moves.map((move, at) => <li key={at} style={{ "--n": at } as CSSProperties}><span>{lit(tight(move.from))}</span><Plus /><b>{lit(tight(move.to))}</b></li>)}</ul>
      {part.learn && <ul className={s.learn} data-long={part.learn.some((one) => one.a.length > 10) || undefined} lang="fr">{part.learn.map((one) => <li key={one.a + one.b}><small>{tight(one.a)}</small><b>{lit(tight(one.b))}</b></li>)}</ul>}
    </div>
  );
}
const ENDINGS = /^(.*?)(ais|ait|ions|iez|aient)$/;
const ended = (word: string) => { const cut = ENDINGS.exec(word); return cut ? <>{cut[1]}<mark>{cut[2]}</mark></> : word; };
/** The pieces put together, for the person and the verb one chooses: read from the dictionary's own table. */
function Together() {
  const { tables } = useLesson().conjugation!, [who, setWho] = useState(2), [which, setWhich] = useState(0), table = tables[which], row = table.rows[who], [stem, ...ends] = row.form.split("·"), agree = ends.join("");
  const person = row.person === "il/elle/on" ? "elle" : row.person === "ils/elles" ? "elles" : row.person, form = stem + agree;
  return (
    <div className={s.make}>
      <div role="group" aria-label="Verbe">{tables.map((one, at) => <SurfaceButton key={one.verb} lang="fr" aria-pressed={which === at} onClick={() => setWhich(at)}>{one.verb}</SurfaceButton>)}</div>
      <div role="group" aria-label="Personne">{["je", "tu", "elle", "nous", "vous", "elles"].map((one, at) => <SurfaceButton key={one} lang="fr" aria-pressed={who === at} onClick={() => setWho(at)}>{one}</SurfaceButton>)}</div>
      <ol className={s.pieces} lang="fr" key={`${who}${which}`}>
        <li><b>{person}</b><small>qui ?</small></li>
        {row.auxiliary && <li data-key=""><b>{ended(row.auxiliary)}</b><small>{table.auxiliary}</small></li>}
        <li data-key=""><b>{stem}<mark>{agree}</mark></b><small>{table.verb}{agree ? ` + ${agree}` : ""}</small></li>
      </ol>
      <Fr t={{ fr: `${person[0].toUpperCase()}${person.slice(1)}${/[’']$/.test(person) ? "" : " "}*${row.auxiliary ? `${row.auxiliary} ` : ""}${form}*.`, en: "" }} size="big" />
    </div>
  );
}
function Formation() {
  const lesson = useLesson(), [at, setAt] = useState(0), names = [...lesson.formation.map((part) => part.name), ...(lesson.conjugation ? [{ fr: "ensemble", en: "together" }] : [])];
  return <div className={s.formation}><div className={s.parts} role="tablist" aria-label="Formation">{names.map((name, index) => <SurfaceButton key={index} role="tab" aria-selected={at === index} onClick={() => setAt(index)}><i>{index + 1}</i><Say t={name} /></SurfaceButton>)}</div>{lesson.formation[at] ? <Making key={at} part={lesson.formation[at]} /> : <Together />}</div>;
}
/** New sentences each time: these are Luna's, the explanation never depends on them. */
function Examples() {
  const lesson = useLesson(), all = [lesson.examples, ...(lesson.renewed ? [lesson.renewed.examples] : [])], [which, setWhich] = useState(0);
  return <div className={s.when}><ul key={which}>{all[which].map((one, at) => <li key={at} data-wide="" style={{ "--n": at } as CSSProperties}><Fr t={one} size="small" /><Hear text={one.fr} /></li>)}</ul><SurfaceButton className={s.quiet} data-start="" onClick={() => setWhich((which + 1) % all.length)}><RefreshIcon {...md} />D’autres phrases</SurfaceButton></div>;
}

/* ---- La fiche: everything, one chapter at a time, to come back to. ---- */
const GROUPS = [
  ["Le sens", [["idea", "L’idée", IdeaIcon], ["when", "Quand ?", TenseIcon], ["compare", "Comparer", CompareIcon], ["english", "Et en anglais ?", TranslateIcon]]],
  ["La forme", [["formation", "Formation", AddIcon], ["verbs", "Conjugaison", VerbConstructionIcon], ["formulas", "Phrases", FormulaIcon], ["choices", "Règles", RuleIcon]]],
  ["La pratique", [["use", "En situation", DialogueIcon], ["examples", "Exemples", SentenceIcon], ["traps", "Pièges", TrapIcon], ["tips", "Astuces", HintIcon], ["recall", "Se tester", ConfirmIcon]]],
] as const;
const CHAPTERS = GROUPS.flatMap(([, list]) => [...list]);
function Sheet() {
  const [chapter, setChapter] = useState<string>("idea"), [at, setAt] = useState(0), sheet = useLesson();
  const many = ({ compare: sheet.compare.length, choices: sheet.rules.length, traps: sheet.traps.length, tips: sheet.tips.length, use: sheet.situations.length } as Record<string, number>)[chapter];
  const [, name] = CHAPTERS.find(([id]) => id === chapter)!, rule = sheet.rules[at], tip = sheet.tips[at];
  const title: Record<string, Two | undefined> = { choices: rule?.name, tips: tip?.name, use: sheet.situations[at]?.where };
  const body: Record<string, () => ReactNode> = {
    idea: () => <><Story />{sheet.before && <p className={s.before}>À revoir avant{sheet.before.map(([id, label]) => <SurfaceButton key={id} href={`/grammar?topicId=${id}`}>{label}</SurfaceButton>)}</p>}</>,
    when: () => <When />,
    compare: () => <Pair pair={sheet.compare[at]} />,
    formation: () => <Formation />,
    examples: () => <Examples />,
    formulas: () => <Sentences />,
    use: () => <Situation one={sheet.situations[at]} />,
    recall: () => <Recall />,
    verbs: () => <Verbs />,
    choices: () => <div className={s.form}><p className={s.text}><Say t={rule.rule} /></p><ul>{rule.examples.map((one) => <li key={one.fr}><Fr t={one} /></li>)}</ul>{rule.words && <p className={s.words} lang="fr">{rule.words.map((word) => <span key={word}>{word}</span>)}</p>}</div>,
    traps: () => <Trap trap={sheet.traps[at]} />,
    tips: () => <div className={s.form}><p className={s.text}><Say t={tip.say} /></p><ul data-two="">{tip.show.map((one, index) => <li key={index} data-state={one.ok === null ? undefined : one.ok ? "right" : "wrong"}>{one.ok !== null && (one.ok ? <CorrectIcon {...lg} /> : <CloseIcon {...lg} />)}<Fr t={one} /></li>)}</ul></div>,
    english: () => <Beside />,
  };
  return (
    <section className={s.book} aria-label="La fiche">
      <nav aria-label="Sommaire de la fiche">{GROUPS.map(([group, list]) => <div key={group} role="group" aria-label={group}><p>{group}</p>{list.filter(([id]) => id !== "verbs" || sheet.conjugation).map(([id, label, Mark]) => <SurfaceButton key={id} aria-current={chapter === id ? "true" : undefined} onClick={() => { setChapter(id); setAt(0); }}><Mark {...lg} />{label}</SurfaceButton>)}</div>)}</nav>
      <article key={chapter}>
        <header><h2>{title[chapter] ? <Say t={title[chapter]!} /> : name}</h2>{many > 1 && <Pager at={at} of={many} go={setAt} />}</header>
        <div key={at}>{body[chapter]()}</div>
      </article>
    </section>
  );
}
/** English and French face to face: equal, or not what one would think. */
function Beside() {
  const { same, trick } = useLesson().english;
  return (
    <div className={s.beside}>
      {same.map((one) => <div key={one.en}><span lang="en">{lit(one.en)}</span><i>=</i><span lang="fr">{lit(tight(one.fr))}</span></div>)}
      {trick.map((one) => <div key={one.en} data-trick=""><span lang="en">{lit(one.en)}</span><i>≠</i><span lang="fr">{one.not && <s>{tight(bareText(one.not))}</s>}{lit(tight(one.fr))}<small><Say t={one.why} /></small></span></div>)}
    </div>
  );
}
function When() {
  const sheet = useLesson(), [no, setNo] = useState(false);
  return <div className={s.when}><div role="group" aria-label="Quand"><SurfaceButton aria-pressed={!no} onClick={() => setNo(false)}>{sheet.title}</SurfaceButton><SurfaceButton aria-pressed={no} onClick={() => setNo(true)}>Autre chose</SurfaceButton></div><ul key={String(no)}>{(no ? sheet.notWhen : sheet.uses).map((one, index) => <li key={index} style={{ "--n": index } as CSSProperties}><p className={s.text}><Say t={one.when} />{"use" in one && <small>{String(one.use)}</small>}</p><Fr t={one.example} size="small" /></li>)}</ul></div>;
}
/** One sentence, turned into a no, a never, a question: what is added stands out, the verb stays put. */
function Sentences() {
  const { sentences } = useLesson(), [at, setAt] = useState(0), [shape, setShape] = useState(0), one = sentences[at], now = one.shapes[Math.min(shape, one.shapes.length - 1)], bare = now.pieces.map((piece) => piece.replace(/^[+*]+/, "")), said = bare.reduce((text, piece) => text + (text && !/[’']$/.test(text) && !/^-/.test(piece) ? " " : "") + piece, "");
  return (
    <div className={s.make}>
      <div role="group" aria-label="Verbe">{sentences.map((item, index) => <SurfaceButton key={item.name} lang="fr" aria-pressed={at === index} onClick={() => { setAt(index); setShape(Math.min(shape, item.shapes.length - 1)); }}>{item.name}</SurfaceButton>)}</div>
      <div className={s.shapes} role="radiogroup" aria-label="Forme de la phrase">{one.shapes.map((item, index) => <SurfaceButton key={index} role="radio" aria-checked={now === item} onClick={() => setShape(index)}><Say t={item.name} /></SurfaceButton>)}</div>
      <ol className={s.track} lang="fr" key={`${at}${shape}`}>{now.pieces.map((piece, index) => <li key={index} data-stuck={/^-/.test(bare[index]) || undefined} data-kind={piece[0] === "+" ? "added" : piece[0] === "*" ? "verb" : undefined}>{tight(bare[index])}</li>)}</ol>
      <div className={s.told}><span><Say t={now.tell} /></span><Hear text={said} /></div>
      <Only>{lit(now.en)}</Only>
    </div>
  );
}
/** Something that only shows with English on. */
const Only = ({ children }: { children: ReactNode }) => (useContext(English) ? <p className={s.text} data-soft="" lang="en">{children}</p> : null);
/** What it is for in a real day: a thing to say, three ways to begin, and one way to do it. */
function Situation({ one }: { one: LessonData["situations"][number] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={s.make}>
      <p className={s.text}><Say t={one.task} /></p>
      {open ? <blockquote className={s.model}><Fr t={one.model} /><Hear text={one.model.fr} /></blockquote> : <ul className={s.starts} lang="fr">{one.starts.map((start) => <li key={start}>{lit(tight(start))}</li>)}</ul>}
      <SurfaceButton className={s.go} onClick={() => setOpen(!open)}>{open ? "Cacher l’exemple" : "Voir un exemple"}<i>{open ? <BackIcon {...lg} /> : <SentenceIcon {...lg} />}</i></SurfaceButton>
    </div>
  );
}
function Recall() {
  const { bank } = useLesson(), [asked, setAsked] = useState(bank.slice(0, 5));
  useEffect(() => setAsked(draw(bank, 5)), [bank]);
  return <div className={s.recall}><Quiz questions={asked} /><SurfaceButton className={s.quiet} onClick={() => setAsked(draw(bank, 5))}><RefreshIcon {...md} />D’autres questions</SurfaceButton></div>;
}
function Verbs() {
  const { tables, look } = useLesson().conjugation!, [at, setAt] = useState(0), [she, setShe] = useState(false), table = tables[at], agrees = table.auxiliary === "être";
  const form = (value: string) => { const [stem, ...ends] = value.split("·"); return <>{stem}{ends.length > 0 && <mark>{ends.filter((end) => end !== "e" || she).join("")}</mark>}</>; };
  const person = (value: string) => (value === "il/elle/on" ? (she && agrees ? "elle" : agrees ? "il" : "il, elle") : value === "ils/elles" ? (she && agrees ? "elles" : agrees ? "ils" : "ils, elles") : value);
  return (
    <div className={s.verbs}>
      <div role="group" aria-label="Verbes">{tables.map((one, index) => <SurfaceButton key={one.verb} lang="fr" aria-pressed={index === at} onClick={() => setAt(index)}>{one.verb.replace("'", "’")}</SurfaceButton>)}</div>
      <dl key={`${at}${she}`} lang="fr">{table.rows.map((row, index) => { const cut = /^(.*?)(ais|ait|ions|iez|aient)$/.exec(row.auxiliary); return <div key={index} style={{ "--n": index } as CSSProperties}><dt>{person(row.person)}</dt><dd>{cut ? <>{cut[1]}<mark>{cut[2]}</mark></> : row.auxiliary} {form(row.form)}</dd></div>; })}</dl>
      <footer><p className={s.text}><Say t={look} /></p>{agrees && <span role="group" aria-label="Qui parle"><SurfaceButton aria-pressed={!she} onClick={() => setShe(false)}>Un homme</SurfaceButton><SurfaceButton aria-pressed={she} onClick={() => setShe(true)}>Une femme</SurfaceButton></span>}</footer>
    </div>
  );
}
