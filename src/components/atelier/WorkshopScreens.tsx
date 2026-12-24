// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import PracticeAudioButton from "@/components/PracticeAudioButton";
import { WordInSentence, WordsInText } from "./AtelierStepView";
import MarkedText from "./MarkedText";
import { French } from "@/components/quiz-system/ChoiceQuestion";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import type { LucideIcon } from "lucide-react";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { AddIcon, AiIcon, AskPracticeIcon, ConstructionIcon, ContinueIcon, CorrectIcon, EditIcon, ExploreIcon, FinishIcon, HintIcon, InferenceIcon, LessonIcon, MissionIcon, ModelAnswerIcon, NextIcon, PlayIcon, RefreshIcon, RestartIcon, TaskIcon, TrainTaskIcon, TrapIcon, WordIcon, WrongIcon, iconSize } from "@/components/ui/icons";
import Trouble from "@/components/ui/Trouble";
import WritingEditor, { type Attempt } from "@/components/writing/WritingEditor";
import type { WritingPrompt } from "@prisma/client-frenchprep-v4";
import { markedCorrection } from "@/lib/answer-diff";
import type { PointResult, PublicAtelier } from "@/lib/atelier/engine";
import { gameOf, type AtelierGame } from "@/lib/atelier/games";
import { tenseForm, withoutForm, writtenForm, type TenseForm } from "@/lib/atelier/tense-forms";
import q from "./WorkshopQuestion.module.css";
import s from "./WorkshopScreens.module.css";

const md = { size: iconSize.md, "aria-hidden": true } as const;
const xl = { size: iconSize.xl, "aria-hidden": true } as const;
export const STAGE_ICON: Record<string, LucideIcon> = { discover: ExploreIcon, play: MissionIcon, use: InferenceIcon, review: FinishIcon, again: RestartIcon, production: AskPracticeIcon };
const Go = ({ icon: Icon, children, onClick }: { icon: LucideIcon; children: ReactNode; onClick: () => void }) => <ControlButton variant="primary" size="row" className={q.main} icon={<Icon {...md} />} onClick={onClick}>{children}</ControlButton>;
/** The day's full lesson (grammar) or word series (vocabulary); no title means there is none yet. */
export type AtelierReference = { kind: "lesson" | "series"; title?: string; onOpen: () => void };
/** The full lesson or word series behind the workshop: open it, or make it when there is none. */
function Reference({ reference }: { reference?: AtelierReference }) {
  if (!reference) return null;
  const lesson = reference.kind === "lesson", name = reference.title ? (lesson ? "Voir la leçon complète" : "Voir la série") : lesson ? "Créer la leçon" : "Créer la série";
  return <ControlButton size="row" title={reference.title} icon={reference.title ? <LessonIcon {...md} /> : <AddIcon {...md} />} onClick={reference.onOpen}>{name}</ControlButton>;
}

/** The first round is named after what it asks: the rule, the words' meaning, their use, or the words themselves. */
export const firstRoundName = ({ skill, stage }: Pick<PublicAtelier, "skill" | "stage">) => (skill === "grammar" ? (stage === "practice" ? "La bonne phrase" : stage === "correction" ? "Repérer la faute" : stage === "recall" ? "Pourquoi cette forme ?" : "Trouvez la règle") : stage === "recall" ? "Retrouver le mot" : stage === "practice" ? "Le mot en situation" : "Le tour des mots");

