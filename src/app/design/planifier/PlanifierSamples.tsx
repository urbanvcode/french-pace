"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import {
  AddIcon,
  BackIcon,
  ContinueIcon,
  CorrectIcon,
  DeleteIcon,
  HistoryIcon,
  OptionsIcon,
  RefreshIcon,
  TodayIcon,
  iconSize,
} from "@/components/ui/icons";
import PageWash from "@/components/ui/PageWash";
import { ProgressBar } from "@/components/ui/Progress";
import SkillMark from "@/components/ui/SkillMark";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import { ActivityCards } from "@/components/schedule/PlannerPrimitives";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import {
  WEEKDAYS,
  activitiesFor,
  formatDate,
  formatMinutes,
  localDate,
  missedActivities,
  weekday,
  type Activity,
} from "@/lib/schedule/planner";
import { skills, type SkillId } from "@/lib/skill-appearance";
import s from "./samples.module.css";

export type SampleDay = {
  id: string;
  dateKey: string;
  weekNumber: number;
  totalMinutes: number;
  activitiesJson: string;
  themeLabel: string | null;
  isRestDay: boolean;
  completed: boolean;
  notesJson: string;
};
export type SamplePlan = {
  title: string;
  currentLevel: string;
  targetLevel: string;
  startDate: string;
  endDate: string;
  days: SampleDay[];
};
type Direction = "a" | "b" | "c";

const DIRECTIONS: { id: Direction; name: string; line: string }[] = [
  { id: "a", name: "A · La séance", line: "Le jour choisi mène ; la semaine est un ruban au-dessus." },
  { id: "b", name: "B · Le parcours", line: "Le chemin vers le niveau visé mène, semaine par semaine." },
  { id: "c", name: "C · La semaine", line: "Un agenda de sept jours mène ; un jour s’ouvre dessous." },
];

const skillOf = (a: Activity) => (a.skill in skills ? a.skill : "reading") as SkillId;
const daySkills = (d: SampleDay) => [...new Set(activitiesFor(d).map(skillOf))];
const minutesOf = (list: Activity[], checkedOnly = false) =>
  list.filter((a) => !checkedOnly || a.checked).reduce((sum, a) => sum + a.minutes, 0);

export default function PlanifierSamples({
  direction,
  plan,
  streak,
  example,
}: {
  direction: Direction;
  plan: SamplePlan;
  streak: number;
  example: boolean;
}) {
  const router = useRouter();
  const today = localDate();
  const [days, setDays] = useState(plan.days);
  const firstDay =
    days.find((d) => d.dateKey === today && !d.isRestDay) ||
    days.find((d) => d.dateKey >= today && !d.isRestDay) ||
    days.at(-1);
  const [selected, setSelected] = useState(firstDay?.dateKey || today);
  const day = days.find((d) => d.dateKey === selected) || firstDay;
  const week = day?.weekNumber || 1;
  const weekDays = days.filter((d) => d.weekNumber === week);
  const weeks = useMemo(() => [...new Set(days.map((d) => d.weekNumber))], [days]);
  const all = days.flatMap((d) => activitiesFor(d));
  const planned = minutesOf(all);
  const done = minutesOf(all, true);
  const percent = planned ? Math.round((done / planned) * 100) : 0;
  const missed = missedActivities(days, today);

  /** Ticking works on the page only: the sample saves nothing. */
  function toggle(dateKey: string, activity: Activity) {
    setDays((list) =>
      list.map((d) => {
        if (d.dateKey !== dateKey) return d;
        const activities = activitiesFor(d).map((a) =>
          a.id === activity.id ? { ...a, checked: !a.checked } : a,
        );
        return {
          ...d,
          activitiesJson: JSON.stringify(activities),
          completed: activities.length > 0 && activities.every((a) => a.checked),
        };
      }),
    );
  }
  function shiftWeek(offset: number) {
    const target = days.find((d) => d.weekNumber === week + offset && !d.isRestDay) ||
      days.find((d) => d.weekNumber === week + offset);
    if (target) setSelected(target.dateKey);
  }

  const shared = { plan, days, day, week, weeks, weekDays, today, planned, done, percent, missed, streak, toggle, select: setSelected, shiftWeek };
  return (
    <div className={s.page} data-direction={direction}>
      <PageWash />
      <Surface as="aside" material="panel" padding="none" className={s.label} aria-label="Échantillon">
        <span className={s.badge}>Échantillon</span>
        <p>
          Planifier 12.13, une direction parmi trois. {example ? "Programme d’exemple." : "Votre vrai programme, lu tel quel."} Cocher ne s’enregistre pas ; les fenêtres
          (adapter, historique, nouveau, supprimer, régénérer), la vue Mois, la liste complète, les notes et les avertissements ne sont pas encore branchés. Tout reste dans la version finale.
        </p>
        <Tabs
          label="Direction"
          value={direction}
          onChange={(next) => router.replace(`/design/planifier?direction=${next}${example ? "&donnees=exemple" : ""}`, { scroll: false })}
          items={DIRECTIONS.map((d) => ({ id: d.id, label: d.name }))}
        />
        <p className={s.labelLine}>{DIRECTIONS.find((d) => d.id === direction)?.line}</p>
      </Surface>
      {direction === "a" && <SessionFirst {...shared} />}
      {direction === "b" && <JourneyFirst {...shared} />}
      {direction === "c" && <WeekBoard {...shared} />}
    </div>
  );
}

