// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import ControlButton from "@/components/ui/ControlButton";
import InfoTip, { HelpTip } from "@/components/ui/InfoTip";
import Popover, { MenuItem } from "@/components/ui/Popover";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { AddIcon, AppearanceIcon, ChartIcon, CollapseIcon, CorrectIcon, DeleteIcon, DisclosureIcon, FlagIcon, HistoryIcon, MilestoneIcon, PlannerIcon, RecalculateIcon, StopIcon, iconSize } from "@/components/ui/icons";
import { skillIcons } from "@/components/ui/skill-icons";
import { useRouter } from "next/navigation";
import { formatDate, formatMinutes } from "@/lib/schedule/planner";
import { skillColors, skills } from "@/lib/skill-appearance";
import { at, many, say, type Planner } from "./planner-parts";
import { plannerPrefs, savePlannerPrefs, type PlannerTopId } from "./planner-prefs";
import type { ActiveSchedule } from "./ScheduleView";
import s from "./Planner.module.css";

type Programme = ActiveSchedule & { openEnded: boolean; unplanned: number };
type Part = { planner: Planner; programme: Programme };

/** How far along, earlier programmes included. */
const shareOf = ({ before, done, planned }: Planner) => (before + planned ? (before + done) / (before + planned) : 0);

/** What every version of the top says: where you stand in all, this week, and what is left. */
function factsOf({ before, done, planned, weeks, day, road }: Planner, { openEnded, unplanned }: Programme) {
  const now = weeks.find((item) => item.now);
  const week = now ?? weeks.find((item) => item.number === day?.week);
  return [
    { name: "de français", value: formatMinutes(before + done), note: before ? `dont ${formatMinutes(done)} dans ce programme` : `validées sur ${formatMinutes(planned)}`, help: "Minutes of the activities you ticked as done, earlier programmes included." },
    ...(week ? [{ name: now ? "cette semaine" : "de la semaine", value: `${week.total ? Math.round((week.done / week.total) * 100) : 0} %`, note: `${formatMinutes(week.done)} sur ${formatMinutes(week.total)}`, help: "How much of the week's planned practice you have ticked as done." }] : []),
    {
      name: "à faire",
      value: formatMinutes(Math.max(0, planned - done)),
      note: openEnded ? "pratique continue" : unplanned ? `et ${formatMinutes(unplanned)} à programmer` : road?.perDay ? `${formatMinutes(road.perDay)} par jour` : "",
      help: "Planned practice you haven't ticked yet. If the calendar can't hold the whole volume, the part left to schedule is shown under it.",
    },
  ];
}

function Facts({ planner, programme, only }: Part & { only?: string[] }) {
  return (
    <ul className={s.facts} data-part="metrics" aria-label="Progression du parcours">
      {factsOf(planner, programme)
        .filter((fact) => !only || only.includes(fact.name))
        .map((fact) => (
          <li key={fact.name}>
            <b>{fact.value}</b> <span>{fact.name}</span> <HelpTip text={fact.help} />
            <small>{fact.note}</small>
          </li>
        ))}
    </ul>
  );
}

/** In words, as the home page says it: the goal, what is left, and nothing drawn. */
function Words({ planner, programme }: Part) {
  const { road, planned, done } = planner;
  const left = Math.max(0, planned - done);
  return (
    <div className={s.saidBody}>
      <div className={s.said}>
        <Levels programme={programme} />
        <p>
          {left ? (
            <>
              Encore <b>{formatMinutes(left)}</b>
              {road?.perDay ? (
                <>
                  , soit <b>{formatMinutes(road.perDay)}</b> par jour
                </>
              ) : null}
              {programme.openEnded ? "." : ", et vous y êtes."}
            </>
          ) : (
            "Tout est fait. Bravo."
          )}
        </p>
      </div>
      <Facts planner={planner} programme={programme} only={["de français", "cette semaine", "de la semaine"]} />
    </div>
  );
}

