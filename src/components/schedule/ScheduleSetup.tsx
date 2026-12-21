// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { PLAN_DRAFT_KEY, readPlanDraft } from "@/lib/plan-draft";
import { LEARNING_PREFERENCES_KEY } from "@/components/settings/LearningPreferences";

import GenerationProgress from "./GenerationProgress";
import PlanSummary from "./PlanSummary";
import { RoadmapOverview, SessionBar } from "./PlanReview";
import { PlanCompare, PlanOption, PlanOptions, RecalcStatus, RhythmNote, dayName, DAILY_CHOICES, type SetupSource } from "./PlanRecalc";
import { useEffect, useMemo, useRef, useState } from "react";
import ChoiceCards from "@/components/ui/ChoiceCards";
import Chip from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import DateRangePicker from "@/components/ui/DateRangePicker";
import SkillMark from "@/components/ui/SkillMark";
import Surface from "@/components/ui/Surface";
import Tabs from "@/components/ui/Tabs";
import {
  AiIcon,
  BackIcon,
  ContinueIcon,
  CorrectIcon,
  DurationIcon,
  LevelIcon,
  OpenEndedIcon,
  PlanIcon,
  RecalculateIcon,
  StopIcon,
  TodayIcon,
  iconSize,
} from "@/components/ui/icons";
import SectionHeading from "@/components/ui/SectionHeading";
import t from "@/components/ui/Type.module.css";
import s from "./ScheduleSetup.module.css";
import { ErrorMessage, ManualExchange, post } from "@/components/ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import {
  generateRoadmapHeuristic,
  type GeneratedRoadmapPreview,
} from "@/lib/ai/schedule-prompt";
import { generateFullCurriculum } from "@/lib/ai/curriculum-generator";
import {
  addDays,
  formatMinutes,
  localDate,
  catchUpWeekday,
  plannerPreview,
  type Activity,
  type PlanMode,
  type realRhythm,
} from "@/lib/schedule/planner";
import { ActivityCards, PlannerProblem, WeekdayPicker } from "./PlannerPrimitives";
import { skillIdOf } from "@/lib/schedule/week-blocks";
import type { UnfinishedProgramme } from "@/lib/server/unfinished-programme";

const levels = ["A1", "A2", "B1", "B2", "C1"];
const focuses = [
  { value: "balanced", label: "Un peu de tout", skill: undefined },
  { value: "oral", label: "Expression orale", skill: "speaking" },
  { value: "listening", label: "Compréhension orale", skill: "listening" },
  { value: "writing", label: "Expression écrite", skill: "writing" },
  { value: "grammar", label: "Grammaire", skill: "grammar" },
  { value: "vocabulary", label: "Vocabulaire", skill: "vocabulary" },
] as const;
/** Each focus wears its competence's mark. */
const focusOptions = focuses.map((f) => {
  const id = f.skill ? skillIdOf(f.skill) : null;
  return {
    value: f.value as string,
    label: f.label,
    icon: id ? <SkillMark skill={id} size="sm" /> : undefined,
  };
});
/** The next stretch after a level: B1 → B2 is followed by B2 → C1. */
const nextLevel = (level: string) => levels[Math.min(levels.length - 1, levels.indexOf(level) + 1)];

/**
 * The programme wizard. Without a source it makes a new programme; with one it recalculates that
 * programme from today (its answers prefilled, its validated hours counted) or starts the next
 * level after it. Either way the old programme is archived, never changed.
 */
/** Where an unfinished preparation is remembered, so a refresh or a stop can pick it up again. */
const DRAFT_KEY = "frenchprep:programme-draft";
type SavedDraft = { draftId: string; key: string; completed: number; total: number };

