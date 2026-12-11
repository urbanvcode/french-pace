"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { post } from "@/components/ui";
import { French } from "@/components/quiz-system/ChoiceQuestion";
import PracticeAudioButton from "@/components/PracticeAudioButton";
import Badge from "@/components/ui/Badge";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import { ProgressBar, Spinner } from "@/components/ui/Progress";
import Surface from "@/components/ui/Surface";
import TextArea from "@/components/ui/TextArea";
import { AiIcon, ContinueIcon, CorrectIcon, FinishIcon, HintIcon, ModelAnswerIcon, PlayIcon, TrainTaskIcon, TrapIcon, iconSize } from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import { moveKey, stepDone, type AtelierProgress, type ProductionReview, type PublicAtelier } from "@/lib/atelier/engine";
import { gameById } from "@/lib/atelier/games";
import { ATELIER_ROUNDS, type AtelierRound } from "@/lib/atelier/schema";
import { formatMinutes } from "@/lib/schedule/planner";
import { readyAIProvider } from "@/lib/use-ai-provider";
import type { activityAttemptView } from "@/lib/server/scheduled-activities";
import AtelierStepView, { type PlayInput } from "./AtelierStepView";
import s from "./Atelier.module.css";

type Attempt = Awaited<ReturnType<typeof activityAttemptView>>;
const endpoint = "/api/scheduled-activities";
const VERDICT: Record<ProductionReview["verdict"], string> = { good: "C’est juste et naturel", almost: "Presque", retry: "À reprendre" };

/** The screens in order. A step's screen is its id; the others have a name. */
const screensOf = (exercise: PublicAtelier) => [
  "start",
  ...exercise.discover.steps.map((step) => step.id),
  "rule",
  ...exercise.play.steps.map((step) => step.id),
  "write",
  ...exercise.use.steps.map((step) => step.id),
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
  return "production";
}

