// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

/*
 * « Créer une leçon » (22 Dec 2026): one large question at a time, three at most. The competence, the
 * exercise, then a document or a subject; everything else already has an answer, on a line that opens
 * its own question and comes back. Each competence's settings come from its own setup (ListeningSetup,
 * ReadingSetup, WritingSetup, SpeakingSetup); documents go through the one SourceField; the create
 * paths are in use-create-lesson. The window itself is shared with the activity's (components/create).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { rememberPlannerActivity } from "@/lib/schedule/activity-progress";
import {
  AddIcon,
  AiIcon,
  ContinueIcon,
  CorrectIcon,
  EditIcon,
  ExamIcon,
  GeneralCourseIcon,
  LoadingIcon,
  PlannerIcon,
  RestartIcon,
  iconSize,
} from "@/components/ui/icons";
import Chip from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import Dialog from "@/components/ui/Dialog";
import { GeneratingLine } from "@/components/ui/Progress";
import StepStage from "@/components/ui/StepStage";
import TextArea from "@/components/ui/TextArea";
import t from "@/components/ui/Type.module.css";
import { ErrorMessage, ManualExchange, post } from "@/components/ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import { getLearningPreferences } from "@/components/settings/LearningPreferences";
import { skills } from "@/lib/skill-appearance";
import { commonThemes, examNames, lessonSkills, readingLengths, speakingThemes, taskChoice, type Exam, type LessonSkill } from "./catalog";
import { exerciseOf, exercisesFor, withExercise } from "./exercises";
import { draftFor, draftForExam, draftForSkill, facts, plannerKey, restoreDraft, type Draft, type OpenRequest } from "./draft";
import { listeningSetup } from "./ListeningSetup";
import { readingSetup } from "./ReadingSetup";
import { writingSetup } from "./WritingSetup";
import { speakingSetup } from "./SpeakingSetup";
import type { Question, SetupContext, ThemeState } from "./SkillSetup";
import { Ask, Flow, Foot, SkillPictures, Tiles, WhatTabs, createWindow, flowStyles as flow } from "@/components/create/CreateFlow";
import { openCreator } from "@/components/create/events";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TextField from "@/components/ui/TextField";
import { useCreateLesson } from "./use-create-lesson";
import s from "./LessonCreator.module.css";

export type { LessonSkill } from "./catalog";

const setups = { listening: listeningSetup, reading: readingSetup, writing: writingSetup, speaking: speakingSetup };
const creatorTitles: Record<LessonSkill, string> = {
  listening: "Créer une séance d’écoute",
  reading: "Créer une séance de lecture",
  writing: "Créer un exercice d’écriture",
  speaking: "Créer une épreuve orale",
};
/** The three steps of the path; any other question is a setting, opened from the last one and back to it. */
const STEPS = ["skill", "exercise", "recap"];
/** How long a chosen answer shows ticked before the next question comes. */
const ADVANCE_MS = 220;

export function CreateLessonButton({ skill, className = "" }: { skill: LessonSkill; className?: string }) {
  return (
    <ControlButton
      variant="secondary"
      size="row"
      className={className}
      icon={<AddIcon size={iconSize.md} />}
      onClick={() => window.dispatchEvent(new CustomEvent("frenchprep:create-lesson", { detail: { skill } }))}
    >
      Créer une leçon
    </ControlButton>
  );
}

/** The one-line name of the session, for the foot. */
function formatName(d: Draft) {
  const f = facts(d);
  if (f.sourceClip) return "Extrait RFI · entraînement";
  if (f.competencyExam) return d.skill === "listening" && d.listeningScope === "short" ? "Série courte" : "Examen complet";
  if (f.readingExam)
    return { short: "Série courte", medium: "Série mixte", targeted: "Entraînement ciblé", full: "Examen complet" }[d.readingOptions.scope];
  if (!f.ai) return "Votre document";
  if (d.skill === "reading") return `Lecture ${readingLengths.find((l) => l.id === d.length)?.name.toLowerCase() || "approfondie"}`;
  const task = taskChoice(d.skill, d.exam, d.task);
  return task ? `${task.label} · ${task.name}` : "Entraînement ciblé";
}

