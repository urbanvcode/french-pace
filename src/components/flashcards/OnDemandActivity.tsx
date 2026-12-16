// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import {
  ActivityListIcon,
  AddIcon,
  AnnouncementIcon,
  ArgumentIcon,
  BackIcon,
  CompareIcon,
  ContinueIcon,
  ConversationIcon,
  SelectedIcon,
  DialogueIcon,
  DurationIcon,
  EditIcon,
  ExamIcon,
  InferenceIcon,
  LessonIcon,
  LevelIcon,
  LoadingIcon,
  NewsIcon,
  ReadingSheetIcon,
  SearchIcon,
  SequenceIcon,
  iconSize,
} from "@/components/ui/icons";
import { skillIcons } from "@/components/ui/skill-icons";
import Chip from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import Dialog from "@/components/ui/Dialog";
import SkillMark from "@/components/ui/SkillMark";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import TextField from "@/components/ui/TextField";
import t from "@/components/ui/Type.module.css";
import { ErrorMessage } from "@/components/ui";
import { localDate, formatDate } from "@/lib/schedule/planner";
import { type SkillId } from "@/lib/skill-appearance";
import {
  listeningTypes,
  listeningTypeLabels,
  listeningPresentationLabels,
  listeningObjectivesByPresentation,
  listeningObjectiveMismatch,
  type ListeningPresentation,
} from "@/lib/schedule/listening-content";
import {
  writingTaskCatalog,
  type WritingExam,
} from "@/lib/schedule/writing-task";
import {
  speakingTaskCatalog,
  speakingTaskSpec,
  type SpeakingExam,
} from "@/lib/schedule/speaking-task";
import s from "./OnDemandActivity.module.css";

