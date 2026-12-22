// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type CSSProperties } from "react";
import FlameMascot from "@/components/game/FlameMascot";
import ControlButton from "@/components/ui/ControlButton";
import Popover from "@/components/ui/Popover";
import Tooltip from "@/components/ui/Tooltip";
import { AddIcon, MilestoneIcon, RemoveIcon, RestartIcon, iconSize } from "@/components/ui/icons";
import { formatMinutes } from "@/lib/schedule/planner";
import type { GameOverview } from "@/lib/server/game-progress";
import { post } from "./post";
import s from "./MaSerie.module.css";

/** The week's goal as a fire: every week is a flame, as tall as the time it held. This one is still growing. */
export default function SerieWeek({ week, onChange }: { week: GameOverview["week"]; onChange: (next: GameOverview) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { target } = week;
  const setTarget = async (minutes: number | null) => {
    setBusy(true);
    setError(null);
    try {
      onChange(await post<GameOverview>("/api/streak/game", { action: "target", minutes }));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Une erreur est survenue.");
    } finally {
      setBusy(false);
    }
  };
  const left = Math.max(0, target - week.total);
  const most = Math.max(target, ...week.past.map((item) => item.minutes), 1);
  const size = (minutes: number) => 16 + 56 * Math.sqrt(minutes / most);
  return (
    <section className={`${s.card} ${s.week} motion-enter`} aria-label="Objectif de la semaine" style={{ "--motion-order": 2 } as CSSProperties}>
      <header>
        <h2>{left ? `Encore ${formatMinutes(left)}` : "Objectif atteint"}</h2>
        <p>
          {formatMinutes(week.total)} cette semaine, sur {formatMinutes(target)}
        </p>
      </header>
      <ol className={s.fires} aria-label="Vos dernières semaines">
        {week.past.slice(-6).map((item, index) => (
          <li key={item.start} style={{ "--motion-order": index } as CSSProperties}>
            <Tooltip text={`Semaine du ${item.label} : ${item.minutes ? formatMinutes(item.minutes) : "rien"}`}>
              <span tabIndex={0} className={s.fire}>
                <FlameMascot days={item.minutes >= target ? 40 : 1} mood={item.minutes ? "happy" : "asleep"} size={size(item.minutes)} />
              </span>
            </Tooltip>
            <small>{item.label}</small>
          </li>
        ))}
        <li data-now>
          <span className={s.fire}>
            {/* The goal's outline waits behind the week's own flame. */}
            <span className={s.goalFlame}>
              <FlameMascot days={1} mood="asleep" size={size(target)} />
            </span>
            <FlameMascot days={left ? 1 : 40} mood={left ? "happy" : "cheer"} size={size(week.total)} />
          </span>
          <small>Maintenant</small>
        </li>
      </ol>
      <footer className={s.weekFoot}>
        <ul>
          <li>
            Planifier <b>{formatMinutes(week.plan)}</b>
          </li>
          <li>
            Français libre <b>{formatMinutes(week.free)}</b>
          </li>
          <li>
            Défi <b>{formatMinutes(week.defi)}</b>
          </li>
        </ul>
        <Popover
          label="Objectif de la semaine"
          trigger={(props) => (
            <ControlButton size="row" icon={<MilestoneIcon size={iconSize.md} aria-hidden="true" />} {...props}>
              Objectif
            </ControlButton>
          )}
        >
          <div className={s.dayCard}>
            <b>Objectif de la semaine</b>
            <span className={s.stepper}>
              <ControlButton variant="icon" size="row" tooltip="30 minutes de moins" disabled={busy || target <= 30} onClick={() => void setTarget(Math.max(30, target - 30))}>
                <RemoveIcon size={iconSize.md} aria-hidden="true" />
              </ControlButton>
              <strong>{formatMinutes(target)}</strong>
              <ControlButton variant="icon" size="row" tooltip="30 minutes de plus" disabled={busy} onClick={() => void setTarget(Math.min(3000, target + 30))}>
                <AddIcon size={iconSize.md} aria-hidden="true" />
              </ControlButton>
            </span>
            <small>{week.fromPlan ? "Tiré de votre programme." : "Choisi par vous."}</small>
            {!week.fromPlan && (
              <ControlButton size="row" disabled={busy} icon={<RestartIcon size={iconSize.md} aria-hidden="true" />} onClick={() => void setTarget(null)}>
                Suivre le programme
              </ControlButton>
            )}
            {error && <p role="alert">{error}</p>}
          </div>
        </Popover>
      </footer>
    </section>
  );
}