export default function AtelierPlayer({ attempt, onFinished, onNew }: { attempt: Attempt; onFinished: (attempt: Attempt) => void; onNew?: () => void }) {
  const [exercise, setExercise] = useState(attempt.exercise as PublicAtelier);
  const [progress, setProgress] = useState(attempt.atelierProgress!);
  const [screen, setScreen] = useState(() => resumeAt(exercise, progress));
  const root = useRef<HTMLDivElement>(null);
  const game = gameById(exercise.game)!;
  const screens = screensOf(exercise);
  const finished = attempt.status === "completed";

  const go = (next: string) => {
    setScreen(next);
    requestAnimationFrame(() => {
      const box = root.current;
      if (box && box.getBoundingClientRect().top < 0) box.scrollIntoView({ block: "start" });
    });
  };
  const forward = () => go(screens[screens.indexOf(screen) + 1]);
  const play = async (input: PlayInput) => {
    const result = await post<{ progress: AtelierProgress; exercise: PublicAtelier }>(endpoint, { action: "play", attemptId: attempt.id, ...input });
    setProgress(result.progress);
    setExercise(result.exercise);
  };

  if (finished) return <Bilan attempt={attempt} onNew={onNew} />;

  const round: AtelierRound =
    screen === "start" || screen === "rule" || exercise.discover.steps.some((step) => step.id === screen)
      ? "discover"
      : screen !== "write" && exercise.play.steps.some((step) => step.id === screen)
        ? "play"
        : "use";
  const position = exercise[round].steps.findIndex((step) => step.id === screen);
  const step = exercise[round].steps[position];
  const label = round === "play" ? game.label : round === "discover" ? (exercise.skill === "grammar" ? "Trouvez la règle" : "Le tour des mots") : "De mémoire";
  const words = exercise.skill === "vocabulary";
  const known = new Set(exercise.discover.steps.filter((item) => item.moves.every((_, index) => progress.answers[moveKey(item.id, index)]?.right)).map((item) => item.point));

  return (
    <Surface as="section" material="panel" padding="none" className={s.panel} ref={root} aria-label={exercise.title} data-atelier={exercise.game}>
      <ol className={s.rounds} aria-label="Les trois manches">
        {ATELIER_ROUNDS.map((item) => {
          const steps = exercise[item.id].steps;
          return (
            <li key={item.id} className={s.round} aria-current={item.id === round ? "step" : undefined}>
              <ProgressBar value={steps.filter((one) => stepDone(one, progress)).length} max={steps.length} label={`${item.label} : avancement`} colour="var(--screen-tint)" />
              {item.label}
            </li>
          );
        })}
      </ol>

      {screen === "start" && (
        <div className={`${s.screen} motion-enter`}>
          <h2 className={t.panelTitle}>{exercise.title}</h2>
          <span className={t.meta}>{attempt.activity.minutes <= 12 ? "Environ 10 minutes" : "Trois manches, 15 à 20 minutes"}</span>
          <p className={s.sentence}>
            <French text={exercise.instructions} />
          </p>
          <p className={t.body}>
            {words
              ? "D’abord un tour rapide : les mots que vous connaissez déjà laissent la place aux autres. "
              : "D’abord, observez et trouvez la règle vous-même : cette manche ne compte pas. "}
            Ensuite, {game.label} : {game.how.charAt(0).toLocaleLowerCase("fr") + game.how.slice(1)}
          </p>
          <div className={s.next}>
            <ControlButton variant="primary" size="comfortable" icon={<PlayIcon size={iconSize.md} aria-hidden="true" />} onClick={forward}>
              Commencer
            </ControlButton>
          </div>
        </div>
      )}

      {step && (
        <>
          <div className={s.head}>
            <span className={t.label}>{label}</span>
            <span className={t.meta}>
              {position + 1} sur {exercise[round].steps.length}
            </span>
          </div>
          {round === "play" && position === 0 && !progress.answers[moveKey(step.id, 0)] && <p className={t.body}>{game.how}</p>}
          {round === "play" && game.board === "grow" && position === 0 && exercise.play.start && (
            <p className={t.body}>
              Au départ : <French text={exercise.play.start} />
            </p>
          )}
          {round === "play" && game.board === "locks" && exercise.play.start && <p className={t.body}>Votre mission : {exercise.play.start}</p>}
          {round === "play" && (game.board === "case" || game.board === "witnesses") && (
            <details className={s.notes} open={position === 0}>
              <summary className={t.label}>La situation</summary>
              <p className={t.body}>
                <French text={exercise.instructions} />
              </p>
            </details>
          )}
          <AtelierStepView
            key={step.id}
            step={step}
            progress={progress}
            board={round === "play" ? game.board : "cards"}
            before={round === "play" ? exercise.play.steps.slice(0, position) : []}
            plainWords={words}
            onPlay={play}
            onContinue={forward}
          />
        </>
      )}

      {screen === "rule" && (
        <div className={`${s.screen} motion-enter`}>
          <h2 className={t.panelTitle}>{words ? (known.size === exercise.points.length ? "Vous connaissez déjà ces mots" : "Vos mots du jour") : "La règle"}</h2>
          <ul className={s.points}>
            {[...exercise.points]
              .sort((a, b) => (words ? Number(known.has(a.id)) - Number(known.has(b.id)) : 0))
              .map((point) => (
                <li key={point.id} className={s.point}>
                  <span className={s.pointHead}>
                    <span className={s.pointName}>{point.label}</span>
                    {words && (
                      <span className={s.actions}>
                        {known.has(point.id) && (
                          <Badge tone="correct" icon={<CorrectIcon size={iconSize.xs} aria-hidden="true" />}>
                            Déjà connu
                          </Badge>
                        )}
                        <PracticeAudioButton text={point.label} label="Écouter" accessibleLabel={`Écouter ${point.label}`} showText />
                      </span>
                    )}
                  </span>
                  <span className={t.body}>
                    <French text={point.rule} />
                  </span>
                  {point.english && <span className={t.meta}>{point.english}</span>}
                  <span className={t.meta}>
                    <French text={point.example} />
                  </span>
                </li>
              ))}
          </ul>
          {exercise.discover.trap && (
            <div className={s.trap}>
              <TrapIcon size={iconSize.md} aria-hidden="true" />
              <p className={t.body}>
                <French text={exercise.discover.trap} />
              </p>
            </div>
          )}
          <div className={s.next}>
            <ControlButton variant="primary" size="comfortable" icon={<PlayIcon size={iconSize.md} aria-hidden="true" />} onClick={forward}>
              Jouer : {game.label}
            </ControlButton>
          </div>
        </div>
      )}

      {screen === "write" && (
        <div className={`${s.screen} motion-enter`}>
          <h2 className={t.panelTitle}>À vous d’écrire</h2>
          {["film", "message"].includes(game.board) && (
            <div className={s.card}>
              <span className={t.label}>{game.board === "film" ? "Votre film, du début à la fin" : "Le message réparé"}</span>
              <p className={s.sentence}>
                <French text={exercise.play.steps.map((item) => item.result).join(" ")} />
              </p>
            </div>
          )}
          {game.board === "grow" && (
            <div className={s.card}>
              <span className={t.label}>De {exercise.play.start}</span>
              <p className={s.sentence}>
                <French text={exercise.play.steps.at(-1)?.result || ""} />
              </p>
            </div>
          )}
          <p className={t.body}>
            Nouvelles phrases, sans choix affichés. Écrivez de mémoire : c’est ce qui fait rester. Un accent oublié est pardonné, et les choix restent à portée si vous êtes bloqué.
          </p>
          <div className={s.next}>
            <ControlButton variant="primary" size="comfortable" icon={<ContinueIcon size={iconSize.md} aria-hidden="true" />} onClick={forward}>
              Continuer
            </ControlButton>
          </div>
        </div>
      )}

      {screen === "production" && <Production attemptId={attempt.id} exercise={exercise} progress={progress} onProgress={setProgress} onFinished={onFinished} />}
    </Surface>
  );
}

