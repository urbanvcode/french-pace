// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import ControlButton from "@/components/ui/ControlButton";
import Popover from "@/components/ui/Popover";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tooltip from "@/components/ui/Tooltip";
import { BossIcon, HistoryIcon, LifeIcon, PlayIcon, RatingIcon, RestartIcon, iconSize } from "@/components/ui/icons";
import FlameMascot from "@/components/game/FlameMascot";
import { DEFI_LIVES } from "@/lib/defi-rules";
import { WEEKDAYS, addDays, weekStart } from "@/lib/schedule/planner";
import type { Defi } from "@/lib/server/defi";
import type { GameOverview } from "@/lib/server/game-progress";
import DefiGame, { ROUND_ICONS } from "./DefiGame";
import { longDay, many, say, upper } from "./dates";
import { post } from "./post";
import s from "./MaSerie.module.css";

async function readDefi(date: string) {
  const response = await fetch(`/api/defi?date=${date}`, { cache: "no-store" });
  const next = (await response.json()) as Defi & { error?: string };
  if (!response.ok) throw new Error(next.error || "Défi indisponible.");
  return next;
}

/** The month's défis: touch a day to see its result, or to play it again. */
function PastDefis({ overview, busy, onReplay }: { overview: GameOverview; busy: boolean; onReplay: (date: string) => void }) {
  const { today, launch } = overview;
  const { results, played, bestDate } = overview.defi;
  const [month, setMonth] = useState(`${today.slice(0, 8)}01`);
  const [picked, setPicked] = useState(overview.defi.todayDone ? today : (bestDate ?? today));
  const result = results[picked];
  const first = weekStart(month);
  return (
    <div className={s.dayCard}>
      <b>{upper(say(month, { month: "long", year: month.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric" }))}</b>
      <div className={s.month}>
        {WEEKDAYS.map((name) => (
          <span key={name}>{name.charAt(0)}</span>
        ))}
        {Array.from({ length: 42 }, (_, index) => addDays(first, index)).map((date) => {
          if (date.slice(0, 7) !== month.slice(0, 7)) return <span key={date} />;
          const stars = played[date];
          return (
            <SurfaceButton key={date} disabled={date > today || date < launch} aria-pressed={date === picked} data-stars={stars} aria-label={`${longDay(date)}${stars ? `, ${many(stars, "étoile")}` : ""}`} onClick={() => setPicked(date)}>
              {Number(date.slice(8))}
            </SurfaceButton>
          );
        })}
      </div>
      {launch.slice(0, 7) < today.slice(0, 7) && (
        <span className={s.monthTurn}>
          <ControlButton size="row" icon={<HistoryIcon size={iconSize.md} aria-hidden="true" />} disabled={month.slice(0, 7) <= launch.slice(0, 7)} onClick={() => setMonth(`${addDays(month, -1).slice(0, 8)}01`)}>
            Mois d’avant
          </ControlButton>
          {month.slice(0, 7) < today.slice(0, 7) && (
            <ControlButton size="row" icon={<RestartIcon size={iconSize.md} aria-hidden="true" />} onClick={() => setMonth(`${today.slice(0, 8)}01`)}>
              Ce mois-ci
            </ControlButton>
          )}
        </span>
      )}
      <div className={s.pastDay} aria-live="polite">
        <span>
          <b>{picked === today ? "Aujourd’hui" : upper(longDay(picked))}</b>
          <small>{result ? `${result.points.toLocaleString("fr-FR")} points · ${result.right} sur ${result.total}${picked === bestDate ? " · record" : ""}` : "Pas joué."}</small>
        </span>
        {result && (
          <span className={s.stars} role="img" aria-label={many(result.stars, "étoile")}>
            {[0, 1, 2].map((index) => (
              <RatingIcon key={index} size={iconSize.md} data-won={index < result.stars || undefined} aria-hidden="true" />
            ))}
          </span>
        )}
      </div>
      {picked !== today && (
        <>
          <ControlButton size="row" icon={<RestartIcon size={iconSize.md} aria-hidden="true" />} disabled={busy} onClick={() => onReplay(picked)}>
            {result ? "Rejouer ce jour" : "Jouer ce jour"}
          </ControlButton>
          <small>C’est un entraînement : le score gardé ne change pas.</small>
        </>
      )}
    </div>
  );
}

/** Today's challenge: its theme, the rounds on their way to the boss, and one button that opens the game. */
export default function SerieDefi({ overview, onScored }: { overview: GameOverview; onScored: (next: GameOverview) => void }) {
  const { today } = overview;
  const { todayDone, best, todayPoints } = overview.defi;
  const [defi, setDefi] = useState<Defi | null>(null);
  const [playing, setPlaying] = useState<{ defi: Defi; practice: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // What the scored run changed waits until the game is closed, so nothing opens over the result.
  const waiting = useRef<GameOverview | null>(null);
  useEffect(() => {
    readDefi(today).then(setDefi, (problem) => setError(problem instanceof Error ? problem.message : "Défi indisponible."));
  }, [today]);
  const replay = useCallback(async (date: string) => {
    setBusy(true);
    setError(null);
    try {
      setPlaying({ defi: await readDefi(date), practice: true });
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Défi indisponible.");
    } finally {
      setBusy(false);
    }
  }, []);
  const rounds = defi?.rounds.filter((round) => round.questions.length) ?? [];
  const questions = rounds.reduce((sum, round) => sum + round.questions.length, 0);
  return (
    <section className={`${s.card} ${s.challenge} motion-enter`} aria-label="Défi du jour" style={{ "--motion-order": 1 } as CSSProperties}>
      <header>
        <span className={s.over}>
          <b>Défi du jour</b> {questions ? `${Math.max(4, Math.round(questions * 0.45))} min` : ""}
        </span>
        <h2>{defi?.theme.name ?? "\u00a0"}</h2>
      </header>
      {defi && !questions ? (
        <p>Ajoutez quelques mots à votre collection pour que le défi puisse se préparer.</p>
      ) : (
        <ol className={s.rounds} aria-label="Les manches">
          {rounds.map((round, index) => {
            const Icon = round.boss ? BossIcon : ROUND_ICONS[round.id];
            return (
              <li key={round.id} data-boss={round.boss || undefined} style={{ "--motion-order": index + 2 } as CSSProperties}>
                <Tooltip text={round.kind}>
                  <span className={s.round} tabIndex={0}>
                    <Icon size={round.boss ? iconSize.xl : iconSize.lg} aria-hidden="true" />
                  </span>
                </Tooltip>
                <small>{round.title}</small>
              </li>
            );
          })}
        </ol>
      )}
      {error && <p role="alert">{error}</p>}
      <footer>
        <ControlButton
          variant="primary"
          size="comfortable"
          disabled={!questions}
          icon={todayDone ? <RestartIcon size={iconSize.md} aria-hidden="true" /> : <PlayIcon size={iconSize.md} aria-hidden="true" />}
          onClick={() => defi && setPlaying({ defi, practice: todayDone })}
        >
          {todayDone ? "Rejouer" : "Relever le défi"}
        </ControlButton>
        {todayDone && todayPoints !== null ? (
          <span className={s.rules}>
            <span>
              <b>{todayPoints.toLocaleString("fr-FR")} points</b> aujourd’hui
            </span>
          </span>
        ) : (
          <span className={s.rules}>
            <Tooltip text="Une erreur ou le temps écoulé en coûte une.">
              <span tabIndex={0}>
                <LifeIcon size={iconSize.md} aria-hidden="true" /> {DEFI_LIVES} vies
              </span>
            </Tooltip>
            <Tooltip text="Les bonnes réponses d’affilée multiplient les points. Le boss compte double.">
              <span tabIndex={0}>
                <FlameMascot days={7} size={22} /> jusqu’à × 3
              </span>
            </Tooltip>
          </span>
        )}
        <Popover
          label="Vos défis"
          trigger={(props) => (
            <ControlButton size="row" icon={<HistoryIcon size={iconSize.md} aria-hidden="true" />} {...props}>
              {best ? `Record : ${best.toLocaleString("fr-FR")}` : "Vos défis"}
            </ControlButton>
          )}
        >
          {(close) => (
            <PastDefis
              overview={overview}
              busy={busy}
              onReplay={(date) => {
                close();
                void replay(date);
              }}
            />
          )}
        </Popover>
      </footer>
      {playing && (
        <DefiGame
          defi={playing.defi}
          practice={playing.practice}
          best={best}
          onSave={async (answers, seconds) => {
            const saved = await post<{ result: { points: number; best: number }; overview: GameOverview }>("/api/defi", { date: playing.defi.date, answers, seconds });
            waiting.current = saved.overview;
            return saved.result;
          }}
          onClose={() => {
            setPlaying(null);
            if (waiting.current) onScored(waiting.current);
            waiting.current = null;
          }}
        />
      )}
    </section>
  );
}
