// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type ComponentType, type CSSProperties, type ReactNode } from "react";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import PieceRing from "@/components/ui/PieceRing";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { ConstructionIcon, CorrectIcon, HintIcon, NextIcon, NotRecordedIcon, PartialIcon, PreviousIcon, ReportIcon, TranslateIcon, WrongIcon, iconSize } from "@/components/ui/icons";
import { isTruth } from "@/lib/quiz/truth";
import { choicePromptLayout } from "@/lib/quiz-question-text";
import { French, Sentence as SaidSentence } from "./ChoiceQuestion";
import { speakable } from "./choice";
import { SoundButton, SoundError, useSound } from "./quiz-sound";
import type { QuizQuestionBase } from "./quiz-session";
import { headline, lookOf, needsReview, scoreCaption, sectionBreakdown, summarize, summaryBadges, unscoredNote, type ReviewItem, type VerdictLook } from "./results";
import type { ReviewViewProps, ReviewViews } from "./ReviewViews";
import ExplainAnswer from "./ExplainAnswer";
import { Couples, Mended, Seats, Sentence, Unsaid, Why } from "./StageBody";
import shell from "./QuizShell.module.css";
import number from "./StageNumber.module.css";
import s from "./StageResults.module.css";

const md = { size: iconSize.md, "aria-hidden": true } as const;
const LOOKS: Record<VerdictLook, { word: string; icon: typeof CorrectIcon; tone: "right" | "partial" | "wrong" | "plain" }> = {
  correct: { word: "Juste", icon: CorrectIcon, tone: "right" },
  partial: { word: "En partie juste", icon: PartialIcon, tone: "partial" },
  incorrect: { word: "À revoir", icon: WrongIcon, tone: "wrong" },
  blank: { word: "Sans réponse", icon: WrongIcon, tone: "wrong" },
  not_recorded: { word: "Choix non enregistré", icon: NotRecordedIcon, tone: "plain" },
  ungraded: { word: "Sans verdict", icon: NotRecordedIcon, tone: "plain" },
};
/** What the screen still holds of the question as it was asked: its English and its answers' English. */
type Asked = QuizQuestionBase & { prompt?: { textEnglish?: string }; optionsEnglish?: string[] };

/** The main way on from a result, drawn like the button beside it. */
export type Onward = { label: string; icon: ReactNode; onClick: () => void };
export type StageResultsProps = {
  items: ReviewItem[];
  questions: QuizQuestionBase[];
  nextStep?: string | null;
  wording?: { caption?: string; headline?: string };
  /** Quiet ways on, as icons of one capsule: the mistakes, the patterns, the analysis of the whole attempt. */
  utilities?: ReactNode;
  /** The main way on, such as the next text. */
  onward?: Onward;
  note?: ReactNode;
  actionsFor: (item: ReviewItem) => ReactNode;
  proofFor?: (item: ReviewItem) => ReactNode;
  englishFor?: (item: ReviewItem) => string | undefined;
  /** An explanation found the words that settle a question saved without its proof: the screen can light them. */
  onClue?: (id: string, clue: string) => void;
  /** The one text a question is about, for its detailed explanation: a reading's passage, never all of them. */
  textFor?: (item: ReviewItem) => string | undefined;
  views: ReviewViews;
  /** Which correction is open, when the screen follows it (a reading lights its proof). Null is the result. */
  open?: string | null;
  onOpen?: (id: string | null) => void;
};

/** « 1. … 2. … », one line for each answer; null for any other text. */
function notesOf(text: string | null, count: number) {
  const lines = (text ?? "").split(/\n+/u).map((line) => line.trim()).filter(Boolean), notes = lines.map((line) => line.match(/^\d+[.)]\s+(.+)$/su)?.[1]);
  return lines.length === count && notes.every((note): note is string => !!note) ? notes : null;
}

/** The question again, and what it was about. */
function Prompt({ item }: { item: ReviewItem }) {
  const sourceText = item.sourceText ?? undefined;
  const errorSpan = sourceText && item.errorRange ? sourceText.slice(item.errorRange.start, item.errorRange.end) : undefined;
  const layout = choicePromptLayout({ text: item.prompt, instruction: item.instruction ?? undefined, sourceText, errorSpan });
  return (
    <>
      {layout.situation && <p lang="fr" className={s.quiet} data-review-situation><French text={layout.situation} context={item.prompt} /></p>}
      <h3 lang="fr" data-long={layout.heading.length > 120 || undefined}><French text={layout.heading} context={item.prompt} /></h3>
      {layout.instruction && <p lang="fr" className={s.quiet}><French text={layout.instruction} context={item.prompt} /></p>}
      {layout.sentence && <blockquote lang="fr" data-review-sentence>{layout.speaker && <b>{layout.speaker}</b>}<SaidSentence text={layout.sentence} errorSpan={layout.errorSpan} context={item.prompt} /></blockquote>}
    </>
  );
}

