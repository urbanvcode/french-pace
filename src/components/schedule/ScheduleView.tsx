"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import ScheduleRegenerate from "./ScheduleRegenerate";
import ScheduleActivityList from "./ScheduleActivityList";
import TooltipButton from "@/components/ui/TooltipButton";

import VisualSelect from "@/components/ui/VisualSelect";
import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  List,
  SlidersHorizontal,
  MoreHorizontal,
  Check,
  Leaf,
  Target,
  Flame,
  History,
  Plus,
  Trash2,
  CheckCircle2,
  ChevronRight as MenuArrow,
  Play,
  RefreshCw,
  X,
  Hourglass,
  CalendarCheck2,
  Flag,
} from "lucide-react";
import { patch, post } from "@/components/ui";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  activitiesFor,
  formatDate,
  formatMinutes,
  inferWeekdays,
  localDate,
  missedActivities,
  readJson,
  validatedMinutes,
  weekday,
  WEEKDAYS,
  type Activity,
} from "@/lib/schedule/planner";
import { useAIProvider } from "@/lib/use-ai-provider";
import { estimateHours } from "@/lib/ai/schedule-prompt";
import ScheduleSetup from "./ScheduleSetup";
import ScheduleCalendar from "./ScheduleCalendar";
import ScheduleDayDetail from "./ScheduleDayDetail";
import ScheduleCatchUp from "./ScheduleCatchUp";
import { PlannerDialog, WeekdayPicker, skills } from "./PlannerPrimitives";
export type ScheduleDayData = {
  id: string;
  scheduleId: string;
  dateKey: string;
  weekNumber: number;
  dayLabel: string;
  totalMinutes: number;
  activitiesJson: string;
  themeLabel: string | null;
  isRestDay: boolean;
  completed: boolean;
  completedAt: string | null;
  notesJson: string;
};

export type ActiveSchedule = {
  planMode?: string;
  id: string;
  title: string;
  track: string;
  currentLevel: string;
  targetLevel: string;
  hoursPerDay: number;
  startDate: string;
  endDate: string;
  examType: string | null;
  summaryJson: string;
  profileJson?: string;
  createdAt?: string;
  updatedAt?: string;
  days: ScheduleDayData[];
};

type PastScheduleItem = {
  id: string;
  title: string;
  track: string;
  currentLevel: string;
  targetLevel: string;
  active: boolean;
  createdAt?: string;
  totalDays: number;
  studyDays: number;
  completedDays: number;
};

type StreakData = {
  currentStreak: number;
  longestStreak: number;
  totalDaysStudied: number;
};

type Props = {
  activeSchedule: ActiveSchedule | null;
  pastSchedules: PastScheduleItem[];
  streak: StreakData;
};

