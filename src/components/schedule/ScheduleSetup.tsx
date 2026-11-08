"use client";

import GenerationProgress from "./GenerationProgress";
import VisualSelect from "@/components/ui/VisualSelect";
import VisualOptions from "@/components/ui/VisualOptions";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Target,
  CalendarDays,
  Layers,
} from "lucide-react";
import { AiIcon, BackIcon, ContinueIcon, CorrectIcon, DurationIcon } from "@/components/ui/icons";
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
import { ActivityCards, WeekdayPicker, skills } from "./PlannerPrimitives";

const levels = ["A1", "A2", "B1", "B2", "C1"];
const focuses = [
  { value: "balanced", label: "Un peu de tout", skill: undefined },
  { value: "oral", label: "Expression orale", skill: "speaking" },
  { value: "listening", label: "Compréhension orale", skill: "listening" },
  { value: "writing", label: "Expression écrite", skill: "writing" },
  { value: "grammar", label: "Grammaire", skill: "grammar" },
  { value: "vocabulary", label: "Vocabulaire", skill: "vocabulary" },
] as const;
/** Each focus wears its competency's standard icon and colour. */
const focusOptions = focuses.map((f) => {
  const skill = f.skill ? skills[f.skill] : undefined;
  const Icon = skill?.icon || Layers;
  return {
    value: f.value,
    label: f.label,
    icon: <Icon size={14} color={skill?.color} />,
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
  return (
    <div className="planner pl-wizard">
      <header className="pl-page-header">
        <div>
          <span className="pl-kicker">VOTRE PROCHAIN CHAPITRE</span>
          <h1>Un objectif. Votre rythme.</h1>
          <p>
            Construisez un parcours de français qui trouve sa place dans votre
            quotidien.
          </p>
        </div>
        <span className="pl-tag">
          <Target size={15} /> {currentLevel} → {targetLevel}
        </span>
      </header>
      <nav className="pl-steps" aria-label="Étapes du programme">
        {["Votre objectif", "Votre routine", "Vérifier mon programme"].map(
          (label, i) => (
            <button
              key={label}
              className={`pl-step-card ${step === i ? "is-current" : ""} ${step > i ? "is-complete" : ""}`}
              disabled={busy || i > step}
              aria-label={`Étape ${i + 1} sur 3 : ${label}`}
              aria-current={step === i ? "step" : undefined}
              onClick={() => go(i)}
            >
              <span className="pl-step-index">
                {i < step ? <CorrectIcon size={16} /> : `0${i + 1}`}
              </span>
              <span className="pl-step-copy">
                <small className="pl-step-overline">ÉTAPE 0{i + 1}</small>
                <strong>{label}</strong>
                <small className="pl-step-description">
                  {
                    [
                      "Le cap à atteindre",
                      "Un rythme tenable",
                      "Votre feuille de route",
                    ][i]
                  }
                </small>
              </span>
              <ContinueIcon className="pl-step-arrow" size={17} />
            </button>
          ),
        )}
      </nav>
      <div className="pl-wizard-layout">
        <section className="pl-panel pl-wizard-content">
          <div className="pl-section-title">
            <span className="pl-kicker">ÉTAPE {step + 1} SUR 3</span>
            <h2 tabIndex={-1} ref={heading}>
              {
                [
                  "Où voulez-vous aller ?",
                  "Faites de la place au français.",
                  "Voici votre programme.",
                ][step]
              }
            </h2>
            <p>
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
              <div
                className="pl-choice-grid"
                role="group"
                aria-label="Votre objectif"
              >
                {[
                  {
                    value: "learning",
                    title: "Progresser au quotidien",
                    desc: "Comprendre, échanger et gagner en aisance.",
                  },
                  {
                    value: "exam",
                    title: "Préparer un examen",
                    desc: "Travailler les compétences et les formats d’épreuve.",
                  },
                ].map((item) => (
                  <button
                    key={item.value}
                    aria-pressed={track === item.value}
                    onClick={() => setTrack(item.value as typeof track)}
                  >
                    <Target size={22} />
                    <strong>{item.title}</strong>
                    <span>{item.desc}</span>
                  </button>
                ))}
              </div>
              {track === "exam" && (
                <label className="pl-field">
                  Votre examen
                  <VisualSelect
                    aria-label="Votre examen"
                    value={examType}
                    onChange={(e) => setExamType(e.target.value)}
                  >
                    <option value="tcf">TCF Canada</option>
                    <option value="tef">TEF Canada</option>
                    <option value="delf_b1">DELF B1</option>
                    <option value="delf_b2">DELF B2</option>
                  </VisualSelect>
                </label>
              )}
              <div className="pl-levels">
                <label className="pl-field">
                  Mon niveau actuel
                  <VisualSelect
                    aria-label="Mon niveau actuel"
                    value={currentLevel}
                    onChange={(e) => {
                      setCurrentLevel(e.target.value);
                      if (
                        levels.indexOf(targetLevel) <=
                        levels.indexOf(e.target.value)
                      )
                        setTargetLevel(
                          levels[levels.indexOf(e.target.value) + 1],
                        );
                    }}
                  >
                    {levels.slice(0, -1).map((l) => (
                      <option key={l}>{l}</option>
                    ))}
                  </VisualSelect>
                </label>
                <ContinueIcon size={22} />
                <label className="pl-field">
                  Mon objectif
                  <VisualSelect
                    aria-label="Mon objectif"
                    value={targetLevel}
                    onChange={(e) => setTargetLevel(e.target.value)}
                  >
                    {levels
                      .filter(
                        (l) => levels.indexOf(l) > levels.indexOf(currentLevel),
                      )
                      .map((l) => (
                        <option key={l}>{l}</option>
                      ))}
                  </VisualSelect>
                </label>
              </div>
              <label className="pl-field">
                Une compétence à renforcer <small>Facultatif</small>
                <VisualOptions
                  label="Une compétence à renforcer"
                  value={priorityFocus}
                  options={focusOptions}
                  onChange={(next) =>
                    setPriorityFocus(next as typeof priorityFocus)
                  }
                />
              </label>
            </>
          )}
          {step === 1 && (
            <>
              <h3>Mes jours d’étude</h3>
              <WeekdayPicker
                value={selectedWeekdays}
                onChange={setSelectedWeekdays}
              />
              <p className="pl-muted">
                {selectedWeekdays.length} jours par semaine · les autres jours
                sont réservés au repos.
              </p>
              <div
                className="pl-choice-grid"
                role="group"
                aria-label="Mode de planification"
              >
                <button
                  aria-pressed={planMode === "pace"}
                  onClick={() => setPlanMode("pace")}
                >
                  <DurationIcon size={22} />
                  <strong>Je choisis mon temps par jour</strong>
                  <span>Le programme estime ma date de fin.</span>
                </button>
                <button
                  aria-pressed={planMode === "goal"}
                  onClick={() => setPlanMode("goal")}
                >
                  <CalendarDays size={22} />
                  <strong>Je choisis ma date de fin</strong>
                  <span>Le programme calcule le temps requis.</span>
                </button>
              </div>
              {planMode === "pace" ? (
                <fieldset className="pl-fieldset">
                  <legend>Temps par jour d’étude</legend>
                  <div className="pl-chips">
                    {[0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((h) => (
                      <button
                        key={h}
                        aria-pressed={hoursPerDay === h}
                        onClick={() => setHoursPerDay(h)}
                      >
                        {formatMinutes(h * 60)}
                      </button>
                    ))}
                  </div>
                </fieldset>
              ) : (
                <label className="pl-field">
                  Date de fin souhaitée
                  <input
                    type="date"
                    min={addDays(today, 1)}
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                  />
                </label>
              )}
              {calculation.error && (
                <p role="alert" className="pl-warning" data-part="problem">
                  {calculation.error}
                </p>
              )}
            </>
          )}
          {step === 2 && preview && (
            <>
              <div className="pl-review-intro">
                <AiIcon size={21} />
                <div>
                  <h3>{route.title}</h3>
                  <p>{route.diagnostic}</p>
                  <small aria-live="polite">
                    {previewLoading
                      ? "Personnalisation des conseils…"
                      : roadmap
                        ? "Conseils personnalisés · les durées sont calculées par le programme"
                        : "Feuille de route disponible"}
                  </small>
                </div>
              </div>
              <ol className="pl-phases">
                {route.phases.map((phase, i) => (
                  <li key={i}>
                    <span>{i + 1}</span>
                    <div>
                      <strong>{phase.name}</strong>
                      <p>{phase.focus}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="pl-section-title">
                <h3>Un aperçu de votre séance</h3>
                <p>
                  {formatMinutes(preview.dailyMinutes)} de pratique · pauses à
                  ajouter librement, hors temps d’étude.
                </p>
              </div>
              <ActivityCards activities={sample} preview />
              {manualPrompt && (
                <div className="pl-manual">
                  <h3>Finaliser avec votre réponse IA</h3>
                  <ManualExchange
                    prompt={manualPrompt}
                    response={manualResponse}
                    setResponse={setManualResponse}
                  />
                </div>
              )}
            </>
          )}
        </section>
        <div className="pl-summary-column">
          <aside className="pl-panel pl-live-summary" aria-live="polite">
            <span className="pl-kicker">VOTRE PARCOURS EN DIRECT</span>
            <div className="pl-route">
              <strong>{currentLevel}</strong>
              <ContinueIcon />
              <strong>{targetLevel}</strong>
            </div>
            <p>
              {track === "exam"
                ? `Préparation ${examType.toUpperCase().replace("_", " ")}`
                : "Français au quotidien"}
            </p>
            {preview ? (
              <>
                <dl>
                  <div>
                    <dt>Volume du parcours</dt>
                    <dd>{preview.totalHours} h</dd>
                  </div>
                  <div>
                    <dt>
                      {planMode === "goal"
                        ? "Temps requis / jour"
                        : "Votre rythme / jour"}
                    </dt>
                    <dd>{formatMinutes(preview.requiredHoursPerDay * 60)}</dd>
                  </div>
                  <div>
                    <dt>Activités planifiées / jour</dt>
                    <dd>{formatMinutes(preview.dailyMinutes)}</dd>
                  </div>
                  <div>
                    <dt>Jours d’étude</dt>
                    <dd>{selectedWeekdays.length} / semaine</dd>
                  </div>
                  <div>
                    <dt>
                      {planMode === "goal" ? "Date cible" : "Fin estimée"}
                    </dt>
                    <dd>{formatDate(preview.endDate)}</dd>
                  </div>
                  {preview.actualEndDate &&
                    preview.actualEndDate !== preview.endDate && (
                      <div>
                        <dt>Dernière séance prévue</dt>
                        <dd>{formatDate(preview.actualEndDate)}</dd>
                      </div>
                    )}
                </dl>
                <div className="pl-coverage">
                  <span>Programme planifié</span>
                  <strong>
                    {formatMinutes(preview.scheduledMinutes)} /{" "}
                    {preview.totalHours} h
                  </strong>
                  <progress
                    max={preview.totalHours * 60}
                    value={preview.scheduledMinutes}
                  />
                </div>
                {preview.uncoveredMinutes > 0 && (
                  <p className="pl-muted">
                    {formatMinutes(preview.uncoveredMinutes)} du parcours
                    restent à programmer après la date cible.
                  </p>
                )}
              </>
            ) : (
              <p>Complétez votre routine pour calculer le calendrier.</p>
            )}
            <p className="pl-footnote">
              Une estimation de pratique, pas une garantie de niveau CECR.
            </p>
          </aside>
        </div>
        {preview?.warning && (
          <div className="pl-warning pl-wide" role="alert" data-part="problem">
            <strong>Un objectif très intensif</strong>
            <p>{preview.warning}</p>
            <button
              className="pl-secondary"
              disabled={busy}
              onClick={() => {
                setPlanMode("pace");
                setHoursPerDay(3.5);
              }}
            >
              Adopter une date réaliste
              <ContinueIcon size={15} />
            </button>
          </div>
        )}
        {(busy || generationProgress) && (
          <div className="pl-wide">
            <GenerationProgress
              busy={busy}
              paused={!!error}
              completed={generationProgress?.completed || 0}
              total={generationProgress?.total || preview?.calendarDays}
            />
          </div>
        )}
        {error && (
          <div className="pl-wide">
            <ErrorMessage message={error} />
          </div>
        )}
        <footer className="pl-wizard-footer pl-wide">
          <span>Vos réponses restent modifiables à chaque étape.</span>
          <div>
            {step > 0 && (
              <button
                className="pl-secondary"
                disabled={busy}
                onClick={() => go(step - 1)}
              >
                <BackIcon size={16} />
                Retour
              </button>
            )}
            {step < 2 ? (
              <button
                className="pl-primary"
                disabled={step === 1 && !preview}
                onClick={() => go(step + 1)}
              >
                Continuer
                <ContinueIcon size={16} />
              </button>
            ) : (
              <button
                className="pl-primary"
                disabled={
                  busy ||
                  !ready ||
                  !preview ||
                  (!!manualPrompt && !manualResponse.trim())
                }
                onClick={create}
              >
                <AiIcon size={16} />
                {busy
                  ? "Création…"
                  : manualPrompt
                    ? "Créer mon programme"
                    : provider === "manual"
                      ? "Préparer le programme avec l’IA"
                      : "Créer mon programme"}
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
