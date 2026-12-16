// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { playSound } from "@/lib/sound-effects";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import Badge from "@/components/ui/Badge";
import ControlButton from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Surface from "@/components/ui/Surface";
import {
  BackIcon,
  BossIcon,
  CorrectIcon,
  ExamIcon,
  GoIcon,
  LifeIcon,
  MatchPairsIcon,
  MissionIcon,
  MonthIcon,
  NextIcon,
  OrderWordsIcon,
  QuickRoundIcon,
  RatingIcon,
  ReadingSheetIcon,
  RestartIcon,
  RevisionIcon,
  RuleIcon,
  SavedWordIcon,
  ScoreIcon,
  StreakIcon,
  ThemesIcon,
  WrongIcon,
  iconSize,
} from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import { Confetti, StatTile } from "@/components/game/GameBits";
import { DEFI_LIVES, comboMultiplier, isRight, pointsFor, starsFor, timeLimit, type DefiAnswer } from "@/lib/defi-rules";
import { WEEKDAYS, addDays, weekStart } from "@/lib/schedule/planner";
import type { Defi, DefiQuestion, DefiRound, DefiRoundId } from "@/lib/server/defi";
import type { GameOverview } from "@/lib/server/game-progress";
import m from "./MaSerie.module.css";
import s from "./DefiStage.module.css";

