// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { createContext, useContext, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { AddIcon, BackIcon, ConfirmIcon, CloseIcon, CompareIcon, CorrectIcon, DialogueIcon, FormulaIcon, HintIcon, IdeaIcon, LessonIcon, ListenIcon, NextIcon, PlayIcon, PreviousIcon, RefreshIcon, RuleIcon, SentenceIcon, TenseIcon, TranslateIcon, TrapIcon, VerbConstructionIcon, iconSize } from "@/components/ui/icons";
import h from "@/components/vocabulary/words/Head.module.css";
import { playFrenchAudio } from "@/lib/audioSettings";
import bank from "./bank.json";
import lesson from "./lesson.json";
import scene2 from "./scene-2.json";
import sheet from "./sheet.json";
import tables from "./tables.json";
import { SENTENCES, SHAPES, SITUATIONS, TELL } from "./use";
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
    { name: scene.place, body: <ol className={s.talk} key={which}>{scene.scene.map((line, at) => <li key={at} data-side={line.who === scene.scene[0].who ? "left" : "right"} style={{ "--n": at } as CSSProperties}><small>{line.who}</small><Fr t={line} size="small" /><Hear text={line.fr} /></li>)}</ol> },
    { name: scene.guess.question, body: <Choice key={which} options={scene.guess.options.map((option, at) => <Say key={at} t={option} />)} answer={scene.guess.answer} why={why} picked={guess} onPick={setGuess} /> },
    { name: { fr: "La règle", en: "The rule" }, body: <Story /> },
    { name: { fr: "Quelle différence ?", en: "What’s the difference?" }, body: <Pair pair={sheet.compare[0]} /> },
    { name: { fr: "On le construit", en: "How to build it" }, body: <Together /> },
    { name: { fr: "On fait des phrases", en: "Make sentences" }, body: <Sentences /> },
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

/** Says a French sentence with the learner's own voice settings. */
function Hear({ text }: { text: string }) {
  const [on, setOn] = useState(false);
  return <TooltipButton tooltip="Écouter" aria-label={`Écouter : ${text.replace(/\*/g, "")}`} className={s.hear} data-playing={on || undefined} onClick={async () => { setOn(true); try { await playFrenchAudio(text.replace(/\*/g, ""), { source: { title: "Leçon" } }); } catch { /* the sentence is still there to read */ } finally { setOn(false); } }}><ListenIcon {...lg} /></TooltipButton>;
}

