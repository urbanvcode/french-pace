// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type CSSProperties } from "react";
import FlameMascot from "@/components/game/FlameMascot";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import Popover from "@/components/ui/Popover";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Toggle from "@/components/ui/Toggle";
import { CancelIcon, PlannerIcon, RestDayIcon, ShieldIcon, iconSize } from "@/components/ui/icons";
import { WEEKDAYS, addDays, weekStart } from "@/lib/schedule/planner";
import type { GameOverview } from "@/lib/server/game-progress";
import { playSound } from "@/lib/sound-effects";
import { FREE_SHIELDS, JOKER_MAX, PROTECT_BACK_DAYS, type StreakSummary } from "@/lib/streak/engine";
import { longDay, many, say, shortDay, upper } from "./dates";
import { post } from "./post";
import s from "./MaSerie.module.css";

type State = "done" | "shield" | "booked" | "rest" | "missed" | "today" | "later" | "none";
const LINES: Record<State, string> = {
  done: "Compté. Votre flamme a brûlé ce jour-là.",
  shield: "Protégé par un Bouclier. La série a continué.",
  booked: "Réservé. Vous pouvez annuler jusqu’au jour même : le Bouclier revient.",
  rest: "Jour de repos. Il ne coupe pas la série.",
  missed: "Manqué. Un Bouclier peut encore le rattraper.",
  today: "20 minutes de français, ou le défi, et aujourd’hui compte.",
  later: "Un voyage, un jour chargé ? Réservez-le : il ne cassera pas la série.",
  none: "Avant le début de votre série.",
};