/** The way in: the story large, and the three rounds as three tall cards. */
type Give = { exercise: PublicAtelier; game: AtelierGame; reference?: AtelierReference; onGo: () => void };
export function Start({ exercise, game, reference, onGo }: Give) {
  const words = exercise.skill === "vocabulary";
  const other = exercise.play.steps.find((step) => step.game), second = other && gameOf(exercise, other);
  const rounds = [
    { id: "discover", name: firstRoundName(exercise), how: words ? "Les mots que vous connaissez déjà laissent la place aux autres." : exercise.stage === "practice" ? "Une situation : choisissez la phrase qui la dit. Sans score." : exercise.stage === "correction" ? "Trois versions d’une phrase : trouvez la juste. Sans score." : exercise.stage === "recall" ? "Retrouvez la raison avant de revoir la règle. Sans score." : "Observez, puis trouvez la règle vous-même. Sans score.", count: exercise.discover.steps.length },
    { id: "play", name: second ? `${game.label}, puis ${second.label}` : game.label, how: second ? "Deux jeux différents avec les mêmes " + (words ? "mots." : "formes.") : game.how, count: exercise.play.steps.length },
    { id: "use", name: "De mémoire", how: words ? "Les mots reviennent dans de nouvelles phrases, puis dans les vôtres." : "Les formes reviennent dans de nouvelles phrases, puis dans les vôtres.", count: exercise.use.steps.length },
  ];
  return (
    <div className={s.start}>
      <div>
        <p className={s.story}><French text={exercise.instructions} /></p>
        <div className={s.row}><Go icon={PlayIcon} onClick={onGo}>Commencer</Go><Reference reference={reference} /></div>
      </div>
      <ol aria-label="Les trois manches">
        {rounds.map(({ id, name, how, count }, order) => { const Icon = STAGE_ICON[id]; return <li key={id} className="motion-enter" style={{ "--motion-order": order } as CSSProperties}><i><Icon {...xl} /></i><strong>{order + 1}</strong><b><French text={name} /></b><span><French text={how} /></span><small>{count} questions</small></li>; })}
      </ol>
    </div>
  );
}

/** How a tense is built: its parts side by side, then what they make. */
const Form = ({ form, small }: { form: TenseForm; small?: boolean }) => (
  <p className={s.form} data-small={small || undefined}>{form.pieces.map((piece, index) => <Fragment key={piece}>{index > 0 && <em aria-hidden="true">+</em>}<span><French text={piece} /></span></Fragment>)}<em aria-hidden="true">=</em><strong><French text={form.model} /></strong></p>
);
/** The rule, on one sheet: how it is built, when it serves, the trap, then a try that never counts. */
export function Rule({ exercise, game, reference, onGo }: Give) {
  const { points, discover } = exercise, names = new Set(points.map((point) => point.form?.toLocaleLowerCase("fr")).filter(Boolean)), several = names.size > 1;
  const shared = several ? null : (tenseForm(points.find((point) => point.form)?.form) ?? writtenForm(discover.formula));
  return (
    <div className={s.rule}>
      <header><h2>{several ? "Quel temps, et quand ?" : "La règle"}</h2>{shared && <Form form={shared} />}</header>
      <ol className={s.uses}>
        {points.map((point, order) => { const form = several ? tenseForm(point.form) : null; return (
          <li key={point.id} className="motion-enter" style={{ "--motion-order": order } as CSSProperties}>
            <b><French text={point.form ? point.form.charAt(0).toLocaleUpperCase("fr") + point.form.slice(1) : withoutForm(point.label, point.form)} /></b>
            {point.form && <span><French text={withoutForm(point.label, point.form)} /></span>}
            {form && <Form form={form} small />}
            <p><WordInSentence sentence={point.example} word={point.highlight} /><PracticeAudioButton text={point.example} label="Écouter" accessibleLabel="Écouter l’exemple" /></p>
            {!point.form && <span><French text={point.rule} /></span>}
            {point.english && <small lang="en">{point.english}</small>}
          </li>
        ); })}
      </ol>
      {(discover.trapPair || discover.trap) && (
        <section className={s.trap} aria-label="Le piège">
          <h3><TrapIcon {...md} />Le piège</h3>
          {discover.trapPair ? <div><p><WrongIcon {...md} /><del><French text={discover.trapPair.wrong} /></del></p><p data-right><CorrectIcon {...md} /><strong><French text={discover.trapPair.right} /></strong></p></div> : <p><French text={discover.trap} /></p>}
        </section>
      )}
      {!!discover.checks?.length && <Check steps={discover.checks} />}
      <footer className={s.row}><Reference reference={reference} /><Go icon={PlayIcon} onClick={onGo}>Jouer : {game.label}</Go></footer>
    </div>
  );
}
function Check({ steps }: { steps: NonNullable<PublicAtelier["discover"]["checks"]> }) {
  const [picked, setPicked] = useState<Record<string, number>>({});
  return (
    <section className={s.check} aria-label="Vérifiez-vous">
      <h3>Vérifiez-vous <small>Ne compte pas</small></h3>
      <ol>{steps.map((step) => { const move = step.moves[0]; if (move.kind !== "choice") return null; const mine = picked[step.id], done = mine !== undefined, right = mine === move.correct, [before, after = ""] = step.text.split(/_{2,}/u); return (
        <li key={step.id}>
          <p><French text={before} context={step.text} />{done ? <span className={q.mend} data-wrong={!right || undefined}>{!right && <del>{move.options[mine]}</del>}<strong>{move.options[move.correct]}</strong></span> : <span className={q.slot}>{"\u00a0"}</span>}<French text={after} context={step.text} /></p>
          {done ? <span className="motion-fade-in"><French text={move.why} /></span> : <div role="radiogroup" aria-label="Les formes possibles">{move.options.map((option, index) => <SurfaceButton key={option} role="radio" aria-checked={false} onClick={() => setPicked({ ...picked, [step.id]: index })}>{option}</SurfaceButton>)}</div>}
        </li>
      ); })}</ol>
    </section>
  );
}

