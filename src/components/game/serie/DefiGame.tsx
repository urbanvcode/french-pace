// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import ControlButton from "@/components/ui/ControlButton";
import Dialog, { Confirmation } from "@/components/ui/Dialog";
import SurfaceButton from "@/components/ui/SurfaceButton";
import {
  BossIcon,
  CloseIcon,
  CorrectIcon,
  ExamIcon,
  LifeIcon,
  MatchPairsIcon,
  NextIcon,
  OrderWordsIcon,
  QuickRoundIcon,
  RatingIcon,
  ReadingSheetIcon,
  RestartIcon,
  RuleIcon,
  SavedWordIcon,
  ScoreIcon,
  WrongIcon,
  iconSize,
} from "@/components/ui/icons";
import FlameMascot, { type FlameMood } from "@/components/game/FlameMascot";
import { Confetti } from "@/components/game/GameBits";
import { DEFI_LIVES, comboMultiplier, isRight, pointsFor, starsFor, timeLimit, type DefiAnswer } from "@/lib/defi-rules";
import type { Defi, DefiQuestion, DefiRoundId } from "@/lib/server/defi";
import { playSound } from "@/lib/sound-effects";
import s from "./DefiGame.module.css";

export const ROUND_ICONS: Record<DefiRoundId, typeof SavedWordIcon> = {
  warm: SavedWordIcon,
  match: MatchPairsIcon,
  truefalse: QuickRoundIcon,
  complete: RuleIcon,
  order: OrderWordsIcon,
  read: ReadingSheetIcon,
  boss: ExamIcon,
};
const fmt = (value: number) => value.toLocaleString("fr-FR");
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.reducedMotion === "true";

/** How long a round's name stays, and how long a right answer is enjoyed before the next question. */
const TITLE_MS = 1500;
const RIGHT_MS = 1100;
/** The flame's colour grows with the combo: spark, flame, blue, violet. */
const heat = (combo: number) => (combo >= 7 ? 120 : combo >= 4 ? 45 : combo >= 2 ? 12 : 1);

type Played = { a: DefiAnswer; ms: number; right: boolean };
export type DefiAnswers = Record<string, { a: DefiAnswer; ms: number }>;
type Saved = { best: number; points: number };

/** A number that counts up to its value (at once with reduced motion). */
function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (reducedMotion()) return setShown(value);
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const share = Math.min(1, (now - start) / 1200);
      setShown(Math.round(value * (1 - (1 - share) ** 3)));
      if (share < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{fmt(shown)}</>;
}

/**
 * The Défi du jour as a game (redesigned 22 Dec 2026), in a window of its own. The flame plays with you: it
 * burns down as the time runs out, changes colour with the combo, and worries on the last life. Each round
 * opens on its name; a right answer goes on by itself, a wrong one waits so it can be read.
 */
export default function DefiGame({
  defi,
  practice,
  best,
  onSave,
  onClose,
}: {
  defi: Defi;
  /** A replay: played the same way, never scored. */
  practice: boolean;
  best: number;
  /** Keeps the scored run; gives back the record it is compared with. */
  onSave?: (answers: DefiAnswers, seconds: number) => Promise<Saved>;
  onClose: () => void;
}) {
  const [run, setRun] = useState(0);
  const [training, setTraining] = useState(practice);
  const [leaving, setLeaving] = useState(false);
  const [started, setStarted] = useState(false);
  return (
    <>
      <Dialog open label="Défi du jour" title="Défi du jour" size="full" className={s.window} onClose={() => (started ? setLeaving(true) : onClose())}>
        <Run
          key={run}
          defi={defi}
          training={training}
          best={best}
          onSave={training ? undefined : onSave}
          onStarted={setStarted}
          onLeave={() => (started ? setLeaving(true) : onClose())}
          onAgain={() => {
            setTraining(true);
            setRun(run + 1);
          }}
          onClose={onClose}
        />
      </Dialog>
      <Confirmation
        open={leaving}
        title="Quitter le défi ?"
        description="Les réponses déjà données ne seront pas gardées."
        icon={<CloseIcon size={iconSize.lg} aria-hidden="true" />}
        cancelLabel="Continuer le défi"
        confirmLabel="Quitter"
        onCancel={() => setLeaving(false)}
        onConfirm={onClose}
      />
    </>
  );
}