function Levels({ programme }: { programme: Programme }) {
  return (
    <h1>
      {programme.currentLevel} <span className={s.arrow}>vers</span> {programme.targetLevel}
    </h1>
  );
}

const PETAL = "M0 -13C-30 -34 -31 -74 0 -94C31 -74 30 -34 0 -13Z";

/** A flower with a petal for each competence: it fills with colour as you practise. */
function Flower({ planner, programme }: Part) {
  const { bySkill } = planner;
  const share = shareOf(planner);
  return (
    <div className={s.flowerBody}>
      <div className={s.flower}>
        <svg viewBox="-104 -104 208 208" role="img" aria-label={bySkill.map((item) => `${skills[item.id].shortLabel} ${item.all ? Math.round((item.done / item.all) * 100) : 0} %`).join(", ")}>
          {bySkill.map(({ id, done, all }, index) => (
            <g key={id} transform={`rotate(${index * 60})`}>
              <g className={s.petal} style={{ "--tone": skillColors[id], "--motion-order": index } as CSSProperties}>
                <path d={PETAL} />
                {/* By its surface: a third done looks a third full. */}
                <path d={PETAL} transform={`scale(${Math.sqrt(all ? done / all : 0).toFixed(3)})`} />
              </g>
            </g>
          ))}
          <circle r="25" />
        </svg>
        <b>{Math.round(share * 100)} %</b>
        {bySkill.map(({ id }, index) => {
          const Icon = skillIcons[id];
          return (
            <span key={id} className={s.petalMark} style={{ "--tone": skillColors[id], "--turn": `${index * 60}deg` } as CSSProperties}>
              <Icon size={iconSize.md} aria-hidden="true" />
            </span>
          );
        })}
      </div>
      <div className={s.flowerSide}>
        <Levels programme={programme} />
        <Facts planner={planner} programme={programme} />
      </div>
    </div>
  );
}

/** Weeks side by side before the row is too tight to read. */
const ROOM = 8;

