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
import tables from "./tables.json";
import s from "./Lesson.module.css";

type Two = { fr: string; en: string };
const md = { size: iconSize.md, "aria-hidden": true } as const, lg = { size: iconSize.lg, "aria-hidden": true } as const;
const English = createContext(false);
const tight = (text: string) => text.replace(/ ([?:!;»])/g, "\u00a0$1").replace(/« /g, "«\u00a0").replace(/'/g, "’");

/** What the lesson says, in one language or the other. */
const Say = ({ t }: { t: Two }) => { const english = useContext(English); return <span lang={english ? "en" : "fr"}>{english ? t.en : tight(t.fr)}</span>; };
/** A French sentence with what is taught lit; its English underneath when it is wanted. */
function Fr({ t, big }: { t: Two; big?: boolean }) {
  const english = useContext(English);
  return <span className={big ? s.big : s.fr}><b lang="fr">{tight(t.fr).split("*").map((part, at) => { if (!(at % 2)) return part; const no = /^n[’']/.exec(part)?.[0] ?? ""; return <span key={at}>{no}<mark>{part.slice(no.length)}</mark></span>; })}</b>{english && t.en && <i lang="en">{t.en}</i>}</span>;
}
/** Where things stand on the line of time, beside the moment being told. */
type Spot = "before" | "with" | "during" | "tilnow";
const Line = ({ spot, marks }: { spot: Spot; marks?: [string, string] }) => (
  <svg viewBox="0 0 240 64" className={s.line} aria-hidden="true">
    <path d="M6 34H230M223 27l8 7-8 7" /><path d="M130 14v40" data-now="" />
    {spot === "during" ? <rect x="96" y="26" width="68" height="16" rx="8" data-it="" /> : spot === "tilnow" ? <rect x="20" y="26" width="196" height="16" rx="8" data-it="" /> : <circle cx={spot === "before" ? 58 : 130} cy="34" r="9" data-it="" />}
    {marks && <><text x="58" y="12">{marks[0]}</text><text x="130" y="8">{marks[1]}</text></>}
  </svg>
);
const Pager = ({ at, of, go }: { at: number; of: number; go: (to: number) => void }) => <span className={s.pager}><TooltipButton tooltip="Précédent" aria-label="Précédent" disabled={!at} onClick={() => go(at - 1)}><PreviousIcon {...lg} /></TooltipButton>{at + 1}/{of}<TooltipButton tooltip="Suivant" aria-label="Suivant" disabled={at >= of - 1} onClick={() => go(at + 1)}><NextIcon {...lg} /></TooltipButton></span>;

export default function Lesson() {
  const [part, setPart] = useState<"learn" | "sheet">("learn"), [english, setEnglish] = useState(false);
  return (
    <English.Provider value={english}>
      <div className={s.page}>
        <header className={h.head}>
          <h1><Say t={{ fr: "Plus-que-parfait", en: "Plus-que-parfait" }} /></h1>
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
  const scene = scenes[which], { sheet } = lesson, trap = sheet.traps[0], pair = sheet.compare[0];
  useEffect(() => setAsked(draw(bank, 4)), []);
  const renew = () => { setWhich(1 - which); setGuess(null); setAsked(draw(bank, 4)); };
  const steps: { name: Two; body: ReactNode }[] = [
    { name: scene.place, body: <ol className={s.talk} key={which}>{scene.scene.map((line, at) => <li key={at} data-side={line.who === scene.scene[0].who ? "left" : "right"} style={{ "--n": at } as CSSProperties}><small>{line.who}</small><Fr t={line} /></li>)}</ol> },
    { name: { fr: "À votre avis", en: "Your guess" }, body: <Choice key={which} ask={<h2><Say t={scene.guess.question} /></h2>} options={scene.guess.options.map((option, at) => <Say key={at} t={option} />)} answer={scene.guess.answer} why={scene.guess.why} picked={guess} onPick={setGuess} /> },
    { name: { fr: "La règle", en: "The rule" }, body: <div className={s.rule}><Line spot="before" /><h2><Say t={lesson.oneLine} /></h2><Fr t={sheet.idea.example} /></div> },
    { name: { fr: "La différence", en: "The difference" }, body: <Pair pair={pair} spots={["with", "before"]} /> },
    { name: { fr: "Construire", en: "Build it" }, body: <Build tasks={lesson.practice.build} /> },
    { name: { fr: "Choisir", en: "Choose" }, body: <Quiz questions={asked} /> },
    { name: { fr: "Le piège", en: "The trap" }, body: <Trap trap={trap} /> },
    { name: { fr: "À vous", en: "Your turn" }, body: <Turn turn={scene.turn} key={which} onSheet={onSheet} /> },
  ];
  return (
    <section className={s.stage} aria-label="Comprendre">
      <header>
        <small><Say t={steps[step].name} /></small>
        <div role="progressbar" aria-label="Avancée" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={step + 1}>{steps.map((one, at) => <i key={at} data-done={at <= step || undefined} />)}</div>
        <SurfaceButton className={s.quiet} onClick={renew}><RefreshIcon {...md} />Nouvelle scène</SurfaceButton>
      </header>
      <div className={s.scene} key={step}>{steps[step].body}</div>
      <footer>
        <TooltipButton tooltip="Retour" aria-label="Retour" className={s.round} disabled={!step} onClick={() => setStep(step - 1)}><BackIcon {...lg} /></TooltipButton>
        {step < steps.length - 1 && <SurfaceButton className={s.go} onClick={() => setStep(step + 1)}>Continuer<i><NextIcon {...lg} /></i></SurfaceButton>}
      </footer>
    </section>
  );
}
function Choice({ ask, options, answer, why, picked, onPick }: { ask: ReactNode; options: ReactNode[]; answer: number; why: Two; picked: number | null; onPick: (at: number) => void }) {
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
  return <div className={s.quiz}><Pager at={at} of={questions.length} go={setAt} /><Choice key={at} ask={<h2 lang="fr">{tight(one.context).split("___").map((part, index) => <span key={index}>{index > 0 && <u data-filled={done !== undefined || undefined}>{done !== undefined ? tight(one.options[one.answer]) : "\u2003\u2003\u2003"}</u>}{part}</span>)}</h2>} options={one.options.map((option) => <span key={option} lang="fr">{tight(option)}</span>)} answer={one.answer} why={one.why} picked={done ?? null} onPick={(choice) => setPicked({ ...picked, [at]: choice })} /></div>;
}
function Build({ tasks }: { tasks: { goal: Two; pieces: string[]; answer: string }[] }) {
  const [at, setAt] = useState(0), [placed, setPlaced] = useState<number[]>([]), task = tasks[at], plain = task.answer.replace(/\*/g, ""), said = placed.map((index) => task.pieces[index]).join(" "), full = placed.length === task.pieces.length, right = said === plain;
  return (
    <div className={s.build}>
      <Pager at={at} of={tasks.length} go={(to) => { setAt(to); setPlaced([]); }} />
      <h2><Say t={task.goal} /></h2>
      <div data-state={full ? (right ? "right" : "wrong") : undefined} aria-label="Votre phrase">{placed.map((index) => <SurfaceButton key={index} lang="fr" onClick={() => setPlaced(placed.filter((one) => one !== index))}>{tight(task.pieces[index])}</SurfaceButton>)}</div>
      <div aria-label="Morceaux">{task.pieces.map((piece, index) => <SurfaceButton key={index} lang="fr" disabled={placed.includes(index)} onClick={() => setPlaced([...placed, index])}>{tight(piece)}</SurfaceButton>)}</div>
      <p aria-live="polite">{full && (right ? <><CorrectIcon {...md} />C’est ça.</> : <>Presque. Touchez un morceau pour le reprendre.</>)}</p>
    </div>
  );
}
function Turn({ turn, onSheet }: { turn: { task: Two; model: string }; onSheet: () => void }) {
  const [open, setOpen] = useState(false);
  return <div className={s.turn}><h2><Say t={turn.task} /></h2><p>Dites-le à voix haute, puis comparez.</p>{open ? <blockquote><Fr t={{ fr: turn.model, en: "" }} /></blockquote> : <SurfaceButton className={s.go} onClick={() => setOpen(true)}>Voir un exemple<i><SentenceIcon {...lg} /></i></SurfaceButton>}{open && <SurfaceButton className={s.go} onClick={onSheet}>Ouvrir la fiche<i><LessonIcon {...lg} /></i></SurfaceButton>}</div>;
}

/* ---- pieces both parts use ---- */
const Pair = ({ pair, spots }: { pair: (typeof lesson.sheet.compare)[number]; spots: [Spot, Spot] }) => <div className={s.pair}><div><Line spot={spots[0]} /><Fr t={pair.a} /></div><div><Line spot={spots[1]} /><Fr t={pair.b} /></div><p><Say t={pair.difference} /></p></div>;
const Trap = ({ trap }: { trap: { wrong: string; right: string; why: Two; trick?: Two } }) => <div className={s.trap}><p data-state="wrong" lang="fr"><CloseIcon {...lg} /><s>{tight(trap.wrong)}</s></p><p data-state="right"><CorrectIcon {...lg} /><Fr t={{ fr: trap.right, en: "" }} /></p><p><Say t={trap.why} /></p>{trap.trick && <aside><HintIcon {...lg} /><Say t={trap.trick} /></aside>}</div>;

/* ---- La fiche: everything, one chapter at a time, to come back to. ---- */
const CHAPTERS = [["idea", "L’idée", IdeaIcon], ["when", "Quand l’employer", TenseIcon], ["compare", "Comparer", CompareIcon], ["formulas", "Formules", FormulaIcon], ["verbs", "Conjugaison", VerbConstructionIcon], ["choices", "Avoir, être, accords", RuleIcon], ["traps", "Pièges", TrapIcon], ["tips", "Astuces", HintIcon], ["english", "Et en anglais ?", TranslateIcon]] as const;
const SPOTS: [Spot, Spot][] = [["with", "before"], ["during", "before"], ["tilnow", "before"]];
function Sheet() {
  const [chapter, setChapter] = useState<string>("idea"), [at, setAt] = useState(0), { sheet } = lesson;
  const many = ({ compare: sheet.compare.length, choices: sheet.choices.length, traps: sheet.traps.length } as Record<string, number>)[chapter];
  const place = CHAPTERS.findIndex(([id]) => id === chapter), [, name, Icon] = CHAPTERS[place];
  const body: Record<string, () => ReactNode> = {
    idea: () => <div className={s.idea}><Line spot="before" marks={sheet.picture.events.slice(0, 2).map((event) => event.label.fr.split(" — ")[0]) as [string, string]} /><Fr t={sheet.idea.example} big /><p><Say t={sheet.idea.text} /></p></div>,
    when: () => <When />,
    compare: () => <Pair pair={sheet.compare[at]} spots={SPOTS[at]} />,
    formulas: () => <Formulas />,
    verbs: () => <Verbs />,
    choices: () => { const one = sheet.choices[at]; return <div className={s.form}><Fr t={one.example} big /><p><Say t={one.rule} /></p><ul lang="fr">{one.words.map((word) => <li key={word}>{word}</li>)}</ul></div>; },
    traps: () => <Trap trap={sheet.traps[at]} />,
    tips: () => <ul className={s.tips}>{sheet.tips.map((tip, index) => <li key={index}><HintIcon {...lg} /><Say t={tip} /></li>)}</ul>,
    english: () => <div className={s.idea}><p><Say t={sheet.english} /></p></div>,
  };
  return (
    <section className={s.book} aria-label="La fiche">
      <nav aria-label="Sommaire de la fiche">{CHAPTERS.map(([id, label, Mark]) => <SurfaceButton key={id} aria-current={chapter === id ? "true" : undefined} onClick={() => { setChapter(id); setAt(0); }}><Mark {...lg} />{label}</SurfaceButton>)}</nav>
      <article key={chapter}>
        <header><h2><Icon {...lg} />{name}</h2>{many > 1 && <Pager at={at} of={many} go={setAt} />}</header>
        <div key={at}>{body[chapter]()}</div>
      </article>
    </section>
  );
}
function When() {
  const [no, setNo] = useState(false), { uses, notWhen } = lesson.sheet;
  return <div className={s.when}><div role="group" aria-label="Quand"><SurfaceButton aria-pressed={!no} onClick={() => setNo(false)}>Oui</SurfaceButton><SurfaceButton aria-pressed={no} onClick={() => setNo(true)}>Plutôt un autre temps</SurfaceButton></div><ul key={String(no)}>{(no ? notWhen.map((one) => ({ when: one.why, example: one.example })) : uses).map((one, index) => <li key={index} style={{ "--n": index } as CSSProperties}><Fr t={one.example} /><Say t={one.when} /></li>)}</ul></div>;
}
function Formulas() {
  const [at, setAt] = useState(0), { formulas } = lesson.sheet, one = formulas[at];
  return (
    <div className={s.formulas}>
      <ol key={at}>{one.blocks.map((block, index) => <li key={index} data-key={/imparfait|Participe|participe/.test(block.label.fr) || undefined} style={{ "--n": index } as CSSProperties}><b lang="fr">{tight(block.word)}</b><small><Say t={block.label} /></small></li>)}</ol>
      <p><Fr t={{ fr: one.fr, en: one.en }} /></p>
      <div role="group" aria-label="Formules">{formulas.map((formula, index) => <SurfaceButton key={index} aria-pressed={index === at} onClick={() => setAt(index)}><Say t={formula.name} /></SurfaceButton>)}</div>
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
      <footer><p><Say t={lesson.sheet.conjugation.look} /></p>{agrees && <span role="group" aria-label="Qui parle"><SurfaceButton aria-pressed={!she} onClick={() => setShe(false)}>Un homme</SurfaceButton><SurfaceButton aria-pressed={she} onClick={() => setShe(true)}>Une femme</SurfaceButton></span>}</footer>
    </div>
  );
}