function Run({
  defi,
  training,
  best,
  onSave,
  onStarted,
  onLeave,
  onAgain,
  onClose,
}: {
  defi: Defi;
  training: boolean;
  best: number;
  onSave?: (answers: DefiAnswers, seconds: number) => Promise<Saved>;
  onStarted: (on: boolean) => void;
  onLeave: () => void;
  onAgain: () => void;
  onClose: () => void;
}) {
  const rounds = defi.rounds.filter((round) => round.questions.length);
  const all = rounds.flatMap((round) => round.questions);
  // One screen a question; the pairs share theirs.
  const screens = rounds.flatMap((round, at) => (round.id === "match" ? [{ round, at, questions: round.questions, first: true }] : round.questions.map((question, index) => ({ round, at, questions: [question], first: index === 0 }))));
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<"title" | "ask" | "end">("title");
  const [played, setPlayed] = useState<Record<string, Played>>({});
  const [lives, setLives] = useState(DEFI_LIVES);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [points, setPoints] = useState(0);
  const [gain, setGain] = useState<{ value: number; key: number } | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [placed, setPlaced] = useState<number[]>([]);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [burst, setBurst] = useState(0);
  const askedAt = useRef(0);
  const startedAt = useRef(Date.now());

  const { round, at, questions } = screens[index];
  const only = questions.length === 1 ? questions[0] : null;
  const limit = timeLimit(questions[0].type, questions[0].withText);
  const done = questions.every((question) => played[question.id]);
  const allRight = done && questions.every((question) => played[question.id].right);
  const out = lives <= 0;
  const last = index === screens.length - 1;
  const right = Object.values(played).filter((item) => item.right).length;
  const stars = starsFor(right, all.length, bestCombo);

  const ask = useCallback(() => {
    askedAt.current = Date.now();
    setPhase("ask");
  }, []);
  // A round opens on its name, then its clock starts.
  useEffect(() => {
    if (phase !== "title") return;
    const timer = setTimeout(ask, TITLE_MS);
    return () => clearTimeout(timer);
  }, [phase, index, ask]);

  /** One answer: points, combo and lives move as the server will count them. */
  const answer = (question: DefiQuestion, a: DefiAnswer) => {
    if (played[question.id] || out || phase !== "ask") return;
    onStarted(true);
    const ms = Date.now() - askedAt.current;
    const ok = a !== -1 && isRight(question, a);
    const run = ok ? combo + 1 : 0;
    const gained = pointsFor(ok, run, Math.min(ms, limit), limit, question.boss);
    setPlayed((before) => ({ ...before, [question.id]: { a, ms, right: ok } }));
    setCombo(run);
    setBestCombo((most) => Math.max(most, run));
    playSound(ok ? "right" : "wrong");
    if (ok) {
      setPoints((sum) => sum + gained);
      setGain({ value: gained, key: Date.now() });
    } else setLives((left) => left - 1);
  };

  const finish = async () => {
    setPhase("end");
    onStarted(false);
    if (points > 0) playSound("defi");
    if (stars === 3 || points > best) setBurst(Date.now());
    if (!onSave) return;
    try {
      setSaved(await onSave(Object.fromEntries(Object.entries(played).map(([id, item]) => [id, { a: item.a, ms: item.ms }])), (Date.now() - startedAt.current) / 1000));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Le résultat n’a pas été enregistré.");
    }
  };
  const next = () => {
    if (out || last) return void finish();
    setPicked(null);
    setPlaced([]);
    const following = screens[index + 1];
    setIndex(index + 1);
    if (following.first) setPhase("title");
    else ask();
  };

  // The clock: when it runs out, every question still open is a miss.
  useEffect(() => {
    if (phase !== "ask" || done || out) return;
    const timer = window.setTimeout(() => questions.forEach((question) => !played[question.id] && answer(question, -1)), Math.max(0, limit - (Date.now() - askedAt.current)));
    return () => window.clearTimeout(timer);
  });
  // A right answer goes on by itself.
  const goOn = useRef(next);
  useEffect(() => {
    goOn.current = next;
  });
  useEffect(() => {
    if (phase !== "ask" || !allRight) return;
    const timer = window.setTimeout(() => goOn.current(), RIGHT_MS);
    return () => window.clearTimeout(timer);
  }, [phase, allRight, index]);
  // Number keys pick a choice, Entrée goes on.
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.key === "Enter" && phase === "ask" && (done || out) && !(event.target instanceof HTMLButtonElement)) return next();
      if (event.key === "Enter" && phase === "title") return ask();
      if (phase !== "ask" || !only || played[only.id] || (only.type !== "choice" && only.type !== "truefalse")) return;
      const number = Number(event.key);
      if (number >= 1 && number <= only.choices.length) answer(only, number - 1);
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  });

  if (phase === "end") {
    const record = saved?.best ?? best;
    const missed = all.filter((question) => played[question.id] && !played[question.id].right);
    return (
      <div className={s.end}>
        <Confetti trigger={burst} reach={320} />
        <ControlButton variant="icon" className={s.close} tooltip="Fermer" onClick={onClose}>
          <CloseIcon size={iconSize.md} aria-hidden="true" />
        </ControlButton>
        <div className={s.endFlame}>
          <FlameMascot days={heat(bestCombo)} mood={out ? "worried" : "cheer"} size={132} play={1} />
        </div>
        <h2>{out ? "Plus de vies, mais bien joué !" : stars === 3 ? "Parfait !" : stars === 2 ? "Très bien !" : "Défi terminé"}</h2>
        <span className={s.stars} role="img" aria-label={`${stars} étoiles sur 3`}>
          {[1, 2, 3].map((star) => (
            <RatingIcon key={star} size={44} data-on={star <= stars || undefined} style={{ "--motion-order": star } as CSSProperties} aria-hidden="true" />
          ))}
        </span>
        <p className={s.total}>
          <b>
            <CountUp value={points} />
          </b>{" "}
          points
          {points > record && record > 0 ? <em>Nouveau record !</em> : record > 0 && <small>Record : {fmt(record)}</small>}
        </p>
        <p className={s.recap}>
          <span>
            <b>
              {right} sur {all.length}
            </b>{" "}
            bonnes réponses
          </span>
          <span>
            <b>{bestCombo}</b> d’affilée
          </span>
          <span>
            <b>{Math.max(0, lives)}</b> {lives > 1 ? "vies restantes" : "vie restante"}
          </span>
        </p>
        {missed.length > 0 && (
          <section className={s.missed} aria-label="À revoir">
            <h3>À revoir</h3>
            <ul>
              {missed.map((question) => (
                <li key={question.id}>
                  {question.type === "order" ? (
                    <b>{question.solution!.join(" ")}</b>
                  ) : question.type === "truefalse" ? (
                    <b>{question.prompt}</b>
                  ) : (
                    <>
                      <b>{question.prompt}</b>
                      <span>{question.choices[question.answer]}</span>
                    </>
                  )}
                  {question.type === "truefalse" && <span>{question.choices[question.answer]}</span>}
                </li>
              ))}
            </ul>
          </section>
        )}
        {error && (
          <p className={s.error} role="alert">
            {error}
          </p>
        )}
        <p className={s.note}>{training ? "Entraînement : le score gardé ne change pas." : `Aujourd’hui compte dans la série.${missed.length ? " Les mots manqués reviennent dans Révision." : ""}`}</p>
        <div className={s.endActions}>
          <ControlButton variant="primary" size="comfortable" icon={<CorrectIcon size={iconSize.md} aria-hidden="true" />} onClick={onClose}>
            Terminer
          </ControlButton>
          <ControlButton size="comfortable" icon={<RestartIcon size={iconSize.md} aria-hidden="true" />} onClick={onAgain}>
            Rejouer
          </ControlButton>
        </div>
      </div>
    );
  }

  const wrong = questions.some((question) => played[question.id] && !played[question.id].right);
  const mood: FlameMood = wrong || lives === 1 ? "worried" : allRight ? "cheer" : "happy";
  const RoundIcon = round.boss ? BossIcon : ROUND_ICONS[round.id];
  return (
    <div className={s.game} data-boss={round.boss || undefined}>
      <header className={s.bar}>
        <ol className={s.path} aria-label={`Manche ${at + 1} sur ${rounds.length} : ${round.title}`}>
          {rounds.map((item, place) => {
            const Icon = item.boss ? BossIcon : ROUND_ICONS[item.id];
            return (
              <li key={item.id} data-state={place < at ? "done" : place === at ? "now" : undefined} data-boss={item.boss || undefined}>
                <Icon size={iconSize.md} aria-hidden="true" />
              </li>
            );
          })}
        </ol>
        <span key={lives} className={s.lives} data-hit={lives < DEFI_LIVES || undefined} role="img" aria-label={`${Math.max(0, lives)} ${lives > 1 ? "vies" : "vie"} sur ${DEFI_LIVES}`}>
          {Array.from({ length: DEFI_LIVES }, (_, place) => (
            <LifeIcon key={place} size={iconSize.xl} data-on={place < lives || undefined} aria-hidden="true" />
          ))}
        </span>
        <ControlButton variant="icon" tooltip="Quitter" onClick={onLeave}>
          <CloseIcon size={iconSize.md} aria-hidden="true" />
        </ControlButton>
      </header>

      {phase === "title" ? (
        <SurfaceButton key={`title${index}`} className={s.title} onClick={ask} aria-label={`${round.title}. ${round.kind}. Commencer`}>
          <span className={s.titleMark}>
            <RoundIcon size={64} aria-hidden="true" />
          </span>
          <small>{round.boss ? "Dernière manche" : `Manche ${at + 1} sur ${rounds.length}`}</small>
          <strong>{round.title}</strong>
          <span>{round.kind}</span>
        </SurfaceButton>
      ) : (
        <div className={s.play}>
          <div className={s.fireRow}>
            <span className={s.points}>
              <b>{fmt(points)}</b>
              <small>points</small>
              {gain && (
                <i key={gain.key} aria-hidden="true">
                  +{gain.value}
                </i>
              )}
            </span>
            <span key={index} className={s.burning} data-still={done || out || undefined} style={{ "--limit": `${limit}ms` } as CSSProperties}>
              <FlameMascot days={heat(combo)} mood={mood} size={168} />
            </span>
            <span className={s.combo} data-hot={combo >= 2 || undefined}>
              <b>× {comboMultiplier(Math.max(1, combo)).toLocaleString("fr-FR")}</b>
              <small>{combo > 1 ? `${combo} d’affilée` : "combo"}</small>
            </span>
          </div>
          <span key={`clock${index}`} className={s.clock} data-still={done || out || undefined} style={{ "--limit": `${limit}ms` } as CSSProperties} aria-hidden="true">
            <i />
          </span>
          <div key={`board${index}`} className={s.board}>
            {round.text && (
              <blockquote>
                {round.textTitle && <b>{round.textTitle}</b>}
                {round.text}
              </blockquote>
            )}
            {round.id === "match" ? (
              <Pairs questions={questions} played={played} picked={picked} locked={out} onPick={setPicked} onMatch={(question, meaning) => (answer(question, meaning), setPicked(null))} />
            ) : only!.type === "order" ? (
              <Order question={only!} done={played[only!.id]} placed={placed} locked={out} onPlace={setPlaced} onCheck={() => answer(only!, placed)} />
            ) : (
              <Choices question={only!} done={played[only!.id]} locked={out} onChoose={(choice) => answer(only!, choice)} />
            )}
          </div>
          <footer className={s.foot}>
            <p role="status">{out ? "Plus de vies : le défi s’arrête ici." : done ? (allRight ? "Bien joué !" : only && played[only.id].a === -1 ? "Temps écoulé." : "Voici la bonne réponse.") : training ? "Entraînement, non noté" : ""}</p>
            {(out || (done && !allRight)) && (
              <ControlButton variant="primary" size="comfortable" icon={out || last ? <ScoreIcon size={iconSize.md} aria-hidden="true" /> : <NextIcon size={iconSize.md} aria-hidden="true" />} onClick={next}>
                {out || last ? "Voir le résultat" : "Continuer"}
              </ControlButton>
            )}
          </footer>
        </div>
      )}
    </div>
  );
}