/** The day's words, open, each very large. */
export function Words({ exercise, game, reference, onGo }: Give) {
  return (
    <div className={s.words}>
      <h2>{exercise.stage === "recall" ? "Les mots à garder" : "Vos mots du jour"}</h2>
      <ul>
        {exercise.points.map((point, order) => (
          <li key={point.id} className="motion-enter" style={{ "--motion-order": order, "--longest": Math.max(1, ...point.label.split(/[\s-]+/u).map((part) => part.length)) } as CSSProperties}>
            <header><strong><French text={point.label} /></strong><PracticeAudioButton text={point.label} label="Écouter" accessibleLabel={`Écouter ${point.label}`} /></header>
            {point.english && <small lang="en">{point.english}</small>}
            <p><French text={point.rule} /></p>
            <p data-example><WordInSentence sentence={point.example} word={point.label} /></p>
          </li>
        ))}
      </ul>
      {exercise.discover.trap && <section className={s.trap}><h3><TrapIcon {...md} />Le piège</h3><p><French text={exercise.discover.trap} /></p></section>}
      <footer className={s.row}><Reference reference={reference} /><Go icon={PlayIcon} onClick={onGo}>Jouer : {game.label}</Go></footer>
    </div>
  );
}

/** Before the last round: what the game built, whole, and what comes. */
export function Memory({ exercise, game, onGo }: { exercise: PublicAtelier; game: AtelierGame; onGo: () => void }) {
  const steps = exercise.play.steps.filter((step) => !step.game), made = game.board === "grow" ? steps.at(-1)?.result : ["film", "message"].includes(game.board) ? steps.map((item) => item.result).join(" ") : "";
  return (
    <div className={s.memory} data-alone={!made || undefined}>
      <div><h2>De mémoire</h2><p className={s.story}>{exercise.use.steps.length} phrases nouvelles, sans la règle sous les yeux. Puis quelques phrases à vous.</p><div className={s.row}><Go icon={ContinueIcon} onClick={onGo}>C’est parti</Go></div></div>
      {made && <figure><figcaption>{game.board === "film" ? "Votre film, du début à la fin" : game.board === "message" ? "Le message réparé" : <French text={`Au départ : ${exercise.play.start}`} />}</figcaption><p><French text={made} /></p></figure>}
    </div>
  );
}

