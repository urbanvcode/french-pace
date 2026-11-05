"use client";
import { useRef, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import {
  Mic,
  MessagesSquare,
  SpellCheck,
  Languages,
  BookOpenText,
  ListChecks,
  PenLine,
  CalendarDays,
  Headphones,
  MessageCircle,
  Newspaper,
  Search,
  ListOrdered,
  GitCompare,
  Brain,
  Megaphone,
} from "lucide-react";
import { AddIcon, AiIcon, BackIcon, ContinueIcon, DurationIcon, LoadingIcon } from "@/components/ui/icons";
import { PlannerDialog } from "@/components/schedule/PlannerPrimitives";
import TooltipButton from "@/components/ui/TooltipButton";
import { ErrorMessage } from "@/components/ui";
import { localDate, formatDate } from "@/lib/schedule/planner";
import { skillColorFor } from "@/lib/skill-appearance";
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
  const skillDescriptions: Record<string, string> = {
    grammar: "Trouvez les bons réflexes, une règle à la fois.",
    vocabulary: "Donnez une nouvelle vie aux mots que vous apprenez.",
    reading: "Prenez le temps de lire entre les lignes.",
    listening: "Habituez votre oreille au français de tous les jours.",
    writing: "Faites passer vos idées, avec les mots justes.",
    speaking: "Apprenez quoi dire, puis entraînez-vous à voix haute.",
  };

  const ActivityIcon =
    {
      grammar: SpellCheck,
      vocabulary: Languages,
      reading: BookOpenText,
      listening: Headphones,
      writing: PenLine,
      speaking: Mic,
    }[skill] || SpellCheck;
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

  return (
    <>
      {!hideTrigger && (
        <TooltipButton
          className={buttonClass}
          tooltip="Créer une activité pour aujourd’hui"
          aria-label="Créer une activité pour aujourd’hui"
          onClick={() => {
            setStep(1);
            setOpen(true);
          }}
        >
          <AddIcon size={20} />
          {triggerLabel}
        </TooltipButton>
      )}
      {open && (
        <PlannerDialog
          className={s.dialog}
          wide
          title="Une activité pour aujourd’hui"
          onClose={() => {
            if (!busy) {
              setOpen(false);
              setError("");
              onDismiss?.();
            }
          }}
        >
          <form
            className={s.form}
            style={
              { "--activity-color": skillColorFor(skill) } as CSSProperties
            }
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
            <div className={s.intro}>
              <span className={s.date}>
                <CalendarDays size={13} />
                {formatDate(today)}
              </span>
              <h3>Composez votre activité.</h3>
              <nav className={s.steps} aria-label="Étapes de création">
                {[
                  { id: 1, label: "L’activité" },
                  { id: 2, label: "À votre rythme" },
                ].map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    disabled={busy}
                    aria-current={step === id ? "step" : undefined}
                    onClick={() => setStep(id)}
                  >
                    <span>{id}</span>
                    {label}
                  </button>
                ))}
              </nav>
            </div>
            <ErrorMessage message={error} />
            <fieldset
              disabled={busy}
              className={s.fields}
              onClickCapture={(event) => {
                if ((event.target as Element).closest("button"))
                  requestId.current = null;
              }}
            >
              <div
                role="group"
                aria-label="Compétence"
                className={s.skillPicker}
                hidden={step !== 1}
              >
                <span className={s.railLabel}>À explorer</span>
                <div className={s.skills}>
                  {[
                    {
                      id: "grammar",
                      label: "Grammaire",
                      hint: "Les règles en action",
                      icon: SpellCheck,
                    },
                    {
                      id: "vocabulary",
                      label: "Vocabulaire",
                      hint: "Des mots à réutiliser",
                      icon: Languages,
                    },
                    {
                      id: "reading",
                      label: "Lecture",
                      hint: "Lire et comprendre",
                      icon: BookOpenText,
                    },
                    {
                      id: "listening",
                      label: "Écoute",
                      hint: "Écouter et comprendre",
                      icon: Headphones,
                    },
                    {
                      id: "writing",
                      label: "Écriture",
                      hint: "Les tâches d’examen",
                      icon: PenLine,
                    },
                    { id: "speaking", label: "Expression orale", hint: "Apprendre quoi dire", icon: Mic },
                  ].map(({ id, label, hint, icon: Icon }) => (
                    <button
                      type="button"
                      key={id}
                      className={`${s.skill} ${skill === id ? s.selected : ""}`}
                      style={{ "--choice": skillColorFor(id) } as CSSProperties}
                      aria-pressed={skill === id}
                      aria-label={`${label} ${hint}`}
                      onClick={() => setSkill(id)}
                    >
                      <span className={s.skillIcon}>
                        <Icon size={24} />
                      </span>
                      <strong>{label}</strong>
                      <small>{hint}</small>
                    </button>
                  ))}
                </div>
              </div>
              <div className={s.workspace}>
                <div
                  className={s.workspaceHeading}
                  key={skill}
                  hidden={step !== 1}
                >
                  <span className={s.activityDot} />
                  <h4>{skillNames[skill]}</h4>
                  <p>{skillDescriptions[skill]}</p>
                </div>
                <div
                  className={`${s.options} ${skill === "listening" ? s.listeningOptions : ""}`}
                  hidden={step !== 1}
                >
                  {skill === "listening" && (
                    <div
                      className={s.group}
                      role="group"
                      aria-label="Document à écouter"
                    >
                      <span className={s.sectionLabel}>
                        <b>Le document à écouter</b>
                      </span>
                      <div className={s.documentFormats}>
                        {[
                          {
                            id: "dialogue",
                            Icon: MessageCircle,
                            label: "Conversation",
                            hint: "Un échange entre plusieurs personnes",
                          },
                          {
                            id: "news",
                            Icon: Newspaper,
                            label: "Bulletin d’actualité",
                            hint: "Un fait réel, récent ou archivé, raconté simplement",
                          },
                          {
                            id: "explainer",
                            Icon: BookOpenText,
                            label: "Comprendre un sujet",
                            hint: "On explique un sujet réel, comment et pourquoi",
                          },
                          {
                            id: "argument",
                            Icon: Megaphone,
                            label: "Point de vue argumenté",
                            hint: "Un avis, ses raisons et une réponse à ceux qui pensent autrement",
                          },
                        ].map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            className={`${s.format} ${listeningPresentation === item.id ? s.formatSelected : ""}`}
                            aria-pressed={listeningPresentation === item.id}
                            onClick={() => {
                              setListeningPresentation(item.id);
                              // Keep only objectives this document can carry.
                              const fits = listeningObjectivesByPresentation[
                                item.id as ListeningPresentation
                              ] as readonly string[];
                              setListeningObjectives((previous) => {
                                const kept = previous.filter((id) =>
                                  fits.includes(id),
                                );
                                return kept.length ? kept : ["details"];
                              });
                            }}
                          >
                            <item.Icon size={20} />
                            <span>
                              <strong>{item.label}</strong>
                              <small>{item.hint}</small>
                            </span>
                          </button>
                        ))}
                      </div>
                      {listeningPresentation !== "dialogue" && (
                        <small className={s.topicHint}>
                          Une voix principale, parfois relancée par une question
                          ou une objection, comme à l’examen. Faits tirés d’une
                          source réelle (Wikipédia ou l’actualité). Une archive
                          conserve sa date d’origine.
                        </small>
                      )}
                    </div>
                  )}
                  {skill === "speaking" && (
                    <div
                      className={s.group}
                      role="group"
                      aria-label="Type d’oral"
                    >
                      <span className={s.sectionLabel}>
                        <b>Votre tâche orale</b>
                      </span>
                      <div className={s.exams}>
                        {(Object.keys(speakingTaskCatalog) as SpeakingExam[]).map(
                          (exam) => (
                            <button
                              type="button"
                              key={exam}
                              aria-pressed={speakingExam === exam}
                              className={
                                speakingExam === exam ? s.chipSelected : ""
                              }
                              onClick={() => {
                                setSpeakingExam(exam);
                                setSpeakingTask(
                                  speakingTaskCatalog[exam].tasks[0].id,
                                );
                              }}
                            >
                              {speakingTaskCatalog[exam].label}
                            </button>
                          ),
                        )}
                      </div>
                      <div className={s.formats}>
                        {speakingTaskCatalog[speakingExam].tasks.map((task) => (
                          <button
                            key={task.id}
                            type="button"
                            className={`${s.format} ${speakingTask === task.id ? s.formatSelected : ""}`}
                            aria-pressed={speakingTask === task.id}
                            onClick={() => setSpeakingTask(task.id)}
                          >
                            {task.mode === "interaction" ? (
                              <MessagesSquare size={21} />
                            ) : (
                              <Mic size={21} />
                            )}
                            <span>
                              <strong>{task.label}</strong>
                              <small>
                                {task.hint} ·{" "}
                                {task.mode === "interaction"
                                  ? "en dialogue"
                                  : "seul"}
                                , {Math.round((task.timeSec / 60) * 10) / 10} min
                              </small>
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {skill === "writing" && (
                    <div
                      className={s.group}
                      role="group"
                      aria-label="Type d’écrit"
                    >
                      <span className={s.sectionLabel}>
                        <b>Votre type d’écrit</b>
                      </span>
                      <div className={s.exams}>
                        {(Object.keys(writingTaskCatalog) as WritingExam[]).map(
                          (exam) => (
                            <button
                              type="button"
                              key={exam}
                              aria-pressed={writingExam === exam}
                              className={
                                writingExam === exam ? s.chipSelected : ""
                              }
                              onClick={() => {
                                setWritingExam(exam);
                                setWritingTask(
                                  writingTaskCatalog[exam].tasks[0].id,
                                );
                              }}
                            >
                              {writingTaskCatalog[exam].label}
                            </button>
                          ),
                        )}
                      </div>
                      <div className={s.formats}>
                        {writingTaskCatalog[writingExam].tasks.map((task) => (
                          <button
                            key={task.id}
                            type="button"
                            className={`${s.format} ${writingTask === task.id ? s.formatSelected : ""}`}
                            aria-pressed={writingTask === task.id}
                            onClick={() => setWritingTask(task.id)}
                          >
                            {task.documents ? (
                              <BookOpenText size={21} />
                            ) : (
                              <PenLine size={21} />
                            )}
                            <span>
                              <strong>{task.label}</strong>
                              <small>
                                {task.hint}
                                {task.documents
                                  ? ` · ${task.documents} document${task.documents > 1 ? "s" : ""} à lire`
                                  : ""}
                              </small>
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {skill !== "writing" && skill !== "speaking" && (
                    <div
                      role="group"
                      aria-label="Type d’activité"
                      className={s.group}
                    >
                      <span className={s.sectionLabel}>
                        <b>
                          {skill === "listening"
                            ? "Vos objectifs d’écoute · plusieurs choix possibles"
                            : "Votre façon de pratiquer"}
                        </b>
                      </span>
                      <div
                        className={`${s.formats} ${skill === "listening" ? s.listeningFormats : ""}`}
                      >
                        {(skill === "listening"
                          ? listeningTypes.map((id) => ({
                              id,
                              label: listeningTypeLabels[id],
                              hint: {
                                details: "Qui, où, quand et combien",
                                chronology: "Retrouvez l’ordre des étapes",
                                comparison: "Repérez les différences",
                                inference: "Déduisez ce qui est sous-entendu",
                                announcement: "Horaires, lieux et consignes",
                                dictation: "Choisissez la transcription exacte",
                              }[id],
                              icon: {
                                details: Search,
                                chronology: ListOrdered,
                                comparison: GitCompare,
                                inference: Brain,
                                announcement: Megaphone,
                                dictation: PenLine,
                              }[id],
                              count: 0,
                            }))
                          : skill === "reading"
                            ? [
                                {
                                  id: "reading-single",
                                  label: "Un texte et quiz",
                                  hint: "Comprenez un document",
                                  icon: BookOpenText,
                                  count: 1,
                                },
                                {
                                  id: "reading-pair",
                                  count: 2,
                                  label: "Deux textes et quiz",
                                  hint: "Comparez, repérez, déduisez",
                                  icon: BookOpenText,
                                },
                              ]
                            : [
                                {
                                  id: "interactive",
                                  label: "Quiz ciblé",
                                  hint: "Des questions pour s’entraîner",
                                  icon: ListChecks,
                                  count: 0,
                                },
                                {
                                  id: "writing",
                                  label: "Production écrite",
                                  hint: "Vos idées, vos propres phrases",
                                  icon: PenLine,
                                  count: 0,
                                },
                              ]
                        ).map(({ id, label, hint, icon: Icon, count }) => {
                          const unfit =
                            skill === "listening" &&
                            !(
                              listeningObjectivesByPresentation[
                                listeningPresentation as ListeningPresentation
                              ] as readonly string[]
                            ).includes(id);
                          return (
                            <button
                              key={id}
                              type="button"
                              disabled={unfit}
                              title={
                                unfit
                                  ? listeningObjectiveMismatch[
                                      id as keyof typeof listeningObjectiveMismatch
                                    ]
                                  : undefined
                              }
                              className={`${s.format} ${(skill === "listening" ? listeningObjectives.includes(id) : skill === "reading" ? readingCount === count : format === id) ? s.formatSelected : ""}`}
                              aria-pressed={
                                skill === "listening"
                                  ? listeningObjectives.includes(id)
                                  : skill === "reading"
                                    ? readingCount === count
                                    : format === id
                              }
                              onClick={() => {
                                if (skill === "listening") {
                                  setListeningObjectives((previous) =>
                                    previous.includes(id)
                                      ? previous.length > 1
                                        ? previous.filter(
                                            (value) => value !== id,
                                          )
                                        : previous
                                      : [...previous, id],
                                  );
                                } else if (skill === "reading")
                                  setReadingCount(count);
                                else setFormat(id);
                              }}
                            >
                              <Icon size={21} />
                              <span>
                                <strong>{label}</strong>
                                <small>
                                  {unfit
                                    ? listeningObjectiveMismatch[
                                        id as keyof typeof listeningObjectiveMismatch
                                      ] || "Ne convient pas à ce document."
                                    : hint}
                                </small>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
                <div className={s.preferences} hidden={step !== 2}>
                  <section
                    className={s.selectionRecap}
                    aria-label="Vos choix de l’étape 1"
                  >
                    <div className={s.recapTop}>
                      <span>Votre activité</span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setStep(1)}
                      >
                        Modifier
                      </button>
                    </div>
                    <h4>
                      <span className={s.recapIcon} aria-hidden="true">
                        <ActivityIcon size={20} />
                      </span>
                      <span className={s.recapTitle}>
                        <strong>{skillNames[skill]}</strong> <span>·</span>{" "}
                        {selectedFormat}
                      </span>
                    </h4>
                    {selectedObjectives && <p>{selectedObjectives}</p>}
                  </section>
                  <label className={s.topic}>
                    <span className={s.sectionLabel}>
                      <b>
                        {skill === "listening" || skill === "writing"
                          ? "Sujet · facultatif"
                          : "Sujet ou notion · facultatif"}
                      </b>
                    </span>
                    <input
                      aria-label="Sujet ou notion"
                      value={topic}
                      onChange={(event) => setTopic(event.target.value)}
                      maxLength={250}
                      placeholder={
                        skill === "grammar"
                          ? "Ex. opposition et concession"
                          : skill === "writing"
                            ? "Ex. logement, télétravail, vie de quartier"
                            : skill === "listening" &&
                                listeningPresentation !== "dialogue"
                              ? "Ex. l’intelligence artificielle, le télétravail"
                              : "Ex. mobilité et environnement"
                      }
                    />
                    <small className={s.topicHint}>
                      {skill === "listening" &&
                      listeningPresentation !== "dialogue"
                        ? "Laissez vide pour un sujet réel choisi par l’IA. Un sujet en anglais est aussi recherché en français."
                        : "Laissez vide pour découvrir un sujet choisi au hasard."}
                    </small>
                  </label>
                  <div className={s.parameters}>
                    <div role="group" aria-label="Niveau" className={s.group}>
                      <span className={s.sectionLabel}>
                        <AiIcon size={14} />
                        <b>Votre niveau</b>
                      </span>
                      <div className={s.levels}>
                        {["A1", "A2", "B1", "B2", "C1", "C2"].map((value) => (
                          <button
                            type="button"
                            key={value}
                            aria-pressed={level === value}
                            className={level === value ? s.chipSelected : ""}
                            onClick={() => setLevel(value)}
                          >
                            {value}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div role="group" aria-label="Durée" className={s.group}>
                      <span className={s.sectionLabel}>
                        <DurationIcon size={14} />
                        <b>Votre temps</b>
                      </span>
                      <div className={s.durations}>
                        {[5, 10, 15, 20, 30, 45, 60].map((value) => (
                          <button
                            type="button"
                            key={value}
                            aria-pressed={minutes === value}
                            className={minutes === value ? s.chipSelected : ""}
                            onClick={() => setMinutes(value)}
                          >
                            {value}
                            <small>min</small>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </fieldset>
            <footer className={s.launchBar}>
              <div className={s.summary} aria-live="polite">
                <span className={s.summaryLabel}>Votre parenthèse du jour</span>
                <strong>
                  {skillNames[skill]} <span>·</span> {level} <span>·</span>{" "}
                  {minutes} min
                </strong>
              </div>
              <div className={s.footerActions}>
                {step === 2 && (
                  <button
                    type="button"
                    className={s.back}
                    disabled={busy}
                    onClick={() => setStep(1)}
                  >
                    <BackIcon size={16} />
                    Retour
                  </button>
                )}
                {step === 1 ? (
                  <button
                    key="continue"
                    type="button"
                    className={s.submit}
                    onClick={() => setStep(2)}
                  >
                    <ContinueIcon size={18} />
                    Continuer
                  </button>
                ) : (
                  <button
                    key="create"
                    type="submit"
                    className={s.submit}
                    disabled={busy}
                  >
                    {busy ? (
                      <LoadingIcon size={18} className="spin" />
                    ) : (
                      <ContinueIcon size={18} />
                    )}
                    {busy ? "Création de l’activité…" : "Créer et commencer"}
                  </button>
                )}
              </div>
            </footer>
          </form>
        </PlannerDialog>
      )}
    </>
  );
}