function useThemes(open: boolean, draft: Draft, provider: string): ThemeState & { reset: () => void } {
  const [recent, setRecent] = useState<string[]>([]);
  const [suggested, setSuggested] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!open) return;
    try {
      setRecent(JSON.parse(localStorage.getItem("frenchprep:lesson-themes") || "[]"));
    } catch {
      setRecent([]);
    }
  }, [open]);
  // A speaking task's suggestions belong to that task.
  useEffect(() => setSuggested([]), [draft.task, draft.skill]);
  const remember = useCallback((value: string) => {
    const normalized = value.trim();
    if (!normalized) return;
    setRecent((previous) => {
      const next = [normalized, ...previous.filter((item) => item !== normalized)].slice(0, 8);
      try {
        localStorage.setItem("frenchprep:lesson-themes", JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);
  return {
    recent,
    suggested,
    busy,
    error,
    remember,
    reset: () => {
      setSuggested([]);
      setError("");
    },
    suggest: () => void suggest(),
  };
  async function suggest() {
    setBusy(true);
    setError("");
    try {
      const result = await post<{ themes: string[] }>("/api/lesson-themes", {
        skill: draft.skill,
        level: draft.level,
        exam: draft.exam,
        task: draft.skill === "speaking" ? draft.task : undefined,
        provider,
        recent,
      });
      setSuggested(result.themes);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible de générer des thèmes.");
    } finally {
      setBusy(false);
    }
  }
}

export default function LessonCreator() {
  const router = useRouter();
  const { provider, ready } = useAIProvider();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => draftFor({}, "B1"));
  const [file, setFile] = useState<File | null>(null);
  const [question, setQuestion] = useState("exercise");
  const [direction, setDirection] = useState<"forward" | "back">("forward");
  const [plannerActivity, setPlannerActivity] = useState("");
  const [plannerIdentity, setPlannerIdentity] = useState<{ scheduleId: string; activityId: string } | null>(null);
  const [savedLessonId, setSavedLessonId] = useState("");
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const fileRef = useRef(file);
  fileRef.current = file;
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingMove = useRef<(() => void) | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const themes = useThemes(open, draft, provider);

  // A document goes through the one field and the lesson opens at once.
  const oneAction = provider !== "manual" && (draft.skill === "listening" || draft.skill === "reading");
  const oneField = oneAction && draft.source !== "ai";

  const set = useCallback((patch: Partial<Draft>) => setDraft((previous) => ({ ...previous, ...patch })), []);

  // The settings a draft has: each competence's own questions.
  const settingsFor = useCallback((d: Draft, ctx: Omit<SetupContext, "draft">): Question[] => setups[d.skill]({ ...ctx, draft: d }), []);

  function go(to: string) {
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
    pendingMove.current = null;
    const rank = (id: string) => (STEPS.includes(id) ? STEPS.indexOf(id) : STEPS.length);
    setDirection(rank(to) < rank(question) ? "back" : "forward");
    moved.current = true;
    setQuestion(to);
  }

  /** After a single choice: show it chosen, then move on. */
  function advance(to: string) {
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
    const move = () => {
      advanceTimer.current = null;
      go(to);
    };
    pendingMove.current = move;
    advanceTimer.current = setTimeout(move, ADVANCE_MS);
  }

  /** Continuer: a choice already moving on finishes its move now, rather than being cut short. */
  function forward(to: string) {
    if (pendingMove.current) {
      if (advanceTimer.current) clearTimeout(advanceTimer.current);
      pendingMove.current();
      return;
    }
    go(to);
  }

  const ctxBase = {
    file,
    setFile,
    oneField,
    fromPlanner: !!plannerActivity,
    themes,
    busy: false,
  };

  const created = useCreateLesson({
    draft,
    file,
    provider,
    oneField,
    onSavedLesson: setSavedLessonId,
    rememberTheme: () => {
      if (draft.source === "ai" && draft.theme.trim()) themes.remember(draft.theme);
    },
    onCreated: (href) => {
      if (plannerIdentity) {
        rememberPlannerActivity(plannerIdentity.scheduleId, plannerIdentity.activityId, href);
        // A later submission for this prompt then completes the planner activity.
        const writing = href.match(/^\/writing\?prompt=([^&]+)/);
        const speaking = href.match(/^\/speaking\?.*promptId=([^&]+)/);
        const link = writing ? { kind: "writing", promptId: writing[1] } : speaking ? { kind: "speaking", promptId: speaking[1] } : null;
        if (link)
          void fetch(`/api/schedule/${encodeURIComponent(plannerIdentity.scheduleId)}/link`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ activityId: plannerIdentity.activityId, ...link }),
          }).catch(() => {});
      }
      setOpen(false);
      router.push(href);
      router.refresh();
    },
  });
  const busy = created.busy;

  const ctx: SetupContext = {
    ...ctxBase,
    busy,
    draft,
    set,
    pick: (patch) => {
      const next = { ...draftRef.current, ...patch };
      setDraft(next);
      advance("recap");
    },
    pickDraft: (next) => {
      setDraft(next);
      advance("recap");
    },
  };

  function chooseSkill(id: LessonSkill) {
    if (id !== draft.skill) {
      setDraft(draftForSkill(draft, id));
      setFile(null);
      setPlannerActivity("");
      created.setError("");
      created.setManualPrompt("");
    }
    advance("exercise");
  }

  // Opening: a page asks with `frenchprep:create-lesson`.
  useEffect(() => {
    const listener = (event: Event) => {
      const detail = ((event as CustomEvent<OpenRequest & { chooseSkill?: boolean }>).detail || {}) as OpenRequest & { chooseSkill?: boolean };
      const identity = detail.scheduleId && detail.activityId ? { scheduleId: detail.scheduleId, activityId: detail.activityId } : null;
      let next = draftFor(detail, getLearningPreferences().defaultLevel);
      let restored: string | undefined;
      if (identity)
        try {
          const saved = restoreDraft(next, JSON.parse(localStorage.getItem(plannerKey(identity.scheduleId, identity.activityId)) || "null"));
          next = saved.draft;
          restored = saved.question;
          const old = JSON.parse(localStorage.getItem(plannerKey(identity.scheduleId, identity.activityId)) || "null");
          if (typeof old?.savedLessonId === "string") setSavedLessonId(old.savedLessonId);
        } catch {}
      // A lesson always gets its questions, whatever an old draft saved.
      next = { ...next, quiz: true };
      setPlannerIdentity(identity);
      setPlannerActivity(detail.origin === "planner" ? detail.activityTitle || detail.theme || "Activité de votre programme" : "");
      setDraft(next);
      setFile(null);
      // The competence is known, so the first question is the exercise; without one, it is asked first.
      // From the planner every choice is made: it opens on the last step.
      const stub = { ...ctxBase, set, pick: set, pickDraft: setDraft, oneField: false };
      const known = [...STEPS, ...settingsFor(next, stub).map((q) => q.id)];
      setQuestion(restored && known.includes(restored) ? restored : detail.step === 2 && detail.origin === "planner" ? "recap" : detail.chooseSkill ? "skill" : "exercise");
      setDirection("forward");
      moved.current = false;
      created.reset();
      themes.reset();
      setOpen(true);
    };
    window.addEventListener("frenchprep:create-lesson", listener);
    return () => window.removeEventListener("frenchprep:create-lesson", listener);
    // The listener reads only setters and the event.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A planner activity keeps its draft, so closing and reopening it loses nothing.
  useEffect(() => {
    if (!open || !plannerIdentity) return;
    try {
      localStorage.setItem(
        plannerKey(plannerIdentity.scheduleId, plannerIdentity.activityId),
        JSON.stringify({ ...draft, question, savedLessonId }),
      );
    } catch {}
  }, [open, plannerIdentity, draft, question, savedLessonId]);

  // A new question starts at the top, with focus on its title for keyboard and screen reader users.
  useEffect(() => {
    if (!open || !moved.current) return;
    const stage = stageRef.current;
    stage?.closest<HTMLElement>("[role='region']")?.scrollTo({ top: 0 });
    stage?.querySelector<HTMLElement>(`[data-question='${question}'] h3`)?.focus({ preventScroll: true });
  }, [question, open]);

  useEffect(() => () => {
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
  }, []);

  if (!open) return null;

  const f = facts(draft);
  const skill = draft.skill;
  const settings = settingsFor(draft, ctx);
  const setting = settings.find((q) => q.id === question);
  const step = question === "skill" ? 0 : question === "exercise" ? 1 : 2;
  // The one thing the last step asks out loud: the document, or a subject. The rest are lines below.
  const lead = settings.find((q) => q.id === "source") ?? settings.find((q) => q.id === "theme");
  const missing = settings.find((q) => q.ready === false);
  const progress = created.readingProgress;
  const leadTitle = !lead ? "Votre séance est prête" : lead.id === "source" ? "Quel document ?" : "Un sujet en tête ?";

  return (
    <Dialog
      open={open}
      size="full"
      title={question === "skill" ? "Créer une leçon" : creatorTitles[skill]}
      dismissible={!busy}
      closeButton
      scrollBody
      onClose={() => {
        if (advanceTimer.current) clearTimeout(advanceTimer.current);
        setOpen(false);
      }}
      look="window" className={`lesson-creator ${createWindow} ${s[`tone_${skill}`]}`}
    >
      <Flow skill={skill} steps={["Que voulez-vous travailler ?", "Quel exercice ?", leadTitle]} step={step} onStep={(index) => go(STEPS[index])} busy={busy}>
        {plannerActivity && (
          <aside className={s.planner} aria-label="Activité du planificateur">
            <PlannerIcon size={iconSize.md} aria-hidden="true" />
            <span className={s.plannerText}>
              <span className={s.plannerName}>{plannerActivity}</span>
              <span className={t.meta}>
                Depuis votre programme : l’objectif est repris, le format reste à votre choix.
                {skill === "listening" && f.ai && " Les audios créés suivent cet objectif ; pour étudier le reportage cité, choisissez votre document."}
                {skill === "listening" && !f.ai && " Ajoutez le lien ou le fichier du support à écouter."}
              </span>
            </span>
          </aside>
        )}
        <fieldset className={s.fields} disabled={busy}>
          <div ref={stageRef}>
            <StepStage stepKey={question} direction={direction}>
              {question === "skill" ? (
                <Ask id="skill" title="Que voulez-vous travailler ?">
                  <WhatTabs
                    value="lesson"
                    onChange={() => {
                      setOpen(false);
                      openCreator("activity");
                    }}
                  />
                  <SkillPictures ids={lessonSkills} value={skill} onPick={(id) => chooseSkill(id as LessonSkill)} />
                </Ask>
              ) : question === "exercise" ? (
                <Ask id="exercise" title="Quel exercice ?">
                  <div className={flow.chips} role="group" aria-label="Parcours">
                    {(["tcf", "tef", "general"] as Exam[]).map((exam) => (
                      <Chip key={exam} selected={draft.exam === exam} icon={exam === "general" ? <GeneralCourseIcon size={iconSize.sm} aria-hidden="true" /> : <ExamIcon size={iconSize.sm} aria-hidden="true" />} onClick={() => setDraft(draftForExam(draft, exam, !!plannerActivity))}>
                        {examNames[exam]}
                      </Chip>
                    ))}
                  </div>
                  <Tiles
                    label="Exercice"
                    items={exercisesFor(draft)}
                    chosen={(id) => id === exerciseOf(draft)}
                    onPick={(id) => {
                      setDraft(withExercise(draft, id, file));
                      advance("recap");
                    }}
                  />
                  <Foot onBack={() => go("skill")}>
                    <ControlButton variant="primary" size="row" icon={<ContinueIcon size={iconSize.md} aria-hidden="true" />} onClick={() => forward("recap")}>
                      Continuer
                    </ControlButton>
                  </Foot>
                </Ask>
              ) : setting ? (
                <Ask id={setting.id} title={setting.title}>
                  <div className={s.setting}>{setting.body}</div>
                  <Foot>
                    <ControlButton variant="primary" size="row" disabled={setting.ready === false} icon={<CorrectIcon size={iconSize.md} aria-hidden="true" />} onClick={() => forward("recap")}>
                      C’est bon
                    </ControlButton>
                  </Foot>
                </Ask>
              ) : (
                <Ask id="recap" title={leadTitle}>
                  <Summary draft={draft} />
                  <div className={flow.group}>
                    {lead?.id === "source" ? lead.body : lead ? <Subject draft={draft} themes={themes} onTheme={(theme) => set({ theme })} /> : null}
                    {(draft.instructions || plannerActivity) && (
                      <TextArea
                        label={f.readingExam ? "Objectif de votre programme · adaptable" : "Consigne de votre programme"}
                        rows={3}
                        value={draft.instructions}
                        disabled={busy}
                        onChange={(event) => set({ instructions: event.target.value })}
                        status={
                          f.readingExam
                            ? "Cet objectif sera adapté au format choisi : des documents originaux et des questions propres à l’examen. Une publication citée reste une référence, pas un article importé."
                            : undefined
                        }
                      />
                    )}
                    <ul className={s.lines} aria-label="Résumé de vos choix">
                      {settings
                        .filter((q) => q !== lead)
                        .map((q) => (
                          <li key={q.id} data-missing={q.ready === false || undefined}>
                            <SurfaceButton aria-label={`Modifier : ${q.name}, ${q.answer}`} onClick={() => go(q.id)}>
                              {q.mark}
                              <span>{q.name}</span>
                              <b>{q.answer}</b>
                              <EditIcon size={iconSize.md} aria-hidden="true" />
                            </SurfaceButton>
                          </li>
                        ))}
                    </ul>
                    {f.fullExam && <span className={flow.note}>Comme à l’examen : plusieurs niveaux de difficulté et des thèmes variés.</span>}
                    {f.readingExam && progress && (
                      <span className={flow.note} role="status">{`Questions vérifiées : ${progress.questionsCompleted}/${progress.questionsTotal} · unités de lecture : ${progress.completed}/${progress.total}.`}</span>
                    )}
                    {busy && <CreatingLine stage={created.stage} progress={progress ? progress.questionsCompleted / Math.max(1, progress.questionsTotal) : undefined} />}
                    {created.manualPrompt && <ManualExchange prompt={created.manualPrompt} response="" setResponse={() => {}} />}
                    <ErrorMessage message={created.error} report="Lessons: create a lesson" />
                    {f.readingExam && !busy && (progress || created.error) && (
                      <ControlButton variant="quiet" size="row" icon={<RestartIcon size={iconSize.md} />} onClick={created.reset}>
                        Préparer une nouvelle série
                      </ControlButton>
                    )}
                    <Foot onBack={() => go("exercise")} busy={busy}>
                      <ControlButton
                        variant="primary"
                        size="row"
                        disabled={busy || !ready || !!missing || !!created.manualPrompt}
                        icon={busy ? <LoadingIcon size={iconSize.md} className="spin" /> : <AddIcon size={iconSize.md} aria-hidden="true" />}
                        onClick={() => void created.create()}
                      >
                        {busy ? "Création en cours…" : "Créer la séance"}
                      </ControlButton>
                    </Foot>
                  </div>
                </Ask>
              )}
            </StepStage>
          </div>
        </fieldset>
      </Flow>
    </Dialog>
  );
}

/** A subject of your own, the AI's ideas, or one of the usual ones. Empty is a surprise. */
function Subject({ draft: d, themes, onTheme }: { draft: Draft; themes: ThemeState; onTheme: (theme: string) => void }) {
  const chosen = d.theme.trim();
  const usual = d.skill === "speaking" ? speakingThemes(d.exam, d.task) : commonThemes[d.skill];
  const ideas = [...new Set(themes.suggested.length ? themes.suggested : [...themes.recent.slice(0, 3), ...usual])].slice(0, 8);
  return (
    <>
      <TextField
        label="Votre thème, si vous en avez un"
        aria-label="Votre thème"
        value={d.theme}
        onChange={(event) => onTheme(event.target.value)}
        onBlur={(event) => themes.remember(event.target.value)}
        placeholder="Laissez vide pour une surprise"
      />
      <div className={flow.chips} role="group" aria-label="Idées de thèmes">
        {ideas.map((item) => (
          <Chip
            key={item}
            selected={chosen === item}
            onClick={() => {
              onTheme(chosen === item ? "" : item);
              if (chosen !== item) themes.remember(item);
            }}
          >
            {item}
          </Chip>
        ))}
        <ControlButton size="row" disabled={themes.busy} icon={themes.busy ? <LoadingIcon size={iconSize.md} className="spin" /> : <AiIcon size={iconSize.md} />} onClick={themes.suggest}>
          {themes.busy ? "Recherche…" : "Proposer avec l’IA"}
        </ControlButton>
      </div>
      <ErrorMessage message={themes.error} report="Lessons: themes" />
    </>
  );
}

/** The session in one line: competence, format, course, level, questions, time. */
function Summary({ draft: d }: { draft: Draft }) {
  const f = facts(d);
  const words = [
    formatName(d),
    examNames[d.exam],
    f.fullExam ? "niveaux progressifs" : d.level,
    f.questions ? `${!f.ai && !f.sourceClip && d.quizDepth !== "auto" ? "jusqu’à " : ""}${f.questions} questions` : "",
    f.minutes ? `${f.minutes} min` : "",
  ].filter(Boolean);
  return (
    <span className={flow.chosen} role="region" aria-label="Votre séance" aria-live="polite">
      <b>{skills[d.skill].shortLabel}</b>, {words.join(" · ")}
    </span>
  );
}

/** While the session is made: what is happening, for how long, in one line. */
function CreatingLine({ stage, progress }: { stage: string; progress?: number }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  // With no real measure, the line approaches the end without reaching it.
  const shown = progress ?? 1 - Math.exp(-seconds / 40);
  return (
    <div className={s.creating}>
      <GeneratingLine label={stage || "Préparation de la leçon…"} elapsed={`${seconds} s`} progress={Math.min(0.97, shown)} />
      <span className={t.meta}>La fenêtre reste ouverte jusqu’à ce que la séance soit enregistrée.</span>
    </div>
  );
}