export type Seen = { id: string; number: number; text: string; right: boolean };
/** The score, very large; every question of each round as one stop to press; then the words or points to work on. */
export function Review({ right, total, rounds, weak, left, missed, finished, onOpen, onAgain, onWrite }: { right: number; total: number; /** Missed at first, and those still to put right. */ missed: number; finished: boolean; rounds: { name: string; counts: boolean; seen: Seen[] }[]; weak: string[]; left: number; onOpen: (id: string) => void; onAgain: () => void; onWrite: () => void }) {
  return (
    <div className={s.review}>
      <div>
        <p className={s.score}><strong>{right}</strong><span>sur {total}</span></p>
        <p className={s.story}>{!missed ? "Tout est juste. Ces points reviendront plus tard, pour vérifier qu’ils tiennent." : !left && !finished ? "Vos erreurs sont corrigées. Elles reviendront dans Mes erreurs, à partir de demain." : `${missed === 1 ? "Une question" : `${missed} questions`} à revoir. Vous ${missed === 1 ? "la" : "les"} retrouverez dans Mes erreurs, à partir de demain.`}</p>
        <div className={s.row}>{left > 0 && <Go icon={RestartIcon} onClick={onAgain}>{left === 1 ? "Reprendre mon erreur" : `Reprendre mes ${left} erreurs`}</Go>}<ControlButton variant={left ? "secondary" : "primary"} size="row" icon={finished ? <FinishIcon {...md} /> : <EditIcon {...md} />} onClick={onWrite}>{finished ? "Mon bilan" : "Passer à l’écriture"}</ControlButton></div>
      </div>
      <ul className={s.map} aria-label="Toutes les questions">
        {rounds.map(({ name, counts, seen }) => { const good = seen.filter((one) => one.right).length; return (
          <li key={name}>
            <b><French text={name} /></b><span>{good} sur {seen.length}{!counts && ", sans compter"}</span>
            <ol>{seen.map((one) => <li key={one.id}><TooltipButton data-right={one.right} tooltip={one.text.length > 90 ? `${one.text.slice(0, 88)}…` : one.text} aria-label={`${name}, question ${one.number} : ${one.right ? "juste" : "à revoir"}`} onClick={() => onOpen(one.id)}>{one.right ? <CorrectIcon {...md} /> : one.number}</TooltipButton></li>)}</ol>
          </li>
        ); })}
      </ul>
      {weak.length > 0 && <section><h3>À retravailler</h3><p>{weak.map((label) => <strong key={label}><French text={label} /></strong>)}</p></section>}
    </div>
  );
}

export type Writing = { prompt: WritingPrompt | null; text: string; submissions: Attempt[] };
/** The learner's own sentences, in the app's own writing module: every aid, draft, evaluation and try it has. */
export function Write({ exercise, writing, onSave, onDone, busy, doneLabel, error }: { exercise: PublicAtelier; writing: Writing | null; onSave: (save: (() => Promise<void>) | null) => void; onDone: () => void; busy: boolean; doneLabel: string; error: string }) {
  if (!writing?.prompt) return error ? <Trouble message={error} during="saving" where="Workshop: writing step" /> : <p className={s.story} role="status">Votre page arrive…</p>;
  return (
    <div className={s.writing} data-atelier-writing>
      <WritingEditor embedded examTask prompts={[writing.prompt]} initialId={writing.prompt.id} history={writing.submissions} total={writing.submissions.length} onRegisterSave={onSave} suggestionContext={{ title: exercise.title, instructions: exercise.use.production.prompt, focusItems: exercise.points.map((point) => point.label) }} />
      {error && <p className={s.error} role="alert">{error}</p>}
      <footer className={s.row}><ControlButton variant="primary" size="row" className={q.main} disabled={busy} icon={<FinishIcon {...md} />} onClick={onDone}>{doneLabel}</ControlButton></footer>
    </div>
  );
}