export default function ScheduleSetup({
  onComplete,
  source: initialSource,
  rhythm,
  resume,
}: {
  onComplete: () => void;
  source?: SetupSource;
  /** The learner's real rhythm over the last four weeks, from the active programme. */
  rhythm?: ReturnType<typeof realRhythm>;
  /** A preparation to pick up again: its answers come back and it opens where it stopped. */
  resume?: UnfinishedProgramme;
}) {
  const { provider, ready } = useAIProvider();
  // The programme it starts from is read once: the Planifier re-renders while batches run, and a new
  // copy of it each time must not count as a changed answer (that reset the progress to 0).
  const [source] = useState(initialSource);
  const answers = resume?.answers;
  const recalculating = source?.mode === "recalculate";
  const following = source?.mode === "next";
  const [step, setStep] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const [track, setTrack] = useState<"learning" | "exam">(answers?.track || source?.track || "learning");
  const [examType, setExamType] = useState(answers?.examType || source?.examType || "tcf");
  const [currentLevel, setCurrentLevel] = useState(
    answers?.currentLevel || (following ? source.targetLevel : source?.currentLevel || "A2"),
  );
  const [targetLevel, setTargetLevel] = useState(
    answers?.targetLevel || (following ? nextLevel(source.targetLevel) : source?.targetLevel || "B1"),
  );
  const [priorityFocus, setPriorityFocus] = useState<(typeof focuses)[number]["value"]>(
    (focuses.find((f) => f.value === (answers?.priorityFocus || source?.priorityFocus))?.value) || "balanced",
  );
  const [selectedWeekdays, setSelectedWeekdays] = useState(answers?.selectedWeekdays || source?.selectedWeekdays || [1, 2, 3, 4, 5]);
  const [planMode, setPlanMode] = useState<PlanMode>(
    answers?.planMode ||
      (source?.planMode === "goal" && source.endDate <= localDate() ? "pace" : source?.planMode || "pace"),
  );
  const [hoursPerDay, setHoursPerDay] = useState(
    DAILY_CHOICES.find((h) => h >= (answers?.hoursPerDay || source?.hoursPerDay || 1)) ?? 1,
  );
  const today = localDate();
  const [deadline, setDeadline] = useState(() =>
    answers?.planMode === "goal"
      ? answers.endDate
      : source?.planMode === "goal" && source.endDate > addDays(localDate(), 7)
      ? source.endDate
      : addDays(localDate(), 90),
  );
  // A first programme starts from what the welcome sketched (goal, time, days) and the base level
  // chosen there, read after mount so the server's first render matches.
  useEffect(() => {
    if (source || resume) return;
    const draft = readPlanDraft();
    if (draft) {
      setTrack(draft.track);
      setExamType(draft.examType);
      if (draft.weekdays.length) setSelectedWeekdays(draft.weekdays);
      setHoursPerDay(DAILY_CHOICES.find((h) => h * 60 >= draft.minutes) ?? 1);
    }
    try {
      const level = JSON.parse(localStorage.getItem(LEARNING_PREFERENCES_KEY) || "{}").defaultLevel;
      if (typeof level === "string" && level) {
        setCurrentLevel(level);
        setTargetLevel((target) => (target > level ? target : nextLevel(level)));
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const sameStretch = !!source && source.targetLevel === targetLevel && source.currentLevel === currentLevel;
  const carried = source ? source.validatedMinutes + source.creditedMinutes : 0;
  const [credit, setCredit] = useState(answers?.creditValidated ?? true);
  const [catchUp, setCatchUp] = useState(answers?.catchUp ?? (source ? source.catchUp || recalculating : true));
  const [slide, setSlide] = useState(answers?.slideMissed ?? (source ? source.slideMissed || recalculating : true));
  const [roadmap, setRoadmap] = useState<GeneratedRoadmapPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [manualPrompt, setManualPrompt] = useState("");
  const [draftId, setDraftId] = useState("");
  const [generationProgress, setGenerationProgress] = useState<{
    completed: number;
    total: number;
  } | null>(null);
  const [manualResponse, setManualResponse] = useState("");
  // Batch timing, so the progress keeps moving while the AI writes a batch.
  const [batchStartedAt, setBatchStartedAt] = useState<number | undefined>();
  const [batchStats, setBatchStats] = useState<{ ms: number; days: number }[]>([]);
  const stopper = useRef<AbortController | null>(null);
  const [stopped, setStopped] = useState(false);
  const config = useMemo(
    () => ({
      track,
      currentLevel,
      targetLevel,
      priorityFocus,
      selectedWeekdays,
      weeklyRhythm: selectedWeekdays.length,
      planMode,
      hoursPerDay,
      startDate: today,
      endDate: planMode === "goal" ? deadline : undefined,
      examType: track === "exam" ? examType : undefined,
      provider,
      creditedMinutes: credit && sameStretch ? carried : 0,
      catchUp,
      slideMissed: slide,
      ...(source ? { fromScheduleId: source.id, creditValidated: credit && sameStretch } : {}),
      // A recalculation keeps the programme's name; « Vos programmes » tells the two apart.
      ...(recalculating ? { title: source.title } : {}),
    }),
    [
      track,
      currentLevel,
      targetLevel,
      priorityFocus,
      selectedWeekdays,
      planMode,
      hoursPerDay,
      today,
      deadline,
      examType,
      provider,
      credit,
      sameStretch,
      carried,
      catchUp,
      slide,
      source,
      recalculating,
    ],
  );
  const calculation = useMemo(() => {
    try {
      return { value: plannerPreview(config), error: "" };
    } catch (e) {
      return {
        value: null,
        error: e instanceof Error ? e.message : "Vérifiez votre routine.",
      };
    }
  }, [config]);
  const preview = calculation.value;
  const fallback = useMemo(
    () =>
      generateRoadmapHeuristic({
        ...config,
        planMode: config.planMode === "goal" ? "goal" : "pace",
        hoursPerDay: preview?.requiredHoursPerDay || 1,
      }),
    [config, preview],
  );
  const sample = useMemo(() => {
    if (!preview) return [];
    const days = generateFullCurriculum({
      ...config,
      totalDays: Math.min(14, preview.calendarDays),
      hoursPerDay: preview.dailyMinutes / 60,
      sessionMinutes: Object.fromEntries(
        preview.sessions.map((s) => [s.dateKey, s.minutes]),
      ),
    });
    return JSON.parse(
      days.find((d) => !d.isRestDay)?.activitiesJson || "[]",
    ) as Activity[];
  }, [config, preview]);
  // The answers as text: effects follow real changes, not a new object with the same answers.
  const configKey = useMemo(() => JSON.stringify({ ...config, provider: undefined }), [config]);
  useEffect(() => {
    setManualPrompt("");
    setManualResponse("");
    setDraftId("");
    setGenerationProgress(null);
    setBatchStats([]);
    setStopped(false);
    setRoadmap(null);
  }, [configKey]);
  // A preparation stopped or cut off by a refresh, for these same answers, picks up where it was.
  useEffect(() => {
    if (resume) {
      setDraftId(resume.draftId);
      setGenerationProgress({ completed: resume.completed, total: resume.total });
      setStopped(true);
      setStep(2);
      return;
    }
    try {
      const saved = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null") as SavedDraft | null;
      if (!saved?.draftId || saved.key !== configKey) return;
      setDraftId(saved.draftId);
      setGenerationProgress({ completed: saved.completed, total: saved.total });
      setStopped(true);
      setStep(2);
    } catch {
      /* Nothing to resume. */
    }
    // Only when the wizard opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (step !== 2 || !preview) return;
    const controller = new AbortController();
    setPreviewLoading(true);
    fetch("/api/schedule/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(config),
      signal: controller.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then((data) => {
        if (!controller.signal.aborted && Array.isArray(data.phases))
          setRoadmap(data);
      })
      .catch(() => {
        /* The deterministic roadmap remains visible. */
      })
      .finally(() => {
        if (!controller.signal.aborted) setPreviewLoading(false);
      });
    return () => controller.abort();
    // configKey, not config: the same answers never ask the AI for the roadmap twice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, configKey, !!preview]);
  function go(next: number) {
    setStep(next);
    setError("");
    requestAnimationFrame(() => heading.current?.focus());
  }
  async function create() {
    setBusy(true);
    setError("");
    setStopped(false);
    const controller = new AbortController();
    stopper.current = controller;
    try {
      let currentDraft = draftId;
      let response = manualResponse;
      let before = generationProgress?.completed || 0;
      while (true) {
        const started = Date.now();
        setBatchStartedAt(started);
        const result = await post<{
          id?: string;
          prompt?: string;
          draftId?: string;
          completedWeeks?: number;
          totalWeeks?: number;
          completedDays?: number;
          totalDays?: number;
        }>(
          "/api/schedule/generate",
          {
            ...config,
            ...(currentDraft ? { draftId: currentDraft } : {}),
            ...(response ? { response } : {}),
          },
          { signal: controller.signal },
        );
        if (result.id) {
          localStorage.removeItem(DRAFT_KEY);
          localStorage.removeItem(PLAN_DRAFT_KEY); // the welcome's sketch has done its job
          onComplete();
          break;
        }
        currentDraft = result.draftId || currentDraft;
        setDraftId(currentDraft);
        const progress = {
          completed: result.completedDays ?? (result.completedWeeks || 0) * 7,
          total: result.totalDays ?? (result.totalWeeks || 0) * 7,
        };
        setGenerationProgress(progress);
        if (progress.completed > before) {
          const batch = { ms: Date.now() - started, days: progress.completed - before };
          setBatchStats((stats) => [...stats, batch]);
        }
        before = progress.completed;
        if (currentDraft) {
          const saved: SavedDraft = { draftId: currentDraft, key: configKey, ...progress };
          localStorage.setItem(DRAFT_KEY, JSON.stringify(saved));
        }
        response = "";
        if (provider === "manual") {
          setManualPrompt(result.prompt || "");
          setManualResponse("");
          break;
        }
      }
    } catch (e) {
      if (controller.signal.aborted) setStopped(true);
      else
        setError(
          e instanceof Error
            ? e.message
            : "Impossible de créer le programme. Réessayez.",
        );
    } finally {
      stopper.current = null;
      setBatchStartedAt(undefined);
      setBusy(false);
    }
  }
  const averageBatchMs = batchStats.length
    ? batchStats.reduce((n, b) => n + b.ms, 0) / batchStats.length
    : undefined;
  const averageBatchDays = batchStats.length
    ? batchStats.reduce((n, b) => n + b.days, 0) / batchStats.length
    : undefined;
  const route = roadmap || fallback;
  const examLabel = examType.toUpperCase().replace("_", " ").replace("TCF", "TCF Canada").replace("TEF", "TEF Canada");
  return (
    <div className={s.wizard} data-part="setup">
      <header className={s.head}>
        <SectionHeading as="span" icon={recalculating ? RecalculateIcon : following ? LevelIcon : PlanIcon} tone="flag-1">
          {recalculating ? "Recalculer mon parcours" : following ? "Niveau suivant" : "Votre prochain chapitre"}
        </SectionHeading>
        <h1 className={t.pageTitle}>
          {recalculating ? "Repartir d’aujourd’hui." : following ? `${currentLevel} → ${targetLevel} : la suite.` : "Un objectif. Votre rythme."}
        </h1>
        <p className={t.meta}>
          {recalculating
            ? "Vos choix actuels sont repris : changez ce qui ne vous convient plus, puis comparez avant de valider."
            : following
              ? `« ${source.title} » est terminé. Le nouveau programme reprend vos réglages au niveau suivant.`
              : "Construisez un parcours de français qui trouve sa place dans votre quotidien."}
        </p>
      </header>
      <Tabs
        label="Étapes du programme"
        value={String(step)}
        onChange={(next) => go(Number(next))}
        items={["Votre objectif", "Votre routine", "Vérifier mon programme"].map((label, i) => ({
          id: String(i),
          label: `${i + 1}. ${label}`,
          icon: i < step ? <CorrectIcon size={iconSize.sm} /> : undefined,
          disabled: busy || i > step,
        }))}
      />
      <div className={s.layout}>
        <Surface as="section" material="panel" padding="none" className={`${s.panel} motion-step-forward`} key={step} aria-label="Votre programme">
          <div className={s.titles}>
            <span className={t.label}>Étape {step + 1} sur 3</span>
            <h2 className={t.panelTitle} tabIndex={-1} ref={heading}>
              {["Où voulez-vous aller ?", "Faites de la place au français.", "Voici votre programme."][step]}
            </h2>
            <p className={t.meta}>
              {
                [
                  "Choisissez votre objectif et la compétence à renforcer.",
                  "Sélectionnez vos jours d’étude et ce qui guide votre calendrier.",
                  "Vérifiez le rythme et découvrez une séance avant de vous lancer.",
                ][step]
              }
            </p>
          </div>
          {step === 0 && (
            <>
              {recalculating && rhythm && <RecalcStatus source={source} rhythm={rhythm} />}
              <ChoiceCards
                label="Votre objectif"
                value={track}
                onChange={(next) => setTrack(next)}
                options={[
                  { value: "learning", label: "Progresser au quotidien", detail: "Comprendre, échanger et gagner en aisance." },
                  { value: "exam", label: "Préparer un examen", detail: "Travailler les compétences et les formats d’épreuve." },
                ]}
              />
              {track === "exam" && (
                <ChoiceCards
                  compact
                  label="Votre examen"
                  value={examType}
                  onChange={setExamType}
                  options={[
                    { value: "tcf", label: "TCF Canada" },
                    { value: "tef", label: "TEF Canada" },
                    { value: "delf_b1", label: "DELF B1" },
                    { value: "delf_b2", label: "DELF B2" },
                  ]}
                />
              )}
              <div className={s.levels}>
                <ChoiceCards
                  compact
                  label="Mon niveau actuel"
                  value={currentLevel}
                  onChange={(next) => {
                    setCurrentLevel(next);
                    if (levels.indexOf(targetLevel) <= levels.indexOf(next))
                      setTargetLevel(levels[levels.indexOf(next) + 1]);
                  }}
                  options={levels.slice(0, -1).map((l) => ({ value: l, label: l }))}
                />
                <ChoiceCards
                  compact
                  label="Mon objectif"
                  value={targetLevel}
                  onChange={setTargetLevel}
                  options={levels
                    .filter((l) => levels.indexOf(l) > levels.indexOf(currentLevel))
                    .map((l) => ({ value: l, label: l }))}
                />
              </div>
              <ChoiceCards
                compact
                label="Une compétence à renforcer (facultatif)"
                value={priorityFocus}
                onChange={(next) => setPriorityFocus(next as typeof priorityFocus)}
                options={focusOptions}
              />
            </>
          )}
          {step === 1 && (
            <>
              <div className={s.field}>
                <span className={t.label}>Mes jours d’étude</span>
                <WeekdayPicker value={selectedWeekdays} onChange={setSelectedWeekdays} />
                <p className={t.meta}>
                  {selectedWeekdays.length} jours par semaine · les autres jours sont réservés au repos.
                </p>
              </div>
              <ChoiceCards
                label="Mode de planification"
                value={planMode}
                onChange={(next) => setPlanMode(next)}
                options={[
                  { value: "pace", label: "Je choisis mon temps par jour", detail: "Le programme estime ma date de fin.", icon: <DurationIcon size={iconSize.md} /> },
                  { value: "goal", label: "Je choisis ma date de fin", detail: "Le programme calcule le temps requis.", icon: <TodayIcon size={iconSize.md} /> },
                  { value: "open", label: "Sans date de fin", detail: "4 semaines prévues, puis le parcours en ajoute tant que vous pratiquez.", icon: <OpenEndedIcon size={iconSize.md} /> },
                ]}
              />
              {planMode !== "goal" ? (
                <div className={s.field}>
                  <span className={t.label}>Temps par jour d’étude</span>
                  <div className={s.chips} role="group" aria-label="Temps par jour d’étude">
                    {[0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((h) => (
                      <Chip key={h} data-choice-value={String(h)} selected={hoursPerDay === h} onClick={() => setHoursPerDay(h)}>
                        {formatMinutes(h * 60)}
                      </Chip>
                    ))}
                  </div>
                  {rhythm && <RhythmNote rhythm={rhythm} minutes={hoursPerDay * 60} onAdopt={setHoursPerDay} />}
                </div>
              ) : (
                <div className={s.field}>
                  <span className={t.label}>Date de fin souhaitée</span>
                  <DateRangePicker
                    single
                    label="Date de fin souhaitée"
                    min={addDays(today, 1)}
                    from={deadline}
                    to=""
                    onChange={(date) => date && setDeadline(date)}
                  />
                  {rhythm && preview && <RhythmNote rhythm={rhythm} minutes={preview.requiredHoursPerDay * 60} />}
                </div>
              )}
              <PlanOptions>
                {source && sameStretch && carried > 0 && planMode !== "open" && (
                  <PlanOption
                    checked={credit}
                    onChange={(e) => setCredit(e.target.checked)}
                    label={`Compter mes ${formatMinutes(carried)} validées`}
                    hint={preview ? `Volume : ${credit ? `${preview.benchmarkHours} h → ${preview.totalHours} h` : `${preview.benchmarkHours} h`}` : undefined}
                    help={`The ${formatMinutes(carried)} you already ticked as done count toward the new programme, so it only plans the hours you still need. Turn it off to plan the full reference volume again.`}
                  />
                )}
                <PlanOption
                  checked={catchUp && selectedWeekdays.length >= 2}
                  disabled={selectedWeekdays.length < 2}
                  onChange={(e) => setCatchUp(e.target.checked)}
                  label="Séance de rattrapage"
                  hint={
                    selectedWeekdays.length < 2
                      ? "Avec au moins deux jours d’étude."
                      : `Chaque ${dayName(catchUpWeekday(selectedWeekdays)!)}, une séance plus courte.`
                  }
                  help="Once a week, your last study day is half as long. Anything you missed earlier that week is shown there, so you can catch up without overloading the other days."
                />
                <PlanOption
                  checked={slide}
                  onChange={(e) => setSlide(e.target.checked)}
                  label="Reporter à la fin au lieu d’empiler"
                  hint="Ce qui reste en fin de semaine passe après la dernière séance ; la fin recule."
                  help={
                    "Your planned days never move. Missed activities wait in « À rattraper » for the rest of their week, where you can do them or add them to today. Anything still undone when the week ends goes after your last session, and the end date moves later to make room."
                  }
                />
              </PlanOptions>
              {calculation.error && (
                <PlannerProblem>
                  <span>{calculation.error}</span>
                </PlannerProblem>
              )}
            </>
          )}
          {step === 2 && preview && (
            <>
              {recalculating && (
                <PlanCompare source={source} preview={preview} planMode={planMode} hoursPerDay={hoursPerDay} />
              )}
              <RoadmapOverview
                route={route}
                status={
                  previewLoading
                    ? "Personnalisation des conseils…"
                    : roadmap
                      ? "Conseils personnalisés"
                      : "Feuille de route disponible"
                }
              />
              <div className={s.sessionBlock}>
                <SessionBar activities={sample} minutes={preview.dailyMinutes} />
                <ActivityCards activities={sample} preview compact dashboard showOverview={false} expandNext={false} />
              </div>
              {manualPrompt && (
                <div className={s.section}>
                  <h3 className={t.panelTitle}>Finaliser avec votre réponse IA</h3>
                  <ManualExchange prompt={manualPrompt} response={manualResponse} setResponse={setManualResponse} />
                </div>
              )}
            </>
          )}
        </Surface>
        <PlanSummary
          levels={levels}
          currentLevel={currentLevel}
          targetLevel={targetLevel}
          trackLabel={track === "exam" ? `Préparation ${examLabel}` : "Français au quotidien"}
          selectedWeekdays={selectedWeekdays}
          planMode={planMode}
          preview={preview}
        />
        {preview?.warning && (
          <div className={s.wide}>
            <PlannerProblem>
              <span>
                <strong>Un objectif très intensif.</strong> {preview.warning}
              </span>
              <ControlButton
                variant="secondary"
                size="row"
                icon={<ContinueIcon size={iconSize.md} />}
                disabled={busy}
                onClick={() => {
                  setPlanMode("pace");
                  setHoursPerDay(3.5);
                }}
              >
                Adopter une date réaliste
              </ControlButton>
            </PlannerProblem>
          </div>
        )}
        {(busy || generationProgress) && (
          <div className={s.wide}>
            <GenerationProgress
              busy={busy}
              paused={!!error || stopped}
              completed={generationProgress?.completed || 0}
              total={generationProgress?.total || preview?.calendarDays}
              batchStartedAt={batchStartedAt}
              averageBatchMs={averageBatchMs}
              batchDays={averageBatchDays}
            />
            {stopped && !busy && (
              <p className={t.meta} role="status" data-part="generation-stopped">
                Préparation arrêtée. Les jours déjà préparés sont gardés : « Reprendre la préparation » continue où elle
                s’est arrêtée. Votre programme actuel n’a pas changé.
              </p>
            )}
          </div>
        )}
        {error && (
          <div className={s.wide}>
            <ErrorMessage message={error} report="Planner: plan" />
          </div>
        )}
        <footer className={`${s.wide} ${s.foot}`}>
          <span className={t.meta}>Vos réponses restent modifiables à chaque étape.</span>
          <div className={s.footActions}>
            {busy && (
              <ControlButton
                variant="secondary"
                size="row"
                icon={<StopIcon size={iconSize.md} />}
                data-part="generation-stop"
                onClick={() => stopper.current?.abort()}
              >
                Arrêter
              </ControlButton>
            )}
            {step > 0 && (
              <ControlButton
                variant="secondary"
                size="row"
                icon={<BackIcon size={iconSize.md} />}
                disabled={busy}
                onClick={() => go(step - 1)}
              >
                Retour
              </ControlButton>
            )}
            {step < 2 ? (
              <ControlButton
                variant="primary"
                size="row"
                icon={<ContinueIcon size={iconSize.md} />}
                disabled={step === 1 && !preview}
                onClick={() => go(step + 1)}
              >
                Continuer
              </ControlButton>
            ) : (
              <ControlButton
                variant="primary"
                size="row"
                icon={<AiIcon size={iconSize.md} />}
                disabled={busy || !ready || !preview || (!!manualPrompt && !manualResponse.trim())}
                onClick={create}
              >
                {busy
                  ? recalculating
                    ? "Recalcul…"
                    : "Création…"
                  : draftId && !manualPrompt && (stopped || !!error)
                    ? "Reprendre la préparation"
                    : provider === "manual" && !manualPrompt
                    ? "Préparer le programme avec l’IA"
                    : recalculating
                      ? "Recalculer mon parcours"
                      : "Créer mon programme"}
              </ControlButton>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
