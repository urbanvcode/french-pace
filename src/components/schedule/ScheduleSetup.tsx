"use client";

import GenerationProgress from "./GenerationProgress";
import { useEffect, useMemo, useRef, useState } from "react";
import ChoiceCards from "@/components/ui/ChoiceCards";
import Chip from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import DateRangePicker from "@/components/ui/DateRangePicker";
import { ProgressBar } from "@/components/ui/Progress";
import SkillMark from "@/components/ui/SkillMark";
import Surface from "@/components/ui/Surface";
import Tabs from "@/components/ui/Tabs";
import {
  AiIcon,
  BackIcon,
  ContinueIcon,
  CorrectIcon,
  DurationIcon,
  PlanIcon,
  PlannerIcon,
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
  formatDate,
  formatMinutes,
  localDate,
  plannerPreview,
  type Activity,
} from "@/lib/schedule/planner";
import { ActivityCards, PlannerProblem, WeekdayPicker } from "./PlannerPrimitives";
import { skillIdOf } from "@/lib/schedule/week-blocks";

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
export default function ScheduleSetup({
  onComplete,
}: {
  onComplete: () => void;
}) {
  const { provider, ready } = useAIProvider();
  const [step, setStep] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const [track, setTrack] = useState<"learning" | "exam">("learning");
  const [examType, setExamType] = useState("tcf");
  const [currentLevel, setCurrentLevel] = useState("A2");
  const [targetLevel, setTargetLevel] = useState("B1");
  const [priorityFocus, setPriorityFocus] =
    useState<(typeof focuses)[number]["value"]>("balanced");
  const [selectedWeekdays, setSelectedWeekdays] = useState([1, 2, 3, 4, 5]);
  const [planMode, setPlanMode] = useState<"pace" | "goal">("pace");
  const [hoursPerDay, setHoursPerDay] = useState(1);
  const today = localDate();
  const [deadline, setDeadline] = useState(() => addDays(localDate(), 90));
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
  useEffect(() => {
    setManualPrompt("");
    setManualResponse("");
    setDraftId("");
    setGenerationProgress(null);
    setRoadmap(null);
  }, [config]);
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
  }, [step, config, preview]);
  function go(next: number) {
    setStep(next);
    setError("");
    requestAnimationFrame(() => heading.current?.focus());
  }
  async function create() {
    setBusy(true);
    setError("");
    try {
      let currentDraft = draftId;
      let response = manualResponse;
      while (true) {
        const result = await post<{
          id?: string;
          prompt?: string;
          draftId?: string;
          completedWeeks?: number;
          totalWeeks?: number;
          completedDays?: number;
          totalDays?: number;
        }>("/api/schedule/generate", {
          ...config,
          ...(currentDraft ? { draftId: currentDraft } : {}),
          ...(response ? { response } : {}),
        });
        if (result.id) {
          onComplete();
          break;
        }
        currentDraft = result.draftId || currentDraft;
        setDraftId(currentDraft);
        setGenerationProgress({
          completed: result.completedDays ?? (result.completedWeeks || 0) * 7,
          total: result.totalDays ?? (result.totalWeeks || 0) * 7,
        });
        response = "";
        if (provider === "manual") {
          setManualPrompt(result.prompt || "");
          setManualResponse("");
          break;
        }
      }
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Impossible de créer le programme. Réessayez.",
      );
    } finally {
      setBusy(false);
    }
  }
  const route = roadmap || fallback;
  const examLabel = examType.toUpperCase().replace("_", " ").replace("TCF", "TCF Canada").replace("TEF", "TEF Canada");
  return (
    <div className={s.wizard} data-part="setup">
      <header className={s.head}>
        <SectionHeading as="span" icon={PlanIcon} tone="flag-1">
          Votre prochain chapitre
        </SectionHeading>
        <h1 className={t.pageTitle}>Un objectif. Votre rythme.</h1>
        <p className={t.meta}>Construisez un parcours de français qui trouve sa place dans votre quotidien.</p>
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
                ]}
              />
              {planMode === "pace" ? (
                <div className={s.field}>
                  <span className={t.label}>Temps par jour d’étude</span>
                  <div className={s.chips} role="group" aria-label="Temps par jour d’étude">
                    {[0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((h) => (
                      <Chip key={h} data-choice-value={String(h)} selected={hoursPerDay === h} onClick={() => setHoursPerDay(h)}>
                        {formatMinutes(h * 60)}
                      </Chip>
                    ))}
                  </div>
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
                </div>
              )}
              {calculation.error && (
                <PlannerProblem>
                  <span>{calculation.error}</span>
                </PlannerProblem>
              )}
            </>
          )}
          {step === 2 && preview && (
            <>
              <div className={s.section}>
                <span className={`${t.label} ${s.withIcon}`}>
                  <AiIcon size={iconSize.sm} aria-hidden="true" /> Votre feuille de route
                </span>
                <h3 className={t.panelTitle}>{route.title}</h3>
                <p className={t.body}>{route.diagnostic}</p>
                <p className={t.meta} aria-live="polite">
                  {previewLoading
                    ? "Personnalisation des conseils…"
                    : roadmap
                      ? "Conseils personnalisés · les durées sont calculées par le programme"
                      : "Feuille de route disponible"}
                </p>
              </div>
              <ol className={s.phases}>
                {route.phases.map((phase, i) => (
                  <li key={i}>
                    <span className={t.label}>Phase {i + 1}</span>
                    <span className={`${t.body} ${s.phaseName}`}>{phase.name}</span>
                    <span className={t.meta}>{phase.focus}</span>
                  </li>
                ))}
              </ol>
              <div className={s.section}>
                <h3 className={t.panelTitle}>Un aperçu de votre séance</h3>
                <p className={t.meta}>
                  {formatMinutes(preview.dailyMinutes)} de pratique · pauses à ajouter librement, hors temps d’étude.
                </p>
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
        <Surface as="aside" material="panel" padding="none" className={s.summary} aria-live="polite" aria-label="Votre parcours en direct">
          <SectionHeading as="span" icon={PlannerIcon} tone="flag-3">
            Votre parcours en direct
          </SectionHeading>
          <p className={s.route}>
            {currentLevel} <span aria-hidden="true">→</span> {targetLevel}
          </p>
          <p className={t.meta}>{track === "exam" ? `Préparation ${examLabel}` : "Français au quotidien"}</p>
          {preview ? (
            <>
              <ul className={s.facts}>
                <li className={t.body}>
                  {selectedWeekdays.length} jours par semaine · {formatMinutes(preview.requiredHoursPerDay * 60)}{" "}
                  {planMode === "goal" ? "requis par jour" : "par jour"}
                </li>
                <li className={t.body}>
                  {formatMinutes(preview.dailyMinutes)} d’activités planifiées par jour
                </li>
                <li className={t.body}>
                  {planMode === "goal" ? "Date cible" : "Fin estimée"} : {formatDate(preview.endDate)}
                  {preview.actualEndDate && preview.actualEndDate !== preview.endDate
                    ? ` · dernière séance le ${formatDate(preview.actualEndDate)}`
                    : ""}
                </li>
              </ul>
              <div className={s.coverage}>
                <span className={t.meta}>
                  Programme planifié : {formatMinutes(preview.scheduledMinutes)} sur {preview.totalHours} h
                </span>
                <ProgressBar value={preview.scheduledMinutes} max={preview.totalHours * 60} label="Programme planifié" />
              </div>
              {preview.uncoveredMinutes > 0 && (
                <p className={t.meta}>
                  {formatMinutes(preview.uncoveredMinutes)} du parcours restent à programmer après la date cible.
                </p>
              )}
            </>
          ) : (
            <p className={t.meta}>Complétez votre routine pour calculer le calendrier.</p>
          )}
          <p className={t.meta}>Une estimation de pratique, pas une garantie de niveau CECR.</p>
        </Surface>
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
              paused={!!error}
              completed={generationProgress?.completed || 0}
              total={generationProgress?.total || preview?.calendarDays}
            />
          </div>
        )}
        {error && (
          <div className={s.wide}>
            <ErrorMessage message={error} />
          </div>
        )}
        <footer className={`${s.wide} ${s.foot}`}>
          <span className={t.meta}>Vos réponses restent modifiables à chaque étape.</span>
          <div className={s.footActions}>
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
                  ? "Création…"
                  : manualPrompt
                    ? "Créer mon programme"
                    : provider === "manual"
                      ? "Préparer le programme avec l’IA"
                      : "Créer mon programme"}
              </ControlButton>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
