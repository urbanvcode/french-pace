// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useMemo, useState, type CSSProperties } from "react";
import Badge from "@/components/ui/Badge";
import Chip from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import PageWash from "@/components/ui/PageWash";
import RingMeter from "@/components/ui/RingMeter";
import SectionHeading from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Toggle from "@/components/ui/Toggle";
import { ProgressBar } from "@/components/ui/Progress";
import {
  ActivityIcon,
  BackIcon,
  CancelIcon,
  ConversationIcon,
  CorrectIcon,
  DateIcon,
  EditIcon,
  ExamIcon,
  GoIcon,
  JokerIcon,
  ListenIcon,
  LockedIcon,
  MissionIcon,
  MonthIcon,
  NextIcon,
  RatingIcon,
  ReadingSheetIcon,
  RecordIcon,
  RestDayIcon,
  RestartIcon,
  RevisionIcon,
  RuleIcon,
  SavedWordIcon,
  StreakIcon,
  ThemesIcon,
  WeekIcon,
  WrongIcon,
  iconSize,
} from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import FlameMascot from "@/components/game/FlameMascot";
import BadgeMedal from "@/components/game/BadgeMedal";
import Dialog from "@/components/ui/Dialog";
import { Confetti, StatTile } from "@/components/game/GameBits";
import { WEEKDAYS, addDays, dateOrdinal } from "@/lib/schedule/planner";
import {
  CAL_DAYS,
  CAL_START,
  DEFI_MONTH,
  DEFI_STREAK,
  FAMILIES,
  FREE_MAX,
  LEVEL_NAMES,
  PROTECT_BACK_DAYS,
  ROUNDS,
  START_STATES,
  THEME,
  THEMES,
  TODAY,
  WEEKS_PAST,
  WEEK_NOW,
  WEEK_TARGET,
  badgeLevel,
  type BadgeFamily,
  type BadgeLevel,
  type CalState,
  type SampleBadge,
  type Round,
} from "./sample-data";
import s from "./page.module.css";

const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const dayNum = (date: string) => Number(date.slice(8));
const monthOf = (date: string) => MONTHS[Number(date.slice(5, 7)) - 1];
const STATE_NAMES: Record<CalState, string> = {
  done: "compté",
  shield: "protégé par un bouclier",
  booked: "réservé avec un bouclier",
  rest: "repos",
  missed: "manqué",
  today: "aujourd’hui",
  later: "à venir",
};

/** The run as the engine would count it: done days add, shields, bookings and rest keep it, a miss resets. */
function countRun(states: Record<string, CalState>, todayDone: boolean) {
  let run = 0;
  let best = 0;
  for (let i = 0; i < CAL_DAYS; i++) {
    const date = addDays(CAL_START, i);
    if (date > TODAY) break;
    const state = states[date];
    if (state === "done" || (state === "today" && todayDone)) run++;
    else if (state === "missed") run = 0;
    best = Math.max(best, run);
  }
  return { run, best: Math.max(best, 23) };
}

/**
 * Sample for the gamification plan (8 Dec 2026, private/docs/plans/gamification.md): the Ma série page with
 * Boucliers, the month calendar, the weekly ring, the Défi du jour and the badge shelf. Every state
 * can be tried here. Nothing reads or saves the learner's data.
 */