type ReschedulePreview = {
  token: string;
  oldEndDate: string;
  endDate: string;
  movedActivities: number;
  movedMinutes: number;
  affectedSessions: number;
  remainingMinutes: number;
  uncoveredMinutes?: number;
};
export default function ScheduleView({
  activeSchedule,
  pastSchedules,
  streak,
}: Props) {
  const { confirm, confirmDialog } = useConfirmDialog();
  const router = useRouter();
  const [schedule, setSchedule] = useState(activeSchedule);
  const [streakState, setStreak] = useState(streak);
  const [setup, setSetup] = useState(false);
  const [modal, setModal] = useState<"history" | "adjust" | null>(null);
  const [view, setView] = useState<
    "today" | "week" | "month" | "catchup" | "activities"
  >("today");
  const today = localDate();
  const [selectedDate, setSelectedDate] = useState(today);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState<(() => void) | null>(null);
  const [hours, setHours] = useState(
    Math.min(3.5, activeSchedule?.hoursPerDay || 1),
  );
  const [weekdays, setWeekdays] = useState(
    inferWeekdays(activeSchedule?.profileJson, activeSchedule?.days || []),
  );
  const [preview, setPreview] = useState<ReschedulePreview | null>(null);
  const { provider, ready: providerReady } = useAIProvider();
  const [notice, setNotice] = useState("");
  useEffect(() => {
    setSchedule(activeSchedule);
    setStreak(streak);
  }, [activeSchedule, streak]);
  // Prepare today's and the next study day's practice in the background so
  // opening an activity never waits for generation. The server runs one job at a time.
  useEffect(() => {
    if (!providerReady || !activeSchedule || provider === "manual") return;
    void fetch("/api/scheduled-activities/prepare", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider }),
    }).catch(() => {});
  }, [providerReady, provider, activeSchedule?.id]);
  useEffect(() => setPreview(null), [hours, weekdays]);
  const summary = readJson<Record<string, any>>(schedule?.summaryJson, {});
  const days = schedule?.days || [];
  const missed = missedActivities(days, today);
  const day =
    days.find((d) => d.dateKey === selectedDate) ||
    days.find((d) => d.dateKey >= today && !d.completed) ||
    days.at(-1);
  const weekDays = days.filter((d) => d.weekNumber === day?.weekNumber);
  const studyDays = days.filter((d) => !d.isRestDay);
  const done = days.reduce((sum, d) => sum + validatedMinutes(d), 0);
  const planned = days.reduce((sum, d) => sum + d.totalMinutes, 0);
  let benchmark = Number(summary.totalHours) || 0;
  if (!benchmark && schedule)
    try {
      benchmark = estimateHours(schedule.currentLevel, schedule.targetLevel);
    } catch {
      benchmark = planned / 60;
    }
  const remaining = Math.max(0, benchmark * 60 - done);
  const ringGradient = `pl-ring-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const journeyPercent = planned
    ? Math.min(100, Math.round((done / planned) * 100))
    : 0;
  const weeklyDone = weekDays.reduce((sum, d) => sum + validatedMinutes(d), 0);
  const weeklyTotal = weekDays.reduce((sum, d) => sum + d.totalMinutes, 0);
  const weeklySkills = [
    ...new Set(weekDays.flatMap((d) => activitiesFor(d).map((a) => a.skill))),
  ];
  const maxDailyMinutes = Math.max(1, ...weekDays.map((d) => d.totalMinutes));
  const nextDay = days.find(
    (d) => d.dateKey > (day?.dateKey || today) && !d.isRestDay && !d.completed,
  );
  const finished = studyDays.length > 0 && studyDays.every((d) => d.completed);
  const skillMinutes: Record<string, { planned: number; completed: number }> =
    Object.fromEntries(
      Object.keys(skills).map((key) => [key, { planned: 0, completed: 0 }]),
    );
  studyDays.forEach((d) =>
    activitiesFor(d).forEach((activity) => {
      const entry = (skillMinutes[activity.skill] ||= {
        planned: 0,
        completed: 0,
      });
      entry.planned += activity.minutes;
      if (activity.checked) entry.completed += activity.minutes;
    }),
  );
  const milestone = Array.isArray(summary.milestones)
    ? summary.milestones.find(
        (m: { week: number }) => m.week >= (day?.weekNumber || 1),
      )
    : null;
  async function saveDay(
    changes: Record<string, unknown>,
    dateKey = day?.dateKey,
  ) {
    if (!schedule || !day) return;
    const result = await patch<{
      day: ScheduleDayData;
      streak: StreakData | null;
    }>(`/api/schedule/${schedule.id}/day`, {
      dateKey,
      today,
      ...changes,
    });
    setSchedule((current) =>
      current
        ? {
            ...current,
            days: current.days.map((d) =>
              d.id === result.day.id ? result.day : d,
            ),
          }
        : current,
    );
    if (result.streak) setStreak(result.streak);
  }
  async function complete(
    changes: Record<string, unknown>,
    dateKey = day?.dateKey,
  ) {
    setPending(true);
    setError("");
    setRetry(null);
    try {
      await saveDay(changes, dateKey);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Enregistrement impossible.");
      setRetry(() => () => void complete(changes, dateKey));
    } finally {
      setPending(false);
    }
  }
  async function reschedule(mode: "preview" | "apply") {
    if (!schedule) return;
    setPending(true);
    setError("");
    try {
      const result = await post<ReschedulePreview>(
        `/api/schedule/${schedule.id}/reschedule`,
        {
          mode,
          today,
          hoursPerDay: hours,
          selectedWeekdays: weekdays,
          token: preview?.token,
        },
      );
      if (mode === "preview") setPreview(result);
      else {
        setModal(null);
        setPreview(null);
        setNotice(
          "Programme ajusté. Votre rythme et vos activités validées sont préservés.",
        );
        router.refresh();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible de replanifier.");
      setPreview(null);
    } finally {
      setPending(false);
    }
  }
  function selectDate(date: string) {
    setSelectedDate(date);
    setError("");
    setRetry(null);
  }
  function selectView(mode: typeof view) {
    setView(mode);
    if (mode === "today") selectDate(today);
  }
  function shiftWeek(offset: number) {
    const target = days.find(
      (d) => d.weekNumber === (day?.weekNumber || 1) + offset,
    );
    if (target) selectDate(target.dateKey);
  }
  async function activate(id: string) {
    setPending(true);
    setError("");
    try {
      await patch(`/api/schedule/${id}`, { active: true });
      setModal(null);
      setSetup(false);
      setView("today");
      setSelectedDate(today);
      router.refresh();
    } catch {
      setError("Impossible d’activer ce programme.");
    } finally {
      setPending(false);
    }
  }
  async function remove(id: string, title = schedule?.title || "ce programme") {
    if (
      !(await confirm({
        title: `Supprimer « ${title} » ?`,
        message:
          "Ce programme et toute sa progression seront supprimés définitivement.",
        confirmLabel: "Supprimer le programme",
        destructive: true,
      }))
    )
      return;
    setPending(true);
    try {
      const response = await fetch(`/api/schedule/${id}`, { method: "DELETE" });
      if (!response.ok) throw new Error();
      router.refresh();
    } catch {
      setError("Impossible de supprimer le programme.");
    } finally {
      setPending(false);
    }
  }
  const errors = error && (
    <div role="alert" className="pl-warning">
      {error}
      {retry && (
        <button className="pl-text-button" disabled={pending} onClick={retry}>
          Réessayer
        </button>
      )}
    </div>
  );
  return formatQuotedNodes((
    <div className="planner">
      {!schedule || setup ? (
        <>
          <div className="pl-setup-actions">
            {pastSchedules.length > 0 && (
              <button
                className="pl-secondary"
                onClick={() => setModal("history")}
              >
                Historique
              </button>
            )}
            {schedule && (
              <button className="pl-secondary" onClick={() => setSetup(false)}>
                Retour à mon programme
              </button>
            )}
          </div>
          <ScheduleSetup
            onComplete={() => {
              setSetup(false);
              setView("today");
              setSelectedDate(today);
              router.refresh();
            }}
          />
        </>
      ) : (
        <>
          <header className="pl-page-header">
            <div>
              <span className="pl-kicker">
                MON PARCOURS ·{" "}
                {schedule.track === "exam"
                  ? "PRÉPARATION EXAMEN"
                  : "FRANÇAIS AU QUOTIDIEN"}
              </span>
              <h1>
                {schedule.currentLevel}{" "}
                <span className="pl-heading-arrow">→</span>{" "}
                {schedule.targetLevel}
                <span className="pl-heading-caption">
                  Chaque séance vous rapproche.
                </span>
              </h1>
              <p>
                {schedule.title} · Objectif : {formatDate(schedule.endDate)}
              </p>
              <div
                className="pl-journey"
                role="img"
                aria-label={`Parcours ${schedule.currentLevel} vers ${schedule.targetLevel} : ${journeyPercent} % de la pratique planifiée validée`}
              >
                <span className="pl-journey-level">
                  {schedule.currentLevel}
                </span>
                <span className="pl-journey-track" aria-hidden="true">
                  <span
                    className="pl-journey-fill"
                    style={{ width: `${journeyPercent}%` }}
                  />
                  <span
                    className="pl-journey-marker"
                    style={{ left: `${journeyPercent}%` }}
                  />
                </span>
                <span className="pl-journey-level pl-journey-target">
                  {schedule.targetLevel}
                </span>
                <small>{formatDate(schedule.startDate)}</small>
                <small>{formatDate(schedule.endDate)}</small>
              </div>
            </div>
            <div className="pl-header-actions">
              <ScheduleRegenerate
                id={schedule.id}
                totalDays={schedule.days.length}
                title={schedule.title}
                onApplied={(count) => {
                  setNotice(
                    `${count} séances régénérées. Vos activités terminées et vos notes sont conservées.`,
                  );
                  router.refresh();
                }}
              />
              <TooltipButton
                className="pl-icon-button"
                tooltip="Adapter mon plan"
                aria-label="Adapter mon plan"
                onClick={() => {
                  setHours(Math.min(3.5, Math.max(0.5, schedule.hoursPerDay)));
                  setWeekdays(inferWeekdays(schedule.profileJson, days));
                  setPreview(null);
                  setError("");
                  setModal("adjust");
                }}
              >
                <SlidersHorizontal size={16} />
              </TooltipButton>
              <TooltipButton
                className="pl-icon-button"
                tooltip="Historique"
                aria-label="Historique"
                onClick={() => setModal("history")}
              >
                <History size={18} />
              </TooltipButton>
              <TooltipButton
                className="pl-icon-button"
                tooltip="Nouveau programme"
                aria-label="Nouveau programme"
                onClick={() => setSetup(true)}
              >
                <Plus size={18} />
              </TooltipButton>
              <TooltipButton
                className="pl-icon-button"
                tooltip="Supprimer le programme"
                aria-label="Supprimer le programme"
                disabled={pending}
                onClick={() => void remove(schedule.id, schedule.title)}
              >
                <Trash2 size={18} />
              </TooltipButton>
            </div>
          </header>
          {notice && (
            <p className="pl-notice" role="status">
              {notice}
            </p>
          )}
          {!modal && errors}
          {summary.warning && (
            <details className="pl-warning">
              <summary>Rythme intensif · activités plafonnées à 3 h 30</summary>
              <p>{summary.warning}</p>
            </details>
          )}
          {Number(summary.uncoveredMinutes) > 0 && (
            <p className="pl-warning">
              {formatMinutes(Number(summary.uncoveredMinutes))} du parcours
              restent à programmer après la date cible.
            </p>
          )}
          <section className="pl-metrics" aria-label="Progression du parcours">
            <article className="pl-metric-hero">
              <svg
                className="pl-ring"
                viewBox="0 0 64 64"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id={ringGradient} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#d77e9a" />
                    <stop offset="55%" stopColor="#8a7be0" />
                    <stop offset="100%" stopColor="#5b8def" />
                  </linearGradient>
                </defs>
                <circle cx="32" cy="32" r="27" pathLength={100} />
                <circle
                  cx="32"
                  cy="32"
                  r="27"
                  pathLength={100}
                  stroke={`url(#${ringGradient})`}
                  strokeDasharray={`${journeyPercent} 100`}
                />
              </svg>
              <div>
                <span>PRATIQUE VALIDÉE</span>
                <strong>{formatMinutes(done)}</strong>
                <small>sur {formatMinutes(planned)} planifiées</small>
              </div>
              <progress max={Math.max(1, planned)} value={done} />
            </article>
            <article>
              <i className="pl-metric-icon" aria-hidden="true">
                <Hourglass size={16} />
              </i>
              <span>PARCOURS RESTANT</span>
              <strong>{formatMinutes(remaining)}</strong>
              <small>volume de référence : {benchmark} h</small>
            </article>
            <article>
              <i className="pl-metric-icon" aria-hidden="true">
                <CalendarCheck2 size={16} />
              </i>
              <span>SEMAINE SÉLECTIONNÉE</span>
              <strong>
                {weeklyTotal ? Math.round((weeklyDone / weeklyTotal) * 100) : 0}
                <em>%</em>
              </strong>
              <small>
                {formatMinutes(weeklyDone)} / {formatMinutes(weeklyTotal)}{" "}
                validées
              </small>
            </article>
            <article>
              <i className="pl-metric-icon" aria-hidden="true">
                <Flag size={16} />
              </i>
              <span>DERNIÈRE SÉANCE PRÉVUE</span>
              <strong className="pl-date-metric">
                {formatDate(studyDays.at(-1)?.dateKey || schedule.endDate)}
              </strong>
              <small>
                {Math.max(0, Math.round((benchmark * 60 - planned) / 60)) > 0
                  ? `${formatMinutes(Math.max(0, benchmark * 60 - planned))} restent à programmer`
                  : "Le volume du parcours est planifié"}
              </small>
            </article>
          </section>
          {finished && (
            <div className="pl-notice">
              <strong>Toutes vos séances sont validées.</strong>
              <p>
                {remaining > 0
                  ? `${formatMinutes(remaining)} du volume de référence restent à programmer. Vous pouvez créer un parcours complémentaire.`
                  : "Votre volume de pratique est complété. Le niveau CECR doit être évalué séparément."}
              </p>
            </div>
          )}
          <div className="pl-workspace-heading">
            <div className="pl-view-controls">
              <nav className="pl-tabs" aria-label="Vue du programme">
                {(["today", "week", "month"] as const).map((mode) => (
                  <button
                    key={mode}
                    aria-pressed={view === mode}
                    onClick={() => selectView(mode)}
                  >
                    {mode === "today"
                      ? "Aujourd’hui"
                      : mode === "week"
                        ? "Semaine"
                        : "Mois"}
                  </button>
                ))}
              </nav>
              <TooltipButton
                className="pl-icon-button"
                tooltip="Toutes les activités"
                aria-label="Toutes les activités"
                aria-pressed={view === "activities"}
                onClick={() => selectView("activities")}
              >
                <List size={18} />
              </TooltipButton>
              <button
                className="pl-catchup-tab"
                aria-pressed={view === "catchup"}
                aria-label={`À rattraper · ${missed.length}`}
                onClick={() => selectView("catchup")}
              >
                <History size={16} /> À rattraper{" "}
                <span className="pl-catchup-badge">{missed.length}</span>
              </button>
            </div>
            <span>
              <Flame size={16} />
              {streakState.currentStreak} jours de régularité
            </span>
          </div>
          <div
            className="pl-dashboard-layout"
            style={
              view === "activities"
                ? { gridTemplateColumns: "minmax(0, 1fr)" }
                : undefined
            }
          >
            <main className="pl-main-column">
              {view === "activities" && (
                <ScheduleActivityList
                  days={days}
                  pending={pending}
                  onToggle={(date, a) =>
                    void complete(
                      { activityId: a.id, checked: !a.checked },
                      date,
                    )
                  }
                  onOpenDay={(date) => {
                    setView("week");
                    selectDate(date);
                  }}
                />
              )}
              {view === "catchup" && (
                <ScheduleCatchUp
                  entries={missed}
                  pending={pending}
                  onComplete={(dateKey, activity) =>
                    void complete(
                      { activityId: activity.id, checked: true },
                      dateKey,
                    )
                  }
                />
              )}
              {view === "week" && (
                <section className="pl-panel pl-week-panel">
                  <header>
                    <div>
                      <span className="pl-kicker">VOTRE ORGANISATION</span>
                      <h2>Semaine {day?.weekNumber || 1}</h2>
                    </div>
                    <div>
                      <TooltipButton
                        tooltip="Semaine précédente"
                        className="pl-icon-button"
                        aria-label="Semaine précédente"
                        disabled={
                          !days.some(
                            (d) => d.weekNumber === (day?.weekNumber || 1) - 1,
                          )
                        }
                        onClick={() => shiftWeek(-1)}
                      >
                        <ChevronLeft size={18} />
                      </TooltipButton>
                      <TooltipButton
                        tooltip="Semaine suivante"
                        className="pl-icon-button"
                        aria-label="Semaine suivante"
                        disabled={
                          !days.some(
                            (d) => d.weekNumber === (day?.weekNumber || 1) + 1,
                          )
                        }
                        onClick={() => shiftWeek(1)}
                      >
                        <ChevronRight size={18} />
                      </TooltipButton>
                    </div>
                  </header>
                  <div className="pl-week-strip">
                    {weekDays.map((d) =>
                      (() => {
                        const dayActivities = activitiesFor(d);
                        const daySkills = [
                          ...new Set(dayActivities.map((a) => a.skill)),
                        ];
                        const dayColor =
                          skills[daySkills[0]]?.color || "var(--green)";
                        const skillNames = daySkills
                          .map((key) => skills[key]?.label || key)
                          .join(", ");
                        return (
                          <button
                            key={d.id}
                            className={`${d.dateKey < today ? "is-past " : ""}${daySkills.length ? "has-activities" : "is-rest"}`}
                            style={
                              { "--day-color": dayColor } as React.CSSProperties
                            }
                            aria-label={`${WEEKDAYS[weekday(d.dateKey) - 1]} ${Number(d.dateKey.slice(-2))}, ${d.isRestDay ? "repos" : d.completed ? "terminée" : formatMinutes(d.totalMinutes)}${skillNames ? ` · ${skillNames}` : ""}`}
                            aria-pressed={d.dateKey === day?.dateKey}
                            aria-current={
                              d.dateKey === today ? "date" : undefined
                            }
                            onClick={() => selectDate(d.dateKey)}
                          >
                            <span>{WEEKDAYS[weekday(d.dateKey) - 1]}</span>
                            <strong>{Number(d.dateKey.slice(-2))}</strong>
                            <small>
                              {d.completed ? (
                                <Check size={14} />
                              ) : d.isRestDay ? (
                                <Leaf size={14} />
                              ) : (
                                formatMinutes(d.totalMinutes)
                              )}
                            </small>
                            {daySkills.length > 0 && (
                              <span
                                className="pl-day-skills"
                                aria-hidden="true"
                              >
                                {daySkills.slice(0, 4).map((key) => {
                                  const SkillIcon =
                                    skills[key]?.icon || CalendarDays;
                                  return (
                                    <i
                                      key={key}
                                      style={
                                        {
                                          "--skill-color":
                                            skills[key]?.color ||
                                            "var(--green)",
                                        } as React.CSSProperties
                                      }
                                    >
                                      <SkillIcon size={11} />
                                    </i>
                                  );
                                })}
                              </span>
                            )}
                          </button>
                        );
                      })(),
                    )}
                  </div>
                </section>
              )}
              {view === "month" && (
                <ScheduleCalendar
                  days={days}
                  selectedDate={day?.dateKey || today}
                  onSelectDate={selectDate}
                />
              )}
              {view === "today" && day?.dateKey !== today && (
                <p className="pl-notice">
                  {today > schedule.endDate
                    ? "Votre calendrier est terminé. Adaptez le plan pour reprendre les activités restantes."
                    : `Pas de séance aujourd’hui. Voici votre prochaine séance disponible : ${day ? formatDate(day.dateKey) : ""}.`}
                </p>
              )}
              {view !== "catchup" &&
                view !== "activities" &&
                (day ? (
                  <ScheduleDayDetail
                    key={day.id}
                    day={day}
                    nextDay={nextDay}
                    pending={pending}
                    onActivity={(a: Activity) =>
                      void complete({ activityId: a.id, checked: !a.checked })
                    }
                    onDay={() => void complete({ completed: !day.completed })}
                    onNotes={(text) =>
                      saveDay({ notesJson: JSON.stringify({ text }) })
                    }
                  />
                ) : (
                  <div className="pl-panel pl-rest">
                    <CalendarDays size={30} />
                    <h2>Aucune séance prévue</h2>
                    <p>Adaptez votre programme pour organiser la suite.</p>
                  </div>
                ))}
            </main>
            {view !== "activities" && (
              <aside className="pl-side-column">
                <section className="pl-panel">
                  <span className="pl-kicker">VOTRE RÉGULARITÉ</span>
                  <h3>La semaine en un regard</h3>
                  <div
                    className="pl-week-chart"
                    role="group"
                    aria-label="Répartition quotidienne des compétences. Survolez ou sélectionnez un segment pour afficher la séance du jour."
                  >
                    {weekDays.map((d) => {
                      const activities = activitiesFor(d);
                      const dayTotal = activities.reduce(
                        (sum, a) => sum + a.minutes,
                        0,
                      );
                      const dailySkills = [
                        ...new Set(activities.map((a) => a.skill)),
                      ];
                      return (
                        <div className="pl-chart-day" key={d.id}>
                          <div
                            className="pl-chart-stack"
                            style={{
                              height: `${Math.max(4, (d.totalMinutes / maxDailyMinutes) * 96)}px`,
                            }}
                          >
                            {dailySkills.map((key) => {
                              const skill = skills[key] || {
                                label: "Pratique",
                                color: "#484850",
                                icon: CalendarDays,
                              };
                              const minutes = activities
                                .filter((a) => a.skill === key)
                                .reduce((sum, a) => sum + a.minutes, 0);
                              const validated = d.completed
                                ? minutes
                                : activities
                                    .filter((a) => a.skill === key && a.checked)
                                    .reduce((sum, a) => sum + a.minutes, 0);
                              return (
                                <button
                                  key={key}
                                  type="button"
                                  className="pl-chart-segment"
                                  style={
                                    {
                                      "--segment-color": skill.color,
                                      flex: `${minutes} 1 0px`,
                                      "--validated-share": `${minutes ? (validated / minutes) * 100 : 0}%`,
                                    } as React.CSSProperties
                                  }
                                  title={`${skill.label} · ${formatMinutes(minutes)} prévus · ${formatMinutes(validated)} validés`}
                                  aria-label={`${WEEKDAYS[weekday(d.dateKey) - 1]}, ${skill.label} : ${formatMinutes(minutes)} prévus, ${formatMinutes(validated)} validés. Afficher cette journée.`}
                                  aria-pressed={selectedDate === d.dateKey}
                                  onClick={() => {
                                    selectDate(d.dateKey);
                                    setView("today");
                                  }}
                                />
                              );
                            })}
                          </div>
                          <button
                            className="pl-chart-day-label"
                            type="button"
                            aria-pressed={selectedDate === d.dateKey}
                            onClick={() => {
                              selectDate(d.dateKey);
                              setView("today");
                            }}
                          >
                            {WEEKDAYS[weekday(d.dateKey) - 1]}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  <div className="pl-chart-legend" aria-label="Compétences">
                    {weeklySkills.map((key) => (
                      <span key={key}>
                        <i
                          style={{
                            background: skills[key]?.color || "var(--green)",
                          }}
                        />
                        {skills[key]?.label || "Pratique"}
                      </span>
                    ))}
                  </div>
                  <p className="pl-chart-caption">
                    Gris : temps prévu. Couleur : activités validées. Une
                    nouvelle séance commence à zéro.
                  </p>
                  <small>
                    {formatMinutes(weeklyDone)} validées cette semaine
                  </small>
                </section>
                <section className="pl-panel">
                  <span className="pl-kicker">VOTRE PRATIQUE</span>
                  <h3>Vos compétences</h3>
                  <p className="pl-muted">
                    Pratique cumulée · programme complet
                  </p>
                  <p className="pl-skill-summary">
                    {done === 0
                      ? "Vos activités validées feront progresser ces barres."
                      : `${formatMinutes(done)} validées sur ${formatMinutes(planned)} planifiées dans ce programme.`}
                  </p>
                  <div className="pl-skills">
                    {Object.entries(skillMinutes).map(([key, value]) => (
                      <div
                        key={key}
                        style={
                          {
                            "--skill-color":
                              skills[key]?.color || "var(--green)",
                          } as React.CSSProperties
                        }
                      >
                        <span>
                          {(() => {
                            const SkillIcon = skills[key]?.icon || CalendarDays;
                            return (
                              <i className="pl-skill-chip" aria-hidden="true">
                                <SkillIcon size={13} />
                              </i>
                            );
                          })()}
                          {skills[key]?.label || "Pratique"}
                          <strong>
                            {formatMinutes(value.completed)}{" "}
                            <small>/ {formatMinutes(value.planned)}</small>
                          </strong>
                        </span>
                        <progress
                          max={Math.max(1, value.planned)}
                          value={value.completed}
                          style={
                            {
                              "--progress-color":
                                skills[key]?.color || "var(--green)",
                            } as React.CSSProperties
                          }
                          aria-label={`${skills[key]?.label || key} : ${value.completed} minutes validées sur ${value.planned} prévues`}
                        />
                      </div>
                    ))}
                  </div>
                  <p className="pl-chart-caption" style={{ marginTop: 14 }}>
                    Les barres suivent le temps de pratique validé, pas un
                    niveau de maîtrise. Elles restent cumulatives quand vous
                    changez de semaine.
                  </p>
                </section>
                <section className="pl-panel pl-milestone">
                  <Target size={24} />
                  <span className="pl-kicker">PROCHAINE ÉTAPE</span>
                  <h3>
                    {milestone
                      ? `Semaine ${milestone.week}`
                      : nextDay
                        ? formatDate(nextDay.dateKey)
                        : "Consolider vos acquis"}
                  </h3>
                  <p>
                    {milestone?.label ||
                      nextDay?.themeLabel ||
                      "Reprenez vos notes et identifiez les compétences à approfondir."}
                  </p>
                  {nextDay && (
                    <button
                      className="pl-text-button"
                      onClick={() => {
                        selectDate(nextDay.dateKey);
                        setView("week");
                      }}
                    >
                      Voir la prochaine séance
                      <ArrowRight size={14} />
                    </button>
                  )}
                </section>
              </aside>
            )}
          </div>
          <p className="pl-footnote">
            Les minutes validées correspondent aux activités cochées, pas à une
            mesure chronométrée. La progression ne constitue pas une
            certification CECR.
          </p>
        </>
      )}
      {modal === "history" && (
        <PlannerDialog title="Vos programmes" onClose={() => setModal(null)}>
          {errors}
          {pastSchedules.length ? (
            pastSchedules.map((s) => (
              <article
                className={`pl-history-item ${s.active ? "is-active" : ""}`}
                key={s.id}
              >
                <div>
                  <strong>{s.title}</strong>
                  <p>
                    {s.currentLevel} → {s.targetLevel} · {s.completedDays} /{" "}
                    {s.studyDays} jours validés
                  </p>
                </div>
                <div className="pl-history-actions">
                  {s.active ? (
                    <span className="pl-history-active">
                      <CheckCircle2 size={16} /> Programme actif
                    </span>
                  ) : (
                    <button
                      className="pl-secondary pl-history-resume"
                      disabled={pending}
                      onClick={() => void activate(s.id)}
                    >
                      <Play size={15} fill="currentColor" /> Reprendre
                    </button>
                  )}
                  <ScheduleRegenerate
                    compact
                    totalDays={s.totalDays}
                    id={s.id}
                    title={s.title}
                    onApplied={(count) => {
                      setNotice(`${count} séances régénérées.`);
                      setModal(null);
                      router.refresh();
                    }}
                  />
                  <TooltipButton
                    tooltip="Supprimer ce programme"
                    className="pl-icon-button pl-history-delete"
                    disabled={pending}
                    aria-label={`Supprimer ${s.title}`}
                    onClick={() => void remove(s.id, s.title)}
                  >
                    <X size={17} />
                  </TooltipButton>
                </div>
              </article>
            ))
          ) : (
            <p>Aucun programme enregistré.</p>
          )}
        </PlannerDialog>
      )}
      {modal === "adjust" && (
        <PlannerDialog
          title="Adapter mon plan"
          onClose={() => {
            if (!pending) setModal(null);
          }}
        >
          <p>
            Les activités non terminées, y compris celles manquées, sont
            réparties à partir d’aujourd’hui. Les activités validées et vos
            notes restent conservées.
          </p>
          <label className="pl-field">
            Temps par jour d’étude
            <VisualSelect
              aria-label="Temps par jour d’étude"
              value={hours}
              disabled={pending}
              onChange={(e) => setHours(Number(e.target.value))}
            >
              {[0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((h) => (
                <option value={h} key={h}>
                  {formatMinutes(h * 60)}
                </option>
              ))}
            </VisualSelect>
          </label>
          <h3>Mes jours d’étude</h3>
          <WeekdayPicker
            value={weekdays}
            onChange={(d) => {
              if (!pending) setWeekdays(d);
            }}
          />
          {errors}
          {preview && (
            <div className="pl-reschedule-preview" aria-live="polite">
              <span className="pl-kicker">APERÇU DES CHANGEMENTS</span>
              <h3>
                {formatDate(preview.oldEndDate)} → {formatDate(preview.endDate)}
              </h3>
              <p>
                {preview.movedActivities} activités déplacées ·{" "}
                {preview.affectedSessions} séances concernées
              </p>
              <p>
                {formatMinutes(preview.remainingMinutes)} de pratique restante,
                au rythme de {formatMinutes(hours * 60)} par jour maximum.
              </p>
              <small>
                {schedule?.planMode === "goal"
                  ? `La date cible est conservée. ${formatMinutes(preview.uncoveredMinutes || 0)} restent à programmer après cette date.`
                  : "La date est prolongée si nécessaire. Aucune surcharge n’est ajoutée à demain."}
              </small>
            </div>
          )}
          <footer className="pl-dialog-actions">
            <button
              className="pl-secondary"
              disabled={pending}
              onClick={() => setModal(null)}
            >
              Annuler
            </button>
            <button
              className="pl-primary"
              disabled={pending || !weekdays.length}
              onClick={() => void reschedule(preview ? "apply" : "preview")}
            >
              {pending
                ? "Calcul en cours…"
                : preview
                  ? "Appliquer ces changements"
                  : "Prévisualiser les changements"}
            </button>
          </footer>
        </PlannerDialog>
      )}
      {confirmDialog}
    </div>
  ));
}