type Shared = {
  plan: SamplePlan;
  days: SampleDay[];
  day?: SampleDay;
  week: number;
  weeks: number[];
  weekDays: SampleDay[];
  today: string;
  planned: number;
  done: number;
  percent: number;
  missed: ReturnType<typeof missedActivities<SampleDay>>;
  streak: number;
  toggle: (dateKey: string, activity: Activity) => void;
  select: (dateKey: string) => void;
  shiftWeek: (offset: number) => void;
};

/** The programme's utilities, the same in every direction: one capsule, icons with names. */
function Utilities() {
  return (
    <ControlGroup aria-label="Programme">
      <ControlButton variant="icon" tooltip="Régénérer les séances" aria-label="Régénérer les séances">
        <RefreshIcon size={iconSize.md} />
      </ControlButton>
      <ControlButton variant="icon" tooltip="Adapter mon plan" aria-label="Adapter mon plan">
        <OptionsIcon size={iconSize.md} />
      </ControlButton>
      <ControlButton variant="icon" tooltip="Historique" aria-label="Historique">
        <HistoryIcon size={iconSize.md} />
      </ControlButton>
      <ControlButton variant="icon" tooltip="Nouveau programme" aria-label="Nouveau programme">
        <AddIcon size={iconSize.md} />
      </ControlButton>
      <ControlButton variant="icon" tooltip="Supprimer le programme" aria-label="Supprimer le programme">
        <DeleteIcon size={iconSize.md} />
      </ControlButton>
    </ControlGroup>
  );
}

function WeekArrows({ weeks, week, shiftWeek }: Pick<Shared, "weeks" | "week" | "shiftWeek">) {
  return (
    <ControlGroup aria-label="Semaines">
      <ControlButton variant="icon" tooltip="Semaine précédente" aria-label="Semaine précédente" disabled={!weeks.includes(week - 1)} onClick={() => shiftWeek(-1)}>
        <BackIcon size={iconSize.md} />
      </ControlButton>
      <ControlButton variant="icon" tooltip="Semaine suivante" aria-label="Semaine suivante" disabled={!weeks.includes(week + 1)} onClick={() => shiftWeek(1)}>
        <ContinueIcon size={iconSize.md} />
      </ControlButton>
    </ControlGroup>
  );
}

function dayName(d: SampleDay) {
  return WEEKDAYS[weekday(d.dateKey) - 1];
}
function dayState(d: SampleDay) {
  return d.isRestDay ? "repos" : d.completed ? "terminée" : formatMinutes(d.totalMinutes);
}