/** The learner's own sentences. Optional: the results never wait for it. */
function Production({ attemptId, exercise, progress, onProgress, onFinished }: { attemptId: string; exercise: PublicAtelier; progress: AtelierProgress; onProgress: (next: AtelierProgress) => void; onFinished: (attempt: Attempt) => void }) {
  const { prompt, checklist } = exercise.use.production;
  const [text, setText] = useState(progress.production);
  const [model, setModel] = useState(exercise.use.production.model);
  const [busy, setBusy] = useState<"" | "review" | "model" | "finish">("");
  const [error, setError] = useState("");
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
  const save = async () => {
    if (text === saved.current) return model;
    const result = await post<{ model: string }>(endpoint, { action: "production", attemptId, text });
    saved.current = text;
    onProgress({ ...progress, production: text, review: undefined });
    return result.model;
  };
  const review = progress.review && text === saved.current ? progress.review : undefined;
  return (
    <div className={`${s.screen} motion-enter`}>
      <h2 className={t.panelTitle}>Votre version</h2>
      <p className={s.sentence}>
        <French text={prompt} />
      </p>
      <ul className={s.checklist}>
        {checklist.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <TextArea label="Vos phrases" rows={5} maxLength={2000} lang="fr" spellCheck={false} value={text} disabled={busy === "review"} onChange={(event) => setText(event.target.value)} />
      <div className={s.actions}>
        <ControlButton
          size="row"
          icon={busy === "review" ? <Spinner /> : <AiIcon size={iconSize.md} aria-hidden="true" />}
          disabled={!!busy || text.trim().length < 10}
          onClick={() =>
            void run("review", async () => {
              const { provider } = await readyAIProvider();
              const result = await post<{ review: ProductionReview; model: string }>(endpoint, { action: "production", attemptId, text, provider });
              saved.current = text;
              setModel(result.model);
              onProgress({ ...progress, production: text, review: result.review });
            })
          }
        >
          {busy === "review" ? "Correction en cours…" : "Corriger mes phrases"}
        </ControlButton>
        <ControlButton variant="quiet" size="row" icon={<ModelAnswerIcon size={iconSize.md} aria-hidden="true" />} disabled={!!busy || !text.trim()} onClick={() => void run("model", async () => setModel(await save()))}>
          Comparer avec un modèle
        </ControlButton>
      </div>
      {review && <Review review={review} />}
      {model && (
        <div className={s.card}>
          <span className={t.label}>Un modèle possible</span>
          <p className={t.body}>
            <French text={model} />
          </p>
        </div>
      )}
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
      <div className={s.next}>
        <ControlButton
          variant="primary"
          size="comfortable"
          icon={<FinishIcon size={iconSize.md} aria-hidden="true" />}
          disabled={!!busy}
          onClick={() =>
            void run("finish", async () => {
              await save();
              onFinished((await post<{ attempt: Attempt }>(endpoint, { action: "finish", attemptId })).attempt);
            })
          }
        >
          {text.trim() ? "Voir mon bilan" : "Passer et voir mon bilan"}
        </ControlButton>
      </div>
    </div>
  );
}

function Review({ review }: { review: ProductionReview }) {
  return (
    <div className={s.feedback} data-right={review.verdict === "good"} data-almost={review.verdict === "almost" || undefined} role="status">
      <span className={s.verdict}>
        {review.verdict === "good" ? <CorrectIcon size={iconSize.md} aria-hidden="true" /> : <HintIcon size={iconSize.md} aria-hidden="true" />}
        {VERDICT[review.verdict]}
      </span>
      <p className={t.body}>
        <French text={review.corrected} />
      </p>
      {review.notes.length > 0 && (
        <ul className={s.checklist}>
          {review.notes.map((note) => (
            <li key={note}>
              <French text={note} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const RECALL = { typed: "Écrit de mémoire", clicked: "Reconnu", helped: "Avec les choix", missed: "À retravailler" } as const;

function Bilan({ attempt, onNew }: { attempt: Attempt; onNew?: () => void }) {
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
  return (
    <Surface as="section" material="panel" padding="none" className={s.panel} aria-label="Bilan" data-atelier-results>
      <div className={s.screen}>
        <h2 className={t.panelTitle} tabIndex={-1} ref={heading}>
          Votre bilan
        </h2>
        <p className={s.score}>
          <b>
            {right} sur {total}
          </b>
          <span className={t.body}>sans aide, dans {gameById(exercise.game)?.label} et à l’écrit</span>
        </p>
        <p className={t.body}>
          {weak
            ? `${weak === 1 ? "Un point est à retravailler" : `${weak} points sont à retravailler`}. Vous les retrouverez dans La Revanche à partir de demain, avec de nouvelles phrases.`
            : "Tout est acquis pour aujourd’hui. Ces points reviendront plus tard, pour vérifier qu’ils tiennent."}
        </p>
        {spare >= 10 && (
          <p className={t.body}>
            Votre programme réservait {formatMinutes(attempt.activity.minutes)} : {weak ? "un autre jeu sur les points manqués" : "La Revanche"} peut occuper le temps qui reste.
          </p>
        )}
        <ul className={s.points}>
          {results.map((item) => (
            <li key={item.point.id} className={s.point}>
              <span className={s.pointHead}>
                <span className={s.pointName}>{item.point.label}</span>
                <Badge tone={item.weak ? "incorrect" : item.recall === "missed" || item.recall === "helped" ? "partial" : "correct"}>
                  {item.right - item.helped} sur {item.total} · {item.recall === "missed" && !item.weak ? "Une erreur" : RECALL[item.recall]}
                </Badge>
              </span>
              {(item.weak || item.missed.length > 0) && (
                <span className={t.body}>
                  <French text={item.point.rule} />
                </span>
              )}
              {item.missed.length > 0 && (
                <ul>
                  {item.missed.map((miss, index) => (
                    <li key={index} className={t.body}>
                      <French text={miss.sentence} />
                      <span className={s.miss}>
                        <span className={t.meta}>Votre réponse</span>
                        <span className={s.given}>{miss.given}</span>
                        <span className={t.meta}>Il fallait</span>
                        <span>{miss.answer}</span>
                      </span>
                      <span className={t.meta}>
                        <French text={miss.why} />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
        {progress.production.trim() && (
          <div className={s.card}>
            <span className={t.label}>Vos phrases</span>
            <p className={t.body}>{progress.production}</p>
            {!progress.review && (
              <>
                <span className={t.label}>Un modèle possible</span>
                <p className={t.body}>
                  <French text={exercise.use.production.model} />
                </p>
              </>
            )}
          </div>
        )}
        {progress.review && <Review review={progress.review} />}
        <div className={s.actions}>
          <ControlLink variant="primary" size="comfortable" href="/revanche" icon={<TrainTaskIcon size={iconSize.md} aria-hidden="true" />}>
            Voir La Revanche
          </ControlLink>
          {onNew && (
            <ControlButton size="comfortable" icon={<AiIcon size={iconSize.md} aria-hidden="true" />} onClick={onNew}>
              Rejouer avec un autre jeu
            </ControlButton>
          )}
        </div>
      </div>
    </Surface>
  );
}