function Choices({ question, done, locked, onChoose }: { question: DefiQuestion; done?: Played; locked: boolean; onChoose: (index: number) => void }) {
  const long = question.choices.some((choice) => choice.length > 26);
  return (
    <>
      <h2 className={s.prompt} data-long={question.prompt.length > 70 || undefined}>
        {question.detail && <small>{question.detail}</small>}
        {question.prompt}
      </h2>
      <div className={s.choices} data-long={long || undefined} data-two={question.choices.length === 2 || undefined} role="group" aria-label="Réponses">
        {question.choices.map((choice, index) => {
          const state = !done ? undefined : index === question.answer ? "right" : done.a === index ? "wrong" : "idle";
          return (
            <SurfaceButton key={`${index}${choice}`} className={s.choice} data-state={state} aria-disabled={!!done || locked} style={{ "--motion-order": index } as CSSProperties} onClick={() => !done && !locked && onChoose(index)}>
              <kbd aria-hidden="true">{state === "right" ? <CorrectIcon size={iconSize.md} /> : state === "wrong" ? <WrongIcon size={iconSize.md} /> : index + 1}</kbd>
              {choice}
              {state === "right" && <span className="visually-hidden">, bonne réponse</span>}
              {state === "wrong" && <span className="visually-hidden">, votre réponse</span>}
            </SurfaceButton>
          );
        })}
      </div>
    </>
  );
}