const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const MONTH_LONG = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const dayNum = (date: string) => Number(date.slice(8));
const shortDay = (date: string) => `${dayNum(date)} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
const fmt = (n: number) => n.toLocaleString("fr-FR");

const ROUND_ICONS: Record<DefiRoundId, typeof SavedWordIcon> = {
  warm: SavedWordIcon,
  match: MatchPairsIcon,
  truefalse: QuickRoundIcon,
  complete: RuleIcon,
  order: OrderWordsIcon,
  read: ReadingSheetIcon,
  boss: ExamIcon,
};

const reducedMotion = () =>
  typeof window !== "undefined" && (window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.reducedMotion === "true");

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || "Une erreur est survenue.");
  return data as T;
}

/** A number that counts up to its value (at once with reduced motion). */
function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (reducedMotion()) return setShown(value);
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / 1200);
      setShown(Math.round(value * (1 - Math.pow(1 - k, 3))));
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{fmt(shown)}</>;
}

type Played = { a: DefiAnswer; ms: number; right: boolean };

/**
 * Défi du jour as a game (8 Dec 2026): seven rounds (mots, paires, vrai ou faux, le bon mot, dans
 * l'ordre, lecture, boss), a clock on each question, points with a combo multiplier and a speed
 * bonus, three lives and a boss worth double. While playing, the stage takes the whole panel.
 */
export default function DefiStage({ overview, onScored }: { overview: GameOverview; onScored: (next: GameOverview) => void }) {
  const today = overview.today;
  const [defi, setDefi] = useState<Defi | null>(null);
  const [phase, setPhase] = useState<"intro" | "play" | "results">("intro");
  const [practice, setPractice] = useState(false);
  const [r, setR] = useState(0);
  const [q, setQ] = useState(0);
  const [played, setPlayed] = useState<Record<string, Played>>({});
  const [pickedDay, setPickedDay] = useState<string | null>(null);
  const [lives, setLives] = useState(DEFI_LIVES);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [points, setPoints] = useState(0);
  const [gain, setGain] = useState<{ n: number; key: number } | null>(null);
  const [hit, setHit] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [record, setRecord] = useState<{ best: number; points: number } | null>(null);
  const [burst, setBurst] = useState(0);
  // Paires: the word picked, waiting for its meaning.
  const [pickedWord, setPickedWord] = useState<string | null>(null);
  // Dans l'ordre: the words placed so far, as indexes into the shuffled words.
  const [placed, setPlaced] = useState<number[]>([]);
  const screenStart = useRef(0);
  const started = useRef(0);
  const stageRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async (date: string) => {
    const res = await fetch(`/api/defi?date=${date}`, { cache: "no-store" });
    const next = (await res.json()) as Defi & { error?: string };
    if (!res.ok) throw new Error(next.error || "Défi indisponible.");
    return next;
  }, []);
  useEffect(() => {
    load(today).then(setDefi, (e) => setError(e instanceof Error ? e.message : "Défi indisponible."));
  }, [load, today]);

  const rounds = defi?.rounds || [];
  const questions = rounds.flatMap((x) => x.questions);
  const total = questions.length;
  const round: DefiRound | undefined = rounds[r];
  const isBoard = round?.id === "match";
  const screen: DefiQuestion[] = round ? (isBoard ? round.questions : [round.questions[q]]) : [];
  const screenDone = screen.length > 0 && screen.every((x) => played[x.id]);
  const right = Object.values(played).filter((p) => p.right).length;
  const stars = starsFor(right, total, bestCombo);
  const limit = screen[0] ? timeLimit(screen[0].type, screen[0].withText) : 0;
  const lastScreen = r === rounds.length - 1 && (isBoard || q === (round?.questions.length || 1) - 1);

  const begin = async (date: string) => {
    try {
      const next = date === today && defi?.date === today ? defi : await load(date);
      setDefi(next);
      setPractice(date !== today || overview.defi.todayDone);
      setPhase("play");
      setR(0);
      setQ(0);
      setPlayed({});
      setLives(DEFI_LIVES);
      setCombo(0);
      setBestCombo(0);
      setPoints(0);
      setGain(null);
      setRecord(null);
      setPickedWord(null);
      setPlaced([]);
      setError(null);
      started.current = Date.now();
      screenStart.current = Date.now();
      requestAnimationFrame(() => stageRef.current?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Défi indisponible.");
    }
  };

  /** One answer: points, combo and lives move as the server will count them. */
  const answer = useCallback(
    (question: DefiQuestion, a: DefiAnswer) => {
      if (played[question.id] || lives <= 0) return;
      const ms = Date.now() - screenStart.current;
      const ok = a !== -1 && isRight(question, a);
      const nextCombo = ok ? combo + 1 : 0;
      const gained = pointsFor(ok, nextCombo, Math.min(ms, limit), limit, question.boss);
      setPlayed((all) => ({ ...all, [question.id]: { a, ms, right: ok } }));
      setCombo(nextCombo);
      setBestCombo((b) => Math.max(b, nextCombo));
      playSound(ok ? "right" : "wrong");
      if (ok) {
        setPoints((p) => p + gained);
        setGain({ n: gained, key: Date.now() });
      } else {
        setLives((l) => l - 1);
        setHit(Date.now());
      }
    },
    [played, lives, combo, limit],
  );

  // The clock: when it runs out, every question still open on the screen is a miss.
  useEffect(() => {
    if (phase !== "play" || screenDone || lives <= 0 || !limit) return;
    const left = limit - (Date.now() - screenStart.current);
    const timer = window.setTimeout(() => {
      for (const x of screen) if (!played[x.id]) answer(x, -1);
    }, Math.max(0, left));
    return () => window.clearTimeout(timer);
  });

  const finish = async () => {
    setPhase("results");
    if (!practice && points > 0) playSound("defi");
    const answers = Object.fromEntries(Object.entries(played).map(([id, p]) => [id, { a: p.a, ms: p.ms }]));
    if (practice || !defi) {
      if (points > overview.defi.best && points > 0) setBurst(Date.now());
      return;
    }
    try {
      const res = await post<{ result: { points: number; best: number; stars: number }; overview: GameOverview }>("/api/defi", {
        date: defi.date,
        answers,
        seconds: (Date.now() - started.current) / 1000,
      });
      setRecord({ best: res.result.best, points: res.result.points });
      if (res.result.points > res.result.best || res.result.stars === 3) setBurst(Date.now());
      onScored(res.overview);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Le résultat n’a pas été enregistré.");
    }
  };

  const next = () => {
    setPickedWord(null);
    setPlaced([]);
    if (lives <= 0 || lastScreen) return void finish();
    if (!isBoard && round && q + 1 < round.questions.length) setQ(q + 1);
    else {
      setR(r + 1);
      setQ(0);
    }
    screenStart.current = Date.now();
  };

  // Number keys pick a choice, Entrée goes on.
  useEffect(() => {
    if (phase !== "play") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLElement && /input|textarea/i.test(event.target.tagName)) return;
      const only = screen.length === 1 ? screen[0] : null;
      if (event.key === "Enter" && (screenDone || lives <= 0)) return next();
      if (!only || played[only.id] || (only.type !== "choice" && only.type !== "truefalse")) return;
      const n = Number(event.key);
      if (n >= 1 && n <= only.choices.length) answer(only, n - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const monthStart = `${today.slice(0, 8)}01`;
  const gridStart = weekStart(monthStart);
  const best = Math.max(overview.defi.best, record?.best || 0);
  const shownDay = pickedDay ?? (overview.defi.todayDone ? today : overview.defi.bestDate);
  const RoundIcon = round ? ROUND_ICONS[round.id] : MissionIcon;
  const out = lives <= 0;

  return (
    <Surface as="div" material="panel" padding="none" className={`${m.section} ${s.panel}`} data-playing={phase === "play" || undefined}>
      <Confetti trigger={burst} reach={320} />
      <div className={m.defiHead}>
        <h2 className={m.blockTitle}>
          <MissionIcon size={iconSize.lg} className={m.titleIcon} aria-hidden="true" /> Défi du jour
        </h2>
        {defi && <Badge icon={<ThemesIcon size={iconSize.sm} />}>Thème de la semaine : {defi.theme.name}</Badge>}
        {overview.defi.streak > 0 && (
          <Badge icon={<StreakIcon size={iconSize.sm} />}>
            {overview.defi.streak} {overview.defi.streak === 1 ? "défi" : "défis d’affilée"}
          </Badge>
        )}
      </div>
      {error && <p className={m.dayNote}>{error}</p>}

      {phase === "intro" && defi && (
        <div className={s.introGrid}>
          <div className={`${s.intro} motion-enter`}>
            {total === 0 ? (
              <p className={t.meta}>Ajoutez quelques mots à votre collection pour que le défi puisse se préparer.</p>
            ) : (
              <>
                <p className={s.introLead}>
                  {rounds.length} manches · {total} questions · environ {Math.max(4, Math.round(total * 0.45))} minutes
                </p>
                <ol className={s.roundTrack}>
                  {rounds.map((x, i) => {
                    const Icon = x.boss ? BossIcon : ROUND_ICONS[x.id];
                    return (
                      <li key={x.id} className={`${s.roundStop} motion-enter`} data-boss={x.boss || undefined} style={{ "--motion-order": i } as CSSProperties}>
                        <span className={s.roundStopMark}>
                          <Icon size={iconSize.md} aria-hidden="true" />
                        </span>
                        <strong>{x.title}</strong>
                        <span className={t.meta}>{x.kind}</span>
                      </li>
                    );
                  })}
                </ol>
                <ul className={s.rules}>
                  <li>
                    <LifeIcon size={iconSize.sm} aria-hidden="true" /> {DEFI_LIVES} vies : une erreur ou le temps écoulé en coûte une.
                  </li>
                  <li>
                    <StreakIcon size={iconSize.sm} aria-hidden="true" /> Les bonnes réponses d’affilée multiplient les points, jusqu’à × 3.
                  </li>
                  <li>
                    <BossIcon size={iconSize.sm} aria-hidden="true" /> La question boss compte double.
                  </li>
                </ul>
                <div className={m.row}>
                  <ControlButton variant="primary" size="row" icon={overview.defi.todayDone ? <RestartIcon size={iconSize.md} /> : <GoIcon size={iconSize.md} />} onClick={() => void begin(today)}>
                    {overview.defi.todayDone ? "Rejouer pour s’entraîner" : "Commencer le défi"}
                  </ControlButton>
                  {best > 0 && (
                    <span className={s.bestLine}>
                      <ScoreIcon size={iconSize.sm} aria-hidden="true" /> Record : {fmt(best)} points
                    </span>
                  )}
                </div>
                {overview.defi.todayDone && (
                  <p className={t.meta}>
                    Fait aujourd’hui : {overview.defi.played[today]} sur 3 étoiles
                    {overview.defi.todayPoints ? `, ${fmt(overview.defi.todayPoints)} points` : ""}. Ce score reste gardé : un nouvel essai est un entraînement et ne le remplace pas.
                  </p>
                )}
              </>
            )}
          </div>
          <div className={s.sideCol}>
            <DefiCalendar overview={overview} gridStart={gridStart} selected={shownDay} onSelect={setPickedDay} />
            <DayResult overview={overview} date={shownDay} onReplay={(date) => void begin(date)} />
          </div>
        </div>
      )}

      {phase === "play" && round && (
        <div ref={stageRef} className={s.stage} data-boss={round.boss || undefined}>
          <div className={s.hud}>
            <span className={s.roundTag}>
              {round.boss ? <BossIcon size={iconSize.sm} aria-hidden="true" /> : <RoundIcon size={iconSize.sm} aria-hidden="true" />} Manche {r + 1}/{rounds.length} · {round.title}
            </span>
            <span className={s.lives} aria-label={`${lives} ${lives === 1 ? "vie" : "vies"} sur ${DEFI_LIVES}`} data-hit={hit || undefined} key={`lives-${hit}`}>
              {Array.from({ length: DEFI_LIVES }, (_, i) => (
                <span key={i} className={s.life} data-on={i < lives || undefined}>
                  <LifeIcon size={iconSize.md} aria-hidden="true" />
                </span>
              ))}
            </span>
            <span className={s.combo} data-hot={combo >= 3 || undefined} style={{ "--combo": Math.min(combo, 8) } as CSSProperties} aria-label={`Combo ${combo}, points × ${comboMultiplier(combo)}`}>
              <StreakIcon size={iconSize.md} aria-hidden="true" /> × {comboMultiplier(Math.max(combo, 1)).toLocaleString("fr-FR")}
            </span>
            <span className={s.score} aria-live="polite">
              <strong>{fmt(points)}</strong> pts
              {gain && (
                <span key={gain.key} className={s.gain} aria-hidden="true">
                  +{gain.n}
                </span>
              )}
            </span>
          </div>
          <ol className={s.roundDots} aria-hidden="true">
            {rounds.map((x, i) => (
              <li key={x.id} data-state={i < r ? "done" : i === r ? "now" : undefined} data-boss={x.boss || undefined} />
            ))}
          </ol>
          {!screenDone && !out && (
            <span className={s.clock} key={`clock-${r}-${q}`} style={{ "--limit": `${limit}ms` } as CSSProperties} aria-hidden="true">
              <span />
            </span>
          )}
          {practice && <p className={t.meta}>Entraînement · défi du {shortDay(defi!.date)}, non noté</p>}
          {round.boss && <p className={s.bossLine}><BossIcon size={iconSize.md} aria-hidden="true" /> Question boss · points doublés</p>}

          <div className={`${s.card} motion-enter`} key={`${r}-${q}`}>
            <p className={t.meta}>{round.kind}</p>
            {round.text && (
              <blockquote className={m.readText}>
                {round.textTitle && <strong>{round.textTitle}. </strong>}
                {round.text}
              </blockquote>
            )}
            {isBoard ? (
              <MatchBoard
                questions={round.questions}
                played={played}
                picked={pickedWord}
                onPick={setPickedWord}
                onMatch={(question, meaning) => {
                  answer(question, meaning);
                  setPickedWord(null);
                }}
                locked={out}
              />
            ) : screen[0]?.type === "order" ? (
              <OrderBoard question={screen[0]} done={played[screen[0].id]} placed={placed} onPlace={setPlaced} onCheck={() => answer(screen[0], placed)} locked={out} />
            ) : screen[0] ? (
              <ChoiceBoard question={screen[0]} done={played[screen[0].id]} onChoose={(i) => answer(screen[0], i)} locked={out} />
            ) : null}
          </div>

          {(screenDone || out) && (
            <div className={`${m.row} ${s.nextRow}`}>
              {out && <p className={s.outLine}>Plus de vies : le défi s’arrête ici.</p>}
              <ControlButton variant="primary" size="row" icon={out || lastScreen ? <ScoreIcon size={iconSize.md} /> : <NextIcon size={iconSize.md} />} onClick={next}>
                {out || lastScreen ? "Voir le résultat" : "Suivant"}
              </ControlButton>
            </div>
          )}
        </div>
      )}

      {phase === "results" && (
        <div className={`${s.results} motion-enter`}>
          <p className={s.resultTitle}>{out ? "Plus de vies, mais bien joué !" : stars === 3 ? "Parfait !" : stars === 2 ? "Très bien !" : "Défi terminé"}</p>
          <div className={m.stars} aria-label={`${stars} étoiles sur 3`}>
            {[1, 2, 3].map((n) => (
              <span key={n} className={`${m.star} ${s.landStar}`} data-on={n <= stars || undefined} style={{ "--motion-order": n } as CSSProperties}>
                <RatingIcon size={iconSize.xl} aria-hidden="true" />
              </span>
            ))}
          </div>
          <p className={s.bigScore}>
            <strong>
              <CountUp value={points} />
            </strong>{" "}
            points
          </p>
          {!practice && record && record.points > record.best && record.best > 0 && <Badge icon={<ScoreIcon size={iconSize.sm} />}>Nouveau record !</Badge>}
          {(practice || !record) && best > 0 && <p className={t.meta}>Record : {fmt(best)} points</p>}
          <div className={m.resultStats}>
            <StatTile icon={<CorrectIcon size={iconSize.lg} />} value={`${right} / ${total}`} label="bonnes réponses" tone="flag-1" />
            <StatTile icon={<StreakIcon size={iconSize.lg} />} value={`× ${bestCombo}`} label="meilleur combo" tone="flag-3" order={1} />
            <StatTile icon={<LifeIcon size={iconSize.lg} />} value={Math.max(0, lives)} label={lives === 1 ? "vie restante" : "vies restantes"} tone="violet" order={2} />
          </div>
          {questions.some((x) => played[x.id] && !played[x.id].right) && (
            <ul className={m.missedList} aria-label="À revoir">
              {questions
                .filter((x) => played[x.id] && !played[x.id].right)
                .map((x) => (
                  <li key={x.id}>
                    <RevisionIcon size={iconSize.sm} aria-hidden="true" /> {x.type === "order" ? x.solution!.join(" ") : x.type === "truefalse" ? x.prompt.split(" = ")[0] : x.prompt}
                    {x.type !== "order" && x.type !== "truefalse" && ` · ${x.choices[x.answer]}`}
                  </li>
                ))}
            </ul>
          )}
          <p className={t.meta}>{practice ? "Entraînement terminé, non noté." : "Aujourd’hui compte dans la série. Les mots manqués reviennent dans Révision."}</p>
          <div className={m.row}>
            <ControlButton variant="secondary" size="row" icon={<RestartIcon size={iconSize.md} />} onClick={() => void begin(defi?.date || today)}>
              Rejouer pour s’entraîner
            </ControlButton>
            <ControlButton variant="quiet" size="row" icon={<BackIcon size={iconSize.md} />} onClick={() => setPhase("intro")}>
              Retour au début
            </ControlButton>
          </div>
        </div>
      )}
    </Surface>
  );
}

function ChoiceBoard({ question, done, onChoose, locked }: { question: DefiQuestion; done?: Played; onChoose: (i: number) => void; locked: boolean }) {
  const tf = question.type === "truefalse";
  return (
    <>
      <p className={tf ? s.tfPrompt : `${m.prompt} ${s.bigPrompt}`} data-long={question.prompt.length > 70 || undefined}>
        {question.detail && <span className={m.promptTag}>{question.detail}</span>}
        {question.prompt}
      </p>
      <div className={tf ? s.tfChoices : m.choices} role="group" aria-label="Réponses">
        {question.choices.map((c, i) => {
          const state = !done ? undefined : i === question.answer ? "right" : done.a === i ? "wrong" : "idle";
          return (
            <SurfaceButton
              key={`${i}-${c}`}
              className={`${m.choice} ${tf ? s.tfChoice : ""} motion-enter`}
              style={{ "--motion-order": i } as CSSProperties}
              data-state={state}
              aria-disabled={!!done || locked}
              onClick={() => !done && !locked && onChoose(i)}
            >
              <span className={s.key} aria-hidden="true">
                {i + 1}
              </span>
              <span className={s.choiceText}>{c}</span>
              {state === "right" && <CorrectIcon size={iconSize.md} aria-label="Bonne réponse" />}
              {state === "wrong" && <WrongIcon size={iconSize.md} aria-label="Mauvaise réponse" />}
            </SurfaceButton>
          );
        })}
      </div>
      {done && done.a === -1 && <p className={s.timeUp}>Temps écoulé.</p>}
    </>
  );
}

/** Paires: pick a word, then its meaning. One try per word; a miss shows the right meaning. */
function MatchBoard({
  questions,
  played,
  picked,
  onPick,
  onMatch,
  locked,
}: {
  questions: DefiQuestion[];
  played: Record<string, Played>;
  picked: string | null;
  onPick: (id: string | null) => void;
  onMatch: (question: DefiQuestion, meaning: number) => void;
  locked: boolean;
}) {
  const board = questions[0].choices;
  const used = new Map<number, "right" | "wrong">();
  for (const x of questions) if (played[x.id]) used.set(x.answer, played[x.id].right ? "right" : "wrong");
  const current = questions.find((x) => x.id === picked);
  return (
    <div className={s.pairs}>
      <div className={s.pairCol} role="group" aria-label="Mots">
        {questions.map((x, i) => {
          const done = played[x.id];
          return (
            <SurfaceButton
              key={x.id}
              className={`${s.pair} motion-enter`}
              style={{ "--motion-order": i } as CSSProperties}
              data-state={done ? (done.right ? "right" : "wrong") : picked === x.id ? "picked" : undefined}
              aria-pressed={picked === x.id}
              aria-disabled={!!done || locked}
              onClick={() => !done && !locked && onPick(picked === x.id ? null : x.id)}
            >
              {x.prompt}
              {done && !done.right && <span className={s.pairFix}>{board[x.answer]}</span>}
            </SurfaceButton>
          );
        })}
      </div>
      <div className={s.pairCol} role="group" aria-label="Sens">
        {board.map((meaning, i) => {
          const state = used.get(i);
          return (
            <SurfaceButton
              key={`${i}-${meaning}`}
              className={`${s.pair} motion-enter`}
              style={{ "--motion-order": i + 2 } as CSSProperties}
              data-state={state}
              data-ready={(!!current && !state) || undefined}
              aria-disabled={!current || !!state || locked}
              onClick={() => current && !state && !locked && onMatch(current, i)}
            >
              {meaning}
            </SurfaceButton>
          );
        })}
      </div>
      <p className={`${t.meta} ${s.pairHint}`}>{current ? `Choisissez le sens de ${current.prompt}.` : "Touchez un mot, puis son sens."}</p>
    </div>
  );
}

/** Dans l'ordre: tap the words in order to build the sentence; tap a placed word to take it back. */
function OrderBoard({
  question,
  done,
  placed,
  onPlace,
  onCheck,
  locked,
}: {
  question: DefiQuestion;
  done?: Played;
  placed: number[];
  onPlace: (next: number[]) => void;
  onCheck: () => void;
  locked: boolean;
}) {
  const shown = done && Array.isArray(done.a) ? done.a : placed;
  return (
    <>
      <p className={`${m.prompt} ${s.bigPrompt}`}>
        {question.detail && <span className={m.promptTag}>{question.detail}</span>}
        {question.prompt}
      </p>
      <div className={s.sentence} data-state={done ? (done.right ? "right" : "wrong") : undefined} aria-label="Votre phrase">
        {shown.length === 0 && <span className={t.meta}>Touchez les mots dans l’ordre.</span>}
        {shown.map((i, n) => (
          <SurfaceButton key={`${i}-${n}`} className={`${s.token} ${s.tokenPlaced}`} aria-disabled={!!done || locked} onClick={() => !done && !locked && onPlace(placed.filter((_, k) => k !== n))}>
            {question.choices[i]}
          </SurfaceButton>
        ))}
      </div>
      {!done && (
        <div className={s.tokens} role="group" aria-label="Mots à placer">
          {question.choices.map((word, i) =>
            placed.includes(i) ? (
              <span key={`${i}-${word}`} className={s.tokenGap} aria-hidden="true">
                {word}
              </span>
            ) : (
              <SurfaceButton key={`${i}-${word}`} className={`${s.token} motion-enter`} style={{ "--motion-order": i } as CSSProperties} aria-disabled={locked} onClick={() => !locked && onPlace([...placed, i])}>
                {word}
              </SurfaceButton>
            ),
          )}
        </div>
      )}
      {!done && (
        <div className={m.row}>
          <ControlButton variant="primary" size="row" icon={<CorrectIcon size={iconSize.md} />} disabled={placed.length !== question.choices.length || locked} onClick={onCheck}>
            Valider la phrase
          </ControlButton>
        </div>
      )}
      {done && !done.right && (
        <p className={s.timeUp}>
          {done.a === -1 ? "Temps écoulé. " : ""}La phrase : {question.solution!.join(" ")}
        </p>
      )}
    </>
  );
}

function DefiCalendar({ overview, gridStart, selected, onSelect }: { overview: GameOverview; gridStart: string; selected: string | null; onSelect: (date: string) => void }) {
  const today = overview.today;
  return (
    <aside className={m.defiSide} aria-label="Calendrier des défis">
      <p className={m.sideTitle}>
        <MonthIcon size={iconSize.md} aria-hidden="true" /> {MONTH_LONG[Number(today.slice(5, 7)) - 1]}
      </p>
      <div className={m.miniCal}>
        {WEEKDAYS.map((d) => (
          <span key={d} className={m.calHead}>
            {d.charAt(0)}
          </span>
        ))}
        {Array.from({ length: 42 }, (_, i) => {
          const date = addDays(gridStart, i);
          if (date.slice(0, 7) !== today.slice(0, 7)) return <span key={date} />;
          const value = overview.defi.played[date];
          const label = `${shortDay(date)} : ${value ? `${value} ${value === 1 ? "étoile" : "étoiles"}` : date === today ? "aujourd’hui" : date > today ? "à venir" : "pas joué"}`;
          return date <= today && date >= overview.launch ? (
            <SurfaceButton
              key={date}
              className={m.miniDay}
              data-stars={value || undefined}
              data-today={date === today || undefined}
              data-selected={date === selected || undefined}
              aria-pressed={date === selected}
              aria-label={`${label}, voir le résultat`}
              onClick={() => onSelect(date)}
            >
              <span>{dayNum(date)}</span>
              {value ? (
                <span className={m.miniStars} aria-hidden="true">
                  {Array.from({ length: value }, (_, n) => (
                    <RatingIcon key={n} size={iconSize.xs} />
                  ))}
                </span>
              ) : null}
            </SurfaceButton>
          ) : (
            <span key={date} className={m.miniDay} data-today={date === today || undefined} aria-label={label}>
              <span>{dayNum(date)}</span>
            </span>
          );
        })}
      </div>
    </aside>
  );
}

/** The picked day's scored result, with the record marked, and a practice replay of that day. */
function DayResult({ overview, date, onReplay }: { overview: GameOverview; date: string | null; onReplay: (date: string) => void }) {
  const { results, best, bestDate } = overview.defi;
  if (!date) return <p className={t.meta}>Touchez un jour du calendrier pour voir son résultat.</p>;
  const day = results[date];
  const isToday = date === overview.today;
  return (
    <section className={`${s.dayResult} motion-enter`} key={date} aria-label={`Résultat du ${shortDay(date)}`}>
      <p className={s.dayResultHead}>
        <strong>{isToday ? "Aujourd’hui" : shortDay(date)}</strong>
        {day && date === bestDate && <Badge icon={<ScoreIcon size={iconSize.sm} />}>Record</Badge>}
      </p>
      {day ? (
        <>
          <span className={s.dayStars} aria-label={`${day.stars} sur 3 étoiles`}>
            {Array.from({ length: 3 }, (_, n) => (
              <RatingIcon key={n} size={iconSize.md} data-on={n < day.stars || undefined} aria-hidden="true" />
            ))}
          </span>
          <dl className={s.dayStats}>
            <div>
              <dt>Points</dt>
              <dd>{fmt(day.points)}</dd>
            </div>
            <div>
              <dt>Bonnes réponses</dt>
              <dd>
                {day.right}/{day.total}
              </dd>
            </div>
            <div>
              <dt>Meilleur combo</dt>
              <dd>× {day.bestCombo}</dd>
            </div>
          </dl>
          {best > 0 && date !== bestDate && <p className={t.meta}>Record : {fmt(best)} points{bestDate ? `, le ${shortDay(bestDate)}` : ""}.</p>}
        </>
      ) : (
        <p className={t.meta}>{isToday ? "Pas encore joué aujourd’hui." : "Pas joué ce jour-là."}</p>
      )}
      {!isToday && (
        <>
          <ControlButton size="row" icon={<RestartIcon size={iconSize.md} />} onClick={() => onReplay(date)}>
            Rejouer ce jour
          </ControlButton>
          <p className={t.meta}>Un nouvel essai est un entraînement : le score gardé ne change pas.</p>
        </>
      )}
    </section>
  );
}
