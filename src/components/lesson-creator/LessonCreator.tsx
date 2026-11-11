"use client";

/*
 * « Créer une séance » (12.1, rethought with the user): one question at a time. The chosen
 * competence leads in colour; each answer moves on by itself and joins a trail at the top, where a
 * tap goes back to it; the last step sums everything up with « Créer la séance ». Each competence's
 * questions come from its own setup (ListeningSetup, ReadingSetup, WritingSetup, SpeakingSetup);
 * documents go through the one SourceField; the create paths are in use-create-lesson.
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { rememberPlannerActivity } from "@/lib/schedule/activity-progress";
import {
  AddIcon,
  BackIcon,
  ContinueIcon,
  DurationIcon,
  EditIcon,
  ExamIcon,
  GeneralCourseIcon,
  LevelIcon,
  LoadingIcon,
  PlannerIcon,
  QuestionsIcon,
  RestartIcon,
  iconSize,
} from "@/components/ui/icons";
import Chip from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import Dialog from "@/components/ui/Dialog";
import { GeneratingLine } from "@/components/ui/Progress";
import SkillMark from "@/components/ui/SkillMark";
import StepStage from "@/components/ui/StepStage";
import TextArea from "@/components/ui/TextArea";
import t from "@/components/ui/Type.module.css";
import { ErrorMessage, ManualExchange, post } from "@/components/ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import { getLearningPreferences } from "@/components/settings/LearningPreferences";
import { skills } from "@/lib/skill-appearance";
import { examNames, lessonSkills, providerNames, readingLengths, taskChoice, type LessonSkill } from "./catalog";
import { draftFor, draftForSkill, facts, plannerKey, restoreDraft, type Draft, type OpenRequest } from "./draft";
import { listeningSetup } from "./ListeningSetup";
import { readingSetup } from "./ReadingSetup";
import { writingSetup } from "./WritingSetup";
import { speakingSetup } from "./SpeakingSetup";
import { Option, Options, type Question, type SetupContext, type ThemeState } from "./SkillSetup";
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

export default function LessonCreator({ questionsAlways = false }: { questionsAlways?: boolean }) {
  const router = useRouter();
  const { provider, ready } = useAIProvider();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => draftFor({}, "B1"));
  const [file, setFile] = useState<File | null>(null);
  const [question, setQuestion] = useState("exam");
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
  const idsNow = useRef<string[]>([]);
  // Whether more of the question waits below: only then does the body's lower edge fade.
  const [more, setMore] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const themes = useThemes(open, draft, provider);

  // With link-lesson on v2 a document goes through the one field and the lesson opens at once.
  const oneAction = questionsAlways && provider !== "manual" && (draft.skill === "listening" || draft.skill === "reading");
  const oneField = oneAction && draft.source !== "ai";

  const set = useCallback((patch: Partial<Draft>) => setDraft((previous) => ({ ...previous, ...patch })), []);

  // The questions for a draft; the moving-on logic needs them for a draft not yet rendered.
  const questionsFor = useCallback(
    (d: Draft, ctx: Omit<SetupContext, "draft">): Question[] => {
      const context = { ...ctx, draft: d };
      return [skillQuestion(context), ...setups[d.skill](context)];
    },
    [],
  );

  function go(to: string, list: string[]) {
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
    pendingMove.current = null;
    setDirection(list.indexOf(to) < list.indexOf(question) ? "back" : "forward");
    moved.current = true;
    setQuestion(to);
  }

  /** After a single choice: show it ticked, then move to whatever follows it in the new draft. */
  function advanceFrom(from: string, next: Draft) {
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
    const move = () => {
      advanceTimer.current = null;
      pendingMove.current = null;
      const ids = [...questionsFor(next, { ...ctxBase, set, pick: set, pickDraft: setDraft }).map((q) => q.id), "recap"];
      const at = ids.indexOf(from);
      setDirection("forward");
      moved.current = true;
      setQuestion(ids[Math.min(at + 1, ids.length - 1)]);
    };
    pendingMove.current = move;
    advanceTimer.current = setTimeout(move, ADVANCE_MS);
  }

  /** Continuer: a choice already moving on finishes its move now, rather than being cut short. */
  function forward(next: string) {
    if (pendingMove.current) {
      if (advanceTimer.current) clearTimeout(advanceTimer.current);
      pendingMove.current();
      return;
    }
    go(next, idsNow.current);
  }

  const ctxBase = {
    file,
    setFile,
    oneField,
    questionsAlways,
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
      advanceFrom(question, next);
    },
    pickDraft: (next) => {
      setDraft(next);
      advanceFrom(question, next);
    },
  };

  function skillQuestion(c: SetupContext): Question {
    const d = c.draft;
    return {
      id: "skill",
      title: "Que voulez-vous travailler ?",
      name: "Compétence",
      answer: skills[d.skill].shortLabel,
      detail: skills[d.skill].label,
      mark: <SkillMark skill={d.skill} size="sm" />,
      body: (
        <Options label="Compétence" columns={2}>
          {lessonSkills.map((id) => (
            <Option
              key={id}
              badge={<SkillMark skill={id} size="md" />}
              name={skills[id].shortLabel}
              hint={skills[id].label}
              selected={d.skill === id}
              onClick={() => {
                const next = id === d.skill ? d : draftForSkill(d, id);
                if (id !== d.skill) {
                  setFile(null);
                  setPlannerActivity("");
                  created.setError("");
                  created.setManualPrompt("");
                }
                c.pickDraft(next);
              }}
            />
          ))}
        </Options>
      ),
    };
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
      // With link-lesson on v2 a lesson always gets its questions, whatever an old draft saved.
      if (questionsAlways) next = { ...next, quiz: true };
      setPlannerIdentity(identity);
      setPlannerActivity(detail.origin === "planner" ? detail.activityTitle || detail.theme || "Activité de votre programme" : "");
      setDraft(next);
      setFile(null);
      // The competence is known, so the first question is the next one; /new without one asks it.
      // Step 2 means the course is given: the planner's choices are all made, so it opens on the
      // recap; elsewhere (« Créer un entraînement ciblé ») on the question after the course.
      const stub = { ...ctxBase, set, pick: set, pickDraft: setDraft, oneField: false };
      const ids = [...questionsFor(next, stub).map((q) => q.id), "recap"];
      const afterExam = ids[ids.indexOf("exam") + 1] || "recap";
      setQuestion(
        restored && ids.includes(restored)
          ? restored
          : detail.step === 2
            ? detail.origin === "planner"
              ? "recap"
              : afterExam
            : detail.chooseSkill
              ? "skill"
              : "exam",
      );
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

  useEffect(() => {
    const region = stageRef.current?.closest<HTMLElement>("[role='region']");
    if (!open || !region) return;
    const check = () => setMore(region.scrollTop + region.clientHeight < region.scrollHeight - 4);
    check();
    region.addEventListener("scroll", check, { passive: true });
    const observer = new ResizeObserver(check);
    observer.observe(region);
    if (stageRef.current) observer.observe(stageRef.current);
    return () => {
      region.removeEventListener("scroll", check);
      observer.disconnect();
    };
  }, [open, question]);

  if (!open) return null;

  const f = facts(draft);
  const skill = draft.skill;
  const list = [...questionsFor(draft, ctx), recapQuestion()];
  const ids = list.map((q) => q.id);
  idsNow.current = ids;
  const index = Math.max(0, ids.indexOf(question));
  const current = list[index];
  const done = list.slice(0, index);
  const answered = list.slice(0, -1);
  const allReady = answered.every((q) => q.ready !== false);
  const onRecap = current.id === "recap";

  function recapQuestion(): Question {
    const rows = questionsFor(draft, ctx);
    const progress = created.readingProgress;
    return {
      id: "recap",
      title: "Votre séance est prête à créer",
      name: "Résumé",
      answer: "",
      mark: null,
      body: (
        <div className={s.stack}>
          <ul className={s.recap} aria-label="Résumé de vos choix">
            {rows.map((row) => (
              <li key={row.id} data-missing={row.ready === false || undefined}>
                <span className={s.recapMark}>{row.mark}</span>
                <span className={s.recapText}>
                  <span className={s.recapName}>{row.name}</span>
                  <span className={s.recapAnswer}>{row.answer}</span>
                  {(row.id === "origin" && draft.source === "ai" ? providerNames[provider] : row.detail) && (
                    <span className={s.recapDetail}>{row.id === "origin" && draft.source === "ai" ? providerNames[provider] : row.detail}</span>
                  )}
                </span>
                <ControlButton variant="icon" size="inline" tooltip={`Modifier : ${row.name}`} disabled={busy} onClick={() => go(row.id, ids)}>
                  <EditIcon size={iconSize.sm} />
                </ControlButton>
              </li>
            ))}
          </ul>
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
          {f.fullExam && (
            <span className={t.meta}>Comme à l’examen : plusieurs niveaux de difficulté et des thèmes variés. Aucun niveau ni thème unique à sélectionner.</span>
          )}
          {f.readingExam && (
            <span className={t.meta} role="status">
              {progress
                ? `Questions vérifiées : ${progress.questionsCompleted}/${progress.questionsTotal} · unités de lecture : ${progress.completed}/${progress.total}. `
                : ""}
              Documents variés · quatre choix · survol et menu des mots disponibles · pratique ou simulation après création.
            </span>
          )}
          {busy && <CreatingLine stage={created.stage} progress={progress ? progress.questionsCompleted / Math.max(1, progress.questionsTotal) : undefined} />}
          {created.manualPrompt && <ManualExchange prompt={created.manualPrompt} response="" setResponse={() => {}} />}
          <ErrorMessage message={created.error} />
          {f.readingExam && !busy && (progress || created.error) && (
            <ControlButton variant="quiet" size="row" className={s.resetSeries} icon={<RestartIcon size={iconSize.md} />} onClick={created.reset}>
              Préparer une nouvelle série
            </ControlButton>
          )}
        </div>
      ),
    };
  }

  const back = index > 0 && (
    <ControlButton variant="quiet" size="row" icon={<BackIcon size={iconSize.md} />} disabled={busy} onClick={() => go(ids[index - 1], ids)}>
      Retour
    </ControlButton>
  );
  const mainDisabled = onRecap ? busy || !ready || !allReady || !!created.manualPrompt : current.ready === false;

  return (
    <Dialog
      open={open}
      size="large"
      title={creatorTitles[skill]}
      dismissible={!busy}
      closeButton
      scrollBody
      onClose={() => {
        if (advanceTimer.current) clearTimeout(advanceTimer.current);
        setOpen(false);
      }}
      className={`lesson-creator ${s.dialog} ${s[`tone_${skill}`]}`}
      actions={
        <div className={s.launch}>
          <Summary draft={draft} />
          <span className={s.launchActions}>
            {back}
            <ControlButton
              variant="secondary"
              tinted
              size="row"
              className={s.main}
              disabled={mainDisabled}
              icon={busy ? <LoadingIcon size={iconSize.md} className="spin" /> : onRecap ? <AddIcon size={iconSize.md} /> : <ContinueIcon size={iconSize.md} />}
              onClick={() => (onRecap ? void created.create() : forward(ids[index + 1]))}
            >
              {busy ? "Création en cours…" : onRecap ? "Créer la séance" : "Continuer"}
            </ControlButton>
          </span>
        </div>
      }
    >
      <div className={s.guide} data-creator-skill={skill} data-more={more || undefined}>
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
        <ol className={s.trail} aria-label="Vos réponses">
          {done.map((q, order) => (
            <li key={q.id} className="motion-fade-in" style={{ "--motion-order": order } as CSSProperties}>
              <Chip icon={q.mark} disabled={busy} aria-label={`Modifier : ${q.name}, ${q.answer}`} onClick={() => go(q.id, ids)}>
                {q.answer}
              </Chip>
            </li>
          ))}
        </ol>
        <fieldset className={s.fields} disabled={busy}>
          <div ref={stageRef}>
            <StepStage stepKey={current.id} direction={direction}>
              <section className={s.question} data-question={current.id} aria-labelledby={`lesson-question-${current.id}`}>
                <span className={t.meta}>{onRecap ? "Dernière étape" : `Question ${index + 1} sur ${list.length - 1}`}</span>
                <h3 id={`lesson-question-${current.id}`} className={s.questionTitle} tabIndex={-1}>
                  {current.title}
                </h3>
                {current.body}
              </section>
            </StepStage>
          </div>
        </fieldset>
      </div>
    </Dialog>
  );
}