/** Pick a word, then its meaning. One try per word; a miss shows the right meaning. */
function Pairs({ questions, played, picked, locked, onPick, onMatch }: { questions: DefiQuestion[]; played: Record<string, Played>; picked: string | null; locked: boolean; onPick: (id: string | null) => void; onMatch: (question: DefiQuestion, meaning: number) => void }) {
  const board = questions[0].choices;
  const used = new Map(questions.filter((question) => played[question.id]).map((question) => [question.answer, played[question.id].right ? "right" : "wrong"]));
  const current = questions.find((question) => question.id === picked);
  return (
    <>
      <h2 className={s.prompt} data-long>
        {current ? (
          <>
            Le sens de <b>{current.prompt}</b> ?
          </>
        ) : (
          "Touchez un mot, puis son sens."
        )}
      </h2>
      <div className={s.pairs}>
        <div role="group" aria-label="Mots">
          {questions.map((question, index) => {
            const done = played[question.id];
            return (
              <SurfaceButton
                key={question.id}
                className={s.choice}
                data-state={done ? (done.right ? "right" : "wrong") : picked === question.id ? "picked" : undefined}
                aria-pressed={picked === question.id}
                aria-disabled={!!done || locked}
                style={{ "--motion-order": index } as CSSProperties}
                onClick={() => !done && !locked && onPick(picked === question.id ? null : question.id)}
              >
                {question.prompt}
                {done && !done.right && <small>{board[question.answer]}</small>}
              </SurfaceButton>
            );
          })}
        </div>
        <div role="group" aria-label="Sens">
          {board.map((meaning, index) => {
            const state = used.get(index);
            return (
              <SurfaceButton
                key={`${index}${meaning}`}
                className={s.choice}
                data-state={state}
                data-ready={(!!current && !state) || undefined}
                aria-disabled={!current || !!state || locked}
                style={{ "--motion-order": index + 2 } as CSSProperties}
                onClick={() => current && !state && !locked && onMatch(current, index)}
              >
                {meaning}
              </SurfaceButton>
            );
          })}
        </div>
      </div>
    </>
  );
}

