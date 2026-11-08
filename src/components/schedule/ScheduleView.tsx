"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import ScheduleRegenerate from "./ScheduleRegenerate";
import ScheduleActivityList from "./ScheduleActivityList";
import VisualSelect from "@/components/ui/VisualSelect";
import { useEffect, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import {
  AddIcon,
  AllActivitiesIcon,
  BackIcon,
  CancelIcon,
  ConfirmIcon,
  ContinueIcon,
  CorrectIcon,
  DeleteIcon,
  HistoryIcon,
  MilestoneIcon,
  NextIcon,
  OptionsIcon,
  PlayIcon,
  PreviousIcon,
  RefreshIcon,
  RestDayIcon,
  RevealIcon,
  StreakIcon,
  TodayIcon,
  iconSize,
} from "@/components/ui/icons";
import { patch, post } from "@/components/ui";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import Chip from "@/components/ui/Chip";
import PageWash from "@/components/ui/PageWash";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import SkillMark from "@/components/ui/SkillMark";
import { ProgressBar } from "@/components/ui/Progress";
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
import { skillIdOf, weekBlocks } from "@/lib/schedule/week-blocks";
import ScheduleSetup from "./ScheduleSetup";
import ScheduleCalendar from "./ScheduleCalendar";
import ScheduleDayDetail from "./ScheduleDayDetail";
import ScheduleCatchUp from "./ScheduleCatchUp";
import { DialogActions, PlanifierDialog, PlannerProblem, WeekdayPicker, skills } from "./PlannerPrimitives";
import s from "./ScheduleView.module.css";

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

type View = "today" | "week" | "month" | "catchup" | "activities";

/**
 * The Planifier (12.13, direction « Le parcours »). The path to the target level leads: the two
 * levels, the share of practice validated and one segment per week. Below it, the selected week as
 * a list of days with their time by competence, the competences, the next step, and the selected
 * day's session (or the month, the catch-up list, the whole list). Glass over the flag wash.
 */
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
  const [view, setView] = useState<View>("today");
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
  const week = day?.weekNumber || 1;
  const weekDays = days.filter((d) => d.weekNumber === day?.weekNumber);
  const weekNumbers = [...new Set(days.map((d) => d.weekNumber))];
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
    ? summary.milestones.find((m: { week: number }) => m.week >= week)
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
  function selectView(mode: View) {
    setView(mode);
    if (mode === "today") selectDate(today);
  }
  function showWeek(number: number) {
    const target =
      days.find((d) => d.weekNumber === number && d.dateKey === today) ||
      days.find((d) => d.weekNumber === number && !d.isRestDay) ||
      days.find((d) => d.weekNumber === number);
    if (!target) return;
    selectDate(target.dateKey);
    if (view === "catchup" || view === "activities") setView("week");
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
    <PlannerProblem>
      <span>{error}</span>
      {retry && (
        <ControlButton
          variant="quiet"
          size="row"
          icon={<RefreshIcon size={iconSize.md} />}
          disabled={pending}
          onClick={retry}
        >
          Réessayer
        </ControlButton>
      )}
    </PlannerProblem>
  );
  const historyDialog = modal === "history" && (
    <PlanifierDialog title="Vos programmes" onClose={() => setModal(null)}>
      {errors}
      {pastSchedules.length ? (
        pastSchedules.map((item) => (
          <article
            className={s.historyItem} data-part="history-item" data-active={item.active || undefined}
            key={item.id}
          >
            <div>
              <strong>{item.title}</strong>
              <span className={s.historyMeta}>
                {item.currentLevel} → {item.targetLevel} · {item.completedDays} /{" "}
                {item.studyDays} jours validés
              </span>
            </div>
            <div className={s.historyActions}>
              {item.active ? (
                <span className={s.historyActive}>
                  <CorrectIcon size={iconSize.sm} /> Programme actif
                </span>
              ) : (
                <ControlButton
                  variant="secondary"
                  size="row"
                                    icon={<PlayIcon size={iconSize.md} />}
                  disabled={pending}
                  onClick={() => void activate(item.id)}
                >
                  Reprendre
                </ControlButton>
              )}
              <ScheduleRegenerate
                compact
                totalDays={item.totalDays}
                id={item.id}
                title={item.title}
                onApplied={(count) => {
                  setNotice(`${count} séances régénérées.`);
                  setModal(null);
                  router.refresh();
                }}
              />
              <ControlButton
                variant="icon"
                tooltip="Supprimer ce programme"
                                disabled={pending}
                aria-label={`Supprimer ${item.title}`}
                onClick={() => void remove(item.id, item.title)}
              >
                <DeleteIcon size={iconSize.md} />
              </ControlButton>
            </div>
          </article>
        ))
      ) : (
        <p>Aucun programme enregistré.</p>
      )}
    </PlanifierDialog>
  );
  if (!schedule || setup)
    return formatQuotedNodes((
      <div className={`planner ${s.page}`}>
        <PageWash />
        <div className={s.setupActions}>
          {pastSchedules.length > 0 && (
            <ControlButton
              variant="secondary"
              size="row"
              icon={<HistoryIcon size={iconSize.md} />}
              onClick={() => setModal("history")}
            >
              Historique
            </ControlButton>
          )}
          {schedule && (
            <ControlButton
              variant="secondary"
              size="row"
              icon={<BackIcon size={iconSize.md} />}
              onClick={() => setSetup(false)}
            >
              Retour à mon programme
            </ControlButton>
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
        {historyDialog}
        {confirmDialog}
      </div>
    ));
  const trackLabel =
    schedule.track === "exam" ? "Préparation examen" : "Français au quotidien";
  const lastStudy = studyDays.at(-1)?.dateKey || schedule.endDate;
  const unplanned = Math.max(0, benchmark * 60 - planned);
  return formatQuotedNodes((
    <div className={`planner ${s.page}`}>
      <PageWash />
      <Surface
        as="section"
        material="panel"
        padding="none"
        className={`${s.journey} motion-enter`}
        style={{ "--motion-order": 0 } as CSSProperties}
        aria-label="Mon parcours"
      >
        <header className={s.journeyTop}>
          <div>
            <span className={s.kicker}>Mon parcours · {trackLabel}</span>
            <h1 className={s.title}>{schedule.title}</h1>
          </div>
          <ControlGroup aria-label="Programme" className={s.tools}>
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
            <ControlButton
              variant="icon"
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
              <OptionsIcon size={iconSize.md} />
            </ControlButton>
            <ControlButton
              variant="icon"
              tooltip="Historique"
              aria-label="Historique"
              onClick={() => setModal("history")}
            >
              <HistoryIcon size={iconSize.md} />
            </ControlButton>
            <ControlButton
              variant="icon"
              tooltip="Nouveau programme"
              aria-label="Nouveau programme"
              onClick={() => setSetup(true)}
            >
              <AddIcon size={iconSize.md} />
            </ControlButton>
            <ControlButton
              variant="icon"
              tooltip="Supprimer le programme"
              aria-label="Supprimer le programme"
              disabled={pending}
              onClick={() => void remove(schedule.id, schedule.title)}
            >
              <DeleteIcon size={iconSize.md} />
            </ControlButton>
          </ControlGroup>
        </header>
        <div
          className={s.levels}
          role="img"
          aria-label={`Parcours ${schedule.currentLevel} vers ${schedule.targetLevel} : ${journeyPercent} % de la pratique planifiée validée`}
        >
          <span className={s.levelFrom}>{schedule.currentLevel}</span>
          <span className={s.levelPercent}>
            <strong>{journeyPercent} %</strong>
            <span>de la pratique validée</span>
          </span>
          <span className={s.levelTo}>{schedule.targetLevel}</span>
        </div>
        <div className={s.weeks} role="group" aria-label="Semaines du programme">
          {weekNumbers.map((number) => {
            const inWeek = days.filter((d) => d.weekNumber === number);
            const weekPlanned = inWeek.reduce((sum, d) => sum + d.totalMinutes, 0);
            const weekDone = inWeek.reduce((sum, d) => sum + validatedMinutes(d), 0);
            const share = weekPlanned ? weekDone / weekPlanned : 0;
            // The validated time, divided by competence, kept clean (see weekBlocks).
            const bySkill = new Map<string, number>();
            for (const d of inWeek)
              for (const a of activitiesFor(d))
                if (d.completed || a.checked)
                  bySkill.set(a.skill, (bySkill.get(a.skill) || 0) + a.minutes);
            const blocks = weekBlocks(bySkill, weekDone);
            const state =
              number === week
                ? "current"
                : share >= 1 || (weekPlanned === 0 && inWeek.every((d) => d.dateKey < today))
                  ? "done"
                  : inWeek.every((d) => d.dateKey > today)
                    ? "future"
                    : "open";
            return (
              <SurfaceButton
                key={number}
                className={s.week}
                data-state={state}
                aria-pressed={number === week}
                aria-label={`Semaine ${number} : ${Math.round(share * 100)} % validée`}
                onClick={() => showWeek(number)}
              >
                <span className={s.weekTrack}>
                  <span
                    className={`${s.weekFill} motion-grow`}
                    data-part="week-fill"
                    style={{ "--share": Math.min(1, share) } as CSSProperties}
                  >
                    {blocks.map(([key, minutes]) => {
                      const id = skillIdOf(key);
                      return (
                        <span
                          key={key}
                          className={s.weekSkill}
                          data-skill={id || undefined}
                          style={
                            {
                              "--skill-share": minutes,
                              "--segment-colour": id ? `var(--skill-${id})` : "var(--action-tone)",
                            } as CSSProperties
                          }
                        />
                      );
                    })}
                  </span>
                </span>
                <span className={s.weekName}>S{number}</span>
              </SurfaceButton>
            );
          })}
        </div>
        <div className={s.metrics} data-part="metrics" role="group" aria-label="Progression du parcours">
          <div>
            <span className={s.metricName}>Pratique validée</span>
            <span className={s.metricValue}>
              <strong>{formatMinutes(done)}</strong>
              <span>sur {formatMinutes(planned)} planifiées</span>
            </span>
          </div>
          <div>
            <span className={s.metricName}>Parcours restant</span>
            <span className={s.metricValue}>
              <strong>{formatMinutes(remaining)}</strong>
              <span>volume de référence : {benchmark} h</span>
            </span>
          </div>
          <div>
            <span className={s.metricName}>Semaine {week}</span>
            <span className={s.metricValue}>
              <strong>
                {weeklyTotal ? Math.round((weeklyDone / weeklyTotal) * 100) : 0} %
              </strong>
              <span>
                {formatMinutes(weeklyDone)} / {formatMinutes(weeklyTotal)} validées
              </span>
            </span>
          </div>
          <div>
            <span className={s.metricName}>Dernière séance prévue</span>
            <span className={s.metricValue}>
              <strong>{formatDate(lastStudy)}</strong>
              <span>
                {Math.round(unplanned / 60) > 0
                  ? `${formatMinutes(unplanned)} restent à programmer`
                  : "Le volume du parcours est planifié"}
              </span>
            </span>
          </div>
        </div>
        <p className={s.journeyFoot}>
          <span>{formatDate(schedule.startDate)}</span>
          <span className={s.streak}>
            <StreakIcon size={iconSize.sm} aria-hidden="true" />
            {streakState.currentStreak} jours de régularité
          </span>
          <span>Objectif : {formatDate(schedule.endDate)}</span>
        </p>
      </Surface>
      {notice && (
        <p className={s.notice} data-part="notice" role="status">
          {notice}
        </p>
      )}
      {!modal && errors}
      {summary.warning && (
        <details className={s.notice} data-part="warning">
          <summary>Rythme intensif · activités plafonnées à 3 h 30</summary>
          <span className={s.noticeBody}>{summary.warning}</span>
        </details>
      )}
      {Number(summary.uncoveredMinutes) > 0 && (
        <p className={s.notice} data-part="warning">
          {formatMinutes(Number(summary.uncoveredMinutes))} du parcours restent
          à programmer après la date cible.
        </p>
      )}
      {finished && (
        <div className={s.notice} data-part="notice">
          <strong>Toutes vos séances sont validées.</strong>
          <span className={s.noticeBody}>
            {remaining > 0
              ? `${formatMinutes(remaining)} du volume de référence restent à programmer. Vous pouvez créer un parcours complémentaire.`
              : "Votre volume de pratique est complété. Le niveau CECR doit être évalué séparément."}
          </span>
        </div>
      )}
      <nav className={s.views} aria-label="Vue du programme">
        <div className={s.viewChips}>
          <Chip
            icon={<TodayIcon size={iconSize.sm} />}
            selected={view === "today"}
            onClick={() => selectView("today")}
          >
            Aujourd’hui
          </Chip>
          <Chip selected={view === "week"} onClick={() => selectView("week")}>
            Semaine
          </Chip>
          <Chip selected={view === "month"} onClick={() => selectView("month")}>
            Mois
          </Chip>
          <Chip
            icon={<HistoryIcon size={iconSize.sm} />}
            selected={view === "catchup"}
            count={missed.length}
            aria-label={`À rattraper · ${missed.length}`}
            onClick={() => selectView("catchup")}
          >
            À rattraper
          </Chip>
        </div>
        <ControlButton
          variant="icon"
          size="row"
          tooltip="Toutes les activités"
          aria-label="Toutes les activités"
          aria-pressed={view === "activities"}
          onClick={() => selectView("activities")}
        >
          <AllActivitiesIcon size={iconSize.md} />
        </ControlButton>
      </nav>
      {view === "activities" ? (
        <ScheduleActivityList
          days={days}
          pending={pending}
          onToggle={(date, a) =>
            void complete({ activityId: a.id, checked: !a.checked }, date)
          }
          onOpenDay={(date) => {
            setView("week");
            selectDate(date);
          }}
        />
      ) : (
        <div className={s.columns}>
          <div className={s.side}>
            <Surface
              as="section"
              material="panel"
              padding="none"
              className={`${s.panel} motion-enter`}
              style={{ "--motion-order": 1 } as CSSProperties}
              aria-label={`Semaine ${week}`}
            >
              <header className={s.panelHead}>
                <h2 className={s.panelTitle}>Semaine {week}</h2>
                <ControlGroup aria-label="Semaines">
                  <ControlButton
                    variant="icon"
                    tooltip="Semaine précédente"
                    aria-label="Semaine précédente"
                    disabled={!weekNumbers.includes(week - 1)}
                    onClick={() => showWeek(week - 1)}
                  >
                    <PreviousIcon size={iconSize.md} />
                  </ControlButton>
                  <ControlButton
                    variant="icon"
                    tooltip="Semaine suivante"
                    aria-label="Semaine suivante"
                    disabled={!weekNumbers.includes(week + 1)}
                    onClick={() => showWeek(week + 1)}
                  >
                    <NextIcon size={iconSize.md} />
                  </ControlButton>
                </ControlGroup>
              </header>
              <ul
                key={week}
                className={`${s.days} motion-settle`} data-part="week"
                aria-label="Répartition quotidienne des compétences. Sélectionnez un jour ou un segment pour afficher sa séance."
              >
                {weekDays.map((d) => {
                  const activities = activitiesFor(d);
                  const daySkills = [...new Set(activities.map((a) => a.skill))];
                  const skillNames = daySkills
                    .map((key) => skills[key]?.label || key)
                    .join(", ");
                  const name = WEEKDAYS[weekday(d.dateKey) - 1];
                  return (
                    <li
                      key={d.id}
                      className={s.day}
                      data-part="week-row"
                      data-past={d.dateKey < today || undefined}
                      data-selected={d.dateKey === day?.dateKey || undefined}
                    >
                      <SurfaceButton
                        className={s.dayButton} data-part="week-day"
                        aria-label={`${name} ${Number(d.dateKey.slice(-2))}, ${d.isRestDay ? "repos" : d.completed ? "terminée" : formatMinutes(d.totalMinutes)}${skillNames ? ` · ${skillNames}` : ""}`}
                        aria-pressed={d.dateKey === day?.dateKey}
                        aria-current={d.dateKey === today ? "date" : undefined}
                        onClick={() => selectDate(d.dateKey)}
                      >
                        <span className={s.dayName}>
                          {name} <strong>{Number(d.dateKey.slice(-2))}</strong>
                        </span>
                        <span className={s.dayMarks} data-part="day-skills" aria-hidden="true">
                          {daySkills.slice(0, 4).map((key) => {
                            const id = skillIdOf(key);
                            return id ? <SkillMark key={key} skill={id} size="sm" /> : null;
                          })}
                        </span>
                        <span className={s.dayState}>
                          {d.completed ? (
                            <CorrectIcon size={iconSize.sm} />
                          ) : d.isRestDay ? (
                            <RestDayIcon size={iconSize.sm} />
                          ) : (
                            formatMinutes(d.totalMinutes)
                          )}
                        </span>
                      </SurfaceButton>
                      {daySkills.length > 0 && (
                        <span
                          className={s.stack} data-part="day-time"
                          style={{ "--day-share": d.totalMinutes / maxDailyMinutes } as CSSProperties}
                        >
                          {daySkills.map((key) => {
                            const skill = skills[key] || { label: "Pratique" };
                            const minutes = activities
                              .filter((a) => a.skill === key)
                              .reduce((sum, a) => sum + a.minutes, 0);
                            const validated = d.completed
                              ? minutes
                              : activities
                                  .filter((a) => a.skill === key && a.checked)
                                  .reduce((sum, a) => sum + a.minutes, 0);
                            const id = skillIdOf(key);
                            return (
                              <SurfaceButton
                                key={key}
                                className={s.segment} data-part="segment"
                                style={
                                  {
                                    "--segment-colour": id ? `var(--skill-${id})` : "var(--action-tone)",
                                    "--validated-share": minutes ? validated / minutes : 0,
                                    flexGrow: minutes,
                                  } as CSSProperties
                                }
                                title={`${skill.label} · ${formatMinutes(minutes)} prévus · ${formatMinutes(validated)} validés`}
                                aria-label={`${name}, ${skill.label} : ${formatMinutes(minutes)} prévus, ${formatMinutes(validated)} validés. Afficher cette journée.`}
                                aria-pressed={selectedDate === d.dateKey}
                                onClick={() => {
                                  selectDate(d.dateKey);
                                  if (view !== "month") setView("today");
                                }}
                              />
                            );
                          })}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
              <p className={s.caption} data-part="chart-caption">
                Gris : temps prévu. Couleur : activités validées. Une nouvelle
                séance commence à zéro.
              </p>
              <p className={s.caption}>
                {formatMinutes(weeklyDone)} validées cette semaine
                {weeklySkills.length ? ` · ${weeklySkills.length} compétences` : ""}
              </p>
            </Surface>
            <Surface
              as="section"
              material="panel"
              padding="none"
              className={`${s.panel} motion-enter`}
              style={{ "--motion-order": 2 } as CSSProperties}
              aria-label="Vos compétences"
            >
              <h2 className={s.panelTitle}>Vos compétences</h2>
              <span className={s.caption}>Pratique cumulée · programme complet</span>
              <p className={s.caption} data-part="skill-summary">
                {done === 0
                  ? "Vos activités validées feront progresser ces barres."
                  : `${formatMinutes(done)} validées sur ${formatMinutes(planned)} planifiées dans ce programme.`}
              </p>
              <ul className={s.skills} data-part="skills">
                {Object.entries(skillMinutes).map(([key, value]) => {
                  const id = skillIdOf(key);
                  const label = skills[key]?.label || "Pratique";
                  return (
                    <li key={key}>
                      <span className={s.skillName}>
                        {id && <SkillMark skill={id} size="sm" />}
                        {label}
                      </span>
                      <span className={s.skillValue}>
                        {formatMinutes(value.completed)}{" "}
                        <small>/ {formatMinutes(value.planned)}</small>
                      </span>
                      <ProgressBar
                        value={value.completed}
                        max={Math.max(1, value.planned)}
                        label={`${label} : ${value.completed} minutes validées sur ${value.planned} prévues`}
                        className={s.skillBar}
                      />
                    </li>
                  );
                })}
              </ul>
              <p className={s.caption} data-part="chart-caption">
                Les barres suivent le temps de pratique validé, pas un niveau de
                maîtrise. Elles restent cumulatives quand vous changez de
                semaine.
              </p>
            </Surface>
            <Surface
              as="section"
              material="panel"
              padding="none"
              className={`${s.panel} motion-enter`}
              style={{ "--motion-order": 3 } as CSSProperties}
              aria-label="Prochaine étape"
            >
              <span className={s.kicker}>
                <MilestoneIcon size={iconSize.sm} aria-hidden="true" /> Prochaine étape
              </span>
              <h2 className={s.panelTitle}>
                {milestone
                  ? `Semaine ${milestone.week}`
                  : nextDay
                    ? formatDate(nextDay.dateKey)
                    : "Consolider vos acquis"}
              </h2>
              <span className={s.caption}>
                {milestone?.label ||
                  nextDay?.themeLabel ||
                  "Reprenez vos notes et identifiez les compétences à approfondir."}
              </span>
              {nextDay && (
                <ControlButton
                  variant="quiet"
                  size="row"
                  className={s.nextLink}
                  icon={<ContinueIcon size={iconSize.md} />}
                  onClick={() => {
                    selectDate(nextDay.dateKey);
                    setView("week");
                  }}
                >
                  Voir la prochaine séance
                </ControlButton>
              )}
            </Surface>
          </div>
          <div className={`${s.main} motion-step-forward`} key={view}>
            {view === "catchup" && (
              <ScheduleCatchUp
                entries={missed}
                pending={pending}
                onComplete={(dateKey, activity) =>
                  void complete({ activityId: activity.id, checked: true }, dateKey)
                }
              />
            )}
            {view === "month" && (
              <ScheduleCalendar
                days={days}
                selectedDate={day?.dateKey || today}
                onSelectDate={selectDate}
              />
            )}
            {view === "today" && day?.dateKey !== today && (
              <p className={s.notice} data-part="notice">
                {today > schedule.endDate
                  ? "Votre calendrier est terminé. Adaptez le plan pour reprendre les activités restantes."
                  : `Pas de séance aujourd’hui. Voici votre prochaine séance disponible : ${day ? formatDate(day.dateKey) : ""}.`}
              </p>
            )}
            {view !== "catchup" &&
              (day ? (
                <div className={`motion-step-forward ${s.session}`} key={day.id}>
                  <ScheduleDayDetail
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
                </div>
              ) : (
                <Surface
                  as="section"
                  material="panel"
                  padding="none"
                  className={s.panel}
                >
                  <TodayIcon size={iconSize.xl} aria-hidden="true" />
                  <h2 className={s.panelTitle}>Aucune séance prévue</h2>
                  <span className={s.caption}>
                    Adaptez votre programme pour organiser la suite.
                  </span>
                </Surface>
              ))}
          </div>
        </div>
      )}
      <p className={s.footnote}>
        Les minutes validées correspondent aux activités cochées, pas à une
        mesure chronométrée. La progression ne constitue pas une certification
        CECR.
      </p>
      {historyDialog}
      {modal === "adjust" && (
        <PlanifierDialog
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
          <label className={s.field}>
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
            <div className={s.preview} data-part="reschedule-preview" aria-live="polite">
              <span className={s.kicker}>Aperçu des changements</span>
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
                {schedule.planMode === "goal"
                  ? `La date cible est conservée. ${formatMinutes(preview.uncoveredMinutes || 0)} restent à programmer après cette date.`
                  : "La date est prolongée si nécessaire. Aucune surcharge n’est ajoutée à demain."}
              </small>
            </div>
          )}
          <DialogActions>
            <ControlButton
              variant="secondary"
              size="row"
              icon={<CancelIcon size={iconSize.md} />}
              disabled={pending}
              onClick={() => setModal(null)}
            >
              Annuler
            </ControlButton>
            <ControlButton
              variant="primary"
              size="row"
              icon={
                preview ? (
                  <ConfirmIcon size={iconSize.md} />
                ) : (
                  <RevealIcon size={iconSize.md} />
                )
              }
              disabled={pending || !weekdays.length}
              onClick={() => void reschedule(preview ? "apply" : "preview")}
            >
              {pending
                ? "Calcul en cours…"
                : preview
                  ? "Appliquer ces changements"
                  : "Prévisualiser les changements"}
            </ControlButton>
          </DialogActions>
        </PlanifierDialog>
      )}
      {confirmDialog}
    </div>
  ));
}
