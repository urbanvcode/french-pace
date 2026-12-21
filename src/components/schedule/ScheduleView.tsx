// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import ScheduleRegenerate from "./ScheduleRegenerate";
import ScheduleActivityList from "./ScheduleActivityList";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import {
  AddIcon,
  AllActivitiesIcon,
  BackIcon,
  CatchUpIcon,
  DurationIcon,
  FlagIcon,
  WeekIcon,
  MonthIcon,
  DayViewIcon,
  CorrectIcon,
  DeleteIcon,
  HistoryIcon,
  OpenEndedIcon,
  PlayIcon,
  RecalculateIcon,
  RefreshIcon,
  StopIcon,
  StreakIcon,
  ChartIcon,
  CloseIcon,
  ContinueIcon,
  WarningIcon,
  TodayIcon,
  PlannerIcon,
  RevisionIcon,
  iconSize,
} from "@/components/ui/icons";
import SectionHeading from "@/components/ui/SectionHeading";
import InfoTip, { HelpTip } from "@/components/ui/InfoTip";
import { patch, post } from "@/components/ui";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import ControlButton, { ControlGroup, ControlLink } from "@/components/ui/ControlButton";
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
  isCatchUpDay,
  missedActivities,
  missedWeeks,
  readJson,
  realRhythm,
  validatedMinutes,
  weekStart,
  type Activity,
  type PlanMode,
} from "@/lib/schedule/planner";
import { useAIProvider } from "@/lib/use-ai-provider";
import type { Provider } from "@/lib/ai/client";
import { estimateHours } from "@/lib/ai/schedule-prompt";
import ScheduleSetup from "./ScheduleSetup";
import ScheduleCalendar from "./ScheduleCalendar";
import ScheduleDayDetail from "./ScheduleDayDetail";
import ScheduleCatchUp from "./ScheduleCatchUp";
import ScheduleWeekStrip from "./ScheduleWeekStrip";
import ScheduleAside from "./ScheduleAside";
import ScheduleContinue, { OPEN_EXTEND_WEEKS, extendProgramme } from "./ScheduleContinue";
import type { SetupSource } from "./PlanRecalc";
import type { UnfinishedProgramme } from "@/lib/server/unfinished-programme";
import StreakBadge from "@/components/game/StreakBadge";
import FreeFrenchCard from "@/components/game/FreeFrenchCard";
import { STREAK_EVENT, announceStreakCheck } from "@/lib/streak/announce";
import type { StreakSummary } from "@/lib/streak/engine";
import t from "@/components/ui/Type.module.css";
import { PlanifierDialog, PlannerProblem, skills } from "./PlannerPrimitives";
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
  /** « Recalculé depuis … » or « Suite de … », from the programme's profile. */
  origin?: string | null;
};

type StreakData = Pick<StreakSummary, "currentStreak" | "longestStreak" | "totalDaysStudied"> &
  Partial<Pick<StreakSummary, "todayCounted" | "week" | "jokers" | "streakBeforeToday" | "freeShields">>;

type Props = {
  activeSchedule: ActiveSchedule | null;
  pastSchedules: PastScheduleItem[];
  streak: StreakData;
  /** This week's minutes over the weekly goal, for the small ring on the streak pill. */
  goalShare?: number;
  /** Validated minutes by competence from the programmes this one was recalculated from or follows. */
  carriedSkills?: Record<string, number>;
  /** A preparation that stopped part-way and can be picked up again. */
  unfinished?: UnfinishedProgramme | null;
};