/** The selected day: its count, bar and the real activity rows shared with home. */
function Session({ day, today, toggle, compact = false }: { day: SampleDay; today: string; toggle: Shared["toggle"]; compact?: boolean }) {
  const list = activitiesFor(day);
  const checked = list.filter((a) => a.checked).length;
  const left = minutesOf(list) - minutesOf(list, true);
  return (
    <div className={s.session} key={day.dateKey}>
      <div className={`${s.sessionHead} motion-step-forward`}>
        <span className={s.kicker}>{day.dateKey === today ? "Aujourd’hui" : dayName(day)}</span>
        <h2 className={compact ? s.sessionTitleSmall : s.sessionTitle}>{formatDate(day.dateKey)}</h2>
        {day.themeLabel && (
          <p className={s.theme}>
            <InteractiveText text={day.themeLabel} />
          </p>
        )}
      </div>
      {day.isRestDay || list.length === 0 ? (
        <p className={s.note}>Jour de repos. Rien n’est prévu.</p>
      ) : (
        <>
          <div className={s.count}>
            <strong>
              {checked}/{list.length}
            </strong>
            <span>{left ? `${formatMinutes(left)} restantes` : "Séance terminée"}</span>
          </div>
          <ProgressBar value={checked} max={list.length} label="Activités validées" className={s.bar} />
          <ActivityCards activities={list} dashboard showOverview={false} onToggle={(a) => toggle(day.dateKey, a)} />
        </>
      )}
    </div>
  );
}

function SkillTotals({ days }: { days: SampleDay[] }) {
  const totals = new Map<SkillId, { planned: number; done: number }>();
  for (const a of days.flatMap((d) => activitiesFor(d))) {
    const t = totals.get(skillOf(a)) || { planned: 0, done: 0 };
    t.planned += a.minutes;
    if (a.checked) t.done += a.minutes;
    totals.set(skillOf(a), t);
  }
  return (
    <ul className={s.skills}>
      {[...totals].map(([id, t]) => (
        <li key={id}>
          <span className={s.skillName}>
            <SkillMark skill={id} size="sm" />
            {skills[id].shortLabel}
          </span>
          <span className={s.skillValue}>
            {formatMinutes(t.done)} <small>/ {formatMinutes(t.planned)}</small>
          </span>
          <ProgressBar value={t.done} max={t.planned} label={`${skills[id].shortLabel} : minutes validées`} className={s.skillBar} />
        </li>
      ))}
    </ul>
  );
}

function CatchUp({ missed }: Pick<Shared, "missed">) {
  return (
    <span className={s.quietLine}>
      <HistoryIcon size={iconSize.sm} aria-hidden="true" />
      {missed.length ? `${missed.length} activité${missed.length > 1 ? "s" : ""} à rattraper` : "Rien à rattraper"}
    </span>
  );
}

/* ── A · La séance ─────────────────────────────────────────────────────────────────────────── */