/** Tap the words in order to build the sentence; tap a placed word to take it back. The last one placed checks it. */
function Order({ question, done, placed, locked, onPlace, onCheck }: { question: DefiQuestion; done?: Played; placed: number[]; locked: boolean; onPlace: (next: number[]) => void; onCheck: () => void }) {
  const shown = done && Array.isArray(done.a) ? done.a : placed;
  const full = placed.length === question.choices.length;
  return (
    <>
      <h2 className={s.prompt} data-long>
        {question.detail && <small>{question.detail}</small>}
        {question.prompt}
      </h2>
      <div className={s.sentence} data-state={done ? (done.right ? "right" : "wrong") : undefined} aria-label="Votre phrase">
        {!shown.length && <span>Touchez les mots dans l’ordre.</span>}
        {shown.map((word, index) => (
          <SurfaceButton key={`${word}${index}`} className={s.word} aria-disabled={!!done || locked} onClick={() => !done && !locked && onPlace(placed.filter((_, place) => place !== index))}>
            {question.choices[word]}
          </SurfaceButton>
        ))}
      </div>
      {!done && (
        <div className={s.words} role="group" aria-label="Mots à placer">
          {question.choices.map((word, index) => (
            <SurfaceButton key={`${index}${word}`} className={s.word} data-gone={placed.includes(index) || undefined} aria-hidden={placed.includes(index) || undefined} tabIndex={placed.includes(index) ? -1 : 0} aria-disabled={locked || placed.includes(index)} style={{ "--motion-order": index } as CSSProperties} onClick={() => !locked && !placed.includes(index) && onPlace([...placed, index])}>
              {word}
            </SurfaceButton>
          ))}
        </div>
      )}
      {!done && (
        <ControlButton variant="primary" size="comfortable" className={s.check} icon={<CorrectIcon size={iconSize.md} aria-hidden="true" />} disabled={!full || locked} onClick={onCheck}>
          Valider la phrase
        </ControlButton>
      )}
      {done && !done.right && (
        <p className={s.solution}>
          <b>{question.solution!.join(" ")}</b>
        </p>
      )}
    </>
  );
}