/* ---- Formation: how the forms are made, before the table that lists them. ---- */
const HELPERS = { avoir: { start: "av", cut: "ons", base: "av", odd: false }, être: { start: "sommes", cut: "", base: "ét", odd: true } } as const;
type Helper = keyof typeof HELPERS;
const PEOPLE = [["je", "ais"], ["tu", "ais"], ["elle", "ait"], ["nous", "ions"], ["vous", "iez"], ["elles", "aient"]] as const;
const FAMILIES = [["parl", "er", "é"], ["fin", "ir", "i"], ["attend", "re", "u"]] as const;
const ODD = [["faire", "fait"], ["prendre", "pris"], ["mettre", "mis"], ["voir", "vu"], ["lire", "lu"], ["dire", "dit"], ["écrire", "écrit"], ["avoir", "eu"], ["être", "été"], ["venir", "venu"], ["ouvrir", "ouvert"], ["recevoir", "reçu"]] as const;
const MADE: { verb: string; helper: Helper; stem: string; end: string }[] = [{ verb: "parler", helper: "avoir", stem: "parl", end: "é" }, { verb: "finir", helper: "avoir", stem: "fin", end: "i" }, { verb: "prendre", helper: "avoir", stem: "pris", end: "" }, { verb: "partir", helper: "être", stem: "part", end: "i" }, { verb: "venir", helper: "être", stem: "ven", end: "u" }];
const Plus = () => <AddIcon {...lg} className={s.plus} />;
/** Where the base comes from: « nous avons » loses its end, and six other ends take its place. */
function Base() {
  const [helper, setHelper] = useState<Helper>("avoir"), one = HELPERS[helper];
  return (
    <div className={s.make} key="base">
      <div role="group" aria-label="Avoir ou être">{(["avoir", "être"] as const).map((id) => <SurfaceButton key={id} lang="fr" aria-pressed={helper === id} onClick={() => setHelper(id)}>{id}</SurfaceButton>)}</div>
      <p className={s.text}><Say t={one.odd ? { fr: "Être est à part. La base est ét-.", en: "Être is the odd one out. Its base is ét-." } : { fr: "Prenez « nous » au présent. Enlevez -ons.", en: "Take the “nous” form of the present. Drop -ons." }} /></p>
      <div className={s.sum} lang="fr" key={helper}><span>nous {one.odd ? <s>sommes</s> : <>{one.start}<s>{one.cut}</s></>}</span><NextIcon {...lg} className={s.plus} /><b>{one.base}-</b></div>
      <p className={s.text}><Say t={{ fr: "Ajoutez la fin.", en: "Add the ending." }} /></p>
      <ul className={s.ends} lang="fr">{PEOPLE.map(([who, end], at) => <li key={who} style={{ "--n": at } as CSSProperties}><small>{who === "je" ? "j’" : who}</small><b>{one.base}<mark>{end}</mark></b></li>)}</ul>
    </div>
  );
}
function Participles() {
  return (
    <div className={s.make}>
      <p className={s.text}><Say t={{ fr: "Changez la fin du verbe.", en: "Change the end of the verb." }} /></p>
      <ul className={s.families} lang="fr">{FAMILIES.map(([stem, from, to]) => <li key={from}><span>{stem}<s>{from}</s></span><NextIcon {...lg} className={s.plus} /><b>{stem}<mark>{to}</mark></b></li>)}</ul>
      <p className={s.text}><Say t={{ fr: "Ceux-là, retenez-les.", en: "Learn these by heart." }} /></p>
      <ul className={s.odd} lang="fr">{ODD.map(([verb, form]) => <li key={verb}><small>{verb}</small><b>{form}</b></li>)}</ul>
    </div>
  );
}
/** The three pieces put together, for the person and the verb one chooses. */
function Together() {
  const [who, setWho] = useState(0), [which, setWhich] = useState(0), verb = MADE[which], [person, end] = PEOPLE[who], agree = verb.helper === "être" ? { elle: "e", nous: "s", elles: "es", je: "", tu: "", vous: "s" }[person] : "";
  return (
    <div className={s.make}>
      <div role="group" aria-label="Verbe">{MADE.map((one, at) => <SurfaceButton key={one.verb} lang="fr" aria-pressed={which === at} onClick={() => setWhich(at)}>{one.verb}</SurfaceButton>)}</div>
      <div role="group" aria-label="Personne">{PEOPLE.map(([one], at) => <SurfaceButton key={one} lang="fr" aria-pressed={who === at} onClick={() => setWho(at)}>{one}</SurfaceButton>)}</div>
      <ol className={s.pieces} lang="fr" key={`${who}${which}`}>
        <li><b>{person === "je" ? "j’" : person}</b><small>qui ?</small></li>
        <li data-key=""><b>{HELPERS[verb.helper].base}<mark>{end}</mark></b><small>{verb.helper} : base + fin</small></li>
        <li data-key=""><b>{verb.stem}<mark>{verb.end}{agree}</mark></b><small>{verb.verb}{agree ? ` + ${agree}` : ""}</small></li>
      </ol>
      <p className={s.fr} data-size="big" lang="fr"><b>{person === "je" ? "J’" : person[0].toUpperCase() + person.slice(1) + " "}<mark>{HELPERS[verb.helper].base}{end} {verb.stem}{verb.end}{agree}</mark>.</b></p>
    </div>
  );
}
function Formation() {
  const [part, setPart] = useState(0), Part = [Base, Participles, Together][part];
  return <div className={s.formation}><div className={s.parts} role="tablist" aria-label="Formation">{["avoir ou être", "le participe", "ensemble"].map((name, at) => <SurfaceButton key={name} role="tab" aria-selected={part === at} onClick={() => setPart(at)}><i>{at + 1}</i>{name}</SurfaceButton>)}</div><Part key={part} /></div>;
}
/** New sentences each time: these are Luna's, the explanation never depends on them. */
function Examples() {
  const [which, setWhich] = useState(0);
  return <div className={s.when}><ul key={which}>{scenes[which].examples.map((one, at) => <li key={at} data-wide="" style={{ "--n": at } as CSSProperties}><Fr t={one} size="small" /><Hear text={one.fr} /></li>)}</ul><SurfaceButton className={s.quiet} data-start="" onClick={() => setWhich(1 - which)}><RefreshIcon {...md} />D’autres phrases</SurfaceButton></div>;
}

