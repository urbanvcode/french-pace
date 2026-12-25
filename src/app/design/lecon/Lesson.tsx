// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { createContext, useContext, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { BackIcon, CloseIcon, CompareIcon, CorrectIcon, DialogueIcon, FormulaIcon, HintIcon, IdeaIcon, LessonIcon, NextIcon, PlayIcon, PreviousIcon, RefreshIcon, RuleIcon, SentenceIcon, TenseIcon, TranslateIcon, TrapIcon, VerbConstructionIcon, iconSize } from "@/components/ui/icons";
import h from "@/components/vocabulary/words/Head.module.css";
import bank from "./bank.json";
import lesson from "./lesson.json";
import scene2 from "./scene-2.json";
import sheet from "./sheet.json";
import tables from "./tables.json";
import s from "./Lesson.module.css";

type Two = { fr: string; en: string };
const md = { size: iconSize.md, "aria-hidden": true } as const, lg = { size: iconSize.lg, "aria-hidden": true } as const;
const English = createContext(false);
const tight = (text: string) => text.replace(/ ([?:!;»])/g, "\u00a0$1").replace(/« /g, "«\u00a0").replace(/'/g, "’");

const lit = (text: string) => text.split("*").map((part, at) => (at % 2 ? <mark key={at}>{part}</mark> : part));
/** What the lesson says, in one language or the other, a line for each sentence. */
const Say = ({ t }: { t: Two }) => { const english = useContext(English), text = english ? t.en : tight(t.fr); return <span className={s.say} lang={english ? "en" : "fr"}>{text.split(/(?<=[.?!])\s+(?=[\p{Lu}«“])/u).map((line, at) => <span key={at}>{lit(line)}</span>)}</span>; };
/** A French sentence with what is taught lit; its English underneath when it is wanted, lit in the same place. */
function Fr({ t, size }: { t: Two; size?: "big" | "small" }) {
  const english = useContext(English);
  return <span className={s.fr} data-size={size}><b lang="fr">{lit(tight(t.fr))}</b>{english && t.en && <i lang="en">{lit(t.en)}</i>}</span>;
}
/** Where things stand on the line of time, beside the moment being told. */
type Spot = "before" | "with" | "during" | "tilnow";
const Line = ({ spot }: { spot: Spot }) => (
  <svg viewBox="0 0 240 40" className={s.line} aria-hidden="true">
    <path d="M6 20H230M223 13l8 7-8 7" /><path d="M130 4v32" data-now="" />
    {spot === "during" ? <rect x="92" y="12" width="76" height="16" rx="8" data-it="" /> : spot === "tilnow" ? <rect x="20" y="12" width="196" height="16" rx="8" data-it="" /> : <circle cx={spot === "before" ? 58 : 130} cy="20" r="9" data-it="" />}
  </svg>
);
const Pager = ({ at, of, go }: { at: number; of: number; go: (to: number) => void }) => <span className={s.pager}><TooltipButton tooltip="Précédent" aria-label="Précédent" disabled={!at} onClick={() => go(at - 1)}><PreviousIcon {...lg} /></TooltipButton>{at + 1}/{of}<TooltipButton tooltip="Suivant" aria-label="Suivant" disabled={at >= of - 1} onClick={() => go(at + 1)}><NextIcon {...lg} /></TooltipButton></span>;

export default function Lesson() {
  const [part, setPart] = useState<"learn" | "sheet">("learn"), [english, setEnglish] = useState(false);
  return (
    <English.Provider value={english}>
      <div className={s.page}>
        <header className={h.head}>
          <h1>Plus-que-parfait</h1>
          <div role="navigation" aria-label="Parties de la leçon">
            {([["learn", "Comprendre", PlayIcon], ["sheet", "La fiche", LessonIcon]] as const).map(([id, label, Icon]) => <SurfaceButton key={id} href={`#${id}`} aria-current={part === id ? "page" : undefined} onClick={(event) => { event.preventDefault(); setPart(id); }}><i><Icon size={iconSize.xl} /></i>{label}</SurfaceButton>)}
          </div>
          <SurfaceButton className={h.review} role="switch" aria-checked={english} data-on={english || undefined} onClick={() => setEnglish(!english)}><i><TranslateIcon size={iconSize.lg} /></i>{english ? "English on" : "English"}</SurfaceButton>
        </header>
        {part === "learn" ? <Learn onSheet={() => setPart("sheet")} /> : <Sheet />}
      </div>
    </English.Provider>
  );
}

/* ---- Comprendre: seen, guessed, explained, tried. One idea on the screen at a time. ---- */
const scenes = [lesson.practice, scene2];
const draw = <T,>(from: T[], many: number) => [...from].sort(() => Math.random() - 0.5).slice(0, many);
function Learn({ onSheet }: { onSheet: () => void }) {
  const [step, setStep] = useState(0), [which, setWhich] = useState(0), [guess, setGuess] = useState<number | null>(null), [asked, setAsked] = useState(bank.slice(0, 4));
  const scene = scenes[which], why = which ? scene.guess.why : sheet.guessWhy, task = which ? scene.turn.task : sheet.turn;
  useEffect(() => setAsked(draw(bank, 4)), []);
  const renew = () => { setWhich(1 - which); setGuess(null); setAsked(draw(bank, 4)); };
  const steps: { name: Two; body: ReactNode }[] = [
    { name: scene.place, body: <ol className={s.talk} key={which}>{scene.scene.map((line, at) => <li key={at} data-side={line.who === scene.scene[0].who ? "left" : "right"} style={{ "--n": at } as CSSProperties}><small>{line.who}</small><Fr t={line} size="small" /></li>)}</ol> },
    { name: scene.guess.question, body: <Choice key={which} options={scene.guess.options.map((option, at) => <Say key={at} t={option} />)} answer={scene.guess.answer} why={why} picked={guess} onPick={setGuess} /> },
    { name: { fr: "La règle", en: "The rule" }, body: <Story /> },
    { name: { fr: "Quelle différence ?", en: "What’s the difference?" }, body: <Pair pair={sheet.compare[0]} /> },
    { name: { fr: "Remettez dans l’ordre", en: "Put it in order" }, body: <Build tasks={lesson.practice.build} /> },
    { name: { fr: "Choisissez", en: "Choose" }, body: <Quiz questions={asked} /> },
    { name: { fr: "Attention", en: "Watch out" }, body: <Trap trap={sheet.traps[0]} /> },
    { name: { fr: "À vous", en: "Your turn" }, body: <Turn task={task} model={scene.turn.model} key={which} onSheet={onSheet} /> },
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
function Quiz({ questions }: { questions: typeof bank }) {
  const [at, setAt] = useState(0), [picked, setPicked] = useState<Record<number, number>>({}), one = questions[at], done = picked[at];
  useEffect(() => { setAt(0); setPicked({}); }, [questions]);
  return <div className={s.quiz}><Choice key={at} ask={<p className={s.ask} lang="fr">{tight(one.context).split("___").map((part, index) => <span key={index}>{index > 0 && <u data-filled={done !== undefined || undefined}>{done !== undefined ? tight(one.options[one.answer]) : "\u2003\u2003\u2003"}</u>}{part}</span>)}</p>} options={one.options.map((option) => <span key={option} lang="fr">{tight(option)}</span>)} answer={one.answer} why={one.why} picked={done ?? null} onPick={(choice) => setPicked({ ...picked, [at]: choice })} /><Pager at={at} of={questions.length} go={setAt} /></div>;
}
function Build({ tasks }: { tasks: { goal: Two; pieces: string[]; answer: string }[] }) {
  const [at, setAt] = useState(0), [placed, setPlaced] = useState<number[]>([]), task = tasks[at], plain = task.answer.replace(/\*/g, ""), said = placed.map((index) => task.pieces[index]).join(" "), full = placed.length === task.pieces.length, right = said === plain;
  return (
    <div className={s.build}>
      <p className={s.text}><Say t={task.goal} /></p>
      <div data-state={full ? (right ? "right" : "wrong") : undefined} aria-label="Votre phrase">{placed.map((index) => <SurfaceButton key={index} lang="fr" onClick={() => setPlaced(placed.filter((one) => one !== index))}>{tight(task.pieces[index])}</SurfaceButton>)}</div>
      <div aria-label="Morceaux">{task.pieces.map((piece, index) => <SurfaceButton key={index} lang="fr" disabled={placed.includes(index)} onClick={() => setPlaced([...placed, index])}>{tight(piece)}</SurfaceButton>)}</div>
      <p aria-live="polite">{full && (right ? <><CorrectIcon {...md} />C’est ça.</> : <>Presque. Touchez un morceau pour le reprendre.</>)}</p>
      <Pager at={at} of={tasks.length} go={(to) => { setAt(to); setPlaced([]); }} />
    </div>
  );
}
function Turn({ task, model, onSheet }: { task: Two; model: string; onSheet: () => void }) {
  const [open, setOpen] = useState(false);
  return <div className={s.turn}><p className={s.text}><Say t={task} /></p><p className={s.text} data-soft=""><Say t={{ fr: "Dites-le à voix haute.", en: "Say it out loud." }} /></p>{open ? <blockquote><Say t={{ fr: model, en: model }} /></blockquote> : <SurfaceButton className={s.go} onClick={() => setOpen(true)}>Voir un exemple<i><SentenceIcon {...lg} /></i></SurfaceButton>}{open && <SurfaceButton className={s.go} onClick={onSheet}>Ouvrir la fiche<i><LessonIcon {...lg} /></i></SurfaceButton>}</div>;
}

/* ---- pieces both parts use ---- */
/** The rule as a story: what happens first, what happens next, and how one says it. */
const Story = () => <div className={s.story}><ol>{sheet.idea.steps.slice(0, 2).map((step, at) => <li key={at} data-first={!at || undefined}><Say t={step} /><i /></li>)}</ol><Fr t={sheet.idea.example} size="big" /><p className={s.text}><Say t={sheet.oneLine} /></p></div>;
const Pair = ({ pair }: { pair: (typeof sheet.compare)[number] }) => <div className={s.pair}>{([[pair.a, pair.aSpot, pair.aSays], [pair.b, pair.bSpot, pair.bSays]] as const).map(([sentence, spot, says], at) => <div key={at}><Fr t={sentence} /><Line spot={spot as Spot} /><p className={s.text}><Say t={says} /></p></div>)}</div>;
const Trap = ({ trap }: { trap: (typeof sheet.traps)[number] }) => <div className={s.trap}><p data-state="wrong" lang="fr"><CloseIcon {...lg} /><s>{tight(trap.wrong).replace(/\*/g, "")}</s></p><p data-state="right" lang="fr"><CorrectIcon {...lg} />{tight(trap.right).replace(/\*/g, "")}</p><p className={s.text}><Say t={trap.why} /></p><p className={s.text} data-trick=""><HintIcon {...lg} /><Say t={trap.trick} /></p></div>;

/* ---- La fiche: everything, one chapter at a time, to come back to. ---- */
const CHAPTERS = [["idea", "L’idée", IdeaIcon], ["when", "Quand ?", TenseIcon], ["compare", "Comparer", CompareIcon], ["formulas", "Formules", FormulaIcon], ["verbs", "Conjugaison", VerbConstructionIcon], ["choices", "Règles", RuleIcon], ["traps", "Pièges", TrapIcon], ["tips", "Astuces", HintIcon], ["english", "Et en anglais ?", TranslateIcon]] as const;
function Sheet() {
  const [chapter, setChapter] = useState<string>("idea"), [at, setAt] = useState(0);
  const many = ({ compare: sheet.compare.length, choices: sheet.choices.length, traps: sheet.traps.length, tips: sheet.tips.length } as Record<string, number>)[chapter];
  const [, name] = CHAPTERS.find(([id]) => id === chapter)!, rule = sheet.choices[at], tip = sheet.tips[at];
  const title: Record<string, Two | undefined> = { choices: rule?.name, tips: tip?.name };
  const body: Record<string, () => ReactNode> = {
    idea: () => <Story />,
    when: () => <When />,
    compare: () => <Pair pair={sheet.compare[at]} />,
    formulas: () => <Formulas />,
    verbs: () => <Verbs />,
    choices: () => <div className={s.form}><p className={s.text}><Say t={rule.rule} /></p><ul>{rule.examples.map((one) => <li key={one.fr}><Fr t={one} /></li>)}</ul><p className={s.words} lang="fr">{rule.words.map((word) => <span key={word}>{word}</span>)}</p></div>,
    traps: () => <Trap trap={sheet.traps[at]} />,
    tips: () => <div className={s.form}><p className={s.text}><Say t={tip.say} /></p><ul data-two="">{tip.show.map((one, index) => <li key={index} data-state={one.ok === null ? undefined : one.ok ? "right" : "wrong"}>{one.ok !== null && (one.ok ? <CorrectIcon {...lg} /> : <CloseIcon {...lg} />)}<Fr t={one} /></li>)}</ul></div>,
    english: () => <Beside />,
  };
  return (
    <section className={s.book} aria-label="La fiche">
      <nav aria-label="Sommaire de la fiche">{CHAPTERS.map(([id, label, Mark]) => <SurfaceButton key={id} aria-current={chapter === id ? "true" : undefined} onClick={() => { setChapter(id); setAt(0); }}><Mark {...lg} />{label}</SurfaceButton>)}</nav>
      <article key={chapter}>
        <header><h2>{title[chapter] ? <Say t={title[chapter]!} /> : name}</h2>{many > 1 && <Pager at={at} of={many} go={setAt} />}</header>
        <div key={at}>{body[chapter]()}</div>
      </article>
    </section>
  );
}
/** English and French face to face: equal, or not what one would think. */
const Beside = () => (
  <div className={s.beside}>
    {sheet.english.same.map((one) => <div key={one.en}><span lang="en">{lit(one.en)}</span><i>=</i><span lang="fr">{lit(tight(one.fr))}</span></div>)}
    {sheet.english.trick.map((one) => <div key={one.en} data-trick=""><span lang="en">{lit(one.en)}</span><i>≠</i><span lang="fr">{one.not && <s>{tight(one.not).replace(/\*/g, "")}</s>}{lit(tight(one.fr))}<small><Say t={one.why} /></small></span></div>)}
  </div>
);
function When() {
  const [no, setNo] = useState(false);
  return <div className={s.when}><div role="group" aria-label="Quand"><SurfaceButton aria-pressed={!no} onClick={() => setNo(false)}>Plus-que-parfait</SurfaceButton><SurfaceButton aria-pressed={no} onClick={() => setNo(true)}>Un autre temps</SurfaceButton></div><ul key={String(no)}>{(no ? sheet.notWhen : sheet.uses).map((one, index) => <li key={index} style={{ "--n": index } as CSSProperties}><p className={s.text}><Say t={one.when} />{"use" in one && <small>{String(one.use)}</small>}</p><Fr t={one.example} size="small" /></li>)}</ul></div>;
}
const NAMES: Record<string, string> = { "Début de la négation": "ne", "Fin de la négation": "pas, jamais", "Avoir à l'imparfait": "avoir, imparfait", "Être à l'imparfait": "être, imparfait", "Participe passé": "participe passé", "Participe passé au féminin pluriel": "participe passé + es", "À cette personne": "pronom", "Pronom du verbe": "pronom", "Début de la question": "question", Sujet: "sujet", Déjà: "déjà", "La suite": "la suite" };
function Formulas() {
  const [at, setAt] = useState(0), { formulas } = lesson.sheet, one = formulas[at];
  return (
    <div className={s.formulas}>
      <div role="group" aria-label="Formules">{formulas.map((formula, index) => <SurfaceButton key={index} aria-pressed={index === at} onClick={() => setAt(index)}>{["avoir", "être", "jamais", "déjà ?", "ne… pas", "se lever"][index]}</SurfaceButton>)}</div>
      <ol key={at}>{one.blocks.map((block, index) => <li key={index} data-key={/imparfait|Participe|participe/.test(block.label.fr) || undefined} style={{ "--n": index } as CSSProperties}><b lang="fr">{tight(block.word)}</b><small>{NAMES[block.label.fr] ?? <Say t={block.label} />}</small></li>)}</ol>
      <Fr t={{ fr: one.fr, en: one.en }} />
    </div>
  );
}
function Verbs() {
  const [at, setAt] = useState(0), [she, setShe] = useState(false), table = tables[at], agrees = table.auxiliary === "être";
  const form = (value: string) => { const [stem, ...ends] = value.split("·"); return <>{stem}{ends.length > 0 && <mark>{ends.filter((end) => end !== "e" || she).join("")}</mark>}</>; };
  const person = (value: string) => (value === "il/elle/on" ? (she && agrees ? "elle" : agrees ? "il" : "il, elle") : value === "ils/elles" ? (she && agrees ? "elles" : agrees ? "ils" : "ils, elles") : value);
  return (
    <div className={s.verbs}>
      <div role="group" aria-label="Verbes">{tables.map((one, index) => <SurfaceButton key={one.verb} lang="fr" aria-pressed={index === at} onClick={() => setAt(index)}>{one.verb.replace("'", "’")}</SurfaceButton>)}</div>
      <dl key={`${at}${she}`} lang="fr">{table.rows.map((row, index) => { const cut = /^(.*?)(ais|ait|ions|iez|aient)$/.exec(row.auxiliary); return <div key={index} style={{ "--n": index } as CSSProperties}><dt>{person(row.person)}</dt><dd>{cut ? <>{cut[1]}<mark>{cut[2]}</mark></> : row.auxiliary} {form(row.form)}</dd></div>; })}</dl>
      <footer><p className={s.text}><Say t={sheet.look} /></p>{agrees && <span role="group" aria-label="Qui parle"><SurfaceButton aria-pressed={!she} onClick={() => setShe(false)}>Un homme</SurfaceButton><SurfaceButton aria-pressed={she} onClick={() => setShe(true)}>Une femme</SurfaceButton></span>}</footer>
    </div>
  );
}
