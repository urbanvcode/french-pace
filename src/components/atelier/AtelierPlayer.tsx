// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { sameText } from "@/lib/answer-diff";
import { useSavedText } from "@/lib/use-saved-text";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { post } from "@/components/ui";
import { French } from "@/components/quiz-system/ChoiceQuestion";
import type { LucideIcon } from "lucide-react";
import PracticeAudioButton from "@/components/PracticeAudioButton";
import Badge from "@/components/ui/Badge";
import Tabs from "@/components/ui/Tabs";
import DeckCard, { StepDots, useAfterCard } from "@/components/ui/DeckCard";
import SurfaceButton from "@/components/ui/SurfaceButton";
import ControlButton, { ControlGroup, ControlLink } from "@/components/ui/ControlButton";
import { Spinner } from "@/components/ui/Progress";
import Surface from "@/components/ui/Surface";
import WritingPaper from "@/components/writing/WritingPaper";
import IconMark from "@/components/ui/IconMark";
import { AiIcon, BackIcon, EditIcon, ExploreIcon, InferenceIcon, AskPracticeIcon, MissionIcon, ContinueIcon, CorrectIcon, WrongIcon, FinishIcon, HintIcon, LessonIcon, AddIcon, NextIcon, PlayIcon, PreviousIcon, RestartIcon, SentenceIcon, TrainTaskIcon, TrapIcon, iconSize } from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import { moveKey, stepDone, type AtelierProgress, type ProductionReview, type PublicAtelier } from "@/lib/atelier/engine";
import { gameById, type GameBoard } from "@/lib/atelier/games";
import { ATELIER_ROUNDS, type AtelierRound } from "@/lib/atelier/schema";
import { formatMinutes } from "@/lib/schedule/planner";
import { tenseForm, withoutForm, writtenForm, type TenseForm } from "@/lib/atelier/tense-forms";
import { readyAIProvider } from "@/lib/use-ai-provider";
import type { activityAttemptView } from "@/lib/server/scheduled-activities";
import AgainRound, { fixedCount, missedIn } from "./AgainRound";
import { Brief, CardName, Fold } from "./CardParts";
import RoundPath from "./RoundPath";
import WritingHelp, { VERDICT, type HelpTab } from "./WritingHelp";
import AtelierStepView, { soundAnswer, WordInSentence, WordsInText, type PlayInput } from "./AtelierStepView";
import s from "./Atelier.module.css";

type Attempt = Awaited<ReturnType<typeof activityAttemptView>>;
const endpoint = "/api/scheduled-activities";

/** The screen that opens each round, and its look. */
const INTRO: Record<AtelierRound, string> = { discover: "start", play: "rule", use: "write" };
const ROUND_ICON: Record<AtelierRound, LucideIcon> = { discover: ExploreIcon, play: MissionIcon, use: InferenceIcon };

/**
 * A round's opening card (the user, 11 Dec 2026: the plain text screens felt sad): its number, a
 * large title with the round's mark, what happens in a line, a few facts, then the way in.
 */
/**
 * La règle as a cheat sheet, read in 30 seconds (the user, 11 Dec 2026: « rules not clear… text
 * heavy »): how the form is built, one short row per use with its example coloured, the trap as a
 * wrong and a right sentence, then a quick self-check that never counts. Older ateliers, without
 * the sheet's fields, show each use's rule instead.
 */
