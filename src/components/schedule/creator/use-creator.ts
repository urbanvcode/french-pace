// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LEARNING_PREFERENCES_KEY } from "@/components/settings/LearningPreferences";
import { post } from "@/components/ui";
import { PLAN_DRAFT_KEY, readPlanDraft } from "@/lib/plan-draft";
import type { FirstDay } from "@/lib/schedule/first-week";
import { addDays, localDate, plannerPreview, type PlanMode, type realRhythm } from "@/lib/schedule/planner";
import type { UnfinishedProgramme } from "@/lib/server/unfinished-programme";
import type { SkillId } from "@/lib/skill-appearance";
import { useAIProvider } from "@/lib/use-ai-provider";

/** The programme a recalculation starts from, or the stretch « Niveau suivant » follows. */
export type SetupSource = {
  mode: "recalculate" | "next";
  id: string;
  title: string;
  track: "learning" | "exam";
  examType: string | null;
  currentLevel: string;
  targetLevel: string;
  priorityFocus: string;
  selectedWeekdays: number[];
  planMode: PlanMode;
  hoursPerDay: number;
  endDate: string;
  /** Minutes validated in this programme. */
  validatedMinutes: number;
  /** Minutes it already carried from the programme it recalculated. */
  creditedMinutes: number;
  missedWeeks: number;
  missedActivities: number;
  /** The volume still to do in this programme, by its own benchmark. */
  remainingMinutes: number;
  catchUp: boolean;
  slideMissed: boolean;
  subjects?: string[];
  avoid?: string[];
  situations?: string;
};
export type Goal = "daily" | "tcf" | "tef" | "delf";
export const LEVELS = ["A1", "A2", "B1", "B2", "C1"];
/** The time per day on offer, in hours. */
export const TIMES = [0.5, 1, 1.5, 2, 2.5, 3, 3.5];
const DRAFT_KEY = "frenchprep:programme-draft";
type SavedDraft = { draftId: string; key: string };
/** The engine's older word for speaking stays in saved programmes. */
const FOCUS: Record<string, SkillId> = { oral: "speaking", speaking: "speaking", listening: "listening", reading: "reading", writing: "writing", grammar: "grammar", vocabulary: "vocabulary" };
const at = (level: string | undefined, otherwise: number) => { const found = LEVELS.indexOf(level ?? ""); return found < 0 ? otherwise : found; };
const nearest = (hours: number) => TIMES.reduce((best, one) => (Math.abs(one - hours) < Math.abs(best - hours) ? one : best));