/* ---- La fiche: everything, one chapter at a time, to come back to. ---- */
const GROUPS = [
  ["Le sens", [["idea", "L’idée", IdeaIcon], ["when", "Quand ?", TenseIcon], ["compare", "Comparer", CompareIcon], ["english", "Et en anglais ?", TranslateIcon]]],
  ["La forme", [["formation", "Formation", AddIcon], ["verbs", "Conjugaison", VerbConstructionIcon], ["formulas", "Phrases", FormulaIcon], ["choices", "Règles", RuleIcon]]],
  ["La pratique", [["use", "En situation", DialogueIcon], ["examples", "Exemples", SentenceIcon], ["traps", "Pièges", TrapIcon], ["tips", "Astuces", HintIcon], ["recall", "Se tester", ConfirmIcon]]],
] as const;
const CHAPTERS = GROUPS.flatMap(([, list]) => [...list]);
function Sheet() {
  const [chapter, setChapter] = useState<string>("idea"), [at, setAt] = useState(0);
  const many = ({ compare: sheet.compare.length, choices: sheet.choices.length, traps: sheet.traps.length, tips: sheet.tips.length, use: SITUATIONS.length } as Record<string, number>)[chapter];
  const [, name] = CHAPTERS.find(([id]) => id === chapter)!, rule = sheet.choices[at], tip = sheet.tips[at];
  const title: Record<string, Two | undefined> = { choices: rule?.name, tips: tip?.name, use: SITUATIONS[at]?.where };
  const body: Record<string, () => ReactNode> = {
    idea: () => <><Story /><p className={s.before}>À revoir avant{[["passe-compose", "Passé composé"], ["imparfait", "Imparfait"]].map(([id, label]) => <SurfaceButton key={id} href={`/grammar?topicId=${id}`}>{label}</SurfaceButton>)}</p></>,
    when: () => <When />,
    compare: () => <Pair pair={sheet.compare[at]} />,
    formation: () => <Formation />,
    examples: () => <Examples />,
    formulas: () => <Sentences />,
    use: () => <Situation one={SITUATIONS[at]} />,
    recall: () => <Recall />,
    verbs: () => <Verbs />,
    choices: () => <div className={s.form}><p className={s.text}><Say t={rule.rule} /></p><ul>{rule.examples.map((one) => <li key={one.fr}><Fr t={one} /></li>)}</ul><p className={s.words} lang="fr">{rule.words.map((word) => <span key={word}>{word}</span>)}</p></div>,
    traps: () => <Trap trap={sheet.traps[at]} />,
    tips: () => <div className={s.form}><p className={s.text}><Say t={tip.say} /></p><ul data-two="">{tip.show.map((one, index) => <li key={index} data-state={one.ok === null ? undefined : one.ok ? "right" : "wrong"}>{one.ok !== null && (one.ok ? <CorrectIcon {...lg} /> : <CloseIcon {...lg} />)}<Fr t={one} /></li>)}</ul></div>,
    english: () => <Beside />,
  };
  return (
    <section className={s.book} aria-label="La fiche">
      <nav aria-label="Sommaire de la fiche">{GROUPS.map(([group, list]) => <div key={group} role="group" aria-label={group}><p>{group}</p>{list.map(([id, label, Mark]) => <SurfaceButton key={id} aria-current={chapter === id ? "true" : undefined} onClick={() => { setChapter(id); setAt(0); }}><Mark {...lg} />{label}</SurfaceButton>)}</div>)}</nav>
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
/** One sentence, turned into a no, a never, a question: what is added stands out, the verb stays put. */
function Sentences() {
  const [at, setAt] = useState(0), [shape, setShape] = useState<(typeof SHAPES)[number]>("oui"), one = SENTENCES[at], now = one.fr[shape] ? shape : "oui", pieces = one.fr[now]!, said = pieces.reduce((text, piece) => text + (text && !/’$/.test(text) ? " " : "") + piece.replace(/^[+*]/, ""), "");
  return (
    <div className={s.make}>
      <div role="group" aria-label="Verbe">{SENTENCES.map((item, index) => <SurfaceButton key={item.name} lang="fr" aria-pressed={at === index} onClick={() => setAt(index)}>{item.name}</SurfaceButton>)}</div>
      <div className={s.shapes} role="radiogroup" aria-label="Forme de la phrase">{SHAPES.filter((item) => one.fr[item]).map((item) => <SurfaceButton key={item} role="radio" aria-checked={now === item} onClick={() => setShape(item)}>{{ oui: "Oui", non: "Non", jamais: "Jamais", question: "Question", pronom: "Avec un pronom" }[item]}</SurfaceButton>)}</div>
      <ol className={s.track} lang="fr" key={`${at}${now}`}>{pieces.map((piece, index) => <li key={index} data-kind={piece[0] === "+" ? "added" : piece[0] === "*" ? "verb" : undefined}>{piece.replace(/^[+*]/, "")}</li>)}</ol>
      <div className={s.told}><span>{<Say t={TELL[now]} />}</span><Hear text={said} /></div>
      <Only>{one.en[now]}</Only>
    </div>
  );
}
/** Something that only shows with English on. */
const Only = ({ children }: { children: ReactNode }) => (useContext(English) ? <p className={s.text} data-soft="" lang="en">{children}</p> : null);
/** What it is for in a real day: a thing to say, three ways to begin, and one way to do it. */
function Situation({ one }: { one: (typeof SITUATIONS)[number] }) {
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
  const [asked, setAsked] = useState(bank.slice(0, 5));
  useEffect(() => setAsked(draw(bank, 5)), []);
  return <div className={s.recall}><Quiz questions={asked} /><SurfaceButton className={s.quiet} onClick={() => setAsked(draw(bank, 5))}><RefreshIcon {...md} />D’autres questions</SurfaceButton></div>;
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