function SessionFirst(p: Shared) {
  return (
    <div className={s.a}>
      <header className={s.top}>
        <div>
          <span className={s.kicker}>
            Mon parcours · {p.plan.currentLevel} → {p.plan.targetLevel}
          </span>
          <h1 className={s.pageTitle}>Planifier</h1>
        </div>
        <Utilities />
      </header>
      <Surface as="nav" material="panel" padding="none" className={s.ribbon} aria-label={`Semaine ${p.week}`}>
        <span className={s.ribbonWeek}>Semaine {p.week}</span>
        <div className={s.ribbonDays}>
          {p.weekDays.map((d) => (
            <SurfaceButton
              key={d.id}
              className={s.ribbonDay}
              aria-pressed={d.dateKey === p.day?.dateKey}
              aria-current={d.dateKey === p.today ? "date" : undefined}
              aria-label={`${dayName(d)} ${Number(d.dateKey.slice(-2))}, ${dayState(d)}`}
              data-rest={d.isRestDay || undefined}
              onClick={() => p.select(d.dateKey)}
            >
              <span>{dayName(d)}</span>
              <strong>{Number(d.dateKey.slice(-2))}</strong>
              <span className={s.dots} aria-hidden="true">
                {d.completed ? (
                  <CorrectIcon size={iconSize.xs} />
                ) : (
                  daySkills(d).slice(0, 4).map((id) => <i key={id} style={{ "--dot": `var(--skill-${id})` } as CSSProperties} />)
                )}
              </span>
            </SurfaceButton>
          ))}
        </div>
        <WeekArrows weeks={p.weeks} week={p.week} shiftWeek={p.shiftWeek} />
      </Surface>
      <div className={s.aGrid}>
        <Surface as="section" material="panel" padding="none" className={s.lead} aria-label="Séance">
          {p.day && <Session day={p.day} today={p.today} toggle={p.toggle} />}
        </Surface>
        <div className={s.aside}>
          <Surface as="section" material="panel" padding="none" className={s.small} aria-label="Parcours">
            <span className={s.kicker}>Parcours</span>
            <p className={s.bigNumber}>
              {p.percent}
              <small> %</small>
            </p>
            <ProgressBar value={p.done} max={p.planned} label="Pratique validée" className={s.bar} />
            <p className={s.note}>
              {formatMinutes(p.done)} sur {formatMinutes(p.planned)} · objectif {formatDate(p.plan.endDate)}
            </p>
            <p className={s.quietLine}>{p.streak} jours de régularité</p>
            <CatchUp missed={p.missed} />
          </Surface>
          <Surface as="section" material="panel" padding="none" className={s.small} aria-label="Compétences">
            <span className={s.kicker}>Compétences</span>
            <SkillTotals days={p.days} />
          </Surface>
        </div>
      </div>
    </div>
  );
}

/* ── B · Le parcours ───────────────────────────────────────────────────────────────────────── */

function JourneyFirst(p: Shared) {
  return (
    <div className={s.b}>
      <Surface as="section" material="panel" padding="none" className={s.journey} aria-label="Parcours">
        <div className={s.journeyTop}>
          <span className={s.kicker}>{p.plan.title}</span>
          <Utilities />
        </div>
        <div className={s.levels}>
          <span className={s.levelFrom}>{p.plan.currentLevel}</span>
          <span className={s.levelPercent}>
            {p.percent} %<small>de la pratique validée</small>
          </span>
          <span className={s.levelTo}>{p.plan.targetLevel}</span>
        </div>
        <div className={s.weeks} role="group" aria-label="Semaines du programme">
          {p.weeks.map((w) => {
            const list = p.days.filter((d) => d.weekNumber === w).flatMap((d) => activitiesFor(d));
            const share = minutesOf(list) ? minutesOf(list, true) / minutesOf(list) : 0;
            const first = p.days.find((d) => d.weekNumber === w && !d.isRestDay) || p.days.find((d) => d.weekNumber === w);
            return (
              <SurfaceButton
                key={w}
                className={s.weekSegment}
                aria-pressed={w === p.week}
                aria-label={`Semaine ${w} : ${Math.round(share * 100)} % validée`}
                onClick={() => first && p.select(first.dateKey)}
              >
                <span className={s.segmentTrack}>
                  <span className={`${s.segmentFill} motion-grow`} style={{ "--share": share } as CSSProperties} />
                </span>
                <small>S{w}</small>
              </SurfaceButton>
            );
          })}
        </div>
        <p className={s.journeyFoot}>
          <span>{formatDate(p.plan.startDate)}</span>
          <span>
            {p.streak} jours de régularité · <CatchUp missed={p.missed} />
          </span>
          <span>Objectif : {formatDate(p.plan.endDate)}</span>
        </p>
      </Surface>
      <div className={s.bGrid}>
        <Surface as="section" material="panel" padding="none" className={s.small} aria-label={`Semaine ${p.week}`}>
          <div className={s.rowHead}>
            <h2 className={s.sectionTitle}>Semaine {p.week}</h2>
            <WeekArrows weeks={p.weeks} week={p.week} shiftWeek={p.shiftWeek} />
          </div>
          <ul className={s.weekList}>
            {p.weekDays.map((d) => (
              <li key={d.id}>
                <SurfaceButton
                  className={s.weekRow}
                  aria-label={`${dayName(d)} ${Number(d.dateKey.slice(-2))}, ${dayState(d)}`}
                  aria-pressed={d.dateKey === p.day?.dateKey}
                  aria-current={d.dateKey === p.today ? "date" : undefined}
                  onClick={() => p.select(d.dateKey)}
                >
                  <span className={s.weekRowDay}>
                    {dayName(d)} <strong>{Number(d.dateKey.slice(-2))}</strong>
                  </span>
                  <span className={s.weekRowMarks}>
                    {daySkills(d).map((id) => (
                      <SkillMark key={id} skill={id} size="sm" title={skills[id].shortLabel} />
                    ))}
                  </span>
                  <span className={s.weekRowState}>
                    {d.completed ? <CorrectIcon size={iconSize.sm} aria-label="terminée" /> : dayState(d)}
                  </span>
                </SurfaceButton>
              </li>
            ))}
          </ul>
          <h3 className={s.kicker}>Compétences</h3>
          <SkillTotals days={p.days} />
        </Surface>
        <Surface as="section" material="panel" padding="none" className={s.lead} aria-label="Séance">
          {p.day && <Session day={p.day} today={p.today} toggle={p.toggle} compact />}
        </Surface>
      </div>
    </div>
  );
}