/** Every answer of the creator, what they give, and the making of the programme itself. */
export function useCreator({ source, resume, rhythm, onComplete }: { source?: SetupSource; resume?: UnfinishedProgramme; rhythm?: ReturnType<typeof realRhythm>; onComplete: () => void }) {
  const { provider, ready } = useAIProvider(), today = localDate();
  // Read once: the Planifier renders again while the days are written, and a new copy is not a new answer.
  const [origin] = useState(source), said = resume?.answers, again = origin?.mode === "recalculate", following = origin?.mode === "next";
  const [goal, setGoal] = useState<Goal>(() => { const track = said?.track || origin?.track || "learning", exam = said?.examType || origin?.examType || "tcf"; return track === "learning" ? "daily" : exam.startsWith("delf") ? "delf" : (exam as Goal); });
  const [from, setFrom] = useState(() => Math.min(3, at(said?.currentLevel || (following ? origin.targetLevel : origin?.currentLevel), 1)));
  const [to, setTo] = useState(() => { const start = Math.min(3, at(said?.currentLevel || (following ? origin.targetLevel : origin?.currentLevel), 1)); return Math.max(start + 1, at(said?.targetLevel || (following ? undefined : origin?.targetLevel), start + 1)); });
  const [skill, setSkill] = useState<SkillId | null>(FOCUS[said?.priorityFocus || origin?.priorityFocus || ""] ?? null);
  const [subjects, setSubjects] = useState<Record<string, "yes" | "no">>(() => ({ ...Object.fromEntries((said?.subjects ?? origin?.subjects ?? []).map((one) => [one, "yes" as const])), ...Object.fromEntries((said?.avoid ?? origin?.avoid ?? []).map((one) => [one, "no" as const])) }));
  const [life, setLife] = useState(said?.situations ?? origin?.situations ?? "");
  const [days, setDays] = useState(said?.selectedWeekdays || origin?.selectedWeekdays || [1, 2, 3, 4, 5]);
  const [mode, setMode] = useState<PlanMode>(said?.planMode || (origin?.planMode === "goal" && origin.endDate <= today ? "pace" : origin?.planMode || "pace"));
  const [hours, setHours] = useState(() => nearest(said?.hoursPerDay || origin?.hoursPerDay || 1));
  const [deadline, setDeadline] = useState(() => (said?.planMode === "goal" ? said.endDate : origin?.planMode === "goal" && origin.endDate > addDays(today, 7) ? origin.endDate : addDays(today, 90)));
  const [credit, setCredit] = useState(said?.creditValidated ?? true), [catchUp, setCatchUp] = useState(said?.catchUp ?? (origin ? origin.catchUp || again : true)), [slide, setSlide] = useState(said?.slideMissed ?? (origin ? origin.slideMissed || again : true));
  // A first programme starts from what the welcome sketched, read after mount so the server's first render matches.
  useEffect(() => {
    if (origin || resume) return;
    const draft = readPlanDraft();
    if (draft) {
      setGoal(draft.track === "learning" ? "daily" : draft.examType.startsWith("delf") ? "delf" : (draft.examType as Goal));
      if (draft.weekdays.length) setDays([...draft.weekdays].map((day) => day || 7).sort());
      setHours(TIMES.find((one) => one * 60 >= draft.minutes) ?? 1);
    }
    try {
      const level = LEVELS.indexOf(JSON.parse(localStorage.getItem(LEARNING_PREFERENCES_KEY) || "{}").defaultLevel);
      if (level >= 0) { setFrom(Math.min(3, level)); setTo((now) => Math.max(now, Math.min(3, level) + 1)); }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const left = LEVELS[from], right = LEVELS[to], carried = origin ? origin.validatedMinutes + origin.creditedMinutes : 0;
  const sameStretch = !!origin && origin.targetLevel === right && origin.currentLevel === left, counts = sameStretch && carried > 0 && mode !== "open";
  const config = useMemo(() => ({
    track: goal === "daily" ? ("learning" as const) : ("exam" as const),
    examType: goal === "daily" ? undefined : goal === "delf" ? (to <= 2 ? "delf_b1" : "delf_b2") : goal,
    currentLevel: left, targetLevel: right,
    priorityFocus: skill === "speaking" ? "oral" : (skill ?? "balanced"),
    selectedWeekdays: days, weeklyRhythm: days.length, planMode: mode, hoursPerDay: hours, startDate: today, endDate: mode === "goal" ? deadline : undefined, provider,
    creditedMinutes: credit && sameStretch ? carried : 0, catchUp, slideMissed: slide,
    subjects: Object.keys(subjects).filter((one) => subjects[one] === "yes"), avoid: Object.keys(subjects).filter((one) => subjects[one] === "no"), situations: life.trim(),
    ...(origin ? { fromScheduleId: origin.id, creditValidated: credit && sameStretch } : {}),
    // A recalculation keeps the programme's name; « Vos programmes » tells the two apart.
    ...(again ? { title: origin!.title } : {}),
  }), [goal, to, left, right, skill, days, mode, hours, today, deadline, provider, credit, sameStretch, carried, catchUp, slide, subjects, life, origin, again]);
  const { plan, problem } = useMemo(() => { try { return { plan: plannerPreview(config), problem: "" }; } catch (error) { return { plan: null, problem: error instanceof Error ? error.message : "Vérifiez vos jours et votre temps." }; } }, [config]);
  const key = useMemo(() => JSON.stringify({ ...config, provider: undefined }), [config]);
  const time = mode === "goal" ? (plan?.requiredHoursPerDay ?? hours) : hours, end = mode === "open" ? null : mode === "goal" ? deadline : (plan?.actualEndDate ?? null);

  /* ---- the programme itself: written, read, then kept ---- */
  const [state, setState] = useState<"no" | "writing" | "yes">("no"), [draftId, setDraftId] = useState(resume?.draftId ?? ""), [week, setWeek] = useState<FirstDay[]>([]), [stopped, setStopped] = useState(!!resume), [error, setError] = useState("");
  const [progress, setProgress] = useState(resume ? { done: resume.completed, total: resume.total } : null), [since, setSince] = useState<number>(), [busy, setBusy] = useState<string | null>(null);
  const stopper = useRef<AbortController | null>(null), answered = useRef(key);
  // Other answers are another programme: what was prepared for the old ones is let go.
  useEffect(() => { if (answered.current === key) return; answered.current = key; setDraftId(""); setProgress(null); setStopped(false); setError(""); setWeek([]); setState("no"); }, [key]);
  useEffect(() => {
    if (resume) return;
    try { const saved = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null") as SavedDraft | null; if (saved?.draftId && saved.key === key) { setDraftId(saved.draftId); setStopped(true); } } catch {}
    // Only as it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => () => stopper.current?.abort(), []);
  const kept = () => { localStorage.removeItem(DRAFT_KEY); localStorage.removeItem(PLAN_DRAFT_KEY); onComplete(); };
  type Reply = { id?: string; draftId?: string; ready?: boolean; week?: FirstDay[]; completedDays?: number; totalDays?: number };
  async function write() {
    const controller = new AbortController();
    stopper.current = controller;
    setState("writing"); setError(""); setStopped(false); setSince(Date.now());
    let draft = draftId;
    try {
      while (true) {
        const reply = await post<Reply>("/api/schedule/generate", { ...config, hold: true, ...(draft ? { draftId: draft } : {}) }, { signal: controller.signal });
        if (reply.id) return kept();
        if (reply.draftId) { draft = reply.draftId; setDraftId(draft); localStorage.setItem(DRAFT_KEY, JSON.stringify({ draftId: draft, key } satisfies SavedDraft)); }
        if (reply.totalDays) setProgress({ done: reply.completedDays ?? 0, total: reply.totalDays });
        if (reply.ready) { setWeek(reply.week ?? []); setState("yes"); return; }
      }
    } catch (failure) {
      if (controller.signal.aborted) setStopped(true); else setError(failure instanceof Error ? failure.message : "Votre parcours n’a pas pu être créé. Réessayez.");
      setState("no");
    } finally { if (stopper.current === controller) stopper.current = null; setSince(undefined); }
  }
  async function change(date: string) {
    setBusy(date); setError("");
    try { const reply = await post<Reply>("/api/schedule/generate", { provider, draftId, change: date }); setWeek(reply.week ?? week); } catch (failure) { setError(failure instanceof Error ? failure.message : "Cette journée n’a pas pu être réécrite."); } finally { setBusy(null); }
  }
  async function keep() {
    setBusy("keep"); setError("");
    try { await post<Reply>("/api/schedule/generate", { provider, draftId }); kept(); } catch (failure) { setError(failure instanceof Error ? failure.message : "Votre parcours n’a pas pu être enregistré. Réessayez."); setBusy(null); }
  }
  return {
    origin, again, following, rhythm, ready, today, goal, setGoal, from, to, left, right, skill, setSkill: (id: SkillId) => setSkill(skill === id ? null : id), subjects, life, setLife, days, mode, credit, setCredit, catchUp, setCatchUp, slide, setSlide, plan, problem, time, end, counts, carried, credited: counts && credit,
    // Two answers, two pickers: today's level never guesses at the goal; it only pushes it when it catches up with it.
    now: (level: number) => { setFrom(level); if (to <= level) setTo(level + 1); }, aim: (level: number) => { setTo(level); if (from >= level) setFrom(level - 1); },
    subject: (one: string) => setSubjects((now) => { const next = { ...now }; if (!next[one]) next[one] = "yes"; else if (next[one] === "yes") next[one] = "no"; else delete next[one]; return next; }),
    day: (one: number) => setDays(days.includes(one) ? (days.length > 1 ? days.filter((day) => day !== one) : days) : [...days, one].sort()),
    // One end date, always: it follows the time, or the time follows it.
    longer: (by: number) => { setHours(TIMES[Math.max(0, Math.min(TIMES.length - 1, TIMES.indexOf(nearest(time)) + by))]); if (mode === "goal") setMode("pace"); }, pace: (next: number) => { setHours(next); if (mode === "goal") setMode("pace"); },
    finish: (date: string) => { setDeadline(date); setMode("goal"); }, forever: () => { if (mode === "open") setMode("pace"); else { setHours(nearest(time)); setMode("open"); } },
    state, week, stopped, error, progress, since, busy, resumable: !!draftId && state === "no", write, stop: () => stopper.current?.abort(), back: () => setState("no"), change, keep,
  };
}
export type Creating = ReturnType<typeof useCreator>;
