"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import ScheduleRegenerate from "./ScheduleRegenerate";
import ScheduleActivityList from "./ScheduleActivityList";
import { useEffect, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import {
  AddIcon,
  AllActivitiesIcon,
  BackIcon,
  CatchUpIcon,
  DurationIcon,
  FlagIcon,
  WeekIcon,
  CancelIcon,
  ConfirmIcon,
  CorrectIcon,
  DeleteIcon,
  HistoryIcon,
  OptionsIcon,
  PlayIcon,
  RefreshIcon,
  RevealIcon,
  StreakIcon,
  ChartIcon,
  WarningIcon,
  TodayIcon,
  PlannerIcon,
  iconSize,
} from "@/components/ui/icons";
import SectionHeading from "@/components/ui/SectionHeading";
import InfoTip from "@/components/ui/InfoTip";
import { patch, post } from "@/components/ui";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import ControlButton, { ControlGroup, ControlLink } from "@/components/ui/ControlButton";
import Chip from "@/components/ui/Chip";
import Tabs from "@/components/ui/Tabs";
import PageWash from "@/components/ui/PageWash";
import Surface from "@/components/ui/Surface";
import RingMeter from "@/components/ui/RingMeter";
import Tooltip from "@/components/ui/Tooltip";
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
import ScheduleWeekStrip from "./ScheduleWeekStrip";
import ScheduleAside from "./ScheduleAside";
import t from "@/components/ui/Type.module.css";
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
 * The Planifier (12.13c): the study app's layout in the new language. The programme's header with
 * its path and four numbers; the view switch, the whole list, « À rattraper » and the streak in one
 * row; then the day (under the week's tiles or the month) beside « La semaine en un regard »,
 * « Vos compétences » and « Prochaine étape ». Glass over the flag wash.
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
  // A competence block picked in the week chart: its day's cards are ringed once shown.
  const [highlight, setHighlight] = useState<{ skill: string; n: number } | null>(null);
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
                danger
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
      <div className={s.page} data-part="planifier">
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
  const weekShare = weeklyTotal ? Math.round((weeklyDone / weeklyTotal) * 100) : 0;
  // Where today sits between the first and last day of the programme, by the calendar.
  const dayCount = (from: string, to: string) =>
    Math.round((new Date(`${to}T12:00:00`).getTime() - new Date(`${from}T12:00:00`).getTime()) / 86_400_000);
  const totalDays = Math.max(1, dayCount(schedule.startDate, schedule.endDate) + 1);
  const daysDone = Math.max(0, Math.min(totalDays, dayCount(schedule.startDate, today)));
  const calendarShare = daysDone / totalDays;
  const pathSaid = `Jour ${Math.min(totalDays, daysDone + 1)} sur ${totalDays} · ${Math.max(0, totalDays - daysDone - 1)} jours restants · ${journeyPercent} % de la pratique validée`;
  return formatQuotedNodes((
    <div className={s.page} data-part="planifier">
      <PageWash />
      <Surface
        as="section"
        material="panel"
        padding="none"
        className={`${s.journey} motion-enter`}
        style={{ "--motion-order": 0 } as CSSProperties}
        aria-label="Mon parcours"
        data-part="journey"
      >
        <header className={s.journeyTop}>
          <div className={s.titles}>
            <SectionHeading as="span" icon={PlannerIcon} tone="flag-1">
              Mon parcours · {trackLabel}
            </SectionHeading>
            <h1 className={s.levelsTitle}>
              <span>
                {schedule.currentLevel} <span className={s.arrow}>→</span> {schedule.targetLevel}
              </span>
              <span className={s.caption}>Chaque séance vous rapproche.</span>
            </h1>
            <p className={t.meta}>
              {schedule.title} · Objectif : {formatDate(schedule.endDate)}
            </p>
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
              danger
              tooltip="Supprimer le programme"
              aria-label="Supprimer le programme"
              disabled={pending}
              onClick={() => void remove(schedule.id, schedule.title)}
            >
              <DeleteIcon size={iconSize.md} />
            </ControlButton>
          </ControlGroup>
        </header>
        <Tooltip text={pathSaid}>
          <div
            className={s.track}
            role="img"
            tabIndex={0}
            aria-label={`Parcours ${schedule.currentLevel} vers ${schedule.targetLevel} : ${journeyPercent} % de la pratique planifiée validée. ${pathSaid}`}
            data-part="journey-track"
          >
            <span className={s.trackLevel}>{schedule.currentLevel}</span>
            <span className={s.trackLine}>
              <span className={s.trackRail}>
                <span
                  className={`${s.trackFill} motion-grow`}
                  style={{ "--share": journeyPercent / 100 } as CSSProperties}
                />
                {weekNumbers.slice(1).map((number) => (
                  <span
                    key={number}
                    className={s.trackTick}
                    style={{ "--at": (number - 1) / Math.max(1, weekNumbers.length) } as CSSProperties}
                  />
                ))}
              </span>
              <span
                className={`${s.trackToday} motion-mark`}
                data-part="journey-today"
                style={{ "--at": calendarShare } as CSSProperties}
              >
                <span className={s.todayLabel}>Aujourd’hui</span>
                <span className={s.todayDot} />
              </span>
            </span>
            <span className={`${s.trackLevel} ${s.trackTarget}`}>{schedule.targetLevel}</span>
            <span className={`${t.meta} ${s.trackStart}`}>{formatDate(schedule.startDate)}</span>
            <span className={`${t.meta} ${s.trackEnd}`}>{formatDate(schedule.endDate)}</span>
          </div>
        </Tooltip>
        <div className={s.metrics} data-part="metrics" role="group" aria-label="Progression du parcours">
          <div className={`${s.metric} motion-enter`} style={{ "--motion-order": 1 } as CSSProperties}>
            <RingMeter share={planned ? done / planned : 0} tone="flag-1">
              {journeyPercent} %
            </RingMeter>
            <span className={s.metricText}>
              <span className={t.label}>Pratique validée</span>
              <strong className={s.metricValue}>{formatMinutes(done)}</strong>
              <span className={t.meta}>sur {formatMinutes(planned)} planifiées</span>
            </span>
          </div>
          <div className={`${s.metric} motion-enter`} style={{ "--motion-order": 2 } as CSSProperties}>
            <RingMeter share={benchmark ? done / (benchmark * 60) : 0} tone="flag-3">
              <DurationIcon size={iconSize.sm} aria-hidden="true" />
            </RingMeter>
            <span className={s.metricText}>
              <span className={t.label}>Parcours restant</span>
              <strong className={s.metricValue}>{formatMinutes(remaining)}</strong>
              <span className={t.meta}>volume de référence : {benchmark} h</span>
            </span>
          </div>
          <div className={`${s.metric} motion-enter`} style={{ "--motion-order": 3 } as CSSProperties}>
            <RingMeter share={weekShare / 100} tone="flag-1">
              <WeekIcon size={iconSize.sm} aria-hidden="true" />
            </RingMeter>
            <span className={s.metricText}>
              <span className={t.label}>Semaine sélectionnée</span>
              <strong className={s.metricValue}>{weekShare} %</strong>
              <span className={t.meta}>
                {formatMinutes(weeklyDone)} / {formatMinutes(weeklyTotal)} validées
              </span>
            </span>
          </div>
          <div className={`${s.metric} motion-enter`} style={{ "--motion-order": 4 } as CSSProperties}>
            <RingMeter share={calendarShare} tone="flag-3">
              <FlagIcon size={iconSize.sm} aria-hidden="true" />
            </RingMeter>
            <span className={s.metricText}>
              <span className={t.label}>Dernière séance prévue</span>
              <strong className={s.metricValue}>{formatDate(lastStudy)}</strong>
              <span className={t.meta}>
                {Math.round(unplanned / 60) > 0
                  ? `${formatMinutes(unplanned)} restent à programmer`
                  : "Le volume du parcours est planifié"}
              </span>
            </span>
          </div>
        </div>
        <div className={s.journeyFoot}>
          <p className={`${t.meta} ${s.journeyNote}`}>
            Minutes des activités cochées
            <InfoTip text="Les minutes validées correspondent aux activités cochées, pas à une mesure chronométrée. La progression ne constitue pas une certification CECR." />
          </p>
          <ControlLink href="/progress" variant="quiet" size="row" icon={<ChartIcon size={iconSize.md} />}>
            Mes progrès
          </ControlLink>
        </div>
      </Surface>
      {notice && (
        <p className={s.notice} data-part="notice" role="status">
          {notice}
        </p>
      )}
      {!modal && errors}
      {(summary.warning || Number(summary.uncoveredMinutes) > 0) && (
        <p className={`${t.meta} ${s.warning}`} data-part="warning">
          <WarningIcon size={iconSize.sm} aria-hidden="true" />
          <span>
            {summary.warning
              ? `Rythme intensif : activités plafonnées à 3 h 30. ${summary.warning}`
              : `${formatMinutes(Number(summary.uncoveredMinutes))} du parcours restent à programmer après la date cible.`}
          </span>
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
      <div className={s.views} data-part="views">
        <div className={s.viewControls}>
          <Tabs<View>
            size="row"
            label="Vue du programme"
            value={view === "activities" || view === "catchup" ? ("" as View) : view}
            onChange={selectView}
            items={[
              { id: "today", label: "Aujourd’hui" },
              { id: "week", label: "Semaine" },
              { id: "month", label: "Mois" },
            ]}
          />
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
          <ControlButton
            variant={view === "catchup" ? "primary" : "secondary"}
            size="row"
            icon={<CatchUpIcon size={iconSize.md} />}
            aria-pressed={view === "catchup"}
            aria-label={`À rattraper · ${missed.length}`}
            data-part="catchup-button"
            onClick={() => selectView("catchup")}
          >
            À rattraper
            <span className={s.count}>{missed.length}</span>
          </ControlButton>
        </div>
        <span className={`${t.meta} ${s.streak}`} data-part="streak">
          <StreakIcon size={iconSize.sm} aria-hidden="true" />
          {streakState.currentStreak} jour{streakState.currentStreak > 1 ? "s" : ""} de régularité
        </span>
      </div>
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
        <div className={s.columns} data-part="columns">
          <div className={s.main} data-part="main">
            {view === "catchup" && (
              <div className="motion-step-forward">
                <ScheduleCatchUp
                  entries={missed}
                  pending={pending}
                  onComplete={(dateKey, activity) =>
                    void complete({ activityId: activity.id, checked: true }, dateKey)
                  }
                />
              </div>
            )}
            {view === "week" && (
              <ScheduleWeekStrip
                week={week}
                weekDays={weekDays}
                today={today}
                selectedDate={day?.dateKey}
                canPrevious={weekNumbers.includes(week - 1)}
                canNext={weekNumbers.includes(week + 1)}
                onShift={(offset) => showWeek(week + offset)}
                onSelect={selectDate}
              />
            )}
            {view === "month" && (
              <ScheduleCalendar
                days={days}
                selectedDate={day?.dateKey || today}
                onSelectDate={selectDate}
              />
            )}
            {view === "today" && day && day.dateKey !== today && (
              <p className={s.notice} data-part="notice">
                {today > schedule.endDate
                  ? "Votre calendrier est terminé. Adaptez le plan pour reprendre les activités restantes."
                  : `Pas de séance aujourd’hui. Voici votre prochaine séance disponible : ${formatDate(day.dateKey)}.`}
              </p>
            )}
            {view !== "catchup" &&
              (day ? (
                <div className={`motion-step-forward ${s.session}`} key={day.id} data-part="day-glide">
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
                    highlight={highlight}
                    onHighlighted={() => setHighlight(null)}
                  />
                </div>
              ) : (
                <Surface
                  as="section"
                  material="panel"
                  padding="none"
                  className={s.empty}
                >
                  <TodayIcon size={iconSize.xl} aria-hidden="true" />
                  <h2 className={t.panelTitle}>Aucune séance prévue</h2>
                  <span className={t.meta}>
                    Adaptez votre programme pour organiser la suite.
                  </span>
                </Surface>
              ))}
          </div>
          <ScheduleAside
            weekDays={weekDays}
            selectedDate={day?.dateKey}
            today={today}
            skillMinutes={skillMinutes}
            done={done}
            planned={planned}
            onOpenDay={(dateKey, skill) => {
              selectDate(dateKey);
              setView("today");
              setHighlight(skill ? { skill, n: Date.now() } : null);
            }}
          />
        </div>
      )}
      {historyDialog}
      {modal === "adjust" && (
        <PlanifierDialog
          title="Adapter mon plan"
          onClose={() => {
            if (!pending) setModal(null);
          }}
        >
          <p className={t.meta}>
            Les activités non terminées, y compris celles manquées, sont
            réparties à partir d’aujourd’hui. Les activités validées et vos
            notes restent conservées.
          </p>
          <div className={s.field}>
            <span className={t.label} id="adjust-hours">Temps par jour d’étude</span>
            <div className={s.choices} role="group" aria-label="Temps par jour d’étude">
              {[0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((h) => (
                <Chip
                  key={h}
                  data-choice-value={String(h)}
                  selected={hours === h}
                  disabled={pending}
                  onClick={() => setHours(h)}
                >
                  {formatMinutes(h * 60)}
                </Chip>
              ))}
            </div>
          </div>
          <span className={t.label}>Mes jours d’étude</span>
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