export default function OnDemandActivity({
  buttonClass,
  initialOpen = false,
  hideTrigger = false,
  onDismiss,
  triggerLabel,
  initialSkill = "grammar",
  initialSpeakingExam = "tcf",
}: {
  buttonClass: string;
  initialOpen?: boolean;
  hideTrigger?: boolean;
  onDismiss?: () => void;
  triggerLabel?: string;
  initialSkill?: string;
  initialSpeakingExam?: SpeakingExam;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(initialOpen);
  const [step, setStep] = useState(1);
  const [skill, setSkill] = useState(initialSkill);
  const [format, setFormat] = useState("interactive");
  const [readingCount, setReadingCount] = useState(2);
  const [speakingExam, setSpeakingExam] = useState<SpeakingExam>(initialSpeakingExam);
  const [speakingTask, setSpeakingTask] = useState(speakingTaskSpec({ exam: initialSpeakingExam, task: "" }).id);
  const [writingExam, setWritingExam] = useState<WritingExam>("tcf");
  const [writingTask, setWritingTask] = useState("task1");
  const [listeningObjectives, setListeningObjectives] = useState<string[]>([
    "details",
  ]);
  const [listeningPresentation, setListeningPresentation] =
    useState("dialogue");
  const [level, setLevel] = useState("B1");
  const [minutes, setMinutes] = useState(15);
  const [topic, setTopic] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const requestId = useRef<string | null>(null);
  const today = localDate();
  const skillNames: Record<string, string> = {
    grammar: "Grammaire",
    vocabulary: "Vocabulaire",
    reading: "Lecture",
    listening: "Écoute",
    writing: "Écriture",
    speaking: "Expression orale",
  };

  const selectedFormat =
    skill === "speaking" ? `${speakingTaskSpec({ exam: speakingExam, task: speakingTask }).examLabel} · ${speakingTaskSpec({ exam: speakingExam, task: speakingTask }).label}` : skill === "listening"
      ? listeningPresentationLabels[
          listeningPresentation as ListeningPresentation
        ]
      : skill === "writing"
        ? `${writingTaskCatalog[writingExam].label} · ${writingTaskCatalog[writingExam].tasks.find((task) => task.id === writingTask)?.label || ""}`
        : skill === "reading"
          ? readingCount === 1
            ? "Un texte et quiz"
            : "Deux textes et quiz"
          : format === "writing"
            ? "Production écrite"
            : "Quiz ciblé";
  const selectedObjectives =
    skill === "listening"
      ? listeningObjectives
          .map(
            (id) => listeningTypeLabels[id as keyof typeof listeningTypeLabels],
          )
          .join(" · ")
      : "";

  const listeningHints: Record<string, string> = {
    details: "Qui, où, quand et combien",
    chronology: "Retrouvez l’ordre des étapes",
    comparison: "Repérez les différences",
    inference: "Déduisez ce qui est sous-entendu",
    announcement: "Horaires, lieux et consignes",
    dictation: "Choisissez la transcription exacte",
  };
  const listeningIcons: Record<string, LucideIcon> = {
    details: SearchIcon,
    chronology: SequenceIcon,
    comparison: CompareIcon,
    inference: InferenceIcon,
    announcement: AnnouncementIcon,
    dictation: skillIcons.writing,
  };
  const skillChoices: { id: SkillId; hint: string }[] = [
    { id: "grammar", hint: "Les règles en action" },
    { id: "vocabulary", hint: "Des mots à réutiliser" },
    { id: "reading", hint: "Lire et comprendre" },
    { id: "listening", hint: "Écouter et comprendre" },
    { id: "writing", hint: "Les tâches d’examen" },
    { id: "speaking", hint: "Apprendre quoi dire" },
  ];
  /** One option card: its mark, its name over its hint, and a circle that holds a check once chosen.
   * Every option has the same box; the chosen one is softly tinted with the competence's colour. */
  const formatRow = (
    key: string,
    Icon: LucideIcon,
    label: string,
    hint: string,
    selected: boolean,
    onPick: () => void,
    extra: { disabled?: boolean; title?: string } = {},
  ) => (
    <SurfaceButton
      key={key}
      className={`${s.format} ${selected ? s.formatSelected : ""}`}
      aria-pressed={selected}
      disabled={extra.disabled}
      title={extra.title}
      onClick={onPick}
    >
      <span className={s.formatMark} aria-hidden="true">
        <Icon size={iconSize.md} />
      </span>
      <span className={s.formatText}>
        <span className={s.formatName}>{label}</span>
        <span className={s.formatHint}>{hint}</span>
      </span>
      {selected ? (
        <SelectedIcon size={iconSize.lg} aria-hidden="true" className={s.chosenMark} />
      ) : (
        <span className={s.indicator} aria-hidden="true" />
      )}
    </SurfaceButton>
  );
  const formId = useId();
  const close = () => {
    if (busy) return;
    setOpen(false);
    setError("");
    onDismiss?.();
  };

  return (
    <>
      {!hideTrigger && (
        <ControlButton
          variant="primary"
          size="row"
          className={buttonClass}
          icon={<AddIcon size={iconSize.md} />}
          aria-label="Créer une activité pour aujourd’hui"
          onClick={() => {
            setStep(1);
            setOpen(true);
          }}
        >
          {triggerLabel || "Créer une activité"}
        </ControlButton>
      )}
      <Dialog
        open={open}
        size="large"
        title="Une activité pour aujourd’hui"
        description={formatDate(today)}
        dismissible={!busy}
        closeButton
        scrollBody
        onClose={close}
        actions={
      <div className={s.launchBar}>
        <span className={s.summary} aria-live="polite" aria-label={`Votre parenthèse du jour : ${skillNames[skill]}, ${selectedFormat}, ${level}, ${minutes} min`}>
          <SkillMark skill={skill as SkillId} size="md" />
          <span className={s.summaryText} aria-hidden="true">
            <span className={s.summaryName}>
              {skillNames[skill]} · {selectedFormat}
            </span>
            <span className={s.summaryMarks}>
              <span className={s.summaryMark}>
                <LevelIcon size={iconSize.sm} />
                {level}
              </span>
              <span className={s.summaryMark}>
                <DurationIcon size={iconSize.sm} />
                {minutes} min
              </span>
              {skill === "listening" && (
                <span className={s.summaryMark}>
                  <SearchIcon size={iconSize.sm} />
                  {listeningObjectives.length} objectif{listeningObjectives.length > 1 ? "s" : ""}
                </span>
              )}
            </span>
          </span>
        </span>
        <span className={s.footerActions}>
          {step === 2 && (
            <ControlButton variant="secondary" size="row" icon={<BackIcon size={iconSize.md} />} disabled={busy} onClick={() => setStep(1)}>
              Retour
            </ControlButton>
          )}
          {step === 1 ? (
            <ControlButton key="continue" variant="primary" size="row" className={s.launch} icon={<ContinueIcon size={iconSize.md} />} onClick={() => setStep(2)}>
              Continuer
            </ControlButton>
          ) : (
            <ControlButton
              key="create"
              type="submit"
              form={formId}
              variant="primary"
              className={s.launch}
              size="row"
              disabled={busy}
              icon={busy ? <LoadingIcon size={iconSize.md} className="spin" /> : <ContinueIcon size={iconSize.md} />}
            >
              {busy ? "Création de l’activité…" : "Créer et commencer"}
            </ControlButton>
          )}
        </span>
      </div>
        }
        className={`${s.dialog} ${s[`tone_${skill}`] || ""}`}
      >
        <form
          id={formId}
          className={s.form}
          onChange={() => {
            requestId.current = null;
          }}
          onSubmit={async (event) => {
              event.preventDefault();
              if (step === 1) {
                setStep(2);
                return;
              }
              if (inFlight.current) return;
              inFlight.current = true;
              setBusy(true);
              setError("");
              requestId.current ||= crypto.randomUUID();
              try {
                const response = await fetch(
                  "/api/scheduled-activities/on-demand",
                  {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({
                      requestId: requestId.current,
                      dateKey: today,
                      skill,
                      format:
                        skill === "speaking" ? "speaking" : skill === "listening"
                          ? "listening"
                          : skill === "reading"
                            ? "reading"
                            : skill === "writing"
                              ? "writing"
                              : format,
                      listeningType:
                        listeningObjectives.find((id) => id !== "dictation") ||
                        "dictation",
                      ...(skill === "listening" ? { listeningObjectives } : {}),
                      listeningQuestionMode: "mixed",
                      listeningPresentation,
                      readingPassageCount: readingCount,
                      ...(skill === "speaking" ? { speakingExam, speakingTask } : {}),
                      ...(skill === "writing"
                        ? { writingExam, writingTask }
                        : {}),
                      level,
                      minutes,
                      topic: topic.trim(),
                    }),
                  },
                );
                const data = await response.json();
                if (!response.ok)
                  throw new Error(
                    data.error || "La création a échoué. Réessayez.",
                  );
                router.push(
                  `/flashcards?${new URLSearchParams({ tab: "activities", schedule: data.scheduleId, activity: data.activityId })}`,
                );
                setOpen(false);
              } catch (cause) {
                setError(
                  cause instanceof Error
                    ? cause.message
                    : "La création a échoué.",
                );
              } finally {
                inFlight.current = false;
                setBusy(false);
              }
            }}
        >
          <Tabs<"1" | "2">
            label="Étapes de création"
            value={step === 1 ? "1" : "2"}
            onChange={(next) => {
              if (!busy) setStep(next === "1" ? 1 : 2);
            }}
            items={[
              { id: "1", label: "L’activité", icon: <ActivityListIcon size={iconSize.md} aria-hidden="true" /> },
              { id: "2", label: "À votre rythme", icon: <DurationIcon size={iconSize.md} aria-hidden="true" /> },
            ]}
          />
          <ErrorMessage message={error} report="Activities: create an activity" />
          <fieldset
            disabled={busy}
            className={s.fields}
            onClickCapture={(event) => {
              if ((event.target as Element).closest("button")) requestId.current = null;
            }}
          >
            <div className={s.skillsBlock} hidden={step !== 1}>
              <div role="group" aria-label="Compétence" className={s.chips}>
                {skillChoices.map(({ id, hint }) => (
                  <Chip
                    key={id}
                    selected={skill === id}
                    aria-label={`${skillNames[id]} ${hint}`}
                    icon={<SkillMark skill={id} size="sm" />}
                    onClick={() => setSkill(id)}
                  >
                    {skillNames[id]}
                  </Chip>
                ))}
              </div>
            </div>
            {/* The chosen tile names the competence; its choices follow (Écoute's two per row). */}
            <div className={`${s.workspace} motion-fade-in`} hidden={step !== 1} key={skill} data-skill={skill}>
              {skill === "listening" && (
                <div className={s.group} role="group" aria-label="Document à écouter">
                  <span className={t.label}>Le document à écouter</span>
                  <div className={`${s.formats} ${s.formatsTwo}`}>
                    {[
                      { id: "dialogue", Icon: ConversationIcon, label: "Conversation", hint: "Un échange entre plusieurs personnes" },
                      { id: "news", Icon: NewsIcon, label: "Bulletin d’actualité", hint: "Un fait réel, récent ou archivé, raconté simplement" },
                      { id: "explainer", Icon: LessonIcon, label: "Comprendre un sujet", hint: "On explique un sujet réel, comment et pourquoi" },
                      { id: "argument", Icon: ArgumentIcon, label: "Point de vue argumenté", hint: "Un avis, ses raisons et une réponse aux objections" },
                    ].map((item) =>
                      formatRow(item.id, item.Icon, item.label, item.hint, listeningPresentation === item.id, () => {
                        setListeningPresentation(item.id);
                        // Keep only objectives this document can carry.
                        const fits = listeningObjectivesByPresentation[item.id as ListeningPresentation] as readonly string[];
                        setListeningObjectives((previous) => {
                          const kept = previous.filter((id) => fits.includes(id));
                          return kept.length ? kept : ["details"];
                        });
                      }),
                    )}
                  </div>
                  {listeningPresentation !== "dialogue" && (
                    <span className={t.meta}>
                      Une voix principale, parfois relancée par une question ou une objection, comme à l’examen. Faits
                      tirés d’une source réelle (Wikipédia ou l’actualité). Une archive conserve sa date d’origine.
                    </span>
                  )}
                </div>
              )}
              {skill === "speaking" && (
                <div className={s.group} role="group" aria-label="Type d’oral">
                  <span className={t.label}>Votre tâche orale</span>
                  <div className={s.chips}>
                    {(Object.keys(speakingTaskCatalog) as SpeakingExam[]).map((exam) => (
                      <Chip
                        key={exam}
                        selected={speakingExam === exam}
                        icon={<ExamIcon size={iconSize.sm} aria-hidden="true" />}
                        onClick={() => {
                          setSpeakingExam(exam);
                          setSpeakingTask(speakingTaskCatalog[exam].tasks[0].id);
                        }}
                      >
                        {speakingTaskCatalog[exam].label}
                      </Chip>
                    ))}
                  </div>
                  <div className={s.formats}>
                    {speakingTaskCatalog[speakingExam].tasks.map((task) =>
                      formatRow(
                        task.id,
                        task.mode === "interaction" ? DialogueIcon : skillIcons.speaking,
                        task.label,
                        `${task.hint} · ${task.mode === "interaction" ? "en dialogue" : "seul"}, ${Math.round((task.timeSec / 60) * 10) / 10} min`,
                        speakingTask === task.id,
                        () => setSpeakingTask(task.id),
                      ),
                    )}
                  </div>
                </div>
              )}
              {skill === "writing" && (
                <div className={s.group} role="group" aria-label="Type d’écrit">
                  <span className={t.label}>Votre type d’écrit</span>
                  <div className={s.chips}>
                    {(Object.keys(writingTaskCatalog) as WritingExam[]).map((exam) => (
                      <Chip
                        key={exam}
                        selected={writingExam === exam}
                        icon={<ExamIcon size={iconSize.sm} aria-hidden="true" />}
                        onClick={() => {
                          setWritingExam(exam);
                          setWritingTask(writingTaskCatalog[exam].tasks[0].id);
                        }}
                      >
                        {writingTaskCatalog[exam].label}
                      </Chip>
                    ))}
                  </div>
                  <div className={s.formats}>
                    {writingTaskCatalog[writingExam].tasks.map((task) =>
                      formatRow(
                        task.id,
                        task.documents ? LessonIcon : skillIcons.writing,
                        task.label,
                        `${task.hint}${task.documents ? ` · ${task.documents} document${task.documents > 1 ? "s" : ""} à lire` : ""}`,
                        writingTask === task.id,
                        () => setWritingTask(task.id),
                      ),
                    )}
                  </div>
                </div>
              )}
              {skill !== "writing" && skill !== "speaking" && (
                <div role="group" aria-label="Type d’activité" className={s.group}>
                  <span className={t.label}>
                    {skill === "listening" ? "Vos objectifs d’écoute · plusieurs choix possibles" : "Votre façon de pratiquer"}
                  </span>
                  <div className={`${s.formats} ${skill === "listening" ? s.formatsTwo : ""}`}>
                    {(skill === "listening"
                      ? listeningTypes.map((id) => ({ id, label: listeningTypeLabels[id], hint: listeningHints[id], icon: listeningIcons[id], count: 0 }))
                      : skill === "reading"
                        ? [
                            { id: "reading-single", label: "Un texte et quiz", hint: "Comprenez un document", icon: ReadingSheetIcon, count: 1 },
                            { id: "reading-pair", label: "Deux textes et quiz", hint: "Comparez, repérez, déduisez", icon: LessonIcon, count: 2 },
                          ]
                        : [
                            { id: "interactive", label: "Quiz ciblé", hint: "Des questions pour s’entraîner", icon: ActivityListIcon, count: 0 },
                            { id: "writing", label: "Production écrite", hint: "Vos idées, vos propres phrases", icon: skillIcons.writing, count: 0 },
                          ]
                    ).map(({ id, label, hint, icon, count }) => {
                      const unfit =
                        skill === "listening" &&
                        !(listeningObjectivesByPresentation[listeningPresentation as ListeningPresentation] as readonly string[]).includes(id);
                      const mismatch = unfit
                        ? listeningObjectiveMismatch[id as keyof typeof listeningObjectiveMismatch] || "Ne convient pas à ce document."
                        : undefined;
                      const selected =
                        skill === "listening" ? listeningObjectives.includes(id) : skill === "reading" ? readingCount === count : format === id;
                      return formatRow(
                        id,
                        icon,
                        label,
                        mismatch || hint,
                        selected,
                        () => {
                          if (skill === "listening")
                            setListeningObjectives((previous) =>
                              previous.includes(id) ? (previous.length > 1 ? previous.filter((value) => value !== id) : previous) : [...previous, id],
                            );
                          else if (skill === "reading") setReadingCount(count as 1 | 2);
                          else setFormat(id);
                        },
                        { disabled: unfit, title: mismatch },
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
            <div className={s.preferences} hidden={step !== 2}>
              <section className={s.recap} aria-label="Vos choix de l’étape 1">
                <SkillMark skill={skill as SkillId} size="md" />
                <span className={s.recapText}>
                  <span className={t.label}>Votre activité</span>
                  <span className={t.body}>
                    <strong>{skillNames[skill]}</strong> · {selectedFormat}
                  </span>
                  {selectedObjectives && <span className={t.meta}>{selectedObjectives}</span>}
                </span>
                <ControlButton variant="quiet" size="row" icon={<EditIcon size={iconSize.md} />} disabled={busy} onClick={() => setStep(1)}>
                  Modifier
                </ControlButton>
              </section>
              <TextField
                label={skill === "listening" || skill === "writing" ? "Sujet · facultatif" : "Sujet ou notion · facultatif"}
                aria-label="Sujet ou notion"
                value={topic}
                onChange={(event) => setTopic(event.target.value)}
                maxLength={250}
                placeholder={
                  skill === "grammar"
                    ? "Ex. opposition et concession"
                    : skill === "writing"
                      ? "Ex. logement, télétravail, vie de quartier"
                      : skill === "listening" && listeningPresentation !== "dialogue"
                        ? "Ex. l’intelligence artificielle, le télétravail"
                        : "Ex. mobilité et environnement"
                }
              />
              <span className={t.meta}>
                {skill === "listening" && listeningPresentation !== "dialogue"
                  ? "Laissez vide pour un sujet réel choisi par l’IA. Un sujet en anglais est aussi recherché en français."
                  : "Laissez vide pour découvrir un sujet choisi au hasard."}
              </span>
              <div role="group" aria-label="Niveau" className={s.group}>
                <span className={s.groupLabel}>
                  <LevelIcon size={iconSize.sm} aria-hidden="true" />
                  Votre niveau
                </span>
                <div className={s.chips}>
                  {["A1", "A2", "B1", "B2", "C1", "C2"].map((value) => (
                    <Chip key={value} selected={level === value} onClick={() => setLevel(value)}>
                      {value}
                    </Chip>
                  ))}
                </div>
              </div>
              <div role="group" aria-label="Durée" className={s.group}>
                <span className={s.groupLabel}>
                  <DurationIcon size={iconSize.sm} aria-hidden="true" />
                  Votre temps · minutes
                </span>
                <div className={s.chips}>
                  {[5, 10, 15, 20, 30, 45, 60].map((value) => (
                    <Chip key={value} aria-label={`${value} min`} selected={minutes === value} onClick={() => setMinutes(value)}>
                      {value}
                    </Chip>
                  ))}
                </div>
              </div>
            </div>
          </fieldset>
        </form>
      </Dialog>
    </>
  );
}