/** The days that made the streak: a trail of fire that joins up as long as nothing cuts it, and the Boucliers that mend it. */
function Trail({ data, onStreak }: { data: GameOverview; onStreak: (next: StreakSummary, celebrate?: boolean) => void }) {
  const { streak, today } = data;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stock = streak.freeShields + streak.jokers;
  /** One change to the Boucliers; true once it is saved. */
  const act = async (action: "protect" | "book" | "cancel" | "auto", extra: Record<string, unknown>) => {
    setBusy(true);
    setError(null);
    try {
      const next = await post<StreakSummary>("/api/streak/shields", { action, ...extra });
      if (action === "protect") playSound("shield");
      onStreak(next, action === "protect");
      return true;
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Une erreur est survenue.");
      return false;
    } finally {
      setBusy(false);
    }
  };
  const stateOf = (date: string): State => {
    const state = streak.days[date];
    if (state === "done" || state === "today-done") return "done";
    if (state === "joker") return "shield";
    if (state === "booked" || state === "rest" || state === "missed" || state === "today") return state;
    return date > today ? "later" : date === today ? "today" : "none";
  };
  const start = addDays(weekStart(today), -28);
  const days = Array.from({ length: 42 }, (_, index) => addDays(start, index));
  // A day holds the trail when it counts, is protected, or is a rest inside it.
  const held: boolean[] = [];
  days.forEach((date, index) => {
    const state = stateOf(date);
    held.push(state === "done" || state === "shield" || state === "booked" || (state === "rest" && !!held[index - 1]));
  });
  const kept = streak.protectable.length > 0;
  return (
    <div className={s.trailSide}>
      <div className={s.trail}>
        {WEEKDAYS.map((name) => (
          <span key={name} className={s.weekday}>
            {name}
          </span>
        ))}
        {days.map((date, index) => {
          const state = stateOf(date);
          const column = index % 7;
          const number = Number(date.slice(8));
          const canProtect = state === "missed" && streak.protectable.includes(date);
          const canBook = state === "later" && date <= addDays(today, 60);
          return (
            <span
              key={date}
              className={s.cell}
              data-state={state}
              data-held={held[index] || undefined}
              data-left={(held[index] && column > 0 && held[index - 1]) || undefined}
              data-right={(held[index] && column < 6 && held[index + 1]) || undefined}
              style={{ "--motion-order": Math.floor(index / 7) + column } as CSSProperties}
            >
              <Popover
                label={longDay(date)}
                align="side"
                trigger={(props) => (
                  <SurfaceButton {...props} className={s.dot} data-today={date === today || undefined} aria-label={`${longDay(date)} : ${LINES[state]}`}>
                    {date === today && state === "done" ? <FlameMascot days={Math.max(1, streak.currentStreak)} mood="cheer" size={34} /> : state === "shield" || state === "booked" ? <ShieldIcon size={iconSize.md} aria-hidden="true" /> : state === "rest" && held[index] ? <RestDayIcon size={iconSize.sm} aria-hidden="true" /> : number}
                    {(number === 1 || index === 0) && !(date === today && state === "done") && <small>{say(date, { month: "short" })}</small>}
                  </SurfaceButton>
                )}
              >
                {(close) => (
                  <div className={s.dayCard}>
                    <b>{upper(longDay(date))}</b>
                    <p>{state === "missed" && !canProtect ? `Manqué il y a plus de ${PROTECT_BACK_DAYS} jours : il ne peut plus être protégé.` : LINES[state]}</p>
                    {(canProtect || canBook) && (
                      <ControlButton
                        variant="primary"
                        size="row"
                        disabled={stock <= 0 || busy}
                        icon={<ShieldIcon size={iconSize.md} aria-hidden="true" />}
                        onClick={() => void act(canProtect ? "protect" : "book", { date }).then((saved) => saved && close())}
                      >
                        {canProtect ? "Protéger ce jour" : "Réserver ce jour"}
                      </ControlButton>
                    )}
                    {(canProtect || canBook) && stock <= 0 && <small>Plus de Bouclier. Ils reviennent le {shortDay(streak.nextRefill)}.</small>}
                    {state === "booked" && (
                      <ControlButton
                        size="row"
                        disabled={busy}
                        icon={<CancelIcon size={iconSize.md} aria-hidden="true" />}
                        onClick={() => void act("cancel", { date }).then((saved) => saved && close())}
                      >
                        Annuler la réservation
                      </ControlButton>
                    )}
                    {error && <p role="alert">{error}</p>}
                  </div>
                )}
              </Popover>
            </span>
          );
        })}
      </div>
      <footer className={s.shields}>
        <span className={s.tokens} role="img" aria-label={`${stock} Boucliers sur ${FREE_SHIELDS + JOKER_MAX}`}>
          {Array.from({ length: FREE_SHIELDS + JOKER_MAX }, (_, index) => (
            <i key={index} data-full={index < stock || undefined}>
              <ShieldIcon size={iconSize.md} aria-hidden="true" />
            </i>
          ))}
        </span>
        <span className={s.shieldText}>
          <b>{stock > 0 ? many(stock, "Bouclier") : "Aucun Bouclier"}</b>
          <small>{stock > 0 && kept ? "Touchez un jour manqué pour le protéger." : `${FREE_SHIELDS} reviennent le ${shortDay(streak.nextRefill)}, et un de plus tous les 7 jours de série.`}</small>
        </span>
        <Popover
          label="Comment marchent les Boucliers"
          trigger={(props) => (
            <ControlButton size="row" icon={<ShieldIcon size={iconSize.md} aria-hidden="true" />} {...props}>
              Boucliers
            </ControlButton>
          )}
        >
          <div className={s.dayCard}>
            <b>Vos Boucliers</b>
            <p>
              {many(streak.freeShields, "offert")} ce mois-ci et {many(streak.jokers, "gagné")}. Touchez un jour manqué pour le protéger, ou un jour à venir pour le réserver.
            </p>
            <Toggle layout="row" checked={streak.autoApply} disabled={busy} onChange={(event) => void act("auto", { on: event.target.checked })} label="Protéger automatiquement" hint="Un jour manqué utilise un Bouclier tout seul, les gagnés d’abord." />
          </div>
        </Popover>
        <ControlLink href="/schedule" variant="icon" size="row" tooltip="Ouvrir le Planifier">
          <PlannerIcon size={iconSize.md} aria-hidden="true" />
        </ControlLink>
      </footer>
    </div>
  );
}

/** The flame and its count beside the trail. */
export default function SerieFlame({ data, onStreak }: { data: GameOverview; onStreak: (next: StreakSummary, celebrate?: boolean) => void }) {
  const { streak } = data;
  return (
    <section className={`${s.card} ${s.flame} motion-enter`} aria-label="Votre série">
      <div className={s.count}>
        <FlameMascot days={Math.max(1, streak.currentStreak)} mood={streak.todayCounted ? "cheer" : streak.currentStreak ? "happy" : "worried"} size={104} />
        <h1>
          <b>{streak.currentStreak}</b>
          {streak.currentStreak > 1 ? "jours d’affilée" : "jour d’affilée"}
        </h1>
        <p>{streak.todayCounted ? "Aujourd’hui compte. À demain !" : "20 minutes de français, ou le défi du jour, et aujourd’hui compte."}</p>
        <p className={s.record}>
          Votre record : <b>{many(streak.longestStreak, "jour")}</b>. En tout, <b>{many(streak.totalDaysStudied, "jour étudié", "jours étudiés")}</b>.
        </p>
      </div>
      <Trail data={data} onStreak={onStreak} />
    </section>
  );
}