/* ── C · La semaine ────────────────────────────────────────────────────────────────────────── */

function WeekBoard(p: Shared) {
  return (
    <div className={s.c}>
      <header className={s.top}>
        <div>
          <span className={s.kicker}>
            {p.plan.currentLevel} → {p.plan.targetLevel} · {p.percent} % validé · {p.streak} jours de régularité
          </span>
          <h1 className={s.pageTitle}>Semaine {p.week}</h1>
        </div>
        <div className={s.topTools}>
          <ControlButton variant="secondary" size="row" icon={<TodayIcon size={iconSize.md} />} onClick={() => p.select(p.today)}>
            Aujourd’hui
          </ControlButton>
          <WeekArrows weeks={p.weeks} week={p.week} shiftWeek={p.shiftWeek} />
          <Utilities />
        </div>
      </header>
      <div className={s.board} role="group" aria-label={`Semaine ${p.week}`}>
        {p.weekDays.map((d, index) => (
          <Surface
            key={d.id}
            material="panel"
            padding="none"
            className={`${s.column} motion-enter`}
            style={{ "--motion-order": index } as CSSProperties}
            data-selected={d.dateKey === p.day?.dateKey || undefined}
            data-today={d.dateKey === p.today || undefined}
            data-rest={d.isRestDay || undefined}
          >
            <SurfaceButton
              className={s.columnHead}
              aria-pressed={d.dateKey === p.day?.dateKey}
              aria-current={d.dateKey === p.today ? "date" : undefined}
              aria-label={`${dayName(d)} ${Number(d.dateKey.slice(-2))}, ${dayState(d)}`}
              onClick={() => p.select(d.dateKey)}
            >
              <span>{dayName(d)}</span>
              <strong>{Number(d.dateKey.slice(-2))}</strong>
              <small>{d.completed ? <CorrectIcon size={iconSize.sm} /> : dayState(d)}</small>
            </SurfaceButton>
            <ul className={s.columnList}>
              {activitiesFor(d).map((a) => (
                <li key={a.id} data-done={a.checked || undefined}>
                  <SkillMark skill={skillOf(a)} size="sm" title={skills[skillOf(a)].shortLabel} />
                  <span>{a.title}</span>
                </li>
              ))}
            </ul>
          </Surface>
        ))}
      </div>
      <div className={s.cGrid}>
        <Surface as="section" material="panel" padding="none" className={`${s.lead} motion-unfold`} key={p.day?.dateKey} aria-label="Séance">
          {p.day && <Session day={p.day} today={p.today} toggle={p.toggle} compact />}
        </Surface>
        <Surface as="section" material="panel" padding="none" className={s.small} aria-label="Compétences">
          <span className={s.kicker}>Compétences · programme complet</span>
          <SkillTotals days={p.days} />
          <CatchUp missed={p.missed} />
        </Surface>
      </div>
    </div>
  );
}
