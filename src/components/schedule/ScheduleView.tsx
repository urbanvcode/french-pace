// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import ScheduleRegenerate from "./ScheduleRegenerate";
import ScheduleActivityList from "./ScheduleActivityList";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import {
  AllActivitiesIcon,
  AllCategoriesIcon,
  NextIcon,
  PreviousIcon,
  BackIcon,
  CatchUpIcon,
  WeekIcon,
  MonthIcon,
  CorrectIcon,
  DeleteIcon,
  HistoryIcon,
  PlayIcon,
  RefreshIcon,
  CloseIcon,
  ContinueIcon,
  WarningIcon,
  TodayIcon,
  RevisionIcon,
  iconSize,
} from "@/components/ui/icons";
import { patch, post } from "@/components/ui";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import ControlButton from "@/components/ui/ControlButton";
import Tabs from "@/components/ui/Tabs";
import PageWash from "@/components/ui/PageWash";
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
import ScheduleSetup, { type SetupSource } from "./ScheduleSetup";
import ScheduleCatchUp from "./ScheduleCatchUp";
import ActivityDetail from "./ActivityDetail";
import PlannerDay from "./PlannerDay";
import PlannerMonth from "./PlannerMonth";
import PlannerTop from "./PlannerTop";
import { Grid, Week } from "./PlannerWeek";
import { say, upper, usePlanner } from "./planner-parts";
import ScheduleContinue, { OPEN_EXTEND_WEEKS, extendProgramme } from "./ScheduleContinue";
import type { UnfinishedProgramme } from "@/lib/server/unfinished-programme";
import StreakBadge from "@/components/game/StreakBadge";
import FreeFrenchCard from "@/components/game/FreeFrenchCard";
import { STREAK_EVENT, announceStreakCheck } from "@/lib/streak/announce";
import type { StreakSummary } from "@/lib/streak/engine";
import t from "@/components/ui/Type.module.css";
import { PlanifierDialog, PlannerProblem } from "./PlannerPrimitives";
import p from "./Planner.module.css";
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
  /** The days of the last four weeks with something validated, whatever their programme. */
  recentDays?: ScheduleDayData[];
};

/** The unfinished preparation the learner chose not to be reminded of. */
const HIDDEN_DRAFT_KEY = "frenchprep:programme-draft-hidden";

type View = "grid" | "week" | "month" | "catchup" | "activities";

/**
 * The Planifier (22 Dec 2026): the parcours on its card, then the week as a grid of competences, as
 * seven days or as a month, with the open day joined under it. The whole list and « À rattraper » share
 * the same card. This file keeps the programme and saves it; the parts only show it.
 */