/** The session summed up at the foot: competence, format, course, level, questions, time. */
function Summary({ draft: d }: { draft: Draft }) {
  const f = facts(d);
  const marks: { key: string; icon: ReactNode; text: string }[] = [
    { key: "exam", icon: d.exam === "general" ? <GeneralCourseIcon size={iconSize.sm} /> : <ExamIcon size={iconSize.sm} />, text: examNames[d.exam] },
    { key: "level", icon: <LevelIcon size={iconSize.sm} />, text: f.fullExam ? "Niveaux progressifs" : d.level },
  ];
  if (f.questions) marks.push({ key: "questions", icon: <QuestionsIcon size={iconSize.sm} />, text: `${!f.ai && !f.sourceClip && d.quizDepth !== "auto" ? "jusqu’à " : ""}${f.questions} questions` });
  if (f.minutes) marks.push({ key: "minutes", icon: <DurationIcon size={iconSize.sm} />, text: `${f.minutes} min` });
  return (
    <span className={s.summary} aria-live="polite">
      <SkillMark skill={d.skill} size="md" />
      <span className={s.summaryText}>
        <span className={s.summaryName}>
          {skills[d.skill].shortLabel} · {formatName(d)}
        </span>
        <span className={s.summaryMarks}>
          {marks.map((m) => (
            <span key={m.key}>
              <span aria-hidden="true">{m.icon}</span>
              {m.text}
            </span>
          ))}
        </span>
      </span>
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
