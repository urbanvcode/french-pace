"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import Badge from "@/components/ui/Badge";
import ControlButton from "@/components/ui/ControlButton";
import Dialog from "@/components/ui/Dialog";
import PageWash from "@/components/ui/PageWash";
import RingMeter from "@/components/ui/RingMeter";
import SectionHeading from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Toggle from "@/components/ui/Toggle";
import { ProgressBar } from "@/components/ui/Progress";
import {
  ActivityIcon,
  AddIcon,
  BackIcon,
  CancelIcon,
  CorrectIcon,
  DateIcon,
  ExamIcon,
  GoIcon,
  ListenIcon,
  LockedIcon,
  MissionIcon,
  MonthIcon,
  NextIcon,
  RatingIcon,
  ReadingSheetIcon,
  RemoveIcon,
  RestDayIcon,
  RestartIcon,
  RevisionIcon,
  RuleIcon,
  SavedWordIcon,
  ShieldIcon,
  StreakIcon,
  ThemesIcon,
  WeekIcon,
  WrongIcon,
  iconSize,
} from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import FlameMascot from "@/components/game/FlameMascot";
import BadgeCard, { BadgeFace, TIER_NAMES, type BadgeTier } from "@/components/game/BadgeCard";
import { Confetti, StatTile } from "@/components/game/GameBits";
import { ALL_BADGES, BADGE_FAMILIES } from "@/lib/badges/catalogue";
import { starsFor } from "@/lib/defi-rules";
import { WEEKDAYS, addDays, weekStart } from "@/lib/schedule/planner";
import { FREE_SHIELDS, JOKER_MAX, PROTECT_BACK_DAYS, type StreakDayState, type StreakSummary } from "@/lib/streak/engine";
import type { GameOverview } from "@/lib/server/game-progress";
import type { Defi, DefiRound } from "@/lib/server/defi";
import s from "./MaSerie.module.css";

const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const MONTH_LONG = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const dayNum = (date: string) => Number(date.slice(8));
const monthOf = (date: string) => MONTHS[Number(date.slice(5, 7)) - 1];
const shortDay = (date: string) => `${dayNum(date)} ${monthOf(date)}`;

/** The calendar's look for each engine state. */
type CalState = "done" | "shield" | "booked" | "rest" | "missed" | "today" | "later" | "none";
const calState = (state: StreakDayState | undefined, date: string, today: string): CalState => {
  switch (state) {
    case "done":
    case "today-done":
      return "done";
    case "joker":
      return "shield";
    case "booked":
      return "booked";
    case "rest":
      return "rest";
    case "missed":
      return "missed";
    case "today":
      return "today";
    default:
      return date > today ? "later" : date === today ? "today" : "none";
  }
};
const STATE_NAMES: Record<CalState, string> = {
  done: "compté",
  shield: "protégé par un Bouclier",
  booked: "réservé avec un Bouclier",
  rest: "repos",
  missed: "manqué",
  today: "aujourd’hui",
  later: "à venir",
  none: "avant la série",
};

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || "Une erreur est survenue.");
  return data as T;
}

/**
 * Ma série (8 Dec 2026, docs/plans/gamification.md), opened from the streak pill: the streak and its
 * Boucliers on a calendar, the weekly goal ring, the Défi du jour and the badge wall.
 */