export default function ScheduleView({
  activeSchedule,
  pastSchedules,
  streak,
  goalShare,
  carriedSkills = {},
  recentDays,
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
  const [view, setView] = useState<View>("grid");
  const today = localDate();
  const [selectedDate, setSelectedDate] = useState(today);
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
  const finished = studyDays.length > 0 && studyDays.every((d) => d.completed);
  // The catch-up slot holds what was missed earlier in its own week (up to the slot's day).
  const slotEntries =
    day && isCatchUpDay(day, catchUpSlot)
      ? missed.filter(
          (entry) => entry.day.dateKey >= weekStart(day.dateKey) && entry.day.dateKey < day.dateKey,
        )
      : [];
  const credited = Number(profile.creditedMinutes) || 0;
  const openEnded = !!profile.openEnded;
  const lastStudyDay = studyDays.at(-1)?.dateKey;
  // The goal is reached when its volume is validated or its last session is past.
  const reached =
    !!schedule &&
    !openEnded &&
    (finished || (!!lastStudyDay && lastStudyDay < today) || (benchmark > 0 && done >= benchmark * 60));
  const studyWeekdays = schedule ? inferWeekdays(schedule.profileJson, days) : [];
  const rhythm = schedule ? realRhythm(recentDays ?? days, today, studyWeekdays.length) : undefined;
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
        subjects: profile.subjects as string[] | undefined,
        avoid: profile.avoid as string[] | undefined,
        situations: profile.situations as string | undefined,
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
  const planner = usePlanner({
    schedule,
    carried: carriedSkills,
    today,
    selected: day?.dateKey,
    pending,
    onSelect: selectDate,
    onToggle: (dateKey, activity) => void complete({ activityId: activity.id, checked: !activity.checked }, dateKey),
    onFinish: (target) => void complete({ completed: !target.completed }, target.dateKey),
    onAddToday: (dateKey, activity) => void addToToday(dateKey, activity),
  });
  async function activate(id: string) {
    setPending(true);
    setError("");
    try {
      await patch(`/api/schedule/${id}`, { active: true });
      setModal(null);
      leaveSetup();
      setView("grid");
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
            setView("grid");
            setSelectedDate(today);
            router.refresh();
          }}
        />
        {historyDialog}
        {confirmDialog}
      </div>
    ));
  // The view's own step: a month in « Mois », a week elsewhere.
  const timed = view === "grid" || view === "week" || view === "month";
  const months = [...new Set(days.map((d) => d.dateKey.slice(0, 7)))];
  const month = (day?.dateKey || today).slice(0, 7);
  const spot = view === "month" ? months.indexOf(month) : planner.weeks.findIndex((item) => item.number === day?.weekNumber);
  const last = (view === "month" ? months.length : planner.weeks.length) - 1;
  const shownWeek = planner.weeks[view === "month" ? -1 : spot];
  function move(by: number) {
    if (view !== "month") return planner.openWeek(planner.weeks[spot + by].number);
    const target = months[spot + by];
    selectDate(planner.start?.startsWith(target) ? planner.start : days.find((d) => d.dateKey.startsWith(target))!.dateKey);
  }
  const column = planner.week.findIndex((item) => item.key === day?.dateKey);
  const edge = view === "month" ? undefined : column === 0 ? "start" : column === planner.week.length - 1 ? "end" : undefined;
  return formatQuotedNodes((
    <div className={s.page} data-part="planifier">
      <PageWash />
      <PlannerTop
        planner={planner}
        programme={{ ...schedule, openEnded, unplanned: Math.round(Math.max(0, benchmark * 60 - planned) / 60) ? Math.max(0, benchmark * 60 - planned) : 0 }}
        pending={pending}
        streak={
          <span data-part="streak">
            <StreakBadge
              days={streakState.currentStreak}
              todayCounted={!!streakState.todayCounted}
              week={[]}
              jokers={(streakState.jokers || 0) + (streakState.freeShields || 0)}
              href="/serie"
              weekShare={goalShare}
            />
          </span>
        }
        onRecalculate={() => setSetup("recalculate")}
        onHistory={() => setModal("history")}
        onNew={() => setSetup("new")}
        onStop={() => void stopOpenEnded()}
        onDelete={() => void remove(schedule.id, schedule.title)}
      />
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
      <section className={`${p.card} motion-enter`} aria-label="Votre programme" data-part="programme" style={{ "--motion-order": 2 } as CSSProperties}>
        <header className={p.bar} data-part="views">
          <Tabs<View>
            size="row"
            label="Vue du programme"
            value={view}
            onChange={setView}
            items={[
              { id: "grid", label: "Grille", icon: <AllCategoriesIcon size={iconSize.md} aria-hidden="true" /> },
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
          {timed && day && (
            <div className={p.move} data-part="move">
              {day.dateKey !== planner.start && planner.start && (
                <ControlButton size="row" variant="quiet" icon={<TodayIcon size={iconSize.md} aria-hidden="true" />} onClick={() => selectDate(planner.start!)}>
                  Aujourd’hui
                </ControlButton>
              )}
              <span data-part="stretch">
                {view === "month" || !shownWeek
                  ? upper(say(`${month}-01`, { month: "long", year: "numeric" }))
                  : `${say(shownWeek.from, { day: "numeric", ...(shownWeek.from.slice(0, 7) !== shownWeek.to.slice(0, 7) ? { month: "short" } : {}) })} – ${say(shownWeek.to, { day: "numeric", month: "long" })}`}
              </span>
              <ControlButton variant="icon" size="row" tooltip={view === "month" ? "Mois précédent" : "Semaine précédente"} disabled={spot <= 0} onClick={() => move(-1)}>
                <PreviousIcon size={iconSize.md} aria-hidden="true" />
              </ControlButton>
              <ControlButton variant="icon" size="row" tooltip={view === "month" ? "Mois suivant" : "Semaine suivante"} disabled={spot < 0 || spot >= last} onClick={() => move(1)}>
                <NextIcon size={iconSize.md} aria-hidden="true" />
              </ControlButton>
            </div>
          )}
        </header>
        <div key={view === "grid" || view === "week" ? `${view}${day?.weekNumber}` : view === "month" ? month : view} className="motion-fade-in">
          {view === "grid" && day && <Grid planner={planner} />}
          {view === "week" && day && <Week planner={planner} />}
          {view === "month" && <PlannerMonth days={planner.byKey} month={month} chosen={day?.dateKey} today={today} end={schedule.endDate} onDay={selectDate} />}
          {view === "activities" && (
            <ScheduleActivityList
              days={days}
              pending={pending}
              onToggle={(date, a) => void complete({ activityId: a.id, checked: !a.checked }, date)}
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
              onComplete={(dateKey, activity) => void complete({ activityId: activity.id, checked: true }, dateKey)}
              onAddToday={(dateKey, activity) => void addToToday(dateKey, activity)}
            />
          )}
        </div>
        {timed && planner.day && (
          <PlannerDay planner={planner} day={planner.day} edge={edge} onNotes={(text) => saveDay({ notesJson: JSON.stringify({ text }) })}>
            {selectedDate === today && day!.dateKey !== today && (
              <p className={p.quiet} data-part="notice" role="status">
                {today > schedule.endDate
                  ? "Votre calendrier est terminé. Prolongez-le ou recalculez votre parcours pour continuer."
                  : `Pas de séance aujourd’hui. Voici votre prochaine séance disponible : ${formatDate(day!.dateKey)}.`}
              </p>
            )}
            {slotEntries.length > 0 && (
              <div data-part="catch-up-slot">
                <ScheduleCatchUp slot entries={slotEntries} pending={pending} onComplete={(dateKey, activity) => void complete({ activityId: activity.id, checked: true }, dateKey)} />
              </div>
            )}
          </PlannerDay>
        )}
        {timed && !day && (
          <div className={s.empty}>
            <TodayIcon size={iconSize.xl} aria-hidden="true" />
            <h2 className={t.panelTitle}>Aucune séance prévue</h2>
            <span className={t.meta}>Recalculez votre parcours pour organiser la suite.</span>
          </div>
        )}
      </section>
      {timed && day?.dateKey === planner.start && <FreeFrenchCard streak={streakState} onStreak={(next) => setStreak(next)} />}
      {planner.method && (
        <ActivityDetail
          activity={planner.method.activity}
          launch={planner.launchState(planner.method.activity)}
          pending={pending}
          onLaunch={() => planner.launch(planner.method!.activity)}
          onToggle={() => planner.toggle(planner.method!.key, planner.method!.activity)}
          onClose={() => planner.setMethod(null)}
        />
      )}
      {historyDialog}
      {confirmDialog}
    </div>
  ));
}