/** Each week is a glass that fills as you practise, its colour a step nearer the goal's. This week's is the large one, with its days. */
function Glasses({ planner, programme }: Part) {
  const { weeks, day, today } = planner;
  // A long programme shows a stretch of its weeks, from the one before the open week.
  const opened = Math.max(0, weeks.findIndex((week) => week.number === day?.week));
  const first = weeks.length > ROOM ? Math.max(0, Math.min(weeks.length - ROOM, opened - 1)) : 0;
  const shown = weeks.slice(first, first + ROOM);
  const later = weeks.slice(first + ROOM);
  // This week is the large one; when it is out of sight, the open one is.
  const large = (shown.find((week) => week.now) ?? weeks[opened])?.number;
  const colour = (index: number) => ({ "--near": `${Math.round((index / weeks.length) * 100)}%`, "--motion-order": index }) as CSSProperties;
  return (
    <ol className={s.glasses} aria-label={`Vos semaines jusqu’à ${programme.targetLevel}`} data-part="weeks">
      {shown.map((week, position) => {
        const index = first + position;
        const big = week.number === large;
        const share = week.total ? week.done / week.total : 0;
        return (
          <li key={week.number} data-now={big || undefined} data-begun={share > 0 || undefined} style={{ ...colour(index), "--share": share } as CSSProperties}>
            <SurfaceButton className={s.glass} aria-pressed={week.number === day?.week} aria-label={`${week.now ? "Cette semaine" : `Semaine du ${say(week.from, { day: "numeric", month: "long" })}`} : ${formatMinutes(week.done)} sur ${formatMinutes(week.total)}`} onClick={() => planner.openWeek(week.number)}>
              {share > 0 && (
                <span className={s.liquid} aria-hidden="true">
                  {share < 1 && (
                    <svg viewBox="0 0 400 20" preserveAspectRatio="none">
                      <path d="M0 20V10C25 0 75 0 100 10S175 20 200 10S275 0 300 10S375 20 400 10V20Z" />
                    </svg>
                  )}
                </span>
              )}
              {big ? (
                <>
                  <span className={s.glassName}>{week.now ? "Cette semaine" : `Semaine du ${say(week.from, { day: "numeric", month: "long" })}`}</span>
                  <span className={s.glassBig}>
                    <b>{Math.round(share * 100)} %</b>
                    <small>
                      {formatMinutes(week.done)} sur {formatMinutes(week.total)}
                    </small>
                  </span>
                  <span className={s.glassDays} aria-hidden="true">
                    {week.days.map((item) => (
                      <i key={item.key} data-today={item.key === today || undefined} data-full={(item.total > 0 && item.done === item.total) || undefined}>
                        {item.total > 0 && item.done === item.total ? <CorrectIcon size={iconSize.sm} /> : say(item.key, { weekday: "narrow" })}
                      </i>
                    ))}
                  </span>
                </>
              ) : (
                <>
                  <span className={s.glassDate}>
                    <b>{at(week.from).getDate()}</b>
                    {say(week.from, { month: "short" })}
                  </span>
                  {share >= 1 && <CorrectIcon size={iconSize.lg} aria-hidden="true" />}
                  <small>{formatMinutes(week.total)}</small>
                </>
              )}
            </SurfaceButton>
          </li>
        );
      })}
      {later.length > 0 && (
        <li className={s.more} style={colour(first + ROOM)}>
          <SurfaceButton className={s.glass} aria-label={`${many(later.length, "autre semaine", "autres semaines")} : voir la suite`} onClick={() => planner.openWeek(later[0].number)}>
            <span className={s.glassDate}>
              <b>+{later.length}</b>
              sem.
            </span>
          </SurfaceButton>
        </li>
      )}
      <li className={s.arrival} style={colour(weeks.length)}>
        <FlagIcon size={iconSize.xl} aria-hidden="true" />
        <b>{programme.targetLevel}</b>
        <small>{say(programme.endDate, { day: "numeric", month: "short" })}</small>
      </li>
    </ol>
  );
}

/** The learner chooses how the top looks; the weeks come first. */
const TOPS: { id: PlannerTopId; name: string }[] = [
  { id: "weeks", name: "Les semaines" },
  { id: "flower", name: "La fleur" },
  { id: "words", name: "En mots" },
];

/** Where you stand against the plan, in a line. */
function State({ planner, programme }: Part) {
  const { road, today, planned, done } = planner;
  const over = today > programme.endDate;
  const [name, late] = planned > 0 && done >= planned ? ["Programme terminé", false] : over ? ["Calendrier terminé", true] : road?.late ? [`${formatMinutes(road.late)} de retard`, true] : ["Dans les temps", false];
  return (
    <p className={s.state} data-late={late || undefined} data-part="journey-state">
      <MilestoneIcon size={iconSize.lg} aria-hidden="true" />
      <span>
        <b>{name}</b>
        <small>
          {programme.openEnded ? "Pratique continue" : `Objectif : ${formatDate(programme.endDate)}`}
          {road && !over && !programme.openEnded ? ` · dans ${many(road.daysLeft, "jour")}` : ""}
        </small>
      </span>
    </p>
  );
}

/**
 * The parcours, above every view (22 Dec 2026): where you stand, what is left, and what can be done
 * with the programme. The learner picks one of three looks; it folds to one line.
 */