function RuleSheet({ exercise }: { exercise: PublicAtelier }) {
  const { points, discover } = exercise;
  const names = new Set(points.map((point) => point.form?.toLocaleLowerCase("fr")).filter(Boolean));
  // Several tenses: each is built in its own row, never as one sum. One: it is built once, on top.
  const several = names.size > 1;
  const shared = several ? null : (tenseForm(points.find((point) => point.form)?.form) ?? writtenForm(discover.formula));
  const sameForm = names.size === 1 ? points.find((point) => point.form)!.form! : "";
  return (
    <div className={s.sheet}>
      {shared && (
        <section className={s.sheetPart} aria-label="La forme">
          <h3 className={s.sheetTitle}><French text={sameForm ? `La forme : ${sameForm}` : "La forme"} /></h3>
          <FormLine form={shared} />
        </section>
      )}

      <section className={s.sheetPart} aria-label="Quand l’employer">
        <h3 className={s.sheetTitle}><French text={several ? "Quel temps, et quand ?" : "Quand l’employer ?"} /></h3>
        <ul className={s.uses}>
          {points.map((point, order) => {
            const form = several ? tenseForm(point.form) : null;
            return (
              <li key={point.id} className={`${s.use} motion-enter`} style={{ ["--motion-order" as string]: order }}>
                <span className={s.useWhen}>
                  {several && point.form && (
                    <span className={s.useName}>
                      <French text={point.form.charAt(0).toLocaleUpperCase("fr") + point.form.slice(1)} />
                    </span>
                  )}
                  <span className={several && point.form ? t.body : s.pointName}>
                    <French text={withoutForm(point.label, point.form)} />
                  </span>
                </span>
                <span className={s.useExample}>
                  {form && <FormLine form={form} />}
                  <span>
                    <WordInSentence sentence={point.example} word={point.highlight} />
                  </span>
                  {point.english && (
                    <span className={s.wordCardEnglish} lang="en">
                      {point.english}
                    </span>
                  )}
                  {!point.form && (
                    <span className={t.meta}>
                      <French text={point.rule} />
                    </span>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      {discover.trapPair ? (
        <section className={s.sheetPart} aria-label="Le piège">
          <h3 className={s.sheetTitle}><French text="Le piège" /></h3>
          <div className={s.trapPair}>
            <span data-state="wrong">
              <WrongIcon size={iconSize.sm} aria-label="Faux" />
              <s>
                <French text={discover.trapPair.wrong} />
              </s>
            </span>
            <span data-state="right">
              <CorrectIcon size={iconSize.sm} aria-label="Juste" />
              <French text={discover.trapPair.right} />
            </span>
          </div>
        </section>
      ) : (
        discover.trap && (
          <div className={s.trap}>
            <IconMark tint="var(--screen-tint)" size="small">
              <TrapIcon size={iconSize.sm} />
            </IconMark>
            <p className={t.body}>
              <French text={discover.trap} />
            </p>
          </div>
        )
      )}

      {!!discover.checks?.length && <SelfCheck steps={discover.checks} />}
    </div>
  );
}

/** How a tense is built, on one line: its parts, then the finished form. */
function FormLine({ form }: { form: TenseForm }) {
  return (
    <span className={s.formLine}>
      {form.pieces.map((piece, index) => (
        <Fragment key={piece}>
          {index > 0 && <span aria-hidden="true">+</span>}
          <span className={s.formPiece}>
            <French text={piece} />
          </span>
        </Fragment>
      ))}
      <span className={s.formEnd}>
        <span aria-hidden="true">→</span>
        <strong className={s.formModel}>
          <French text={form.model} />
        </strong>
      </span>
    </span>
  );
}

/** One gap per use, marked at once in the page. It never counts: the keys came with the sheet. */
function SelfCheck({ steps }: { steps: NonNullable<PublicAtelier["discover"]["checks"]> }) {
  const [picked, setPicked] = useState<Record<string, number>>({});
  const done = steps.filter((step) => picked[step.id] !== undefined);
  const right = done.filter((step) => {
    const move = step.moves[0];
    return move.kind === "choice" && move.correct === picked[step.id];
  }).length;
  return (
    <section className={s.sheetPart} aria-label="Vérifiez-vous">
      <span className={s.sheetHead}>
        <h3 className={s.sheetTitle}><French text="Vérifiez-vous" /></h3>
        <span className={t.meta}>{done.length === steps.length ? `${right} sur ${steps.length} · ne compte pas` : "Ne compte pas"}</span>
      </span>
      <ol className={s.checks}>
        {steps.map((step) => {
          const move = step.moves[0];
          if (move.kind !== "choice") return null;
          const mine = picked[step.id];
          const answered = mine !== undefined;
          const [before, after = ""] = step.text.split(/_{2,}/u);
          return (
            <li key={step.id} className={s.check}>
              <p className={s.checkSentence}>
                <French text={before} context={step.text} />
                <span className={s.checkGap} data-state={!answered ? "open" : mine === move.correct ? "right" : "wrong"}>
                  {answered ? move.options[move.correct] : "\u00a0"}
                </span>
                <French text={after} context={step.text} />
              </p>
              <div className={s.bank} role="radiogroup" aria-label="Les formes possibles">
                {move.options.map((option, index) => {
                  const state = !answered ? "idle" : index === move.correct ? "right" : index === mine ? "wrong" : "idle";
                  return (
                    <SurfaceButton
                      key={option}
                      className={s.bankWord}
                      role="radio"
                      aria-checked={index === mine}
                      data-state={state}
                      disabled={answered}
                      onClick={() => setPicked((current) => ({ ...current, [step.id]: index }))}
                    >
                      {state === "right" && <CorrectIcon size={iconSize.sm} aria-hidden="true" />}
                      {state === "wrong" && <WrongIcon size={iconSize.sm} aria-hidden="true" />}
                      {option}
                    </SurfaceButton>
                  );
                })}
              </div>
              {answered && (
                <p className={t.meta}>
                  <French text={move.why} />
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** The longest part of « une expérience professionnelle », in letters: what must fit on one line. */
const longestWord = (label: string) => Math.max(1, ...label.split(/[\s-]+/u).map((part) => part.length));

/** The full lesson or word series behind the atelier: open it, or make it when there is none. */
function ReferenceRow({ reference }: { reference: AtelierReference }) {
  const lesson = reference.kind === "lesson";
  return (
    <div className={s.reference}>
      <IconMark tint="var(--screen-tint)" size="small">
        <LessonIcon size={iconSize.sm} />
      </IconMark>
      <span className={s.referenceText}>
        <span className={s.pointName}>{lesson ? "Leçon de référence" : "Série de vocabulaire"}</span>
        <span className={t.meta}>{reference.title || (lesson ? "Pas encore de leçon complète sur ce point" : "Pas encore de série sur ce thème")}</span>
      </span>
      <ControlButton
        variant="secondary"
        size="row"
        icon={reference.title ? <LessonIcon size={iconSize.md} aria-hidden="true" /> : <AddIcon size={iconSize.md} aria-hidden="true" />}
        onClick={reference.onOpen}
      >
        {reference.title ? (lesson ? "Voir la leçon complète" : "Voir la série") : lesson ? "Créer la leçon" : "Créer la série"}
      </ControlButton>
    </div>
  );
}

function RoundIntro({ round, title, nav, facts, action, deal, children }: { round: AtelierRound; title: string; nav?: ReactNode; facts: string[]; action: ReactNode; deal?: "forward" | "back"; children?: ReactNode }) {
  const number = ATELIER_ROUNDS.findIndex(({ id }) => id === round) + 1;
  const Icon = ROUND_ICON[round];
  return (
    <DeckCard
      deal={deal}
      aria-label={`Manche ${number}`}
      head={
        <>
          <span className={t.label}>
            <French text={`Manche ${number} sur ${ATELIER_ROUNDS.length} · ${ATELIER_ROUNDS[number - 1].label}`} />
          </span>
          {nav}
        </>
      }
    >
      <div className={s.intro}>
        <IconMark tint="var(--screen-tint)" size="large">
          <Icon size={iconSize.lg} />
        </IconMark>
        <h2 className={s.introTitle}><French text={title} /></h2>
        {facts.length > 0 && (
          <ul className={s.introFacts} aria-label="En bref">
            {facts.map((fact) => (
              <li key={fact}><French text={fact} /></li>
            ))}
          </ul>
        )}
      </div>
      {children}
      <div className={s.next}>{action}</div>
    </DeckCard>
  );
}

/** The screens in order. A step's screen is its id; the others have a name. */
const screensOf = (exercise: PublicAtelier, progress: AtelierProgress, finished: boolean) => [
  "start",
  ...exercise.discover.steps.map((step) => step.id),
  "rule",
  ...exercise.play.steps.map((step) => step.id),
  "write",
  ...exercise.use.steps.map((step) => step.id),
  "review",
  // Only the questions missed, until each is right; none once the workshop is finished.
  ...(!finished && missedIn(exercise, progress).length ? ["again"] : []),
  "production",
];
/** Where the learner stopped. */
function resumeAt(exercise: PublicAtelier, progress: AtelierProgress) {
  if (!Object.keys(progress.answers).length) return "start";
  for (const { id } of ATELIER_ROUNDS) {
    const step = exercise[id].steps.find((item) => !stepDone(item, progress));
    if (!step) continue;
    const fresh = exercise[id].steps[0] === step && !progress.answers[moveKey(step.id, 0)];
    return fresh && id === "play" ? "rule" : fresh && id === "use" ? "write" : step.id;
  }
  // Every question answered: a look back over the rounds comes before the writing.
  if (progress.production) return "production";
  // Left in the middle of the missed questions: straight back to those still to put right.
  return progress.fixed?.length && fixedCount(exercise, progress) < missedIn(exercise, progress).length ? "again" : "review";
}

/** The day's full lesson (grammar) or word series (vocabulary); no title means there is none yet. */
export type AtelierReference = { kind: "lesson" | "series"; title?: string; onOpen: () => void };

export default function AtelierPlayer({ attempt, onFinished, onNew, reference }: { attempt: Attempt; onFinished: (attempt: Attempt) => void; onNew?: () => void; reference?: AtelierReference }) {
  const [exercise, setExercise] = useState(attempt.exercise as PublicAtelier);
  const [progress, setProgress] = useState(attempt.atelierProgress!);
  const [screen, setScreen] = useState(() => resumeAt(exercise, progress));
  const root = useRef<HTMLDivElement>(null);
  const game = gameById(exercise.game)!;
  const finished = attempt.status === "completed";
  const screens = screensOf(exercise, progress, finished);
  const [looking, setLooking] = useState(false);

  // Which way the deck moves: on, the next card rises from behind; back, the last one returns on top.
  const [deal, setDeal] = useState<"forward" | "back">();
  const go = (next: string) => {
    if (next === screen) return;
    setDeal(screens.indexOf(next) > screens.indexOf(screen) ? "forward" : "back");
    setScreen(next);
    requestAnimationFrame(() => {
      const box = root.current;
      if (box && box.getBoundingClientRect().top < 0) box.scrollIntoView({ block: "start" });
    });
  };
  const forward = () => go(screens[screens.indexOf(screen) + 1]);
  const back = () => go(screens[Math.max(0, screens.indexOf(screen) - 1)]);
  const play = async (input: PlayInput) => {
    const result = await post<{ progress: AtelierProgress; exercise: PublicAtelier }>(endpoint, { action: "play", attemptId: attempt.id, ...input });
    soundAnswer(input, result.progress);
    setProgress(result.progress);
    setExercise(result.exercise);
  };

  // A finished atelier opens on its bilan; from there the paquet and every round can be looked at again.
  if (finished && !looking) return <Bilan attempt={attempt} onNew={onNew} onReview={(next) => (setLooking(true), setScreen(next))} />;

  const round: AtelierRound =
    screen === "start" || screen === "rule" || exercise.discover.steps.some((step) => step.id === screen)
      ? "discover"
      : screen !== "write" && exercise.play.steps.some((step) => step.id === screen)
        ? "play"
        : "use";
  const position = exercise[round].steps.findIndex((step) => step.id === screen);
  const checkpoint = ["review", "again", "production"].includes(screen) ? screen : "";
  const allDone = ATELIER_ROUNDS.every(({ id }) => exercise[id].steps.every((one) => stepDone(one, progress)));
  const step = exercise[round].steps[position];
  const missed = screens.includes("again") ? missedIn(exercise, progress).length : 0;
  const fixed = missed ? fixedCount(exercise, progress) : 0;
  const label = round === "play" ? game.label : round === "discover" ? (exercise.skill === "grammar" ? "Trouvez la règle" : "Le tour des mots") : "De mémoire";
  const words = exercise.skill === "vocabulary";
  const index = screens.indexOf(screen);
  // Ahead only past what is answered: a question is never skipped.
  const canForward = index < screens.length - 1 && (!step || stepDone(step, progress));
  const nav = (
    <ControlGroup aria-label="Naviguer entre les questions">
      <ControlButton variant="icon" size="row" tooltip="Précédent" aria-label="Précédent" disabled={index <= 0} onClick={back}>
        <PreviousIcon size={iconSize.md} aria-hidden="true" />
      </ControlButton>
      <ControlButton variant="icon" size="row" tooltip={canForward ? "Suivant" : "Répondez d’abord"} aria-label="Suivant" disabled={!canForward} onClick={forward}>
        <NextIcon size={iconSize.md} aria-hidden="true" />
      </ControlButton>
    </ControlGroup>
  );

  return (
    <Surface as="section" material="panel" padding="none" className={s.panel} ref={root} aria-label={exercise.title} data-atelier={exercise.game} data-working={finished ? undefined : ""}>
      <RoundPath
        tone={words ? "vocabulary" : "grammar"}
        stops={[
          ...ATELIER_ROUNDS.map((item, order) => {
            const steps = exercise[item.id].steps;
            // A round opens once the ones before it are done: a question is never skipped.
            const reached = ATELIER_ROUNDS.slice(0, order).every(({ id }) => exercise[id].steps.every((one) => stepDone(one, progress)));
            const begun = steps.some((one) => one.moves.some((_, at) => progress.answers[moveKey(one.id, at)]));
            const target = !begun ? INTRO[item.id] : (steps.find((one) => !stepDone(one, progress)) ?? steps[0]).id;
            return {
              id: item.id,
              label: item.label,
              icon: ROUND_ICON[item.id],
              value: steps.filter((one) => stepDone(one, progress)).length,
              max: steps.length,
              current: item.id === round && !checkpoint,
              locked: reached ? "" : "Terminez d’abord la manche d’avant",
              onOpen: () => go(target),
            };
          }),
          // After the rounds: the look back, the missed questions again when there are any, then the writing.
          ...[
            { id: "review", label: "Revoir", icon: FinishIcon, value: checkpoint !== "" || !!progress.production.trim() ? 1 : 0, max: 1 },
            ...(missed ? [{ id: "again", label: "Reprendre", icon: RestartIcon, value: fixed, max: missed }] : []),
            { id: "production", label: "Écrire", icon: AskPracticeIcon, value: progress.production.trim() ? 1 : 0, max: 1 },
          ].map((item) => ({ ...item, current: screen === item.id, locked: allDone ? "" : "Terminez d’abord les trois manches", onOpen: () => go(item.id) })),
        ]}
      />
      {finished && (
        <div className={s.next}>
          <ControlButton variant="primary" size="row" icon={<FinishIcon size={iconSize.md} aria-hidden="true" />} onClick={() => setLooking(false)}>
            Retour au bilan
          </ControlButton>
        </div>
      )}

      {screen === "start" && (
        <DeckCard key="start" deal={deal} aria-label={exercise.title} head={<span className={t.label}><French text={attempt.activity.minutes <= 12 ? "Environ 10 minutes" : "Trois manches, 15 à 20 minutes"} /></span>}>
          <h2 className={s.introTitle}><French text={exercise.title} /></h2>
          <p className={s.introLine}>
            <French text={exercise.instructions} />
          </p>
          <ol className={s.roundCards} aria-label="Déroulement">
            {[
              {
                round: "Découvrir",
                name: words ? "Le tour des mots" : "Trouvez la règle",
                how: words
                  ? "Un tour rapide : les mots que vous connaissez déjà laissent la place aux autres."
                  : "Observez et trouvez la règle vous-même. Cette manche ne compte pas.",
              },
              { round: "Jouer", name: game.label, how: game.how },
              {
                round: "Utiliser",
                name: "De mémoire",
                how: words ? "Replacez les mots de mémoire dans de nouvelles phrases, puis servez-vous-en dans quelques phrases à vous." : "Choisissez les bonnes formes dans de nouvelles phrases, puis employez-les dans quelques phrases à vous.",
              },
            ].map((item, order) => {
              const Icon = ROUND_ICON[ATELIER_ROUNDS[order].id];
              return (
              <li key={item.round} className={`${s.roundCard} motion-enter`} style={{ ["--motion-order" as string]: order }}>
                <IconMark tint="var(--screen-tint)"><Icon size={iconSize.lg} /></IconMark>
                <span className={t.meta}>
                  <French text={`${order + 1} · ${item.round}`} />
                </span>
                <span className={s.pointName}><French text={item.name} /></span>
                <span className={t.meta}>
                  <French text={item.how} />
                </span>
              </li>
              );
            })}
          </ol>
          {reference && <ReferenceRow reference={reference} />}
          <div className={s.next}>
            <ControlButton variant="primary" size="comfortable" icon={<PlayIcon size={iconSize.md} aria-hidden="true" />} onClick={forward}>
              Commencer
            </ControlButton>
          </div>
        </DeckCard>
      )}

      {step && (
        <DeckCard
          key={screen}
          deal={deal}
          aria-label={label}
          head={
            <>
              <CardName icon={round === "play" ? game.id : round} name={label} how={round === "play" && position === 0 ? game.how : undefined} />
              <span className={s.actions}>
                <StepDots done={position} total={exercise[round].steps.length} label={`${position + 1} sur ${exercise[round].steps.length}`} />
                {nav}
              </span>
            </>
          }
        >
          {round === "play" && game.board === "grow" && position === 0 && exercise.play.start && <Brief icon={SentenceIcon} label="Au départ" text={exercise.play.start} />}
          {round === "play" && game.board === "locks" && exercise.play.start && <Brief icon={MissionIcon} label="Votre mission" text={exercise.play.start} />}
          {round === "play" && (game.board === "case" || game.board === "witnesses") && (
            <Fold icon={LessonIcon} label="La situation" open={position === 0}>
              <p>
                <French text={exercise.instructions} />
              </p>
            </Fold>
          )}
          <AtelierStepView
            key={step.id}
            step={step}
            progress={progress}
            board={round === "play" ? game.board : "cards"}
            speaks={round === "play" && game.speaks}
            before={round === "play" ? exercise.play.steps.slice(0, position) : []}
            hero={words && round === "discover" ? exercise.points.find((point) => point.id === step.point)?.label : undefined}
            reveal
            onPlay={play}
            onContinue={forward}
          />
        </DeckCard>
      )}

      {screen === "rule" && !words && (
        <DeckCard key="rule" deal={deal} aria-label="La règle" head={<><span className={s.writeHead}><IconMark tint="var(--screen-tint)" size="small"><LessonIcon size={iconSize.sm} /></IconMark><h2 className={t.panelTitle}><French text="La règle" /></h2></span>{nav}</>}>
          <RuleSheet exercise={exercise} />
          {reference && <ReferenceRow reference={reference} />}
          <div className={s.next}>
            <ControlButton variant="primary" size="comfortable" icon={<PlayIcon size={iconSize.md} aria-hidden="true" />} onClick={forward}>
              Jouer : {game.label}
            </ControlButton>
          </div>
        </DeckCard>
      )}

      {screen === "rule" && words && (
        <Screen>
          <div className={s.head}>
            <span />
            {nav}
          </div>
          <h2 className={t.panelTitle}><French text="Vos mots du jour" /></h2>
          <ul className={s.wordCards}>
            {exercise.points.map((point, order) => (
              <li key={point.id} className={`${s.wordCard} motion-enter`} style={{ ["--motion-order" as string]: order }}>
                <span className={s.wordCardHead}>
                  {/* The word has the card's whole width, and is never cut: see .wordCardWord. */}
                  <span className={s.wordCardWord} style={{ ["--longest" as string]: longestWord(point.label) }}>
                    <French text={point.label} />
                  </span>
                  {/* The English sits under the word, small, like a mini word card, with its sound. */}
                  <span className={s.wordCardUnder}>
                    {point.english && <span className={s.wordCardEnglish} lang="en">{point.english}</span>}
                    <PracticeAudioButton text={point.label} label="Écouter" accessibleLabel={`Écouter ${point.label}`} />
                  </span>
                </span>
                <span className={s.wordCardRule}>
                  <French text={point.rule} />
                </span>
                <span className={s.wordCardExample}>
                  <WordInSentence sentence={point.example} word={point.label} />
                </span>
              </li>
            ))}
          </ul>
          {exercise.discover.trap && (
            <div className={s.trap}>
              <IconMark tint="var(--screen-tint)" size="small">
                <TrapIcon size={iconSize.sm} />
              </IconMark>
              <p className={t.body}>
                <French text={exercise.discover.trap} />
              </p>
            </div>
          )}
          {reference && <ReferenceRow reference={reference} />}
          <div className={s.next}>
            <ControlButton variant="primary" size="comfortable" icon={<PlayIcon size={iconSize.md} aria-hidden="true" />} onClick={forward}>
              Jouer : {game.label}
            </ControlButton>
          </div>
        </Screen>
      )}

      {screen === "write" && (
        <RoundIntro
          round="use"
          deal={deal}
          title="De mémoire"
          nav={nav}
          facts={[`${exercise.use.steps.length} phrases nouvelles`, "Sans la règle sous les yeux", "Corrigé aussitôt", "Puis quelques phrases à vous"]}
          action={
            <ControlButton variant="primary" size="comfortable" icon={<ContinueIcon size={iconSize.md} aria-hidden="true" />} onClick={forward}>
              C’est parti
            </ControlButton>
          }
        >
          {["film", "message"].includes(game.board) && (
            <div className={s.card}>
              <span className={t.label}><French text={game.board === "film" ? "Votre film, du début à la fin" : "Le message réparé"} /></span>
              <p className={s.sentence}>
                <French text={exercise.play.steps.map((item) => item.result).join(" ")} />
              </p>
            </div>
          )}
          {game.board === "grow" && (
            <div className={s.card}>
              <span className={t.label}><French text={`De ${exercise.play.start}`} /></span>
              <p className={s.sentence}>
                <French text={exercise.play.steps.at(-1)?.result || ""} />
              </p>
            </div>
          )}
          <p className={s.introLine}>
            <French text={words ? "Chaque mot revient dans une phrase nouvelle : touchez celui qui manque, il se place dans la phrase." : "Chaque forme revient dans une phrase nouvelle : touchez celle qui convient, elle se place dans la phrase."} />
          </p>
        </RoundIntro>
      )}

      {screen === "review" && <Correction exercise={exercise} progress={progress} board={game.board} gameLabel={game.label} left={missed - fixed} onAgain={missed > fixed ? forward : undefined} onDone={() => go("production")} />}

      {screen === "again" && <AgainRound attemptId={attempt.id} exercise={exercise} progress={progress} game={game} nav={nav} deal={deal} onProgress={setProgress} onDone={() => go("production")} />}

      {screen === "production" && <Production attemptId={attempt.id} exercise={exercise} progress={progress} nav={nav} deal={deal} locked={finished} onBilan={() => setLooking(false)} onProgress={setProgress} onFinished={onFinished} />}
    </Surface>
  );
}

/** A screen laid out without a deck: the card it replaces fades out over it, instead of vanishing. */
function Screen({ children }: { children: ReactNode }) {
  const host = useRef<HTMLDivElement>(null);
  useAfterCard(host);
  return (
    <div className={s.screenHost} ref={host}>
      <div className={`${s.screen} motion-enter`}>{children}</div>
    </div>
  );
}

/** « Revoir le paquet »: the score, a dot for every turn, then each card marked where it stood. */
function Correction({ exercise, progress, board, gameLabel, left, onAgain, onDone }: { exercise: PublicAtelier; progress: AtelierProgress; board: GameBoard; gameLabel: string; left: number; onAgain?: () => void; onDone: () => void }) {
  const all = ATELIER_ROUNDS.flatMap((item) => exercise[item.id].steps.map((step, index) => ({ round: item, step, index })));
  const right = (id: string, moves: number) => Array.from({ length: moves }, (_, index) => progress.answers[moveKey(id, index)]).every((answer) => answer?.right);
  const wrong = all.filter((item) => !right(item.step.id, item.step.moves.length));
  const [onlyWrong, setOnlyWrong] = useState(wrong.length > 0);
  const list = onlyWrong && wrong.length ? wrong : all;
  const [at, setAtNow] = useState(0);
  const [deal, setDeal] = useState<"forward" | "back">();
  const position = Math.min(at, list.length - 1);
  const setAt = (next: number) => {
    setDeal(next >= position ? "forward" : "back");
    setAtNow(next);
  };
  const item = list[position];
  const scored = all.filter((one) => one.round.id !== "discover");
  const good = scored.filter((one) => right(one.step.id, one.step.moves.length)).length;
  const open = (id: string) => {
    const inList = list.findIndex((one) => one.step.id === id);
    if (inList >= 0) return setAt(inList);
    setOnlyWrong(false);
    setAt(all.findIndex((one) => one.step.id === id));
  };
  return (
    <Screen>
      {/* No screen arrows here: the bar above and « Passer à l’écriture » move on, the card's own arrows browse it. */}
      <h2 className={t.panelTitle}><French text="Revoir le paquet" /></h2>
      <div className={s.correction}>
        <div className={s.score}>
          <p className={s.scoreLine}>
            <b>{good}</b> sur {scored.length}
          </p>
          <p className={t.body}><French text={wrong.length ? `${wrong.length === 1 ? "Une réponse est" : `${wrong.length} réponses sont`} à revoir. Vous les retrouverez dans « Mes erreurs », à partir de demain.` : "Tout est juste. Ces points reviendront plus tard, pour vérifier qu’ils tiennent."} /></p>
          <span className={t.meta}><French text="Le tour de découverte ne compte pas dans le score." /></span>
          <div className={s.map}>
            {ATELIER_ROUNDS.map((round) => (
              <div key={round.id} className={s.mapRound}>
                <span className={t.meta}><French text={round.id === "play" ? gameLabel : round.label} /></span>
                <span className={s.mapDots}>
                  {exercise[round.id].steps.map((step, index) => {
                    const ok = right(step.id, step.moves.length);
                    return (
                      <SurfaceButton key={step.id} className={s.mapDot} data-state={ok ? "right" : "wrong"} aria-current={item.step.id === step.id || undefined} aria-label={`${round.label}, question ${index + 1} : ${ok ? "juste" : "à revoir"}`} onClick={() => open(step.id)}>
                        {ok ? <CorrectIcon size={iconSize.xs} aria-hidden="true" /> : <WrongIcon size={iconSize.xs} aria-hidden="true" />}
                      </SurfaceButton>
                    );
                  })}
                </span>
              </div>
            ))}
          </div>
        </div>
        <div className={s.screen}>
          {wrong.length > 0 && (
            <Tabs
              label="Cartes à revoir"
              size="row"
              value={onlyWrong ? "wrong" : "all"}
              onChange={(next) => (setOnlyWrong(next === "wrong"), setAt(0))}
              items={[
                { id: "wrong", label: "Les erreurs", count: wrong.length },
                { id: "all", label: "Tout", count: all.length },
              ]}
            />
          )}
          <DeckCard
            key={item.step.id}
            deal={deal}
            wide
            head={
              <>
                <span className={t.label}><French text={`${item.round.id === "play" ? gameLabel : item.round.label} · question ${item.index + 1}`} /></span>
                <span className={s.actions}>
                  <span className={t.meta}>
                    {onlyWrong && wrong.length ? "Erreur" : "Carte"} {position + 1} sur {list.length}
                  </span>
                  <ControlGroup aria-label="Parcourir les cartes">
                    <ControlButton variant="icon" size="row" tooltip={onlyWrong && wrong.length ? "Erreur précédente" : "Carte précédente"} disabled={!position} onClick={() => setAt(position - 1)}>
                      <PreviousIcon size={iconSize.md} aria-hidden="true" />
                    </ControlButton>
                    <ControlButton variant="icon" size="row" tooltip={onlyWrong && wrong.length ? "Erreur suivante" : "Carte suivante"} disabled={position >= list.length - 1} onClick={() => setAt(position + 1)}>
                      <NextIcon size={iconSize.md} aria-hidden="true" />
                    </ControlButton>
                  </ControlGroup>
                </span>
              </>
            }
          >
            <AtelierStepView
              step={item.step}
              progress={progress}
              board={item.round.id === "play" ? board : "cards"}
              before={item.round.id === "play" ? exercise.play.steps.slice(0, item.index) : []}
              hero={exercise.skill === "vocabulary" && item.round.id === "discover" ? exercise.points.find((point) => point.id === item.step.point)?.label : undefined}
              reveal
              showContinue={false}
              onPlay={async () => {}}
              onContinue={() => {}}
            />
          </DeckCard>
        </div>
      </div>
      <div className={s.next}>
        {onAgain && (
          <ControlButton variant="quiet" size="comfortable" icon={<EditIcon size={iconSize.md} aria-hidden="true" />} onClick={onDone}>
            Passer à l’écriture
          </ControlButton>
        )}
        <ControlButton variant="primary" size="comfortable" icon={onAgain ? <RestartIcon size={iconSize.md} aria-hidden="true" /> : <ContinueIcon size={iconSize.md} aria-hidden="true" />} onClick={onAgain ?? onDone}>
          {onAgain ? (left === 1 ? "Reprendre mon erreur" : `Reprendre mes ${left} erreurs`) : "Passer à l’écriture"}
        </ControlButton>
      </div>
    </Screen>
  );
}

/** The learner's own sentences. Optional: the results never wait for it. */
/** The learner's own sentences, on the app's writing page: accent keys, suggestions, length. */
function Production({ attemptId, exercise, progress, nav, deal, locked = false, onBilan, onProgress, onFinished }: { attemptId: string; exercise: PublicAtelier; progress: AtelierProgress; nav: ReactNode; deal?: "forward" | "back"; locked?: boolean; onBilan?: () => void; onProgress: (next: AtelierProgress) => void; onFinished: (attempt: Attempt) => void }) {
  const { prompt, checklist } = exercise.use.production;
  const [text, setText, forget] = useSavedText(`atelier:${attemptId}`, progress.production);
  const [keeping, setKeeping] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const [model, setModel] = useState(exercise.use.production.model);
  const [busy, setBusy] = useState<"" | "review" | "model" | "finish">("");
  const [error, setError] = useState("");
  // On its own, so the learner can go on writing while another example is on its way.
  const [rewriting, setRewriting] = useState(false);
  const [exampleError, setExampleError] = useState("");
  const review = progress.review;
  const reviewed = progress.reviewed ?? progress.production;
  const [tab, setTab] = useState<HelpTab>(review ? "correction" : "check");
  const saved = useRef(progress.production);
  const run = async (what: typeof busy, work: () => Promise<void>) => {
    if (busy) return;
    setBusy(what);
    setError("");
    try {
      await work();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy("");
    }
  };
  // One save at a time, so one typed while another is on its way never meets a changed attempt.
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const save = () => {
    const job = line.current
      .catch(() => {})
      .then(async () => {
        if (text === saved.current) return;
        await post<{ model: string }>(endpoint, { action: "production", attemptId, text });
        saved.current = text;
        forget(text);
        // The correction stays under the page while its text is rewritten.
        onProgress({ ...progress, production: text, ...(review ? { reviewed } : {}) });
      });
    line.current = job;
    return job;
  };
  // Saved as it is typed (the user, 21 Dec 2026): on this device at once, with the activity a moment later.
  useEffect(() => {
    if (locked || busy || text === saved.current) return;
    setKeeping("saving");
    const timer = window.setTimeout(() => {
      save().then(
        () => setKeeping("saved"),
        () => setKeeping("failed"),
      );
    }, 900);
    return () => window.clearTimeout(timer);
    // `save` is new at each render: only a new text, or the end of another action, starts the wait.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, busy, locked]);
  const another = async () => {
    if (rewriting) return;
    setRewriting(true);
    setExampleError("");
    try {
      const { provider } = await readyAIProvider();
      setModel((await post<{ model: string }>(endpoint, { action: "production", attemptId, text: "", example: true, provider })).model);
    } catch (cause) {
      setExampleError((cause as Error).message);
    } finally {
      setRewriting(false);
    }
  };
  const words = exercise.skill === "vocabulary";
  // The words of the day, ticked as they appear in the text.
  const fold = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const used = (label: string) => {
    const stem = fold(label).replace(/^(?:se |s’|s'|l’|l'|la |le |les |un |une |des )/u, "").slice(0, Math.max(4, fold(label).length - 3));
    return fold(text).includes(stem);
  };
  return (
    <DeckCard
      aria-label="Vos phrases"
      wide
      deal={deal}
      head={
        <>
          <span className={s.writeHead}>
            <IconMark tint="var(--screen-tint)" size="small">
              <EditIcon size={iconSize.sm} />
            </IconMark>
            <h2 className={s.writeTitle}><French text="À vous d’écrire" /></h2>
          </span>
          {nav}
        </>
      }
    >
      <p className={s.writeTask}>
        <French text={prompt} />
      </p>
      {words && (
        <ul className={s.introFacts} aria-label="Vos mots du jour">
          {exercise.points.map((point) => (
            <li key={point.id} data-used={used(point.label) || undefined}>
              {used(point.label) && <CorrectIcon size={iconSize.sm} aria-label="Employé" />}
              <French text={point.label} />
            </li>
          ))}
        </ul>
      )}
      <WritingPaper
        text={text}
        onText={setText}
        disabled={busy === "review" || locked}
        label="Vos phrases"
        placeholder="Écrivez deux à quatre phrases…"
        status={keeping === "saving" ? "Enregistrement…" : keeping === "failed" ? "Non enregistré, gardé ici" : text.trim() ? "Enregistré" : undefined}
        suggestedWords={50}
        compact
        connectors={false}
        maxLength={2000}
        suggestionsKey={`atelier:${attemptId}`}
        suggestionContext={{ title: exercise.title, instructions: prompt, focusItems: exercise.points.map((point) => point.label) }}
      />
      <WritingHelp
        tab={tab}
        onTab={(next) => {
          setTab(next);
          // The first look: the example the workshop came with, no AI.
          if (next === "example" && !model && busy !== "model")
            void run("model", async () => setModel((await post<{ model: string }>(endpoint, { action: "production", attemptId, text: "", example: true })).model));
        }}
        checklist={checklist}
        text={text}
        review={review}
        reviewed={reviewed}
        reviewing={busy === "review"}
        canReview={!locked}
        example={{ model, words: exercise.points.map((point) => point.label), prompt, loading: busy === "model", rewriting, error: exampleError, onAnother: locked ? undefined : () => void another() }}
      />
      <div className={s.actions}>
        {!locked && (
        <ControlButton
          size="row"
          icon={busy === "review" ? <Spinner /> : <AiIcon size={iconSize.md} aria-hidden="true" />}
          disabled={!!busy || text.trim().length < 10 || (!!review && sameText(text, reviewed))}
          onClick={() =>
            void run("review", async () => {
              setTab("correction");
              const { provider } = await readyAIProvider();
              await line.current.catch(() => {});
              const result = await post<{ review: ProductionReview; model: string }>(endpoint, { action: "production", attemptId, text, provider });
              saved.current = text;
              forget(text);
              setKeeping("saved");
              setModel(result.model);
              onProgress({ ...progress, production: text, review: result.review, reviewed: text });
            })
          }
        >
          {busy === "review" ? "Correction en cours…" : review ? "Corriger à nouveau" : "Corriger mes phrases"}
        </ControlButton>
        )}
        <span className={s.writeFinish}>
        <ControlButton
          variant="primary"
          size="row"
          icon={<FinishIcon size={iconSize.md} aria-hidden="true" />}
          disabled={!!busy}
          onClick={() =>
            locked ? onBilan?.() : void run("finish", async () => {
              await save();
              onFinished((await post<{ attempt: Attempt }>(endpoint, { action: "finish", attemptId })).attempt);
            })
          }
        >
          {locked ? "Retour au bilan" : text.trim() ? "Voir mon bilan" : "Passer et voir mon bilan"}
        </ControlButton>
        </span>
      </div>
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
    </DeckCard>
  );
}

const RECALL = { typed: "Écrit de mémoire", clicked: "Reconnu", helped: "Avec les choix", missed: "À retravailler" } as const;

/**
 * The bilan (redesigned 11 Dec 2026): the score and what it means on one card, the words or points as
 * cards marked in place, your sentences beside their correction, and a way back into the paquet.
 */
function Bilan({ attempt, onNew, onReview }: { attempt: Attempt; onNew?: () => void; onReview: (screen: string) => void }) {
  const exercise = attempt.exercise as PublicAtelier;
  const progress = attempt.atelierProgress!;
  const results = useMemo(() => [...(attempt.atelierResults || [])].sort((a, b) => Number(b.weak) - Number(a.weak)), [attempt.atelierResults]);
  const weak = results.filter((item) => item.weak).length;
  // The plan keeps its slot; the atelier takes about twenty minutes of it.
  const spare = attempt.activity.minutes - 20;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  const right = results.reduce((sum, item) => sum + item.right - item.helped, 0);
  const total = results.reduce((sum, item) => sum + item.total, 0);
  const words = exercise.skill === "vocabulary";
  const review = progress.review;
  return (
    <Surface as="section" material="panel" padding="none" className={s.panel} aria-label="Bilan" data-atelier-results>
      <DeckCard
        wide
        head={
          <>
            <span className={t.label}><French text={`Votre bilan · ${exercise.title}`} /></span>
            <ControlButton variant="icon" size="row" tooltip="Revoir le paquet" onClick={() => onReview("review")}>
              <BackIcon size={iconSize.md} />
            </ControlButton>
          </>
        }
      >
        <div className={s.bilanTop}>
          <div className={s.bilanScore}>
            <h2 className={s.scoreLine} tabIndex={-1} ref={heading}>
              <b>{right}</b> sur {total}
            </h2>
            <span className={t.meta}><French text={`sans aide, dans ${gameById(exercise.game)?.label ?? "le jeu"} et à l’écrit`} /></span>
          </div>
          <div className={s.bilanText}>
            <p className={s.introLine}>
              <French
                text={weak
                ? `${weak === 1 ? "Un point est à retravailler" : `${weak} points sont à retravailler`}. ${weak === 1 ? "Il vous attend" : "Ils vous attendent"} dans « Mes erreurs » à partir de demain.`
                : "Tout est acquis pour aujourd’hui. Ces points reviendront plus tard, pour vérifier qu’ils tiennent."}
              />
            </p>
            {spare >= 10 && (
              <p className={t.meta}>
                <French text={`Votre programme réservait ${formatMinutes(attempt.activity.minutes)} : ${weak ? "un autre jeu sur les points manqués" : "« Mes erreurs »"} peut occuper le temps qui reste.`} />
              </p>
            )}
            <div className={s.actions}>
              <ControlButton variant="primary" size="row" icon={<BackIcon size={iconSize.md} aria-hidden="true" />} onClick={() => onReview("review")}>
                Revoir le paquet
              </ControlButton>
              <ControlLink size="row" href="/mes-erreurs" icon={<TrainTaskIcon size={iconSize.md} aria-hidden="true" />}>
                Voir mes erreurs
              </ControlLink>
              {onNew && (
                <ControlButton size="row" icon={<AiIcon size={iconSize.md} aria-hidden="true" />} onClick={onNew}>
                  Rejouer avec un autre jeu
                </ControlButton>
              )}
            </div>
          </div>
        </div>
      </DeckCard>

      {results.some((item) => item.weak || item.missed.length > 0) && (
        <section className={s.bilanPart} aria-label="À retravailler">
          <h3 className={t.panelTitle}><French text="À retravailler" /></h3>
          <ul className={s.bilanRows}>
            {results
              .filter((item) => item.weak || item.missed.length > 0)
              .map((item) => (
                <li key={item.point.id} className={s.bilanRow}>
                  <div className={s.bilanRowHead}>
                    <span className={words ? s.bilanWord : s.pointName}>
                      <French text={item.point.label} />
                    </span>
                    <Badge tone={item.weak ? "incorrect" : "partial"}>
                      {item.right - item.helped} sur {item.total}
                    </Badge>
                  </div>
                  <p className={s.bilanMeaning}>
                    <French text={item.point.rule} />
                  </p>
                  {item.missed.map((miss, index) => (
                    <div key={index} className={s.bilanMiss}>
                      <p className={s.bilanSentence}>
                        <French text={miss.sentence} />
                      </p>
                      <dl className={s.bilanAnswers}>
                        <div data-state="wrong">
                          <dt>Votre réponse</dt>
                          <dd>
                            <WrongIcon size={iconSize.sm} aria-hidden="true" />
                            {miss.given}
                          </dd>
                        </div>
                        <div data-state="right">
                          <dt>Il fallait</dt>
                          <dd>
                            <CorrectIcon size={iconSize.sm} aria-hidden="true" />
                            {miss.answer}
                          </dd>
                        </div>
                      </dl>
                      {miss.why && (
                        <p className={t.meta}>
                          <French text={miss.why} />
                        </p>
                      )}
                    </div>
                  ))}
                </li>
              ))}
          </ul>
        </section>
      )}

      {results.some((item) => !item.weak && item.missed.length === 0) && (
        <section className={s.bilanPart} aria-label="Acquis">
          <h3 className={t.panelTitle}><French text="Acquis" /></h3>
          <ul className={s.bilanKnown}>
            {results
              .filter((item) => !item.weak && item.missed.length === 0)
              .map((item) => (
                <li key={item.point.id}>
                  <CorrectIcon size={iconSize.sm} aria-hidden="true" />
                  <span className={s.bilanKnownName}>
                    <French text={item.point.label} />
                  </span>
                  <span className={t.meta}>
                    {item.right - item.helped} sur {item.total} · {RECALL[item.recall]}
                  </span>
                </li>
              ))}
          </ul>
        </section>
      )}

      {progress.production.trim() && (
        <section className={s.bilanPart} aria-label="Vos phrases">
          <h3 className={t.panelTitle}><French text="Vos phrases" /></h3>
          <div className={s.bilanWriting}>
            <div className={s.bilanPaper}>
              <span className={t.label}><French text="Votre version" /></span>
              <p className={s.writeTask}>
                <French text={progress.production} />
              </p>
            </div>
            {review ? (
              <div className={s.bilanPaper}>
                <span className={s.verdict} data-right={review.verdict === "good"}>
                  {review.verdict === "good" ? <CorrectIcon size={iconSize.md} aria-hidden="true" /> : <HintIcon size={iconSize.md} aria-hidden="true" />}
                  {VERDICT[review.verdict]} · {progress.reviewed !== undefined && !sameText(progress.reviewed, progress.production) ? "correction d’avant vos changements" : "version corrigée"}
                </span>
                <p className={s.writeTask}>
                  <French text={review.corrected} />
                </p>
              </div>
            ) : (
              <div className={s.bilanPaper}>
                <span className={t.label}><French text="Un exemple possible" /></span>
                <p className={s.writeTask}>
                  <WordsInText text={exercise.use.production.model} words={exercise.points.map((point) => point.label)} />
                </p>
              </div>
            )}
          </div>
          {review && review.notes.length > 0 && (
            <ul className={`${s.exampleReasons} ${s.bilanNotes}`}>
              {review.notes.map((note) => (
                <li key={note}>
                  <HintIcon size={iconSize.sm} aria-hidden="true" />
                  <span>
                    <French text={note} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </Surface>
  );
}