function Correction({ item, asked, views, proof, whyEnglish, text, onClue, actions }: { item: ReviewItem; asked?: Asked; views: ReviewViews; proof?: ReactNode; whyEnglish?: string; text?: string; onClue?: (clue: string) => void; actions: ReactNode }) {
  const [english, setEnglish] = useState(false);
  const sound = useSound();
  const { body } = item, look = LOOKS[lookOf(item)];
  const empty = item.leftBlank ? "Sans réponse" : "Votre réponse n’a pas été enregistrée.";
  const questionEnglish = asked?.prompt?.textEnglish?.trim();
  const translatable = !!(questionEnglish || whyEnglish || asked?.optionsEnglish?.length);
  const parts = { sound, empty };
  const View = views[body.kind] as ComponentType<ReviewViewProps>;
  const at = body.kind === "choice" ? body.options.findIndex((option) => option.correct) : -1;
  // A choice has its reason on a card of its own, across the question, where the fuller one unfolds.
  const explains = body.kind === "choice" && at >= 0;
  // Why it is right, and why the learner's own choice isn't: from one note per answer, or from the two that were saved.
  const picked = body.kind === "choice" ? body.options.findIndex((option) => option.yours) : -1;
  const notes = body.kind === "choice" ? notesOf(item.explanation, body.options.length) : null;
  const right = english && whyEnglish ? whyEnglish : (notes?.[at] ?? item.explanation ?? "");
  const mine = picked < 0 || picked === at ? "" : (notes?.[picked] ?? (item.comment && item.comment !== item.explanation ? item.comment : ""));
  // What the correction said of this very answer, when it was right: beside the reason, never lost.
  const said = picked === at && item.comment && item.comment !== item.explanation ? item.comment : "";
  const reason = (
    <>
      {item.explanation && (english && whyEnglish ? <p lang="en" className={`${s.why} motion-fade-in`} data-review-why>{whyEnglish}</p> : <Why text={item.explanation} letters={body.kind === "choice" ? body.options.length : undefined} right={at} />)}
      {item.comment && item.comment !== item.explanation && <p lang="fr" className={s.why} data-review-comment><French text={item.comment} /></p>}
    </>
  );
  return (
    <div className={s.split} data-quiz-result-question={item.id} data-verdict={lookOf(item)} data-review-kind={body.kind}>
      <div className={s.ask}>
        <p className={number.number}><strong>{item.number}</strong><span data-review-verdict={lookOf(item)}>{item.verdictWord ?? look.word}{item.section && <small>{item.section}</small>}</span></p>
        <Prompt item={item} />
        {english && questionEnglish && <p lang="en" className={`${s.quiet} motion-fade-in`}>{questionEnglish}</p>}
        {(speakable(item.prompt) || translatable) && <div className={s.line}>{speakable(item.prompt) && <SoundButton sound={sound} id="question" text={item.prompt} name="la question" />}{translatable && <ControlButton variant="icon" size="row" tooltip={english ? "En français" : "En anglais"} aria-pressed={english} onClick={() => setEnglish(!english)}><TranslateIcon {...md} /></ControlButton>}</div>}
        <SoundError sound={sound} className={s.quiet} />
      </div>
      <div className={s.answer}>
        {body.kind === "choice" ? <Seats {...parts} body={body} english={english ? asked?.optionsEnglish : undefined} />
          : body.kind === "gaps" ? <Mended {...parts} body={body} />
            : body.kind === "pairs" || body.kind === "classify" ? <Couples {...parts} body={body} />
              : body.kind === "sentence" ? <Sentence {...parts} body={body} right={item.verdict === "correct"} />
                : <div className={s.plain}><View body={body as never} verdict={item.verdict} emptyLabel={empty} /></div>}
        {proof}
        {body.kind === "choice" && at === 2 && isTruth(body.options.map((option) => option.text)) && <Unsaid />}
        {!explains && reason}
        {actions && !explains && <div className={s.line}>{actions}</div>}
      </div>
      {body.kind === "choice" && explains && <ExplainAnswer text={(text ?? item.sourceText ?? (item.evidence ?? []).map(({ quote }) => quote).join("\n")).slice(0, 6000)} question={item.prompt} options={body.options.map((option) => option.text)} chosen={body.options.some((option) => option.yours) ? body.options.findIndex((option) => option.yours) : null} correct={at} onClue={item.evidence?.length ? undefined : onClue} right={right} said={said} mine={mine} english={english && !!whyEnglish} />}
    </div>
  );
}