/** The unfinished preparation the learner chose not to be reminded of. */
const HIDDEN_DRAFT_KEY = "frenchprep:programme-draft-hidden";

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
  goalShare,
  carriedSkills = {},
  unfinished,
}: Props) {
  const { confirm, confirmDialog } = useConfirmDialog();
  const router = useRouter();
  const [schedule, setSchedule] = useState(activeSchedule);
  const [streakState, setStreak] = useState(streak);
  // The badge follows the app-wide watcher's answers, so it can't lag behind « Série assurée ! »
  // (a screen restored from the browser's cache carries the streak it had when it was left).
  useEffect(() => {
    const follow = (event: Event) => setStreak((event as CustomEvent<StreakSummary>).detail);
    window.addEventListener(STREAK_EVENT, follow);
    announceStreakCheck();
    return () => window.removeEventListener(STREAK_EVENT, follow);
  }, []);
  // The wizard: a new programme, a recalculation of this one, or the next level after it.
  const [setup, setSetup] = useState<false | "new" | "recalculate" | "next">(false);
  // An unfinished preparation, reopened with its answers; with no programme yet, at once.
  const [resuming, setResuming] = useState<UnfinishedProgramme | null>(
    activeSchedule ? null : unfinished || null,
  );
  const [offered, setOffered] = useState(false);
  useEffect(() => {
    let hidden: string | null = null;
    try {
      hidden = localStorage.getItem(HIDDEN_DRAFT_KEY);
    } catch {
      /* Nothing hidden. */
    }
    setOffered(!!unfinished && hidden !== unfinished.draftId);
  }, [unfinished]);
  const leaveSetup = () => {
    setSetup(false);
    setResuming(null);
  };
  const [modal, setModal] = useState<"history" | null>(null);
  const [view, setView] = useState<View>("today");
  const today = localDate();
  const [selectedDate, setSelectedDate] = useState(today);
  // A competence block picked in the week chart: its day's cards are ringed once shown.
  const [highlight, setHighlight] = useState<{ skill: string; n: number } | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState<(() => void) | null>(null);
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
  const summary = readJson<Record<string, any>>(schedule?.summaryJson, {});
  const profile = readJson<Record<string, any>>(schedule?.profileJson, {});
  const catchUpSlot = Number(profile.catchUpWeekday) || null;
  // The catch-up pool: once per visit, work still undone from an earlier week joins new sessions
  // after the last one. Planned days never move. Only programmes made with the option.
  useEffect(() => {
    if (!activeSchedule || !readJson<Record<string, unknown>>(activeSchedule.profileJson, {}).slideMissed) return;
    let live = true;
    post<{ slid: number; oldEndDate?: string; endDate?: string }>(`/api/schedule/${activeSchedule.id}/slide`, {
      today: localDate(),
    })
      .then((result) => {
        if (!live || !result.slid) return;
        setNotice(
          `${result.slid} activité${result.slid > 1 ? "s" : ""} manquée${result.slid > 1 ? "s" : ""} des semaines passées, ajoutée${result.slid > 1 ? "s" : ""} à la fin du parcours.` +
            (result.endDate && result.endDate !== result.oldEndDate
              ? ` La fin du parcours passe au ${formatDate(result.endDate)}.`
              : ""),
        );
        router.refresh();
      })
      .catch(() => {
        /* The plan stays as it is; the next visit tries again. */
      });
    return () => {
      live = false;
    };
  }, [activeSchedule?.id]);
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
  // The catch-up slot holds what was missed earlier in its own week (up to the slot's day).
  const slotEntries =
    day && isCatchUpDay(day, catchUpSlot)
      ? missed.filter(
          (entry) => entry.day.dateKey >= weekStart(day.dateKey) && entry.day.dateKey < day.dateKey,
        )
      : [];
  const credited = Number(profile.creditedMinutes) || 0;
  const lineage = (Number(profile.lineageMinutes) || 0) + done;
  const openEnded = !!profile.openEnded;
  const lastStudyDay = studyDays.at(-1)?.dateKey;
  // The goal is reached when its volume is validated or its last session is past.
  const reached =
    !!schedule &&
    !openEnded &&
    (finished || (!!lastStudyDay && lastStudyDay < today) || (benchmark > 0 && done >= benchmark * 60));
  const studyWeekdays = schedule ? inferWeekdays(schedule.profileJson, days) : [];
  const rhythm = schedule ? realRhythm(days, today, studyWeekdays.length) : undefined;
  // This programme, as the recalculation wizard starts from it.
  const setupSource: SetupSource | undefined = schedule
    ? {
        mode: setup === "next" ? "next" : "recalculate",
        id: schedule.id,
        title: schedule.title,
        track: schedule.track === "exam" ? "exam" : "learning",
        examType: schedule.examType,
        currentLevel: schedule.currentLevel,
        targetLevel: schedule.targetLevel,
        priorityFocus: String(profile.priorityFocus || "balanced"),
        selectedWeekdays: studyWeekdays,
        planMode: (openEnded ? "open" : schedule.planMode === "goal" ? "goal" : "pace") as PlanMode,
        hoursPerDay: schedule.hoursPerDay,
        endDate: lastStudyDay && schedule.planMode !== "goal" ? lastStudyDay : schedule.endDate,
        validatedMinutes: done,
        creditedMinutes: credited,
        missedWeeks: missedWeeks(days, today),
        missedActivities: missedActivities(days, today).length,
        remainingMinutes: remaining,
        catchUp: !!catchUpSlot,
        slideMissed: !!profile.slideMissed,
      }
    : undefined;
  // Open-ended practice keeps going: with less than a week of sessions ahead, add two weeks in the
  // background (automatic providers only; a manual provider uses « Prolonger » from the panel).
  const [extending, setExtending] = useState(false);
  useEffect(() => {
    if (!activeSchedule || !providerReady || provider === "manual" || extending) return;
    if (!readJson<Record<string, unknown>>(activeSchedule.profileJson, {}).openEnded) return;
    const ahead = activeSchedule.days.filter((d) => !d.isRestDay && d.dateKey >= localDate()).length;
    const perWeek = inferWeekdays(activeSchedule.profileJson, activeSchedule.days).length;
    if (ahead >= perWeek) return;
    setExtending(true);
    extendProgramme(activeSchedule.id, OPEN_EXTEND_WEEKS, provider as Provider)
      .then((result) => {
        if (!result.ready) return;
        setNotice(`Pratique continue : ${OPEN_EXTEND_WEEKS} nouvelles semaines ajoutées.`);
        router.refresh();
      })
      .catch(() => {
        /* The next visit tries again. */
      })
      .finally(() => setExtending(false));
  }, [activeSchedule?.id, activeSchedule?.days.length, providerReady, provider]);
  async function stopOpenEnded() {
    if (!schedule) return;
    setPending(true);
    try {
      await patch(`/api/schedule/${schedule.id}`, { openEnded: false });
      setNotice("Pratique continue arrêtée. Le programme s’arrête après sa dernière séance prévue.");
      router.refresh();
    } catch {
      setError("Impossible d’arrêter la pratique continue.");
    } finally {
      setPending(false);
    }
  }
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
  // Work done in earlier programmes stays counted: it joins both what is done and the whole.
  const carriedTotal = Object.values(carriedSkills).reduce((n, m) => n + m, 0);
  for (const [skill, minutes] of Object.entries(carriedSkills)) {
    const entry = (skillMinutes[skill] ||= { planned: 0, completed: 0 });
    entry.planned += minutes;
    entry.completed += minutes;
  }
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
    if (result.streak) {
      setStreak(result.streak);
      // « Série assurée ! » comes from the app-wide watcher.
      announceStreakCheck();
    }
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
  // « Ajouter à aujourd’hui »: a missed activity joins today's session; no other day moves.
  async function addToToday(fromDate: string, activity: Activity) {
    if (!schedule) return;
    setPending(true);
    setError("");
    setRetry(null);
    try {
      await post(`/api/schedule/${schedule.id}/pull`, { fromDate, activityId: activity.id, today });
      setNotice(`« ${activity.title} » ajoutée à la séance d’aujourd’hui.`);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ajout impossible.");
      setRetry(() => () => void addToToday(fromDate, activity));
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
      leaveSetup();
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
              {item.origin && <span className={s.historyMeta}>{item.origin}</span>}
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
              onClick={() => {
                leaveSetup();
                // What was just prepared is offered on the programme's page.
                router.refresh();
              }}
            >
              Retour à mon programme
            </ControlButton>
          )}
        </div>
        <ScheduleSetup
          key={`${setup || "new"}${resuming ? ":resume" : ""}`}
          resume={resuming || undefined}
          source={setup === "recalculate" || setup === "next" ? setupSource : undefined}
          rhythm={rhythm}
          onComplete={() => {
            setNotice(
              setup === "recalculate"
                ? "Parcours recalculé à partir d’aujourd’hui. L’ancien programme reste dans « Vos programmes »."
                : "",
            );
            leaveSetup();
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
            <ControlButton
              variant="icon"
              tooltip="Recalculer mon parcours"
              aria-label="Recalculer mon parcours"
              data-part="recalculate"
              onClick={() => setSetup("recalculate")}
            >
              <RecalculateIcon size={iconSize.md} />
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
              onClick={() => setSetup("new")}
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
              <span className={`${t.label} ${s.labelTip}`}>Pratique validée
                <HelpTip text="Minutes of the activities you ticked as done in this programme, out of all the minutes planned in it. The ring shows that share." />
              </span>
              <strong className={s.metricValue}>{formatMinutes(done)}</strong>
              <span className={t.meta}>sur {formatMinutes(planned)} planifiées</span>
            </span>
          </div>
          <div className={`${s.metric} motion-enter`} style={{ "--motion-order": 2 } as CSSProperties}>
            <RingMeter share={benchmark ? done / (benchmark * 60) : 0} tone="flag-3">
              <DurationIcon size={iconSize.sm} aria-hidden="true" />
            </RingMeter>
            <span className={s.metricText}>
              <span className={`${t.label} ${s.labelTip}`}>Parcours restant
                <HelpTip text="Practice still needed to reach this programme's volume: the typical hours for this level step, minus what you have validated (and any hours carried over from an earlier programme)." />
              </span>
              <strong className={s.metricValue}>{formatMinutes(remaining)}</strong>
              <span className={t.meta}>
                {openEnded ? (
                  <>
                    <OpenEndedIcon size={iconSize.xs} aria-hidden="true" /> pratique continue
                  </>
                ) : credited ? (
                  `volume : ${benchmark} h · ${formatMinutes(credited)} déjà validées avant`
                ) : (
                  `volume de référence : ${benchmark} h`
                )}
              </span>
            </span>
          </div>
          <div className={`${s.metric} motion-enter`} style={{ "--motion-order": 3 } as CSSProperties}>
            <RingMeter share={weekShare / 100} tone="flag-1">
              <WeekIcon size={iconSize.sm} aria-hidden="true" />
            </RingMeter>
            <span className={s.metricText}>
              <span className={`${t.label} ${s.labelTip}`}>Semaine sélectionnée
                <HelpTip text="How much of the selected week's planned practice you have ticked as done." />
              </span>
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
              <span className={`${t.label} ${s.labelTip}`}>Dernière séance prévue
                <HelpTip text="The date of the last planned session. If the calendar can't hold the whole volume, the part left to schedule is shown under it." />
              </span>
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
            {lineage > done && (
              <span data-part="lineage">· {formatMinutes(lineage)} validées depuis votre premier programme</span>
            )}
          </p>
          {openEnded && (
            <ControlButton
              variant="quiet"
              size="row"
              icon={<StopIcon size={iconSize.md} />}
              disabled={pending}
              data-part="open-ended"
              onClick={() => void stopOpenEnded()}
            >
              Arrêter la pratique continue
            </ControlButton>
          )}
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
      {unfinished && offered && (
        <div className={`${s.notice} ${s.unfinished}`} data-part="unfinished" role="status">
          <span>
            <strong>Une préparation n’est pas terminée.</strong>
            <span className={s.noticeBody}>
              {unfinished.completed} jours sur {unfinished.total} sont prêts et gardés. Votre programme actuel n’a pas changé.
            </span>
          </span>
          <span className={s.unfinishedActions}>
            <ControlButton
              variant="primary"
              size="row"
              icon={<ContinueIcon size={iconSize.md} />}
              onClick={() => {
                setResuming(unfinished);
                setSetup(unfinished.mode);
              }}
            >
              Reprendre la préparation
            </ControlButton>
            <ControlButton
              variant="icon"
              size="row"
              tooltip="Masquer"
              aria-label="Masquer la préparation non terminée"
              onClick={() => {
                setOffered(false);
                try {
                  localStorage.setItem(HIDDEN_DRAFT_KEY, unfinished.draftId);
                } catch {
                  /* Hidden for this visit only. */
                }
              }}
            >
              <CloseIcon size={iconSize.md} />
            </ControlButton>
          </span>
        </div>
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
      {reached && (
        <ScheduleContinue
          id={schedule.id}
          title={schedule.title}
          targetLevel={schedule.targetLevel}
          validatedMinutes={done + credited}
          hoursPerDay={schedule.hoursPerDay}
          studyDaysPerWeek={studyWeekdays.length}
          provider={provider as Provider}
          providerReady={providerReady}
          canFollow={schedule.targetLevel !== "C1"}
          onNextLevel={() => setSetup("next")}
          onDone={(message) => {
            setNotice(message);
            router.refresh();
          }}
        />
      )}
      <div className={s.views} data-part="views">
        <div className={s.viewControls}>
          <Tabs<View>
            size="row"
            className={s.viewTabs}
            label="Vue du programme"
            value={view}
            onChange={selectView}
            items={[
              { id: "today", label: "Aujourd’hui", icon: <DayViewIcon size={iconSize.md} aria-hidden="true" /> },
              { id: "week", label: "Semaine", icon: <WeekIcon size={iconSize.md} aria-hidden="true" /> },
              { id: "month", label: "Mois", icon: <MonthIcon size={iconSize.md} aria-hidden="true" /> },
              {
                id: "activities",
                label: "Liste",
                ariaLabel: "Toutes les activités",
                icon: <AllActivitiesIcon size={iconSize.md} aria-hidden="true" />,
                dividerBefore: true,
              },
              {
                id: "catchup",
                label: "À rattraper",
                ariaLabel: `À rattraper · ${missed.length}`,
                icon: <CatchUpIcon size={iconSize.md} aria-hidden="true" />,
                count: missed.length,
                countBadge: true,
              },
            ]}
            door={{ label: "Ouvrir les activités", icon: RevisionIcon, tone: "flag-1", onOpen: () => router.push("/flashcards") }}
          />
        </div>
        <span className={s.streak} data-part="streak">
          <StreakBadge
            days={streakState.currentStreak}
            todayCounted={!!streakState.todayCounted}
            week={streakState.week || []}
            jokers={(streakState.jokers || 0) + (streakState.freeShields || 0)}
            href="/serie"
            weekShare={goalShare}
          />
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
                  onAddToday={(dateKey, activity) => void addToToday(dateKey, activity)}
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
                  ? "Votre calendrier est terminé. Prolongez-le ou recalculez votre parcours pour continuer."
                  : `Pas de séance aujourd’hui. Voici votre prochaine séance disponible : ${formatDate(day.dateKey)}.`}
              </p>
            )}
            {view !== "catchup" && day && isCatchUpDay(day, catchUpSlot) && slotEntries.length > 0 && (
              <div className="motion-step-forward" data-part="catch-up-slot">
                <ScheduleCatchUp
                  slot
                  entries={slotEntries}
                  pending={pending}
                  onComplete={(dateKey, activity) =>
                    void complete({ activityId: activity.id, checked: true }, dateKey)
                  }
                />
              </div>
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
              ) : null)}
            {view === "today" && <FreeFrenchCard streak={streakState} onStreak={(next) => setStreak(next)} />}
            {view !== "catchup" &&
              (day ? null : (
                <Surface
                  as="section"
                  material="panel"
                  padding="none"
                  className={s.empty}
                >
                  <TodayIcon size={iconSize.xl} aria-hidden="true" />
                  <h2 className={t.panelTitle}>Aucune séance prévue</h2>
                  <span className={t.meta}>
                    Recalculez votre parcours pour organiser la suite.
                  </span>
                </Surface>
              ))}
          </div>
          <ScheduleAside
            weekDays={weekDays}
            selectedDate={day?.dateKey}
            today={today}
            skillMinutes={skillMinutes}
            done={done + carriedTotal}
            planned={planned + carriedTotal}
            carried={carriedTotal}
            onOpenDay={(dateKey, skill) => {
              selectDate(dateKey);
              setView("today");
              setHighlight(skill ? { skill, n: Date.now() } : null);
            }}
          />
        </div>
      )}
      {historyDialog}
      {confirmDialog}
    </div>
  ));
}