export default function PlannerTop({
  planner,
  programme,
  streak,
  pending,
  onRecalculate,
  onHistory,
  onNew,
  onStop,
  onDelete,
}: Part & { streak: ReactNode; pending: boolean; onRecalculate: () => void; onHistory: () => void; onNew: () => void; onStop: () => void; onDelete: () => void }) {
  const router = useRouter();
  const [prefs, setPrefs] = useState<{ top: PlannerTopId; folded: boolean }>({ top: "weeks", folded: false });
  useEffect(() => setPrefs(plannerPrefs()), []);
  const change = (update: Partial<typeof prefs>) => {
    setPrefs({ ...prefs, ...update });
    savePlannerPrefs({ ...prefs, ...update });
  };
  const { top, folded } = prefs;
  return (
    <section className={`${s.card} ${s.climb} motion-enter`} aria-label="Mon parcours" data-part="journey" data-top={top}>
      <span className={s.programme}>
        {programme.track === "exam" ? "Préparation examen" : "Français au quotidien"} · {programme.title}
        <InfoTip text="Les minutes validées correspondent aux activités cochées, pas à une mesure chronométrée. La progression ne constitue pas une certification CECR." />
      </span>
      <header className={s.climbHead}>
        {(folded || top === "weeks") && <Levels programme={programme} />}
        <State planner={planner} programme={programme} />
        <div className={s.pills}>
          {streak}
          <Popover
            kind="menu"
            label="Votre programme"
            trigger={(props) => (
              <ControlButton size="row" data-part="programme-menu" icon={<PlannerIcon size={iconSize.md} aria-hidden="true" />} {...props}>
                Programme
              </ControlButton>
            )}
          >
            {(close) => {
              const item = (label: string, icon: ReactNode, act: () => void, danger = false) => (
                <MenuItem
                  icon={icon}
                  danger={danger}
                  disabled={pending}
                  onClick={() => {
                    close();
                    act();
                  }}
                >
                  {label}
                </MenuItem>
              );
              return (
                <>
                  {item("Recalculer mon parcours", <RecalculateIcon aria-hidden="true" />, onRecalculate)}
                  {item("Nouveau programme", <AddIcon aria-hidden="true" />, onNew)}
                  {item("Vos programmes", <HistoryIcon aria-hidden="true" />, onHistory)}
                  {item("Mes progrès", <ChartIcon aria-hidden="true" />, () => router.push("/progress"))}
                  {programme.openEnded && item("Arrêter la pratique continue", <StopIcon aria-hidden="true" />, onStop)}
                  {item("Supprimer le programme", <DeleteIcon aria-hidden="true" />, onDelete, true)}
                </>
              );
            }}
          </Popover>
          {!folded && (
            <Popover
              kind="menu"
              label="Présentation du parcours"
              trigger={(props) => (
                <ControlButton variant="icon" size="row" tooltip="Changer la présentation" {...props}>
                  <AppearanceIcon size={iconSize.md} aria-hidden="true" />
                </ControlButton>
              )}
            >
              {(close) =>
                TOPS.map(({ id, name }) => (
                  <MenuItem
                    key={id}
                    aria-current={top === id || undefined}
                    icon={<CorrectIcon aria-hidden="true" style={{ visibility: top === id ? "visible" : "hidden" }} />}
                    onClick={() => {
                      change({ top: id });
                      close();
                    }}
                  >
                    {name}
                  </MenuItem>
                ))
              }
            </Popover>
          )}
          <ControlButton variant="icon" size="row" tooltip={folded ? "Déplier le parcours" : "Replier le parcours"} aria-expanded={!folded} onClick={() => change({ folded: !folded })}>
            {folded ? <DisclosureIcon size={iconSize.md} aria-hidden="true" /> : <CollapseIcon size={iconSize.md} aria-hidden="true" />}
          </ControlButton>
        </div>
      </header>
      {!folded && (
        <div key={top} className={`${s.top} motion-fade-in`}>
          {top === "words" && <Words planner={planner} programme={programme} />}
          {top === "flower" && <Flower planner={planner} programme={programme} />}
          {top === "weeks" && (
            <>
              <Glasses planner={planner} programme={programme} />
              <Facts planner={planner} programme={programme} only={["de français", "à faire"]} />
            </>
          )}
        </div>
      )}
    </section>
  );
}