export default function MaSerieSample() {
  const [states, setStates] = useState<Record<string, CalState>>(START_STATES);
  const [free, setFree] = useState(3);
  const [earned, setEarned] = useState(1);
  const [auto, setAuto] = useState(true);
  const [picked, setPicked] = useState<string | null>("2026-12-07");
  const [todayDone, setTodayDone] = useState(false);
  const [burst, setBurst] = useState(0);
  const { run, best } = countRun(states, todayDone);

  const pickedState = picked ? states[picked] || (picked > TODAY ? "later" : "missed") : null;
  const tooOld = !!picked && dateOrdinal(TODAY) - dateOrdinal(picked) > PROTECT_BACK_DAYS;
  const stock = free + earned;
  const spend = () => (earned > 0 ? setEarned(earned - 1) : setFree(free - 1));
  const setDay = (date: string, state: CalState) => setStates((all) => ({ ...all, [date]: state }));

  return (
    <div className={s.page}>
      <PageWash />
      <header className={s.head}>
        <SectionHeading as="span" icon={StreakIcon} tone="flag-1">
          Échantillon · rien n’est enregistré
        </SectionHeading>
        <h1 className={t.pageTitle}>Ma série</h1>
        <p className={t.meta}>Ouverte en touchant la série sur l’accueil. Essayez chaque partie : les jours, les boucliers, le défi, les badges.</p>
      </header>

      {/* 1 · The lead: the flame and the three numbers */}
      <Surface as="section" material="panel" padding="none" className={`${s.section} ${s.hero}`} aria-label="Votre série">
        <div className={s.heroFlame}>
          <Confetti trigger={burst} />
          <FlameMascot days={Math.max(run, 1)} mood={todayDone ? "cheer" : run === 0 ? "worried" : "happy"} size={112} />
        </div>
        <div className={s.heroText}>
          <p className={s.bigCount}>
            <strong>{run}</strong> {run === 1 ? "jour" : "jours"} d’affilée
          </p>
          <p className={t.meta}>
            {todayDone
              ? "Aujourd’hui compte. À demain !"
              : run === 0
                ? "Hier est manqué. Protégez-le avec un bouclier, puis faites 20 minutes ou le défi aujourd’hui."
                : "20 minutes de français ou le défi du jour, et aujourd’hui compte."}
          </p>
          <div className={s.row}>
            <ControlButton
              variant="primary"
              size="row"
              icon={<CorrectIcon size={iconSize.md} />}
              disabled={todayDone}
              onClick={() => {
                setTodayDone(true);
                setBurst(Date.now());
              }}
            >
              Faire compter aujourd’hui
            </ControlButton>
            <ControlButton variant="secondary" size="row" icon={<RestartIcon size={iconSize.md} />} onClick={() => {
                setStates(START_STATES);
                setFree(3);
                setEarned(1);
                setTodayDone(false);
                setPicked("2026-12-07");
              }}>
              Remettre l’échantillon
            </ControlButton>
          </div>
        </div>
        <div className={s.heroStats}>
          <StatTile icon={<StreakIcon size={iconSize.lg} />} value={`${best} j`} label="meilleure série" tone="flag-3" order={0} />
          <StatTile icon={<MonthIcon size={iconSize.lg} />} value="146" label="jours étudiés" tone="flag-1" order={1} />
          <StatTile icon={<JokerIcon size={iconSize.lg} />} value={stock} label={stock === 1 ? "bouclier" : "boucliers"} tone="violet" order={2} />
        </div>
      </Surface>

      {/* 2 · Boucliers and the month */}
      <Surface as="section" material="panel" padding="none" className={s.section} aria-label="Boucliers et calendrier">
        <h2 className={s.blockTitle}>
          <JokerIcon size={iconSize.lg} className={s.titleIcon} aria-hidden="true" /> Boucliers
        </h2>
        <div className={s.shieldRow}>
          <div className={s.shieldStock} aria-label={`${free} boucliers offerts sur ${FREE_MAX}, ${earned} gagné`}>
            {Array.from({ length: FREE_MAX }, (_, i) => (
              <span key={i} className={s.shieldPip} data-full={i < free || undefined}>
                <JokerIcon size={iconSize.md} aria-hidden="true" />
              </span>
            ))}
            <span className={s.stockSep} aria-hidden="true" />
            {Array.from({ length: 2 }, (_, i) => (
              <span key={i} className={s.shieldPip} data-full={i < earned || undefined} data-kind="earned">
                <JokerIcon size={iconSize.md} aria-hidden="true" />
              </span>
            ))}
          </div>
          <div className={s.shieldText}>
            <strong>{free} offerts</strong>
            <span className={t.meta}> · remis à 5 le 1er janvier</span>
            <br />
            <strong>{earned} gagné</strong>
            <span className={t.meta}> · un tous les 7 jours de série, 2 au plus</span>
          </div>
          <Toggle
            layout="row"
            className={s.autoToggle}
            checked={auto}
            onChange={(e) => setAuto(e.target.checked)}
            label="Protéger automatiquement"
            hint="Un jour manqué sans réservation utilise un bouclier tout seul, les gagnés d’abord."
          />
        </div>

        <div className={s.calendarWrap}>
          <div className={s.calendar} role="grid" aria-label="Calendrier de la série">
            {WEEKDAYS.map((d) => (
              <span key={d} className={s.calHead} role="columnheader">
                {d.slice(0, 3)}
              </span>
            ))}
            {Array.from({ length: CAL_DAYS }, (_, i) => {
              const date = addDays(CAL_START, i);
              const state: CalState = states[date] || (date > TODAY ? "later" : "missed");
              const first = dayNum(date) === 1 || i === 0;
              const label = `${dayNum(date)} ${monthOf(date)} : ${STATE_NAMES[state]}`;
              const inner = (
                <>
                  <span className={s.calNum}>
                    {dayNum(date)}
                    {first && <span className={s.calMonth}> {monthOf(date)}</span>}
                  </span>
                  <span className={s.calMark} aria-hidden="true">
                    {state === "done" || (state === "today" && todayDone) ? (
                      <StreakIcon size={iconSize.sm} />
                    ) : state === "shield" || state === "booked" ? (
                      <JokerIcon size={iconSize.sm} />
                    ) : state === "rest" ? (
                      <RestDayIcon size={iconSize.sm} />
                    ) : null}
                  </span>
                </>
              );
              const canPick = state !== "done" && state !== "rest" && state !== "today";
              return canPick ? (
                <SurfaceButton
                  key={date}
                  className={s.calDay}
                  data-state={state}
                  data-picked={picked === date || undefined}
                  aria-label={label}
                  aria-pressed={picked === date}
                  onClick={() => setPicked(date)}
                >
                  {inner}
                </SurfaceButton>
              ) : (
                <span key={date} className={s.calDay} data-state={todayDone && state === "today" ? "done" : state} data-today={state === "today" || undefined} role="gridcell" aria-label={label}>
                  {inner}
                </span>
              );
            })}
          </div>

          <div className={s.dayPanel} aria-live="polite">
            {!picked || !pickedState ? (
              <p className={t.meta}>Touchez un jour manqué pour le protéger, ou un jour à venir pour le réserver.</p>
            ) : (
              <>
                <p className={s.dayTitle}>
                  <DateIcon size={iconSize.md} aria-hidden="true" /> {dayNum(picked)} {monthOf(picked)}
                </p>
                {pickedState === "missed" && tooOld && (
                  <p className={s.dayNote}>
                    <LockedIcon size={iconSize.sm} aria-hidden="true" /> Plus de {PROTECT_BACK_DAYS} jours : ce jour ne peut plus être protégé.
                  </p>
                )}
                {pickedState === "missed" && !tooOld && (
                  <>
                    <p className={t.meta}>Manqué. Un bouclier le protège et recolle votre série.</p>
                    <ControlButton
                      variant="primary"
                      size="row"
                      icon={<JokerIcon size={iconSize.md} />}
                      disabled={stock === 0}
                      onClick={() => {
                        spend();
                        setDay(picked, "shield");
                        setBurst(Date.now());
                      }}
                    >
                      Protéger ce jour
                    </ControlButton>
                  </>
                )}
                {pickedState === "shield" && <p className={t.meta}>Protégé par un bouclier. Votre série continue.</p>}
                {pickedState === "later" && (
                  <>
                    <p className={t.meta}>Un voyage, un jour chargé ? Réservez-le : il ne cassera pas la série.</p>
                    <ControlButton variant="primary" size="row" icon={<JokerIcon size={iconSize.md} />} disabled={stock === 0} onClick={() => {
                        spend();
                        setDay(picked, "booked");
                      }}>
                      Réserver ce jour
                    </ControlButton>
                  </>
                )}
                {pickedState === "booked" && (
                  <>
                    <p className={t.meta}>Réservé. Vous pouvez annuler jusqu’au jour même : le bouclier revient.</p>
                    <ControlButton variant="secondary" size="row" icon={<CancelIcon size={iconSize.md} />} onClick={() => {
                        setFree(Math.min(FREE_MAX, free + 1));
                        setDay(picked, "later");
                      }}>
                      Annuler la réservation
                    </ControlButton>
                  </>
                )}
                {stock === 0 && (pickedState === "missed" || pickedState === "later") && !tooOld && (
                  <p className={s.dayNote}>Plus de boucliers ce mois-ci. Le stock revient le 1er.</p>
                )}
              </>
            )}
            <ul className={s.legend} aria-label="Légende">
              {(["done", "shield", "booked", "rest", "missed"] as CalState[]).map((st) => (
                <li key={st}>
                  <span className={s.legendDot} data-state={st} aria-hidden="true" /> {STATE_NAMES[st]}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Surface>

      {/* 3 · The weekly ring */}
      <WeeklyRing onFull={() => setBurst(Date.now())} />

      {/* 4 · Défi du jour */}
      <Defi onFinish={() => {
          setTodayDone(true);
          setBurst(Date.now());
        }} />

      {/* 5 · Badges */}
      <Badges />
    </div>
  );
}

function WeeklyRing({ onFull }: { onFull: () => void }) {
  const [extra, setExtra] = useState(0);
  const total = WEEK_NOW.plan + WEEK_NOW.free + WEEK_NOW.defi + extra;
  const full = total >= WEEK_TARGET;
  const max = Math.max(...WEEKS_PAST.map((w) => w.minutes), WEEK_TARGET);
  return (
    <Surface as="section" material="panel" padding="none" className={s.section} aria-label="Objectif de la semaine">
      <h2 className={s.blockTitle}>
        <WeekIcon size={iconSize.lg} className={s.titleIcon} aria-hidden="true" /> Objectif de la semaine
      </h2>
      <div className={s.ringRow}>
        <RingMeter share={total / WEEK_TARGET} tone="flag-3" size="lg">
          <span className={s.ringInside}>
            <strong>{total}</strong>
            <span>/ {WEEK_TARGET} min</span>
          </span>
        </RingMeter>
        <div className={s.ringText}>
          <p className={s.ringLead}>{full ? "Anneau plein, bravo !" : `Encore ${WEEK_TARGET - total} minutes cette semaine.`}</p>
          <ul className={s.ringParts}>
            <li><ActivityIcon size={iconSize.sm} aria-hidden="true" /> Planifier <strong>{WEEK_NOW.plan + extra} min</strong></li>
            <li><ListenIcon size={iconSize.sm} aria-hidden="true" /> Français libre <strong>{WEEK_NOW.free} min</strong></li>
            <li><MissionIcon size={iconSize.sm} aria-hidden="true" /> Défi du jour <strong>{WEEK_NOW.defi} min</strong></li>
          </ul>
          <p className={t.meta}>Objectif tiré de votre programme (5 h), modifiable dans Réglages.</p>
          <div className={s.row}>
            <ControlButton variant="secondary" size="row" icon={<GoIcon size={iconSize.md} />} disabled={full} onClick={() => {
                const next = Math.min(extra + 60, WEEK_TARGET);
                setExtra(next);
                if (WEEK_NOW.plan + WEEK_NOW.free + WEEK_NOW.defi + next >= WEEK_TARGET) onFull();
              }}>
              Ajouter 1 h (essai)
            </ControlButton>
          </div>
        </div>
        <ol className={s.weeks} aria-label="Les 8 dernières semaines">
          {WEEKS_PAST.map((w, i) => (
            <li key={w.label} className={s.weekBar} data-full={w.minutes >= WEEK_TARGET || undefined}>
              <span className={s.weekTrack}>
                <span className={s.weekFill} style={{ "--share": w.minutes / max, "--motion-order": i } as CSSProperties} />
                <span className={s.weekTarget} style={{ "--share": WEEK_TARGET / max } as CSSProperties} />
              </span>
              <span className={s.weekLabel}>{w.label}</span>
            </li>
          ))}
        </ol>
      </div>
    </Surface>
  );
}

const ROUND_ICONS = { warm: SavedWordIcon, grammar: RuleIcon, listen: ListenIcon, read: ReadingSheetIcon, boss: ExamIcon };
const questionCount = ROUNDS.reduce((n, r) => n + r.questions.length, 0);

function starsFor(right: number, bestCombo: number) {
  const share = right / questionCount;
  return share >= 0.9 && bestCombo >= 5 ? 3 : share >= 0.7 ? 2 : 1;
}

function Defi({ onFinish }: { onFinish: () => void }) {
  const [phase, setPhase] = useState<"intro" | "play" | "results">("intro");
  const [r, setR] = useState(0);
  const [q, setQ] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [right, setRight] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [missed, setMissed] = useState<string[]>([]);
  const [replay, setReplay] = useState<string | null>(null);
  const round: Round = ROUNDS[r];
  const question = round.questions[q];
  const done = ROUNDS.slice(0, r).reduce((n, x) => n + x.questions.length, 0) + q + (chosen !== null ? 1 : 0);
  const stars = starsFor(right, bestCombo);

  const restart = (practice: string | null) => {
    setPhase("play");
    setR(0);
    setQ(0);
    setChosen(null);
    setRight(0);
    setCombo(0);
    setBestCombo(0);
    setMissed([]);
    setReplay(practice);
  };
  const choose = (i: number) => {
    if (chosen !== null) return;
    setChosen(i);
    if (question.choices[i].right) {
      setRight(right + 1);
      setCombo(combo + 1);
      setBestCombo(Math.max(bestCombo, combo + 1));
    } else {
      setCombo(0);
      setMissed([...missed, question.prompt]);
    }
  };
  const next = () => {
    setChosen(null);
    if (q + 1 < round.questions.length) setQ(q + 1);
    else if (r + 1 < ROUNDS.length) {
      setR(r + 1);
      setQ(0);
    } else {
      setPhase("results");
      if (!replay) onFinish();
    }
  };
  const say = (text: string) => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "fr-FR";
    window.speechSynthesis.speak(u);
  };
  const RoundIcon = ROUND_ICONS[round.icon];

  return (
    <Surface as="section" material="panel" padding="none" className={s.section} aria-label="Défi du jour">
      <div className={s.defiHead}>
        <h2 className={s.blockTitle}>
          <MissionIcon size={iconSize.lg} className={s.titleIcon} aria-hidden="true" /> Défi du jour
        </h2>
        <Badge icon={<ThemesIcon size={iconSize.sm} />}>Thème : {THEME.name}</Badge>
        <Badge icon={<StreakIcon size={iconSize.sm} />}>{DEFI_STREAK} défis d’affilée</Badge>
      </div>

      <div className={s.defiGrid}>
        <div className={s.player}>
          {phase === "intro" && (
            <div className={`${s.defiIntro} motion-enter`}>
              <p className={s.ringLead}>Environ 6 minutes · 5 manches · {questionCount} questions</p>
              <ol className={s.roundList}>
                {ROUNDS.map((x, i) => {
                  const Icon = ROUND_ICONS[x.icon];
                  return (
                    <li key={x.id} className="motion-enter" style={{ "--motion-order": i } as CSSProperties}>
                      <span className={s.roundMark}><Icon size={iconSize.md} aria-hidden="true" /></span>
                      <span>
                        <strong>{x.title}</strong>
                        <span className={t.meta}> · {x.kind}</span>
                      </span>
                    </li>
                  );
                })}
              </ol>
              <p className={t.meta}>Le terminer fait compter aujourd’hui dans la série. Une tentative notée par jour, puis rejouable pour s’entraîner.</p>
              <ControlButton variant="primary" size="row" icon={<GoIcon size={iconSize.md} />} onClick={() => restart(null)}>
                Commencer le défi
              </ControlButton>
            </div>
          )}

          {phase === "play" && (
            <div className={s.play} key={`${r}-${q}`}>
              <div className={s.playTop}>
                <span className={s.roundTag}>
                  <RoundIcon size={iconSize.sm} aria-hidden="true" /> Manche {r + 1}/5 · {round.title}
                </span>
                <span className={s.combo} data-hot={combo >= 3 || undefined} aria-label={`Combo ${combo}`}>
                  <StreakIcon size={iconSize.sm} aria-hidden="true" /> × {combo}
                </span>
              </div>
              <ProgressBar value={done} max={questionCount} label="Avancement du défi" />
              {replay && <p className={t.meta}>Entraînement · défi du {replay}, non noté</p>}
              <p className={t.meta}>{round.kind}</p>
              {round.text && <blockquote className={s.readText}>{round.text}</blockquote>}
              {round.id === "listen" && (
                <div className={s.row}>
                  <ControlButton variant="secondary" size="row" icon={<ListenIcon size={iconSize.md} />} onClick={() => say(ROUNDS[2].questions[0].say!)}>
                    Écouter le message
                  </ControlButton>
                  <span className={t.meta}>Voix du navigateur dans l’échantillon ; ElevenLabs dans l’app.</span>
                </div>
              )}
              <p className={s.prompt}>
                {question.detail && <span className={s.promptTag}>{question.detail}</span>}
                {question.prompt}
              </p>
              <div className={s.choices} role="group" aria-label="Réponses">
                {question.choices.map((c, i) => {
                  const state = chosen === null ? undefined : c.right ? "right" : chosen === i ? "wrong" : "idle";
                  return (
                    <SurfaceButton key={c.text} className={`${s.choice} motion-enter`} style={{ "--motion-order": i } as CSSProperties} data-state={state} aria-disabled={chosen !== null} onClick={() => choose(i)}>
                      <span>{c.text}</span>
                      {state === "right" && <CorrectIcon size={iconSize.md} aria-label="Bonne réponse" />}
                      {state === "wrong" && <WrongIcon size={iconSize.md} aria-label="Mauvaise réponse" />}
                    </SurfaceButton>
                  );
                })}
              </div>
              {chosen !== null && (
                <div className={s.row}>
                  <ControlButton variant="primary" size="row" icon={<NextIcon size={iconSize.md} />} onClick={next}>
                    {r === ROUNDS.length - 1 && q === round.questions.length - 1 ? "Voir le résultat" : "Suivant"}
                  </ControlButton>
                </div>
              )}
            </div>
          )}

          {phase === "results" && (
            <div className={`${s.results} motion-enter`}>
              <div className={s.stars} aria-label={`${stars} étoiles sur 3`}>
                {[1, 2, 3].map((n) => (
                  <span key={n} className={`${s.star} motion-mark`} data-on={n <= stars || undefined} style={{ "--motion-order": n } as CSSProperties}>
                    <RatingIcon size={iconSize.xl} aria-hidden="true" />
                  </span>
                ))}
              </div>
              <p className={s.bigCount}>
                <strong>{right}</strong> / {questionCount}
              </p>
              <div className={s.resultStats}>
                <StatTile icon={<StreakIcon size={iconSize.lg} />} value={`× ${bestCombo}`} label="meilleur combo" tone="flag-3" />
                <StatTile icon={<MissionIcon size={iconSize.lg} />} value={replay ? "—" : DEFI_STREAK + 1} label="défis d’affilée" tone="flag-1" order={1} />
                <StatTile icon={<RevisionIcon size={iconSize.lg} />} value={missed.length} label="à revoir" tone="violet" order={2} />
              </div>
              {missed.length > 0 && (
                <ul className={s.missedList} aria-label="Ajouté à la révision">
                  {missed.map((m) => (
                    <li key={m}>
                      <RevisionIcon size={iconSize.sm} aria-hidden="true" /> {m}
                    </li>
                  ))}
                </ul>
              )}
              <p className={t.meta}>{replay ? "Entraînement terminé, non noté." : "Aujourd’hui compte dans la série. Les erreurs vont dans Révision."}</p>
              <div className={s.row}>
                <ControlButton variant="secondary" size="row" icon={<RestartIcon size={iconSize.md} />} onClick={() => restart("8 déc.")}>
                  Rejouer pour s’entraîner
                </ControlButton>
                <ControlButton variant="quiet" size="row" icon={<BackIcon size={iconSize.md} />} onClick={() => setPhase("intro")}>
                  Retour au début
                </ControlButton>
              </div>
            </div>
          )}
        </div>

        <aside className={s.defiSide} aria-label="Calendrier des défis">
          <p className={s.sideTitle}>
            <MonthIcon size={iconSize.md} aria-hidden="true" /> Décembre
          </p>
          <div className={s.miniCal}>
            {WEEKDAYS.map((d) => (
              <span key={d} className={s.calHead}>{d.charAt(0)}</span>
            ))}
            {Array.from({ length: 35 }, (_, i) => {
              const date = addDays("2026-11-30", i);
              const inMonth = date.slice(5, 7) === "12";
              const value = DEFI_MONTH[date];
              const today = date === TODAY;
              const label = `${dayNum(date)} déc. : ${value === -1 ? "manqué" : value ? `${value} étoiles` : today ? "aujourd’hui" : "à venir"}`;
              return !inMonth ? (
                <span key={date} />
              ) : value && value > 0 ? (
                <SurfaceButton key={date} className={s.miniDay} data-stars={value} aria-label={`${label}, rejouer`} onClick={() => restart(`${dayNum(date)} déc.`)}>
                  <span>{dayNum(date)}</span>
                  <span className={s.miniStars} aria-hidden="true">{"★".repeat(value)}</span>
                </SurfaceButton>
              ) : (
                <span key={date} className={s.miniDay} data-today={today || undefined} data-missed={value === -1 || undefined} aria-label={label}>
                  <span>{dayNum(date)}</span>
                </span>
              );
            })}
          </div>
          <p className={t.meta}>Touchez un jour joué pour le rejouer (entraînement, non noté).</p>
          <p className={s.sideTitle}>
            <ThemesIcon size={iconSize.md} aria-hidden="true" /> Thèmes de la semaine
          </p>
          <div className={s.chipsWrap}>
            {THEMES.map((th, i) => (
              <Chip key={th} selected={i === 0}>{th}</Chip>
            ))}
          </div>
          <p className={t.meta}>{THEME.week}. Le défi de demain est préparé ce soir, dans la file.</p>
        </aside>
      </div>
    </Surface>
  );
}

const FAMILY_ICONS = {
  activity: ActivityIcon,
  revision: RevisionIcon,
  words: SavedWordIcon,
  streak: StreakIcon,
  defi: MissionIcon,
  speak: RecordIcon,
  grammar: RuleIcon,
  write: EditIcon,
  exam: ExamIcon,
} as Record<string, typeof ActivityIcon>;

const EARNED_ON = ["4 déc.", "2 déc.", "29 nov.", "25 nov.", "18 nov.", "11 nov."];
type Look = "medal" | "crest";
type Flat = { b: SampleBadge; family: BadgeFamily; level: BadgeLevel; goal: number; share: number };
const flatten = (): Flat[] =>
  FAMILIES.flatMap((family) =>
    family.badges.map((b) => {
      const level = badgeLevel(b);
      const goal = b.steps[Math.min(level, 2)];
      return { b, family, level, goal, share: level === 3 ? 1 : b.value / goal };
    }),
  );
const shortNumber = (n: number) => (n >= 1000 ? `${n / 1000}k` : String(n));

function Badges() {
  const [view, setView] = useState<"lead" | "all">("lead");
  const [look, setLook] = useState<Look>("medal");
  const [selected, setSelected] = useState("w-added");
  const [unlock, setUnlock] = useState(false);
  const [burst, setBurst] = useState(0);
  const all = useMemo(flatten, []);
  const earned = all.filter((x) => x.level > 0);
  const showcase = [...earned].sort((a, z) => z.level - a.level || z.share - a.share).slice(0, 3);
  const nextUp = all.filter((x) => x.level < 3).sort((a, z) => z.share - a.share).slice(0, 3);
  const pick = all.find((x) => x.b.id === selected) || all[0];
  const iconOf = (f: BadgeFamily) => FAMILY_ICONS[f.icon];
  const levelsEarned = all.reduce((n, x) => n + x.level, 0);

  return (
    <Surface as="section" material="panel" padding="none" className={s.section} aria-label="Badges">
      <div className={s.defiHead}>
        <h2 className={s.blockTitle}>
          <RatingIcon size={iconSize.lg} className={s.titleIcon} aria-hidden="true" /> Badges
        </h2>
        <span className={t.meta}>
          {levelsEarned} niveaux gagnés sur {all.length * 3}
        </span>
        <div className={s.badgeControls}>
          <div className={s.chipsWrap} role="group" aria-label="Style des badges (échantillon)">
            <Chip selected={look === "medal"} onClick={() => setLook("medal")}>A · Médailles</Chip>
            <Chip selected={look === "crest"} onClick={() => setLook("crest")}>B · Écussons</Chip>
          </div>
        </div>
      </div>

      {/* The showcase: your best, big */}
      <div className={s.showcase}>
        <Confetti trigger={burst} />
        {showcase.map((x, i) => (
          <SurfaceButton key={x.b.id} className={`${s.showItem} motion-enter`} style={{ "--motion-order": i } as CSSProperties} onClick={() => setSelected(x.b.id)}>
            <BadgeMedal icon={iconOf(x.family)} level={x.level} look={look} size="lg" value={shortNumber(x.b.steps[x.level - 1])} label={x.b.name} />
            <strong>{x.b.name}</strong>
            <span className={s.levelWord} data-level={x.level}>{LEVEL_NAMES[x.level]}</span>
            <span className={t.meta}>Gagné le {EARNED_ON[i]}</span>
          </SurfaceButton>
        ))}
      </div>

      {/* Almost there */}
      <div className={s.nextUp}>
        <p className={s.sideTitle}>Presque là</p>
        <ul className={s.nextList}>
          {nextUp.map((x) => (
            <li key={x.b.id}>
              <SurfaceButton className={s.nextItem} onClick={() => setSelected(x.b.id)}>
                <BadgeMedal icon={iconOf(x.family)} level={x.level} look={look} size="sm" progress={x.share} label={x.b.name} />
                <span className={s.nextText}>
                  <strong>{x.b.name}</strong>
                  <span className={t.meta}>
                    Plus que {x.goal - x.b.value} {x.goal - x.b.value === 1 ? x.b.unit.replace(/s$/, "") : x.b.unit} pour {LEVEL_NAMES[Math.min(x.level + 1, 3)].toLowerCase()}
                  </span>
                </span>
              </SurfaceButton>
            </li>
          ))}
        </ul>
        <ControlButton variant="secondary" size="row" icon={<GoIcon size={iconSize.md} />} onClick={() => {
            setUnlock(true);
            setBurst(Date.now());
          }}>
          Voir un badge se débloquer
        </ControlButton>
      </div>

      <div className={s.cabinet}>
        <div className={s.cabinetList}>
          <div className={s.chipsWrap} role="group" aria-label="Familles">
            <Chip selected={view === "lead"} onClick={() => setView("lead")}>Ce que vous utilisez</Chip>
            <Chip selected={view === "all"} onClick={() => setView("all")}>Toutes les familles</Chip>
          </div>
          {FAMILIES.filter((f) => view === "all" || f.lead).map((f) => {
            const Icon = iconOf(f);
            return (
              <div key={f.id} className={s.family}>
                <p className={s.familyTitle}>
                  <span className={s.roundMark}><Icon size={iconSize.md} aria-hidden="true" /></span> {f.name}
                </p>
                <ul className={s.shelf}>
                  {all
                    .filter((x) => x.family.id === f.id)
                    .map((x, i) => (
                      <li key={x.b.id} className="motion-enter" style={{ "--motion-order": i } as CSSProperties}>
                        <SurfaceButton className={s.shelfItem} data-picked={selected === x.b.id || undefined} aria-pressed={selected === x.b.id} onClick={() => setSelected(x.b.id)}>
                          <BadgeMedal icon={Icon} level={x.level} look={look} size="md" progress={x.level < 3 ? x.share : undefined} value={x.level ? shortNumber(x.b.steps[x.level - 1]) : undefined} label={x.b.name} />
                          <strong>{x.b.name}</strong>
                          <span className={s.levelWord} data-level={x.level}>{LEVEL_NAMES[x.level]}</span>
                        </SurfaceButton>
                      </li>
                    ))}
                </ul>
              </div>
            );
          })}
        </div>

        {/* The picked badge, in detail */}
        <aside className={s.detail} aria-live="polite" aria-label="Détail du badge">
          <BadgeMedal key={`${pick.b.id}-${look}`} icon={iconOf(pick.family)} level={pick.level} look={look} size="xl" progress={pick.level < 3 ? pick.share : undefined} value={pick.level ? shortNumber(pick.b.steps[pick.level - 1]) : undefined} label={pick.b.name} arrive />
          <p className={s.detailName}>{pick.b.name}</p>
          <p className={t.meta}>{pick.b.what}</p>
          <ol className={s.tiers}>
            {pick.b.steps.map((step, i) => {
              const tier = (i + 1) as BadgeLevel;
              const got = pick.level >= tier;
              return (
                <li key={step} data-got={got || undefined}>
                  <BadgeMedal icon={iconOf(pick.family)} level={got ? tier : 0} look={look} size="sm" label={`${pick.b.name} ${LEVEL_NAMES[tier]}`} />
                  <span className={s.tierText}>
                    <strong>{LEVEL_NAMES[tier]}</strong>
                    <span className={t.meta}>
                      {step} {pick.b.unit}
                    </span>
                  </span>
                  <span className={s.tierState}>
                    {got ? (
                      <>
                        <CorrectIcon size={iconSize.sm} aria-hidden="true" /> {EARNED_ON[i + 1]}
                      </>
                    ) : tier === pick.level + 1 ? (
                      `encore ${step - pick.b.value}`
                    ) : (
                      <LockedIcon size={iconSize.sm} aria-label="Verrouillé" />
                    )}
                  </span>
                </li>
              );
            })}
          </ol>
          {pick.level < 3 && <ProgressBar value={pick.b.value} max={pick.goal} label={`${pick.b.name} : ${pick.b.value} sur ${pick.goal}`} />}
        </aside>
      </div>

      <p className={t.meta}>
        <ConversationIcon size={iconSize.sm} aria-hidden="true" /> Les badges commencent à zéro le jour du lancement. Chiffres de l’échantillon inventés.
      </p>

      <Dialog
        open={unlock}
        onClose={() => setUnlock(false)}
        title="Nouveau badge !"
        size="small"
        closeButton
        actions={
          <ControlButton variant="primary" icon={<CorrectIcon size={iconSize.md} />} onClick={() => setUnlock(false)}>
            Super
          </ControlButton>
        }
      >
        <div className={s.unlockBody}>
          {unlock && <BadgeMedal icon={SavedWordIcon} level={1} look={look} size="xl" value="100" label="Collectionneur, bronze" arrive />}
          <p className={s.detailName}>Collectionneur · Bronze</p>
          <p className={t.meta}>100 mots ajoutés à votre collection. Prochain palier : argent, à 500 mots.</p>
        </div>
      </Dialog>
    </Surface>
  );
}