export default function MaSerie() {
  const [data, setData] = useState<GameOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [burst, setBurst] = useState(0);
  const [unlocked, setUnlocked] = useState<GameOverview["unlocked"]>([]);
  const defiRef = useRef<HTMLElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/streak/game", { cache: "no-store" });
      if (!res.ok) throw new Error("Impossible de charger votre série.");
      const next = (await res.json()) as GameOverview;
      setData(next);
      if (next.unlocked.length) {
        setUnlocked(next.unlocked);
        setBurst(Date.now());
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible de charger votre série.");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  if (!data)
    return (
      <div className={s.page}>
        <PageWash />
        <header className={s.head}>
          <h1 className={t.pageTitle}>Ma série</h1>
          <p className={t.meta}>{error || "Chargement…"}</p>
        </header>
      </div>
    );

  const { streak } = data;
  const stock = streak.freeShields + streak.jokers;
  const todayCounts = streak.todayCounted;

  return (
    <div className={s.page}>
      <PageWash />
      <header className={s.head}>
        <SectionHeading as="span" icon={StreakIcon} tone="flag-1">
          Série, défis et badges
        </SectionHeading>
        <h1 className={t.pageTitle}>Ma série</h1>
      </header>

      <Surface as="section" material="panel" padding="none" className={`${s.section} ${s.hero}`} aria-label="Votre série">
        <div className={s.heroFlame}>
          <Confetti trigger={burst} />
          <FlameMascot days={Math.max(streak.currentStreak, 1)} mood={todayCounts ? "cheer" : streak.currentStreak === 0 ? "worried" : "happy"} size={112} />
        </div>
        <div className={s.heroText}>
          <p className={s.bigCount}>
            <strong>{streak.currentStreak}</strong> {streak.currentStreak === 1 ? "jour" : "jours"} d’affilée
          </p>
          <p className={t.meta}>
            {todayCounts
              ? "Aujourd’hui compte. À demain !"
              : streak.protectable.length
                ? "Un jour manqué peut encore être protégé avec un Bouclier, dans le calendrier ci-dessous."
                : "20 minutes de français ou le Défi du jour, et aujourd’hui compte."}
          </p>
          {!data.defi.todayDone && (
            <div className={s.row}>
              <ControlButton variant="primary" size="row" icon={<MissionIcon size={iconSize.md} />} onClick={() => defiRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}>
                Faire le défi du jour
              </ControlButton>
            </div>
          )}
        </div>
        <div className={s.heroStats}>
          <StatTile icon={<StreakIcon size={iconSize.lg} />} value={`${streak.longestStreak} j`} label="meilleure série" tone="flag-3" order={0} />
          <StatTile icon={<MonthIcon size={iconSize.lg} />} value={streak.totalDaysStudied} label="jours étudiés" tone="flag-1" order={1} />
          <StatTile icon={<ShieldIcon size={iconSize.lg} />} value={stock} label={stock === 1 ? "Bouclier" : "Boucliers"} tone="violet" order={2} />
        </div>
      </Surface>

      <Shields
        streak={streak}
        today={data.today}
        onChange={(next, celebrate) => {
          setData({ ...data, streak: next });
          if (celebrate) setBurst(Date.now());
        }}
      />
      <WeeklyRing week={data.week} onChange={setData} />
      <section ref={defiRef} className={s.anchor} aria-label="Défi du jour">
        <DefiPanel
          overview={data}
          onScored={(next) => {
            setData(next);
            setBurst(Date.now());
            if (next.unlocked.length) setUnlocked(next.unlocked);
          }}
        />
      </section>
      <Badges overview={data} />
      <Unlocked list={unlocked} onClose={() => setUnlocked([])} />
    </div>
  );
}

function Shields({ streak, today, onChange }: { streak: StreakSummary; today: string; onChange: (next: StreakSummary, celebrate?: boolean) => void }) {
  const [picked, setPicked] = useState<string | null>(streak.protectable.at(-1) || null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const start = addDays(weekStart(today), -28);
  const stock = streak.freeShields + streak.jokers;
  const state = (date: string) => calState(streak.days[date], date, today);
  const pickedState = picked ? state(picked) : null;
  const canProtect = !!picked && streak.protectable.includes(picked);
  const canBook = !!picked && pickedState === "later" && picked <= addDays(today, 60);

  const act = async (action: "protect" | "book" | "cancel" | "auto", extra: Record<string, unknown>) => {
    setBusy(true);
    setNote(null);
    try {
      const next = await post<StreakSummary>("/api/streak/shields", { action, ...extra });
      onChange(next, action === "protect");
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Une erreur est survenue.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Surface as="section" material="panel" padding="none" className={s.section} aria-label="Boucliers et calendrier">
      <h2 className={s.blockTitle}>
        <ShieldIcon size={iconSize.lg} className={s.titleIcon} aria-hidden="true" /> Boucliers
      </h2>
      <div className={s.shieldRow}>
        <div className={s.shieldStock} aria-label={`${streak.freeShields} Boucliers offerts sur ${FREE_SHIELDS}, ${streak.jokers} gagnés`}>
          {Array.from({ length: FREE_SHIELDS }, (_, i) => (
            <span key={i} className={s.shieldPip} data-full={i < streak.freeShields || undefined}>
              <ShieldIcon size={iconSize.md} aria-hidden="true" />
            </span>
          ))}
          <span className={s.stockSep} aria-hidden="true" />
          {Array.from({ length: JOKER_MAX }, (_, i) => (
            <span key={i} className={s.shieldPip} data-full={i < streak.jokers || undefined} data-kind="earned">
              <ShieldIcon size={iconSize.md} aria-hidden="true" />
            </span>
          ))}
        </div>
        <div className={s.shieldText}>
          <strong>{streak.freeShields} offerts</strong>
          <span className={t.meta}> · remis à {FREE_SHIELDS} le {shortDay(streak.nextRefill)}</span>
          <br />
          <strong>
            {streak.jokers} {streak.jokers === 1 ? "gagné" : "gagnés"}
          </strong>
          <span className={t.meta}> · un tous les 7 jours de série, {JOKER_MAX} au plus</span>
        </div>
        <Toggle
          layout="row"
          className={s.autoToggle}
          checked={streak.autoApply}
          disabled={busy}
          onChange={(e) => void act("auto", { on: e.target.checked })}
          label="Protéger automatiquement"
          hint="Un jour manqué sans réservation utilise un Bouclier tout seul, les gagnés d’abord."
        />
      </div>

      <div className={s.calendarWrap}>
        <div className={s.calendar} role="grid" aria-label="Calendrier de la série">
          {WEEKDAYS.map((d) => (
            <span key={d} className={s.calHead} role="columnheader">
              {d}
            </span>
          ))}
          {Array.from({ length: 42 }, (_, i) => {
            const date = addDays(start, i);
            const st = state(date);
            const first = dayNum(date) === 1 || i === 0;
            const label = `${shortDay(date)} : ${STATE_NAMES[st]}`;
            const inner = (
              <>
                <span className={s.calNum}>
                  {dayNum(date)}
                  {first && <span className={s.calMonth}> {monthOf(date)}</span>}
                </span>
                <span className={s.calMark} aria-hidden="true">
                  {st === "done" ? <StreakIcon size={iconSize.sm} /> : st === "shield" || st === "booked" ? <ShieldIcon size={iconSize.sm} /> : st === "rest" ? <RestDayIcon size={iconSize.sm} /> : null}
                </span>
              </>
            );
            const canPick = st === "missed" || st === "later" || (st === "booked" && date >= today);
            return canPick ? (
              <SurfaceButton
                key={date}
                className={s.calDay}
                data-state={st}
                data-picked={picked === date || undefined}
                aria-label={label}
                aria-pressed={picked === date}
                onClick={() => {
                  setPicked(date);
                  setNote(null);
                }}
              >
                {inner}
              </SurfaceButton>
            ) : (
              <span key={date} className={s.calDay} data-state={st === "none" ? "later" : st} data-today={date === today || undefined} role="gridcell" aria-label={label}>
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
                <DateIcon size={iconSize.md} aria-hidden="true" /> {shortDay(picked)}
              </p>
              {pickedState === "missed" && !canProtect && (
                <p className={s.dayNote}>
                  <LockedIcon size={iconSize.sm} aria-hidden="true" /> Plus de {PROTECT_BACK_DAYS} jours : ce jour ne peut plus être protégé.
                </p>
              )}
              {canProtect && (
                <>
                  <p className={t.meta}>Manqué. Un Bouclier le protège et recolle votre série.</p>
                  <ControlButton variant="primary" size="row" icon={<ShieldIcon size={iconSize.md} />} disabled={stock === 0 || busy} onClick={() => void act("protect", { date: picked })}>
                    Protéger ce jour
                  </ControlButton>
                </>
              )}
              {pickedState === "shield" && <p className={t.meta}>Protégé par un Bouclier. Votre série continue.</p>}
              {pickedState === "later" && (
                <>
                  <p className={t.meta}>
                    {canBook ? "Un voyage, un jour chargé ? Réservez-le : il ne cassera pas la série." : "Ce jour est trop loin pour être réservé (deux mois au plus)."}
                  </p>
                  {canBook && (
                    <ControlButton variant="primary" size="row" icon={<ShieldIcon size={iconSize.md} />} disabled={stock === 0 || busy} onClick={() => void act("book", { date: picked })}>
                      Réserver ce jour
                    </ControlButton>
                  )}
                </>
              )}
              {pickedState === "booked" && (
                <>
                  <p className={t.meta}>Réservé. Vous pouvez annuler jusqu’au jour même : le Bouclier revient.</p>
                  <ControlButton variant="secondary" size="row" icon={<CancelIcon size={iconSize.md} />} disabled={busy} onClick={() => void act("cancel", { date: picked })}>
                    Annuler la réservation
                  </ControlButton>
                </>
              )}
              {stock === 0 && (canProtect || canBook) && <p className={s.dayNote}>Plus de Bouclier pour l’instant. Le stock revient le {shortDay(streak.nextRefill)}.</p>}
              {note && <p className={s.dayNote}>{note}</p>}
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
  );
}

function WeeklyRing({ week, onChange }: { week: GameOverview["week"]; onChange: (next: GameOverview) => void }) {
  const [busy, setBusy] = useState(false);
  const full = week.total >= week.target;
  const max = Math.max(...week.past.map((w) => w.minutes), week.target, 1);
  const setTarget = async (minutes: number | null) => {
    setBusy(true);
    try {
      onChange(await post<GameOverview>("/api/streak/game", { action: "target", minutes }));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Surface as="section" material="panel" padding="none" className={s.section} aria-label="Objectif de la semaine">
      <h2 className={s.blockTitle}>
        <WeekIcon size={iconSize.lg} className={s.titleIcon} aria-hidden="true" /> Objectif de la semaine
      </h2>
      <div className={s.ringRow}>
        <RingMeter share={Math.min(1, week.total / week.target)} tone="flag-3" size="lg">
          <span className={s.ringInside}>
            <strong>{week.total}</strong>
            <span>/ {week.target} min</span>
          </span>
        </RingMeter>
        <div className={s.ringText}>
          <p className={s.ringLead}>{full ? "Anneau plein, bravo !" : `Encore ${week.target - week.total} minutes cette semaine.`}</p>
          <ul className={s.ringParts}>
            <li>
              <ActivityIcon size={iconSize.sm} aria-hidden="true" /> Planifier <strong>{week.plan} min</strong>
            </li>
            <li>
              <ListenIcon size={iconSize.sm} aria-hidden="true" /> Français libre <strong>{week.free} min</strong>
            </li>
            <li>
              <MissionIcon size={iconSize.sm} aria-hidden="true" /> Défi du jour <strong>{week.defi} min</strong>
            </li>
          </ul>
          <p className={t.meta}>{week.fromPlan ? "Objectif tiré de votre programme." : "Objectif choisi par vous."}</p>
          <div className={s.row}>
            <ControlButton variant="icon" size="row" tooltip="30 minutes de moins" aria-label="30 minutes de moins" disabled={busy || week.target <= 30} onClick={() => void setTarget(Math.max(30, week.target - 30))}>
              <RemoveIcon size={iconSize.md} />
            </ControlButton>
            <ControlButton variant="icon" size="row" tooltip="30 minutes de plus" aria-label="30 minutes de plus" disabled={busy} onClick={() => void setTarget(Math.min(3000, week.target + 30))}>
              <AddIcon size={iconSize.md} />
            </ControlButton>
            {!week.fromPlan && (
              <ControlButton variant="secondary" size="row" icon={<RestartIcon size={iconSize.md} />} disabled={busy} onClick={() => void setTarget(null)}>
                Suivre le programme
              </ControlButton>
            )}
          </div>
        </div>
        <ol className={s.weeks} aria-label="Les 8 dernières semaines">
          {week.past.map((w, i) => (
            <li key={w.start} className={s.weekBar} data-full={w.minutes >= week.target || undefined} aria-label={`Semaine du ${w.label} : ${w.minutes} min`}>
              <span className={s.weekTrack}>
                <span className={s.weekFill} style={{ "--share": w.minutes / max, "--motion-order": i } as CSSProperties} />
                <span className={s.weekTarget} style={{ "--share": week.target / max } as CSSProperties} />
              </span>
              <span className={s.weekLabel}>{w.label}</span>
            </li>
          ))}
        </ol>
      </div>
    </Surface>
  );
}

const ROUND_ICONS: Record<DefiRound["id"], typeof SavedWordIcon> = { warm: SavedWordIcon, complete: RuleIcon, read: ReadingSheetIcon, boss: ExamIcon };

function DefiPanel({ overview, onScored }: { overview: GameOverview; onScored: (next: GameOverview) => void }) {
  const today = overview.today;
  const [defi, setDefi] = useState<Defi | null>(null);
  const [phase, setPhase] = useState<"intro" | "play" | "results">("intro");
  const [r, setR] = useState(0);
  const [q, setQ] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [missed, setMissed] = useState<string[]>([]);
  const [practice, setPractice] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(0);

  const open = useCallback(async (date: string) => {
    setError(null);
    const res = await fetch(`/api/defi?date=${date}`, { cache: "no-store" });
    const next = (await res.json()) as Defi & { error?: string };
    if (!res.ok) throw new Error(next.error || "Défi indisponible.");
    return next;
  }, []);
  useEffect(() => {
    open(today).then(setDefi, (e) => setError(e instanceof Error ? e.message : "Défi indisponible."));
  }, [open, today]);

  const rounds = defi?.rounds || [];
  const total = rounds.reduce((n, x) => n + x.questions.length, 0);
  const right = rounds.flatMap((x) => x.questions).filter((x) => answers[x.id] === x.answer).length;
  const round = rounds[r];
  const question = round?.questions[q];
  const done = rounds.slice(0, r).reduce((n, x) => n + x.questions.length, 0) + q + (chosen !== null ? 1 : 0);
  const stars = starsFor(right, total, bestCombo);

  const begin = async (date: string) => {
    try {
      const next = date === today && defi?.date === today ? defi : await open(date);
      setDefi(next);
      setPractice(date !== today || overview.defi.todayDone);
      setPhase("play");
      setR(0);
      setQ(0);
      setChosen(null);
      setAnswers({});
      setCombo(0);
      setBestCombo(0);
      setMissed([]);
      started.current = Date.now();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Défi indisponible.");
    }
  };
  const choose = (i: number) => {
    if (chosen !== null || !question) return;
    setChosen(i);
    setAnswers({ ...answers, [question.id]: i });
    if (i === question.answer) {
      setCombo(combo + 1);
      setBestCombo(Math.max(bestCombo, combo + 1));
    } else {
      setCombo(0);
      setMissed([...missed, question.prompt]);
    }
  };
  const next = async () => {
    setChosen(null);
    if (q + 1 < round.questions.length) return setQ(q + 1);
    if (r + 1 < rounds.length) {
      setR(r + 1);
      return setQ(0);
    }
    setPhase("results");
    if (!practice && defi) {
      try {
        const res = await post<{ overview: GameOverview }>("/api/defi", { date: defi.date, answers, seconds: (Date.now() - started.current) / 1000 });
        onScored(res.overview);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Le résultat n’a pas été enregistré.");
      }
    }
  };
  const RoundIcon = round ? ROUND_ICONS[round.id] : MissionIcon;
  const monthStart = `${today.slice(0, 8)}01`;
  const gridStart = weekStart(monthStart);

  return (
    <Surface as="div" material="panel" padding="none" className={s.section}>
      <div className={s.defiHead}>
        <h2 className={s.blockTitle}>
          <MissionIcon size={iconSize.lg} className={s.titleIcon} aria-hidden="true" /> Défi du jour
        </h2>
        {defi && <Badge icon={<ThemesIcon size={iconSize.sm} />}>Thème de la semaine : {defi.theme.name}</Badge>}
        {overview.defi.streak > 0 && (
          <Badge icon={<StreakIcon size={iconSize.sm} />}>
            {overview.defi.streak} {overview.defi.streak === 1 ? "défi" : "défis d’affilée"}
          </Badge>
        )}
      </div>

      <div className={s.defiGrid}>
        <div className={s.player}>
          {error && <p className={s.dayNote}>{error}</p>}
          {phase === "intro" && defi && (
            <div className={`${s.defiIntro} motion-enter`}>
              {total === 0 ? (
                <p className={t.meta}>Ajoutez quelques mots à votre collection pour que le défi puisse se préparer.</p>
              ) : (
                <>
                  <p className={s.ringLead}>
                    Environ {Math.max(3, Math.round(total * 0.6))} minutes · {rounds.length} manches · {total} questions
                  </p>
                  <ol className={s.roundList}>
                    {rounds.map((x, i) => {
                      const Icon = ROUND_ICONS[x.id];
                      return (
                        <li key={x.id} className="motion-enter" style={{ "--motion-order": i } as CSSProperties}>
                          <span className={s.roundMark}>
                            <Icon size={iconSize.md} aria-hidden="true" />
                          </span>
                          <span>
                            <strong>{x.title}</strong>
                            <span className={t.meta}> · {x.kind}</span>
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                  <p className={t.meta}>
                    {overview.defi.todayDone
                      ? `Fait aujourd’hui : ${overview.defi.played[today]} sur 3 étoiles. Vous pouvez le rejouer pour vous entraîner.`
                      : "Le terminer fait compter aujourd’hui dans la série. Une tentative notée par jour, puis rejouable pour s’entraîner."}
                  </p>
                  <ControlButton variant="primary" size="row" icon={overview.defi.todayDone ? <RestartIcon size={iconSize.md} /> : <GoIcon size={iconSize.md} />} onClick={() => void begin(today)}>
                    {overview.defi.todayDone ? "Rejouer pour s’entraîner" : "Commencer le défi"}
                  </ControlButton>
                </>
              )}
            </div>
          )}

          {phase === "play" && round && question && (
            <div className={s.play} key={`${r}-${q}`}>
              <div className={s.playTop}>
                <span className={s.roundTag}>
                  <RoundIcon size={iconSize.sm} aria-hidden="true" /> Manche {r + 1}/{rounds.length} · {round.title}
                </span>
                <span className={s.combo} data-hot={combo >= 3 || undefined} aria-label={`Combo ${combo}`}>
                  <StreakIcon size={iconSize.sm} aria-hidden="true" /> × {combo}
                </span>
              </div>
              <ProgressBar value={done} max={total} label="Avancement du défi" />
              {practice && <p className={t.meta}>Entraînement · défi du {shortDay(defi!.date)}, non noté</p>}
              <p className={t.meta}>{round.kind}</p>
              {round.text && (
                <blockquote className={s.readText}>
                  {round.textTitle && <strong>{round.textTitle}. </strong>}
                  {round.text}
                </blockquote>
              )}
              <p className={s.prompt}>
                {question.detail && <span className={s.promptTag}>{question.detail}</span>}
                {question.prompt}
              </p>
              <div className={s.choices} role="group" aria-label="Réponses">
                {question.choices.map((c, i) => {
                  const state = chosen === null ? undefined : i === question.answer ? "right" : chosen === i ? "wrong" : "idle";
                  return (
                    <SurfaceButton key={`${i}-${c}`} className={`${s.choice} motion-enter`} style={{ "--motion-order": i } as CSSProperties} data-state={state} aria-disabled={chosen !== null} onClick={() => choose(i)}>
                      <span>{c}</span>
                      {state === "right" && <CorrectIcon size={iconSize.md} aria-label="Bonne réponse" />}
                      {state === "wrong" && <WrongIcon size={iconSize.md} aria-label="Mauvaise réponse" />}
                    </SurfaceButton>
                  );
                })}
              </div>
              {chosen !== null && (
                <div className={s.row}>
                  <ControlButton variant="primary" size="row" icon={<NextIcon size={iconSize.md} />} onClick={() => void next()}>
                    {r === rounds.length - 1 && q === round.questions.length - 1 ? "Voir le résultat" : "Suivant"}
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
                <strong>{right}</strong> / {total}
              </p>
              <div className={s.resultStats}>
                <StatTile icon={<StreakIcon size={iconSize.lg} />} value={`× ${bestCombo}`} label="meilleur combo" tone="flag-3" />
                <StatTile icon={<MissionIcon size={iconSize.lg} />} value={practice ? "—" : overview.defi.streak} label="défis d’affilée" tone="flag-1" order={1} />
                <StatTile icon={<RevisionIcon size={iconSize.lg} />} value={missed.length} label="à revoir" tone="violet" order={2} />
              </div>
              {missed.length > 0 && (
                <ul className={s.missedList} aria-label="À revoir">
                  {missed.map((m) => (
                    <li key={m}>
                      <RevisionIcon size={iconSize.sm} aria-hidden="true" /> {m}
                    </li>
                  ))}
                </ul>
              )}
              <p className={t.meta}>{practice ? "Entraînement terminé, non noté." : "Aujourd’hui compte dans la série. Les mots manqués reviennent dans Révision."}</p>
              <div className={s.row}>
                <ControlButton variant="secondary" size="row" icon={<RestartIcon size={iconSize.md} />} onClick={() => void begin(defi?.date || today)}>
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
            <MonthIcon size={iconSize.md} aria-hidden="true" /> {MONTH_LONG[Number(today.slice(5, 7)) - 1]}
          </p>
          <div className={s.miniCal}>
            {WEEKDAYS.map((d) => (
              <span key={d} className={s.calHead}>
                {d.charAt(0)}
              </span>
            ))}
            {Array.from({ length: 42 }, (_, i) => {
              const date = addDays(gridStart, i);
              if (date.slice(0, 7) !== today.slice(0, 7)) return <span key={date} />;
              const value = overview.defi.played[date];
              const label = `${shortDay(date)} : ${value ? `${value} ${value === 1 ? "étoile" : "étoiles"}` : date === today ? "aujourd’hui" : date > today ? "à venir" : "pas joué"}`;
              const canReplay = date <= today && date >= overview.launch;
              return canReplay ? (
                <SurfaceButton key={date} className={s.miniDay} data-stars={value || undefined} data-today={date === today || undefined} aria-label={`${label}, jouer pour s’entraîner`} onClick={() => void begin(date)}>
                  <span>{dayNum(date)}</span>
                  {value ? (
                    <span className={s.miniStars} aria-hidden="true">
                      {Array.from({ length: value }, (_, n) => (
                        <RatingIcon key={n} size={iconSize.xs} />
                      ))}
                    </span>
                  ) : null}
                </SurfaceButton>
              ) : (
                <span key={date} className={s.miniDay} data-today={date === today || undefined} aria-label={label}>
                  <span>{dayNum(date)}</span>
                </span>
              );
            })}
          </div>
          <p className={t.meta}>Touchez un jour pour le rejouer (entraînement, non noté).</p>
        </aside>
      </div>
    </Surface>
  );
}

function Badges({ overview }: { overview: GameOverview }) {
  const states = new Map(overview.badges.map((b) => [b.id, b]));
  const earned = overview.badges.filter((b) => b.tier > 0).length;
  return (
    <>
      <header className={s.head}>
        <h2 className={s.blockTitle}>
          <RatingIcon size={iconSize.lg} className={s.titleIcon} aria-hidden="true" /> Badges
        </h2>
        <p className={t.meta}>
          {earned} sur {ALL_BADGES.length} gagnés · comptés depuis le {shortDay(overview.launch)}. Touchez un badge pour le voir en grand.
        </p>
      </header>
      {BADGE_FAMILIES.map((family) => (
        <Surface key={family.id} as="section" material="panel" padding="none" className={s.section} aria-label={family.name}>
          <h3 className={s.familyTitle}>{family.name}</h3>
          <ul className={s.wall}>
            {family.badges.map((badge, i) => {
              const st = states.get(badge.id);
              const tier = (st?.tier || 0) as BadgeTier;
              return (
                <li key={badge.id} className="motion-enter" style={{ "--motion-order": i } as CSSProperties}>
                  <BadgeCard src={`/badges/${badge.id}.webp`} name={badge.name} by={badge.by} tier={tier} steps={badge.steps} value={st?.value || 0} unit={badge.unit} dates={st?.dates || []} />
                  <strong>{badge.name}</strong>
                  <span className={s.tierLabel} data-tier={tier}>
                    {TIER_NAMES[tier]}
                  </span>
                </li>
              );
            })}
          </ul>
        </Surface>
      ))}
    </>
  );
}

/** The unlock moment: the newest tier won, large, once. */
function Unlocked({ list, onClose }: { list: GameOverview["unlocked"]; onClose: () => void }) {
  const first = list[0];
  const badge = first ? ALL_BADGES.find((b) => b.id === first.id) : undefined;
  return (
    <Dialog
      open={!!badge}
      onClose={onClose}
      title="Nouveau badge !"
      size="small"
      closeButton
      actions={
        <ControlButton variant="primary" icon={<CorrectIcon size={iconSize.md} />} onClick={onClose}>
          Super
        </ControlButton>
      }
    >
      {badge && first && (
        <div className={s.unlockBody}>
          <BadgeFace src={`/badges/${badge.id}.webp`} tier={first.tier as BadgeTier} size="12rem" />
          <p className={s.detailName}>
            {badge.name} · {TIER_NAMES[first.tier]}
          </p>
          <p className={t.meta}>
            {badge.by}
            {list.length > 1 ? ` · et ${list.length - 1} ${list.length === 2 ? "autre" : "autres"} dans le mur des badges` : ""}
          </p>
        </div>
      )}
    </Dialog>
  );
}