const RECALL = { typed: "Retrouvé de mémoire", clicked: "Reconnu", helped: "Avec les choix", missed: "À retravailler" } as const;
/** The end: the score, one point at a time with its mistakes, then what is known and the learner's own text. */
export function End({ game, results, text, written, spare, onReview, onNew }: { game: AtelierGame; results: PointResult[]; text: string; /** Its correction: the marked text, and what to remember. */ written?: { before: string; after: string; notes: string[] }; /** Time the plan kept and the workshop didn't need. */ spare?: string; onReview: () => void; onNew?: () => void }) {
  const right = results.reduce((sum, item) => sum + item.right - item.helped, 0), total = results.reduce((sum, item) => sum + item.total, 0);
  const again = results.filter((item) => item.weak || item.missed.length), known = results.filter((item) => !item.weak && !item.missed.length);
  const [open, setOpen] = useState(0), item = again[open], heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  return (
    <div className={s.end} data-atelier-results>
      <header>
        <p className={s.score}><strong>{right}</strong><span>sur {total}</span></p>
        <div>
          <h2 ref={heading} tabIndex={-1}>{again.length ? (again.length === 1 ? "Un point à retravailler" : `${again.length} points à retravailler`) : "Tout est acquis pour aujourd’hui"}</h2>
          <p className={s.story}>{again.length ? "Vous les retrouverez dans Mes erreurs, à partir de demain." : "Ces points reviendront plus tard, pour vérifier qu’ils tiennent."}</p>
          {spare && <small className={s.foot}>{spare}</small>}
        </div>
        <div className={s.row}><Go icon={FinishIcon} onClick={onReview}>Revoir mes réponses</Go><ControlLink size="row" href="/mes-erreurs" icon={<TrainTaskIcon {...md} />}>Mes erreurs</ControlLink>{onNew && <ControlButton size="row" icon={<AiIcon {...md} />} onClick={onNew}>Rejouer avec un autre jeu</ControlButton>}</div>
      </header>
      {item && (
        <section className={s.points} aria-label="À retravailler">
          {again.length > 1 && <ul>{again.map((one, index) => <li key={one.point.id}><SurfaceButton aria-pressed={index === open} onClick={() => setOpen(index)}><b><French text={one.point.label} inRow /></b><small>{one.right - one.helped} sur {one.total}</small></SurfaceButton></li>)}</ul>}
          <article key={item.point.id} className="motion-fade-in">
            <h3><French text={item.point.label} /></h3>
            <p><French text={item.point.rule} /></p>
            {item.missed.map((miss, index) => <Miss key={index} {...miss} />)}
          </article>
        </section>
      )}
      <div className={s.rest}>
        {text.trim() && (
          <section><h3>Vos phrases</h3>
            <p className={s.mine}>{written ? <MarkedText before={written.before} after={written.after} /> : <French text={text} />}</p>
            {written ? written.notes.map((note) => <p key={note} className={s.note}><HintIcon {...md} /><span><French text={note} /></span></p>) : <p className={s.note}><HintIcon {...md} /><span>Elles n’ont pas été évaluées.</span></p>}
          </section>
        )}
        {known.length > 0 && <section><h3>Acquis</h3><ul className={s.known}>{known.map((one) => <li key={one.point.id}><CorrectIcon {...md} /><span><b><French text={one.point.label} /></b><small>{RECALL[one.recall]}</small></span></li>)}</ul></section>}
      </div>
      <small className={s.foot}>Score sans aide, dans les jeux et de mémoire.</small>
    </div>
  );
}
/** One mistake. Inside its own sentence only the words that change are marked; two answers that share little stand one under the other. */
function Miss({ sentence, given, answer, why }: { sentence: string; given: string; answer: string; why: string }) {
  const at = answer.length < 60 ? sentence.indexOf(answer) : -1, close = at < 0 && given.length > 12 ? markedCorrection(given, answer) : null;
  return (
    <div className={s.miss}>
      {at >= 0 ? <p><French text={sentence.slice(0, at)} context={sentence} /><del>{given}</del> <strong>{answer}</strong><French text={sentence.slice(at + answer.length)} context={sentence} /></p>
        : close ? <p>{close.map((part, index) => part.kind === "removed" ? <Fragment key={index}><del>{part.text}</del>{" "}</Fragment> : part.kind === "added" ? <strong key={index}>{part.text}</strong> : <French key={index} text={part.text} context={answer} />)}</p>
          : <dl><div><dt>Vous</dt><dd><French text={given} /></dd></div><div data-right><dt>Il fallait</dt><dd><French text={answer} /></dd></div></dl>}
      {why && <p className={s.note}><HintIcon {...md} /><span><French text={why} /></span></p>}
    </div>
  );
}