/**
 * A finished activity on the card it was answered on (23 Dec 2026): the path turns to its verdicts, the
 * result comes first, and a stop or a mistake opens its correction in the same place.
 */
export default function StageResults({ items, questions, nextStep, wording, utilities, onward, note: footNote, actionsFor, proofFor, englishFor, textFor, onClue, views, open: shown, onOpen }: StageResultsProps) {
  const [own, setOwn] = useState<string | null>(null);
  const open = shown === undefined ? own : shown;
  const [clues, setClues] = useState<Record<string, string>>({});
  const proven = (one: ReviewItem): ReviewItem => (one.evidence?.length || !clues[one.id] ? one : { ...one, evidence: [{ documentId: "", blockId: null, quote: clues[one.id] }] } as unknown as ReviewItem);
  // The ring closes once; coming back from a correction finds it closed.
  const [played, setPlayed] = useState(false);
  const setOpen = (id: string | null) => {
    setPlayed(true);
    if (onOpen) onOpen(id);
    else setOwn(id);
  };
  const card = useRef<HTMLElement>(null);
  const seen = useRef(open);
  useEffect(() => {
    if (seen.current === open) return;
    seen.current = open;
    card.current?.querySelector<HTMLElement>("[data-stage-panel]")?.focus({ preventScroll: true });
  }, [open]);
  const summary = summarize(items), wrong = items.filter(needsReview), item = items.find((one) => one.id === open);
  const note = unscoredNote(summary), sections = sectionBreakdown(items);
  // The next mistake after the one in view, round and round.
  const place = item ? items.indexOf(item) : -1;
  const after = wrong.find((one) => items.indexOf(one) > place) ?? wrong[0];
  const before = [...wrong].reverse().find((one) => items.indexOf(one) < place) ?? wrong.at(-1);
  const main = after && after !== item ? after : undefined;
  return (
    <section ref={card} className={`${shell.shell} ${shell.stage}`} data-results-deck data-quiz-look="stage" aria-labelledby="quiz-results-title">
      <h2 id="quiz-results-title" className="sr-only">Résultats</h2>
      <div className={shell.path} style={{ "--steps": items.length, "--open": Math.max(0, place) } as CSSProperties}>
        {item && <span className={shell.pathRing} aria-hidden="true" />}
        <ol aria-label="Toutes les questions" data-quiz-path>
          {items.map((one) => {
            const { icon: Icon, tone, word } = LOOKS[lookOf(one)];
            return (
              <li key={one.id}>
                <SurfaceButton className={shell.stop} data-verdict={tone === "right" ? "correct" : tone === "wrong" ? "incorrect" : tone === "partial" ? "partial" : undefined} aria-current={one.id === open ? "true" : undefined} aria-label={`${one.itemLabel ?? `Question ${one.number}`} : ${tone === "right" ? "juste" : word.toLocaleLowerCase("fr")}`} onClick={() => setOpen(one.id === open ? null : one.id)}>
                  <Icon {...md} />
                </SurfaceButton>
              </li>
            );
          })}
        </ol>
      </div>
      <div key={open ?? "result"} data-stage-panel tabIndex={-1} className={`${s.panel} motion-fade-in`}>
        {item ? <Correction item={item} asked={questions.find((one) => one.id === item.id) as Asked | undefined} views={views} proof={proofFor?.(proven(item))} whyEnglish={englishFor?.(item)} text={textFor?.(item)} onClue={(clue) => { if (clues[item.id] !== clue) setClues({ ...clues, [item.id]: clue }); onClue?.(item.id, clue); }} actions={null} /> : (
          <div className={s.split}>
            <div className={s.ask}>
              {summary.scored ? (
                <p className={s.score} data-results-score aria-label={`${summary.right} sur ${summary.scored}, ${wording?.caption ?? scoreCaption(summary)}`} role="group"><PieceRing pieces={items.map((one) => LOOKS[lookOf(one)].tone)} play={!played}><strong>{summary.right}</strong></PieceRing>{" "}<span>sur {summary.scored}</span></p>
              ) : <p className={s.score} data-results-score="none"><NotRecordedIcon size={iconSize.xl} aria-hidden="true" /><span>Score indisponible</span></p>}
              <p className={s.lead} data-results-headline>{wording?.headline ?? headline(summary)}{note && ` ${note}`}</p>
              {summaryBadges(summary).filter(({ look }) => look !== "incorrect").length > 0 && <ul className={s.facts} aria-label="Le reste en détail">{summaryBadges(summary).filter(({ look }) => look !== "incorrect").map(({ look, count, word }) => { const { icon: Icon } = LOOKS[look]; return <li key={look} data-results-count={look}><Icon {...md} />{count} {word}</li>; })}</ul>}
              {nextStep?.trim() && <p className={s.lead} lang="fr" data-results-next><HintIcon {...md} /><span><b>Votre prochaine étape.</b> <French text={nextStep} /></span></p>}
              {sections.length > 0 && <ul className={s.sections} aria-label="Par partie" data-results-sections>{sections.map(({ name, summary: part }) => <li key={name} data-results-section={name}><span lang="fr">{name}</span><i style={{ "--share": part.scored ? part.right / part.scored : 0 } as CSSProperties} aria-hidden="true" /><b>{part.scored ? `${part.right} sur ${part.scored}` : "Non enregistré"}</b></li>)}</ul>}
            </div>
            <div className={s.answer}>
              {wrong.length ? (
                <ul className={s.mistakes} aria-label="À revoir">
                  {wrong.map((one) => <li key={one.id}><SurfaceButton onClick={() => setOpen(one.id)}><i>{one.number}</i><span lang="fr">{one.prompt.replace(/[«»]/g, "").split(/\n/)[0]}</span><NextIcon {...md} /></SurfaceButton></li>)}
                </ul>
              ) : <p className={s.lead} data-results-empty><CorrectIcon {...md} />Rien à revoir : touchez une question du chemin pour la relire.</p>}
            </div>
          </div>
        )}
      </div>
      {!item && (
        // One row, one height: the quiet ways in a capsule, then the one or two that matter.
        <footer className={shell.foot} data-results-foot>
          {utilities && <ControlGroup aria-label="Aller plus loin">{utilities}</ControlGroup>}
          <span className={`${shell.note} ${s.footNote}`}>{footNote}</span>
          {wrong.length > 0 && <ControlButton variant={onward ? "secondary" : "primary"} size="row" className={shell.main} icon={<ConstructionIcon {...md} />} onClick={() => setOpen(wrong[0].id)}>{wrong.length > 1 ? "Revoir mes erreurs" : "Revoir mon erreur"}</ControlButton>}
          {onward && <ControlButton variant="primary" size="row" className={shell.main} icon={onward.icon} onClick={onward.onClick}>{onward.label}</ControlButton>}
        </footer>
      )}
      {item && (
        // The same row as under the result: the quiet ways in one capsule, one main way on.
        <footer className={shell.foot}>
          <ControlGroup aria-label="Dans mes corrections">
            {before && before !== item && <ControlButton variant="icon" size="row" tooltip="Erreur précédente" onClick={() => setOpen(before.id)}><PreviousIcon {...md} /></ControlButton>}
            {(main || onward) && <ControlButton variant="icon" size="row" tooltip="Mon résultat" onClick={() => setOpen(null)} data-quiz-back-to-results><ReportIcon {...md} /></ControlButton>}
            {actionsFor(item)}
          </ControlGroup>
          <span className={`${shell.note} ${s.footNote}`}>{wrong.length > 1 && needsReview(item) && `Erreur ${wrong.indexOf(item) + 1} sur ${wrong.length}`}</span>
          {main ? <ControlButton variant="primary" size="row" className={shell.main} icon={<NextIcon {...md} />} onClick={() => setOpen(main.id)}>Erreur suivante</ControlButton>
            : onward ? <ControlButton variant="primary" size="row" className={shell.main} icon={onward.icon} onClick={onward.onClick}>{onward.label}</ControlButton>
              : <ControlButton variant="primary" size="row" className={shell.main} icon={<ReportIcon {...md} />} onClick={() => setOpen(null)} data-quiz-back-to-results>Mon résultat</ControlButton>}
        </footer>
      )}
    </section>
  );
}
