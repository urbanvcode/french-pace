"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { rememberPlannerActivity } from "@/lib/schedule/activity-progress";
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  FileAudio,
  FileText,
  Globe2,
  Headphones,
  Link2,
  LoaderCircle,
  Mic,
  PenLine,
  Sparkles,
  Upload,
  WandSparkles,
  X,
  ListChecks,
  Timer,
  Target,
  CalendarDays,
  SlidersHorizontal,
  Layers,
  GraduationCap,
} from "lucide-react";
import { ErrorMessage, ManualExchange, post } from "@/components/ui";
import Chip, { ChipRow } from "@/components/ui/Chip";
import { useAIProvider } from "@/lib/use-ai-provider";
import { getLearningPreferences } from "@/components/settings/LearningPreferences";
import ReadingExamOptions, {
  defaultReadingOptions,
} from "@/components/reading/ReadingExamOptions";
import { useReadingExamGeneration } from "@/components/reading/use-reading-exam-generation";
import {
  examConfigSchema,
  makeBlueprint,
  taskLabels,
} from "@/lib/reading-exam";
import CreationSummary, { type SummaryChoice } from "./CreationSummary";
import SourceField, { sourceFieldReady } from "./SourceField";
import { classifySourceInput } from "@/lib/ingestion/classify-source";
import { lessonDepthKey } from "@/lib/lesson-build-view";
import { useExamGeneration } from "@/components/exams/use-exam-generation";
import WritingTaskOptions from "./WritingTaskOptions";
import {
  plannerWritingTask,
  plannerSpeakingTask,
} from "@/lib/schedule/lesson-draft";
import wizardStyles from "./LessonWizard.module.css";
import studioStyles from "./LessonStudio.module.css";
import { skillColors } from "@/lib/skill-appearance";
import examStyles from "@/components/exams/ExamWorkspace.module.css";

export type LessonSkill = "listening" | "reading" | "writing" | "speaking";
type Source = "ai" | "rfi" | "youtube" | "website" | "upload" | "text";

const commonThemes: Record<LessonSkill, string[]> = {
  listening: [
    "services publics et démarches",
    "logement et voisinage",
    "travail et formation",
    "santé et bien-être",
    "mobilité et transports",
    "actualités et société",
  ],
  reading: [
    "vie quotidienne au Canada",
    "travail et nouvelles compétences",
    "environnement et consommation",
    "technologie et société",
    "culture et médias",
    "santé publique",
  ],
  writing: [
    "écrire à un service public",
    "organiser une activité",
    "exprimer une réclamation",
    "donner son opinion",
    "travail et études",
    "logement et voisinage",
  ],
  speaking: [
    "convaincre un collègue ou ami",
    "demande de renseignements au téléphone",
    "débat sur le travail à distance",
    "environnement et mobilité urbaine",
    "immigration et intégration au Canada",
    "logement et colocation",
  ],
};

function speakingThemes(exam: string, task: string) {
  if (exam === "tcf" && task === "task1")
    return [
      "se présenter et parler de son parcours",
      "son travail ou ses études",
      "ses habitudes et son quotidien",
      "ses loisirs et ses préférences",
      "ses projets et ses motivations",
      "son installation et sa vie au Canada",
    ];
  if (exam === "tcf" && task === "task2")
    return [
      "demander des renseignements sur un logement",
      "se renseigner sur une activité ou un cours",
      "appeler après une petite annonce de travail",
      "organiser une sortie avec un proche",
      "obtenir des informations sur un service public",
      "préparer un voyage ou un déplacement",
    ];
  if (exam === "tcf" && task === "task3")
    return [
      "le télétravail et la qualité de vie",
      "les transports publics en ville",
      "l’usage des écrans chez les jeunes",
      "la place des activités culturelles",
      "les achats locaux et l’environnement",
      "l’équilibre entre travail et vie personnelle",
    ];
  if (exam === "tef" && task === "sectionA")
    return [
      "demander des détails sur une location",
      "se renseigner sur un emploi annoncé",
      "appeler au sujet d’un cours de français",
      "obtenir des informations sur un voyage organisé",
      "se renseigner sur un service ou une activité",
      "demander les conditions d’une petite annonce",
    ];
  if (exam === "tef" && task === "sectionB")
    return [
      "convaincre un ami d’essayer le covoiturage",
      "proposer une activité sportive à un proche",
      "convaincre un collègue de suivre une formation",
      "proposer une sortie culturelle à un ami",
      "encourager un proche à visiter une région",
      "convaincre un ami de participer à un projet",
    ];
  if (exam === "general" && task === "dialogue")
    return [
      "organiser une sortie culturelle avec un ami",
      "choisir une activité pour le week-end",
      "raconter une expérience de voyage et poser des questions",
      "discuter de ses habitudes de travail ou d’études",
      "chercher une solution pratique avec un voisin",
      "parler de ses projets d’installation au Canada",
    ];
  if (exam === "general" && task === "opinion")
    return [
      "le télétravail et la qualité de vie",
      "les transports publics en ville",
      "l’usage des écrans chez les jeunes",
      "la place des activités culturelles",
      "les achats locaux et l’environnement",
      "l’équilibre entre travail et vie personnelle",
    ];
  return commonThemes.speaking;
}

function defaultSpeakingTask(exam: string) {
  return exam === "tef"
    ? "sectionA"
    : exam === "general"
      ? "dialogue"
      : "task2";
}

const labels: Record<
  LessonSkill,
  { title: string; creatorTitle: string; icon: typeof Headphones }
> = {
  listening: {
    title: "Compréhension orale",
    creatorTitle: "Créer une séance d’écoute",
    icon: Headphones,
  },
  reading: {
    title: "Compréhension écrite",
    creatorTitle: "Créer une séance de lecture",
    icon: BookOpen,
  },
  writing: {
    title: "Expression écrite",
    creatorTitle: "Créer un exercice d’écriture",
    icon: PenLine,
  },
  speaking: {
    title: "Expression orale",
    creatorTitle: "Créer une épreuve orale",
    icon: Mic,
  },
};

export function CreateLessonButton({
  skill,
  className = "button primary",
}: {
  skill: LessonSkill;
  className?: string;
}) {
  return (
    <button
      className={className}
      onClick={() =>
        window.dispatchEvent(
          new CustomEvent("frenchprep:create-lesson", { detail: { skill } }),
        )
      }
    >
      <Sparkles size={16} /> Créer une leçon
    </button>
  );
}

export default function LessonCreator({ questionsAlways = false }: { questionsAlways?: boolean }) {
  const router = useRouter();
  const { provider, ready } = useAIProvider();
  const [open, setOpen] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const [plannerActivity, setPlannerActivity] = useState("");
  const [plannerIdentity, setPlannerIdentity] = useState<{
    scheduleId: string;
    activityId: string;
  } | null>(null);
  const [skill, setSkill] = useState<LessonSkill>("listening");
  const [step, setStep] = useState(1);
  const [source, setSource] = useState<Source>("rfi");
  const [level, setLevel] = useState(
    () => getLearningPreferences().defaultLevel,
  );
  const [exam, setExam] = useState("tcf");
  const [length, setLength] = useState("standard");
  const [readingOptions, setReadingOptions] = useState(defaultReadingOptions);
  const [useTheme, setUseTheme] = useState(false);
  const examGeneration = useReadingExamGeneration();
  const competencyGeneration = useExamGeneration();
  const [examFormat, setExamFormat] = useState(false);
  const [useSourceClip, setUseSourceClip] = useState(false);
  const [clipStart, setClipStart] = useState(0);
  const [clipEnd, setClipEnd] = useState(90);
  const [listeningScope, setListeningScope] = useState<"short" | "full">(
    "full",
  );
  const [task, setTask] = useState("task2");
  const [theme, setTheme] = useState("");
  const [instructions, setInstructions] = useState("");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [quizChoice, setQuiz] = useState(true);
  // With link-lesson on v2 a lesson always gets its questions, whatever an old choice saved.
  const quiz = questionsAlways || quizChoice;
  const [quizDepth, setQuizDepth] = useState<"auto" | "compact" | "full">(
    "auto",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [manualPrompt, setManualPrompt] = useState("");
  const [manualResponse, setManualResponse] = useState("");
  const [savedLessonId, setSavedLessonId] = useState("");
  const [recentThemes, setRecentThemes] = useState<string[]>([]);
  const [aiThemes, setAiThemes] = useState<string[]>([]);
  const [themeBusy, setThemeBusy] = useState(false);
  const [generationStage, setGenerationStage] = useState("");
  useEffect(() => {
    if (!open || !plannerIdentity) return;
    try {
      localStorage.setItem(
        `frenchprep:planner-lesson:${plannerIdentity.scheduleId}:${plannerIdentity.activityId}`,
        JSON.stringify({
          step,
          source,
          level,
          exam,
          task,
          theme,
          instructions,
          title,
          url,
          text,
          useTheme,
          manualPrompt,
          manualResponse,
          savedLessonId,
          examFormat,
          listeningScope,
          length,
          quiz,
          quizDepth,
          readingOptions,
          useSourceClip,
          clipStart,
          clipEnd,
        }),
      );
    } catch {}
  }, [
    open,
    plannerIdentity,
    step,
    source,
    level,
    exam,
    task,
    theme,
    instructions,
    title,
    url,
    text,
    useTheme,
    manualPrompt,
    manualResponse,
    savedLessonId,
    examFormat,
    listeningScope,
    length,
    quiz,
    quizDepth,
    readingOptions,
    useSourceClip,
    clipStart,
    clipEnd,
  ]);
  function openCreated(href: string) {
    if (plannerIdentity) {
      rememberPlannerActivity(
        plannerIdentity.scheduleId,
        plannerIdentity.activityId,
        href,
      );
      // A later submission for this prompt then completes the planner activity.
      const writing = href.match(/^\/writing\?prompt=([^&]+)/);
      const speaking = href.match(/^\/speaking\?.*promptId=([^&]+)/);
      const link = writing
        ? { kind: "writing", promptId: writing[1] }
        : speaking
          ? { kind: "speaking", promptId: speaking[1] }
          : null;
      if (link)
        void fetch(
          `/api/schedule/${encodeURIComponent(plannerIdentity.scheduleId)}/link`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              activityId: plannerIdentity.activityId,
              ...link,
            }),
          },
        ).catch(() => {});
    }
    router.push(href);
  }

  useEffect(() => {
    const listener = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          origin?: "planner";
          activityTitle?: string;
          scheduleId?: string;
          activityId?: string;
          skill?: LessonSkill;
          theme?: string;
          instructions?: string;
          level?: string;
          exam?: string;
          task?: string;
          step?: number;
          listeningScope?: "short" | "full";
          examFormat?: boolean;
          readingFormat?: "passage" | "exam";
          readingScope?: "short" | "medium" | "full" | "targeted";
          readingFocus?: typeof defaultReadingOptions.focus;
        }>
      ).detail;
      const next = detail?.skill || "listening";
      const nextExam = detail?.exam || "tcf";
      const identity =
        detail?.scheduleId && detail.activityId
          ? { scheduleId: detail.scheduleId, activityId: detail.activityId }
          : null;
      setPlannerIdentity(identity);
      setPlannerActivity(
        detail?.origin === "planner"
          ? detail.activityTitle ||
              detail.theme ||
              "Activité de votre programme"
          : "",
      );
      setUseSourceClip(false);
      setListeningScope(
        detail?.listeningScope ||
          (detail?.origin === "planner" ? "short" : "full"),
      );
      setLength("standard");
      setQuiz(true);
      setQuizDepth("auto");
      setLevel(detail?.level || getLearningPreferences().defaultLevel);
      const nextTask =
        next === "speaking"
          ? detail?.task ||
            (detail?.origin === "planner"
              ? plannerSpeakingTask(nextExam, detail?.instructions || "")
              : defaultSpeakingTask(nextExam))
          : "";
      setSkill(next);
      setExamFormat(detail?.examFormat || false);
      if (next === "reading")
        setReadingOptions({
          ...defaultReadingOptions,
          format: detail?.readingFormat ?? "passage",
          scope: detail?.readingScope ?? "short",
          focus: detail?.readingFocus ?? "everyday",
        });
      setInstructions(detail?.instructions || "");
      setUseTheme(Boolean(detail?.theme?.trim()));
      setTheme(detail?.theme || "");
      setTitle(detail?.theme?.split(".")[0] || "");
      setAiThemes([]);

      setExam(nextExam);
      setTask(
        detail?.task ||
          (next === "writing"
            ? plannerWritingTask(nextExam, detail?.instructions || "")
            : next === "speaking"
              ? nextTask
              : "task1"),
      );
      setUrl("");
      setText("");
      setFile(null);
      setSource(
        next === "listening" && detail?.origin !== "planner" ? "rfi" : "ai",
      );
      setStep(detail?.step === 2 ? 2 : 1);
      setError("");
      setManualPrompt("");
      setManualResponse("");
      setSavedLessonId("");
      if (identity)
        try {
          const saved = JSON.parse(
            localStorage.getItem(
              `frenchprep:planner-lesson:${identity.scheduleId}:${identity.activityId}`,
            ) || "null",
          );
          if (saved) {
            setStep([1, 2, 3].includes(saved.step) ? saved.step : 1);
            if (typeof saved.theme === "string") setTheme(saved.theme);
            if (typeof saved.instructions === "string")
              setInstructions(saved.instructions);
            if (typeof saved.title === "string") setTitle(saved.title);
            if (typeof saved.url === "string") setUrl(saved.url);
            if (typeof saved.text === "string") setText(saved.text);
            if (typeof saved.manualPrompt === "string")
              setManualPrompt(saved.manualPrompt);
            if (typeof saved.manualResponse === "string")
              setManualResponse(saved.manualResponse);
            if (typeof saved.savedLessonId === "string")
              setSavedLessonId(saved.savedLessonId);
            if (typeof saved.useTheme === "boolean")
              setUseTheme(saved.useTheme);
            if (
              ["ai", "rfi", "text", "youtube", "website", "upload"].includes(
                saved.source,
              )
            )
              setSource(saved.source);
            if (typeof saved.level === "string") setLevel(saved.level);
            if (typeof saved.exam === "string") setExam(saved.exam);
            if (typeof saved.task === "string") setTask(saved.task);
            if (typeof saved.examFormat === "boolean")
              setExamFormat(saved.examFormat);
            if (
              saved.listeningScope === "short" ||
              saved.listeningScope === "full"
            )
              setListeningScope(saved.listeningScope);
            if (["short", "standard", "long"].includes(saved.length))
              setLength(saved.length);
            if (typeof saved.quiz === "boolean") setQuiz(saved.quiz);
            if (["auto", "compact", "full"].includes(saved.quizDepth))
              setQuizDepth(saved.quizDepth);
            if (
              saved.readingOptions?.format &&
              saved.readingOptions?.scope &&
              saved.readingOptions?.focus
            )
              setReadingOptions(saved.readingOptions);
            if (typeof saved.useSourceClip === "boolean")
              setUseSourceClip(saved.useSourceClip);
            if (typeof saved.clipStart === "number")
              setClipStart(saved.clipStart);
            if (typeof saved.clipEnd === "number") setClipEnd(saved.clipEnd);
          }
        } catch {}
      setOpen(true);
      try {
        setRecentThemes(
          JSON.parse(localStorage.getItem("frenchprep:lesson-themes") || "[]"),
        );
      } catch {
        setRecentThemes([]);
      }
    };
    window.addEventListener("frenchprep:create-lesson", listener);
    return () =>
      window.removeEventListener("frenchprep:create-lesson", listener);
  }, []);

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [step, open]);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) setOpen(false);
      if (event.key !== "Tab") return;
      const controls = Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]',
        ) || [],
      ).filter((el) => el.getClientRects().length > 0);
      const first = controls[0],
        last = controls[controls.length - 1];
      if (!first) return;
      if (
        event.shiftKey &&
        (document.activeElement === first ||
          document.activeElement === dialogRef.current)
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === last ||
          document.activeElement === dialogRef.current)
      ) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", close);
    return () => {
      window.removeEventListener("keydown", close);
      previous?.focus();
    };
  }, [open, busy]);

  // With link-lesson on v2 every link, file or text goes through one field, and the lesson opens
  // at once. A manual exchange can't fill a lesson by itself, so it keeps the older steps.
  const oneAction = questionsAlways && provider !== "manual" && (skill === "listening" || skill === "reading");
  const oneField = oneAction && source !== "ai";
  const sourceReady = useMemo(() => {
    if (
      exam !== "general" &&
      skill !== "reading" &&
      source === "ai" &&
      (examFormat || (skill === "listening" && listeningScope === "full"))
    )
      return true;
    if (
      source === "ai" &&
      skill === "reading" &&
      readingOptions.format === "exam" &&
      (readingOptions.scope === "full" || !useTheme)
    )
      return true;
    if (source === "ai") return !useTheme || theme.trim().length >= 2;
    if (source === "rfi" || source === "youtube" || source === "website")
      return url.trim().length > 5;
    if (oneField) return sourceFieldReady(source === "text" ? text : source === "upload" ? text : url, file);
    if (source === "upload") return !!file;
    return text.trim().length > 20;
  }, [
    oneField,
    source,
    theme,
    url,
    file,
    text,
    skill,
    readingOptions,
    useTheme,
    listeningScope,
    examFormat,
    exam,
  ]);

  const baseSources: {
    id: Source;
    title: string;
    detail: string;
    icon: typeof Headphones;
  }[] =
    skill === "listening"
      ? [
          {
            id: "ai",
            title: "Format examen · audios variés",
            detail: "Série courte ou examen complet TCF / TEF",
            icon: Sparkles,
          },
          {
            id: "rfi",
            title: "Article RFI",
            detail: "Audio, pauses et transcription",
            icon: Headphones,
          },
          {
            id: "youtube",
            title: "Vidéo YouTube",
            detail: "Audio et sous-titres français",
            icon: Link2,
          },
          {
            id: "upload",
            title: "Fichier audio",
            detail: "MP3, WAV ou M4A",
            icon: Upload,
          },
        ]
      : skill === "reading"
        ? [
            {
              id: "ai",
              title: "Créer avec l’IA",
              detail: "Texte original et quiz complet",
              icon: Sparkles,
            },
            {
              id: "text",
              title: "Importer un texte",
              detail: "Collez un article ou un passage",
              icon: FileText,
            },
            {
              id: "website",
              title: "Lien vers un article",
              detail: "Extraire le texte d’une page web",
              icon: Globe2,
            },
            {
              id: "rfi",
              title: "Article RFI",
              detail: "Importer le texte et sa structure",
              icon: Link2,
            },
          ]
        : skill === "writing"
          ? [
              {
                id: "ai",
                title: "Créer une consigne",
                detail: "Exercice adapté à votre examen",
                icon: Sparkles,
              },
            ]
          : [
              {
                id: "ai",
                title: "Créer un sujet d’épreuve",
                detail: "Mise en situation TCF, TEF ou libre",
                icon: Sparkles,
              },
            ];

  const sources: {
    id: Source | "link";
    title: string;
    detail: string;
    icon: typeof Headphones;
  }[] = oneAction
    ? [
        ...baseSources.filter((item) => item.id === "ai"),
        {
          id: "link",
          title: "Lien, fichier ou texte",
          detail: "Article, RFI, YouTube, audio ou texte collé",
          icon: Link2,
        },
      ]
    : baseSources;
  // What the one field holds decides the kind of source, so everything after it reads as before.
  function sourceFor(value: string, chosen: File | null): Source {
    if (chosen) return "upload";
    const guess = classifySourceInput(value);
    return guess.kind === "link" ? (guess.source === "article" ? "website" : guess.source) : "text";
  }
  function changeField(value: string) {
    if (file) {
      setText(value);
      return;
    }
    const next = sourceFor(value, null);
    setSource(next);
    setUrl(next === "text" ? "" : value.trim());
    setText(next === "text" ? value : "");
  }
  function changeFile(next: File | null) {
    setFile(next);
    if (next) {
      // A link gives way to the file; a text typed beforehand becomes the file's transcript.
      if (source !== "upload" && source !== "text") {
        setUrl("");
        setText("");
      }
      setSource("upload");
    } else {
      setSource(sourceFor(text, null));
    }
  }

  function selectSkill(next: LessonSkill) {
    if (next === skill) return;
    setStep(1);
    setSkill(next);
    setPlannerActivity("");
    setInstructions("");
    setTheme("");
    setUseTheme(false);
    if (next === "writing") setTask(plannerWritingTask(exam, ""));
    setExamFormat(false);
    setUseSourceClip(false);
    setSource(next === "listening" ? "rfi" : "ai");
    setError("");
    setManualPrompt("");
    setSavedLessonId("");
    if (next === "speaking") {
      const nextTask = defaultSpeakingTask(exam);
      setTask(nextTask);
      setTheme("");
    }
  }

  async function generateThemes() {
    setThemeBusy(true);
    setError("");
    try {
      const result = await post<{ themes: string[] }>("/api/lesson-themes", {
        skill,
        level,
        exam,
        task: skill === "speaking" ? task : undefined,
        provider,
        recent: recentThemes,
      });
      setAiThemes(result.themes);
      if (result.themes[0]) {
        setTheme(result.themes[0]);
        rememberRecentTheme(result.themes[0]);
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible de générer des thèmes.",
      );
    } finally {
      setThemeBusy(false);
    }
  }

  function rememberRecentTheme(value: string) {
    const normalized = value.trim();
    if (!normalized) return;
    const next = [
      normalized,
      ...recentThemes.filter((item) => item !== normalized),
    ].slice(0, 8);
    setRecentThemes(next);
    localStorage.setItem("frenchprep:lesson-themes", JSON.stringify(next));
  }

  function selectTheme(value: string) {
    setTheme(value);
    rememberRecentTheme(value);
  }

  function rememberTheme() {
    if (source !== "ai" || !useTheme) return;
    rememberRecentTheme(theme);
  }

  async function ingest() {
    setGenerationStage("Importation et structuration de la source…");
    let result: { id: string; warning?: string };
    if (source === "upload") {
      if (!file) throw new Error("Choisissez un fichier audio.");
      const form = new FormData();
      form.set("audio", file);
      form.set("title", title || file.name);
      form.set("rawText", text);
      form.set("level", level);
      form.set("skill", skill);
      form.set("exam", exam);
      const response = await fetch("/api/ingest", {
        method: "POST",
        body: form,
      });
      result = await response.json();
      if (!response.ok)
        throw new Error(
          (result as { error?: string }).error || "Import impossible.",
        );
    } else {
      result = await post("/api/ingest", {
        type: source,
        title,
        rawText: text,
        url,
        level,
        skill,
        exam,
      });
    }
    setSavedLessonId(result.id);
    if (source === "upload" && !text.trim()) {
      setGenerationStage("Transcription de l’audio…");
      await post("/api/transcript", { lessonId: result.id, transcribe: true });
    }
    if (quiz) {
      setGenerationStage("Création du vocabulaire et du quiz…");
      const targetQuestionCount =
        quizDepth === "compact" ? 5 : quizDepth === "full" ? 15 : undefined;
      const analysis = await post("/api/analyze", {
        lessonId: result.id,
        provider,
        exam,
        response: manualResponse || undefined,
        targetQuestionCount,
      });
      if (analysis.prompt) {
        setManualPrompt(analysis.prompt);
        return null;
      }
    }
    return result.id;
  }

  async function create() {
    setBusy(true);
    setError("");
    setGenerationStage("Préparation de la leçon…");
    try {
      let id: string | null;
      if (oneField && !(skill === "listening" && source === "rfi" && useSourceClip && exam !== "general")) {
        // One action: the lesson is made and opened at once, and fills in from the server.
        setGenerationStage("Ouverture de la leçon…");
        const questionCount = quizDepth === "compact" ? 5 : quizDepth === "full" ? 15 : undefined;
        let response: Response;
        if (source === "upload") {
          if (!file) throw new Error("Choisissez un fichier audio.");
          const form = new FormData();
          form.set("audio", file);
          form.set("title", file.name);
          form.set("text", text);
          form.set("level", level);
          form.set("skill", skill);
          form.set("exam", exam);
          form.set("provider", provider);
          if (questionCount) form.set("questionCount", String(questionCount));
          response = await fetch("/api/lessons/start", { method: "POST", body: form });
        } else {
          response = await fetch("/api/lessons/start", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ value: source === "text" ? text : url, level, skill, exam, provider, questionCount }),
          });
        }
        const started = await response.json();
        if (!response.ok) throw new Error(started.error || "La création a échoué.");
        try {
          if (questionCount) localStorage.setItem(lessonDepthKey(started.id), String(questionCount));
        } catch {}
        rememberTheme();
        setOpen(false);
        openCreated(`/study/${started.id}?mode=${skill}`);
        router.refresh();
        return;
      }
      if (
        skill === "listening" &&
        source === "rfi" &&
        useSourceClip &&
        exam !== "general"
      ) {
        const key = `frenchprep:rfi-exam:${JSON.stringify({ url, clipStart, clipEnd, exam, level })}`;
        let draftId = localStorage.getItem(key) || undefined;
        let response = manualResponse || undefined;
        setGenerationStage(
          "Préparation de l’extrait et transcription de l’audio choisi…",
        );
        for (let i = 0; i < 3; i++) {
          const result = await post<{
            id?: string;
            draftId?: string;
            prompt?: string;
          }>("/api/exams/from-source", {
            url,
            start: clipStart,
            end: clipEnd,
            exam,
            level,
            provider,
            draftId,
            response,
          });
          if (result.draftId) {
            draftId = result.draftId;
            localStorage.setItem(key, draftId);
          }
          if (result.prompt) {
            setManualPrompt(result.prompt);
            setManualResponse("");
            return;
          }
          if (result.id) {
            localStorage.removeItem(key);
            setOpen(false);
            openCreated(`/exams/${result.id}`);
            router.refresh();
            return;
          }
          response = undefined;
          setGenerationStage(
            "Création de deux questions fondées sur cet extrait…",
          );
        }
        throw new Error("Reprenez la préparation de l’extrait enregistré.");
      }
      if (
        skill !== "reading" &&
        source === "ai" &&
        exam !== "general" &&
        (examFormat || skill === "listening")
      ) {
        const result = await competencyGeneration.run(
          {
            exam: exam === "tef" ? "tef" : "tcf",
            skill,
            scope: skill === "listening" ? listeningScope : "full",
            level: level as "A1" | "A2" | "B1" | "B2" | "C1" | "C2",
            theme:
              skill === "listening" && listeningScope === "short" && useTheme
                ? theme
                : "",
            instructions,
          },
          provider,
          manualResponse || undefined,
          setGenerationStage,
        );
        if (result.prompt) {
          setManualPrompt(result.prompt);
          setManualResponse("");
          return;
        }
        openCreated(`/exams/${result.id}`);
        setOpen(false);
        router.refresh();
        return;
      }
      if (skill === "reading" && source === "ai") {
        if (readingOptions.format === "exam") {
          const result = await examGeneration.run(
            examConfigSchema.parse({
              exam,
              level,
              theme: readingOptions.scope === "full" || !useTheme ? "" : theme,
              instructions,
              scope: readingOptions.scope,
              focus: readingOptions.focus,
            }),
            provider,
            manualResponse || undefined,
            setGenerationStage,
          );
          if (result.prompt) {
            setManualPrompt(result.prompt);
            setManualResponse("");
            return;
          }
          if (!result.id)
            throw new Error("La série n'est pas encore complète.");
          rememberTheme();
          openCreated(`/study/${result.id}?mode=reading`);
          setOpen(false);
          router.refresh();
          return;
        }
        setGenerationStage("Rédaction du texte et création du quiz…");
        const questionCount =
          quizDepth === "compact" ? 5 : quizDepth === "full" ? 15 : undefined;
        const result = await post("/api/reading/generate", {
          level,
          theme: useTheme ? theme : "",
          instructions,
          exam,
          length,
          provider,
          response: manualResponse || undefined,
          questionCount,
        });
        if (result.prompt) {
          setManualPrompt(result.prompt);
          return;
        }
        id = result.id;
      } else if (skill === "writing") {
        setGenerationStage("Création de la consigne et des objectifs…");
        const result = await post("/api/writing/generate", {
          exam,
          task,
          level,
          theme: useTheme ? theme : "",
          instructions,
          provider,
          response: manualResponse || undefined,
        });
        if (result.prompt) {
          setManualPrompt(result.prompt);
          return;
        }
        rememberTheme();
        openCreated(`/writing?prompt=${result.id}`);
        setOpen(false);
        router.refresh();
        return;
      } else if (skill === "speaking") {
        setGenerationStage("Création du sujet d’épreuve orale…");
        const result = await post<{ id: string; prompt?: unknown }>(
          "/api/speaking/generate",
          {
            exam,
            task,
            level,
            theme: useTheme ? theme : "",
            instructions,
            provider,
            response: manualResponse || undefined,
          },
        );
        if (result.prompt && typeof result.prompt === "string") {
          setManualPrompt(result.prompt);
          return;
        }
        rememberTheme();
        openCreated(`/speaking?mode=lesson&promptId=${result.id}`);
        setOpen(false);
        router.refresh();
        return;
      } else if (savedLessonId && manualResponse) {
        const targetQuestionCount =
          quizDepth === "compact" ? 5 : quizDepth === "full" ? 15 : undefined;
        await post("/api/analyze", {
          lessonId: savedLessonId,
          provider,
          exam,
          response: manualResponse,
          targetQuestionCount,
        });
        id = savedLessonId;
      } else id = await ingest();
      if (!id) return;
      rememberTheme();
      openCreated(`/study/${id}?mode=${skill}`);
      setOpen(false);
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "La création a échoué.",
      );
    } finally {
      setBusy(false);
      setGenerationStage("");
    }
  }

  if (!open) return null;
  const SkillIcon = labels[skill].icon;
  const examLabel =
    exam === "tcf"
      ? "TCF Canada"
      : exam === "tef"
        ? "TEF Canada"
        : "Français général";
  const speakingExamLabel = examLabel;
  const speakingTaskLabel =
    exam === "tcf"
      ? task === "task1"
        ? "Tâche 1 · Entretien dirigé"
        : task === "task2"
          ? "Tâche 2 · Interaction"
          : "Tâche 3 · Opinion argumentée"
      : exam === "tef"
        ? task === "sectionA"
          ? "Section A · Demande d’informations"
          : "Section B · Convaincre"
        : task === "dialogue"
          ? "Dialogue naturel"
          : "Monologue d’opinion";
  const isReadingExam =
    skill === "reading" && source === "ai" && readingOptions.format === "exam";
  const isFullReadingExam = isReadingExam && readingOptions.scope === "full";
  const isCompetencyExam =
    skill !== "reading" &&
    source === "ai" &&
    exam !== "general" &&
    (examFormat || skill === "listening");
  const isFullExam =
    isFullReadingExam ||
    (isCompetencyExam && (skill !== "listening" || listeningScope === "full"));
  const isSourceClip =
    skill === "listening" &&
    source === "rfi" &&
    useSourceClip &&
    exam !== "general";
  // The one field is the whole of the content step: nothing is left to check before creating.
  const lastStep = oneField && !isSourceClip ? 2 : 3;
  const writingTaskLabel =
    exam === "tcf"
      ? (
          {
            task1: "Tâche 1 · Message court",
            task2: "Tâche 2 · Récit ou compte rendu",
            task3: "Tâche 3 · Opinion argumentée",
          } as Record<string, string>
        )[task]
      : exam === "tef"
        ? (
            {
              sectionA: "Section A · Suite d’un article",
              sectionB: "Section B · Point de vue argumenté",
            } as Record<string, string>
          )[task]
        : (
            {
              opinion: "Opinion argumentée",
              email: "Courriel",
              summary: "Synthèse",
            } as Record<string, string>
          )[task];
  const sourceLabel =
    source === "ai"
      ? "Génération IA"
      : sources.find((item) => item.id === source)?.title ||
        (source === "text" ? "Texte importé" : "Document importé");
  const providerLabel = (
    {
      manual: "Compte web · échange manuel",
      "gemini-cli": "Gemini CLI",
      "codex-cli": "Codex CLI",
      gemini: "Gemini",
      anthropic: "Claude",
      openai: "OpenAI",
      openrouter: "OpenRouter",
    } as Record<string, string>
  )[provider];
  const scopeLabel = {
    short: "Série courte",
    medium: "Série mixte",
    targeted: "Entraînement ciblé",
    full: "Examen complet",
  }[readingOptions.scope];
  const questionCount =
    quizDepth === "compact"
      ? 5
      : quizDepth === "full"
        ? 15
        : skill === "reading" && source === "ai"
          ? ({ standard: 6, long: 9, intense: 12 } as Record<string, number>)[
              length
            ]
          : null;
  // A link lesson's count is a ceiling: a short source carries fewer questions than the setting asks.
  const countIsCeiling = questionsAlways && source !== "ai";
  const countLabel = (count: number) => (countIsCeiling ? `Jusqu’à ${count} questions` : `${count} questions`);
  const choices: SummaryChoice[] = [
    {
      label: "Parcours",
      value: examLabel,
      detail: "Type de consignes et de questions",
      icon: Target,
    },
    {
      label: "Source",
      value: sourceLabel,
      detail:
        source === "ai"
          ? providerLabel
          : source === "upload"
            ? file?.name
            : source === "text"
              ? `${text.trim().split(/\s+/).filter(Boolean).length} mots fournis`
              : "Document choisi à l’étape précédente",
      icon:
        source === "ai"
          ? Sparkles
          : source === "upload"
            ? Upload
            : source === "youtube" || source === "website"
              ? Link2
              : FileText,
      step: 1,
    },
  ];
  if (isSourceClip) {
    choices.push(
      {
        label: "Format",
        value: "Extrait RFI · entraînement",
        detail: `De ${clipStart} à ${clipEnd} secondes · deux questions sur l’audio choisi`,
        icon: Headphones,
      },
      {
        label: "Bilan",
        value: "Correction et preuves dans l’extrait",
        detail: "Une série courte ne permet pas d’estimer un niveau global",
        icon: ListChecks,
      },
    );
  } else if (isCompetencyExam) {
    choices.push(
      {
        label: "Format",
        value:
          skill === "listening" && listeningScope === "short"
            ? "Série courte · 12 questions"
            : "Examen complet",
        detail: "Supports autonomes et consignes propres à l'examen",
        icon: ListChecks,
      },
      {
        label: "Session et bilan",
        value:
          skill === "listening"
            ? `${listeningScope === "full" ? (exam === "tcf" ? 39 : 40) : 12} questions · ${listeningScope === "short" ? 15 : exam === "tcf" ? 35 : 40} min`
            : skill === "writing"
              ? `${exam === "tcf" ? 3 : 2} tâches · 60 min`
              : `${exam === "tcf" ? 3 : 2} tâches · ${exam === "tcf" ? 12 : 15} min`,
        detail: "CECR et NCLC estimés · correction à la fin",
        icon: Timer,
      },
    );
  } else if (isReadingExam) {
    const plan = makeBlueprint({
      exam: exam === "tef" ? "tef" : "tcf",
      level: "B1",
      theme: "Résumé",
      instructions: "",
      scope: readingOptions.scope,
      focus: readingOptions.focus,
    });
    const count = plan.reduce((sum, unit) => sum + unit.count, 0);
    choices.push(
      {
        label: "Format de lecture",
        value: `Format examen · ${scopeLabel}`,
        detail:
          readingOptions.scope === "targeted"
            ? taskLabels[readingOptions.focus]
            : "Documents autonomes et tâches variées",
        icon: BookOpen,
      },
      {
        label: "Questions et session",
        value: `${count} questions${readingOptions.scope === "full" ? " · 60 min" : ""}`,
        detail: "Pratique ou simulation à choisir après création",
        icon: ListChecks,
      },
    );
  } else if (skill === "reading") {
    choices.push(
      {
        label: "Format de lecture",
        value: source === "ai" ? "Lecture approfondie" : "Étude du document",
        detail:
          source === "ai"
            ? (
                {
                  standard: "500–700 mots",
                  long: "750–950 mots",
                  intense: "950–1200 mots",
                } as Record<string, string>
              )[length]
            : "Lecture en contexte et exploration des mots",
        icon: BookOpen,
      },
      {
        label: "Quiz",
        value:
          quiz || source === "ai"
            ? questionCount
              ? countLabel(questionCount)
              : "Questions adaptées au document"
            : "Sans analyse ni quiz",
        detail:
          quiz || source === "ai"
            ? "Preuves dans le texte et explication des choix"
            : "Le document reste disponible pour la lecture",
        icon: ListChecks,
      },
    );
  } else if (skill === "listening") {
    choices.push(
      {
        label: "Format",
        value: "Compréhension orale",
        detail: "Audio et transcription disponibles selon la source",
        icon: Headphones,
      },
      {
        label: "Quiz",
        value: quiz
          ? questionCount
            ? countLabel(questionCount)
            : "Questions adaptées au document"
          : "Écoute sans quiz",
        detail: quiz
          ? "Analyse du document et pièges expliqués"
          : "Travaillez librement avec le document",
        icon: ListChecks,
      },
    );
  } else if (skill === "writing") {
    choices.push(
      {
        label: "Épreuve choisie",
        value: writingTaskLabel || task,
        detail: "Consigne adaptée au parcours sélectionné",
        icon: PenLine,
      },
      {
        label: "Travail prévu",
        value: "Rédaction et correction",
        detail: "Correction détaillée après votre réponse",
        icon: ListChecks,
      },
    );
  } else {
    choices.push(
      {
        label: "Épreuve choisie",
        value: speakingTaskLabel,
        detail: "Situation, rôles et objectifs adaptés",
        icon: Mic,
      },
      {
        label: "Session",
        value: "Simulation orale",
        detail: "Temps de préparation et de parole selon l’épreuve",
        icon: Timer,
      },
    );
  }
  const summaryTopic =
    source === "ai"
      ? skill === "listening" && listeningScope === "short" && useTheme
        ? theme
        : isCompetencyExam ||
            (isReadingExam && (isFullReadingExam || !useTheme))
          ? "Sujet surprise · inventé librement à chaque création"
          : useTheme
            ? theme
            : "Sujet surprise · inventé librement à chaque création"
      : source === "upload"
        ? file?.name || "Fichier importé"
        : source === "text"
          ? title || text.trim().slice(0, 240)
          : url;
  return (
    <div
      className={`lesson-creator-backdrop ${studioStyles.backdrop}`}
      role="presentation"
      onMouseDown={(event) =>
        !busy && event.target === event.currentTarget && setOpen(false)
      }
    >
      <section
        className={`lesson-creator ${wizardStyles.wizard} ${studioStyles.glassStudio}`}
        ref={dialogRef}
        tabIndex={-1}
        data-skill={skill}
        style={{ "--wizard-accent": skillColors[skill] } as React.CSSProperties}
        role="dialog"
        aria-modal="true"
        aria-labelledby="lesson-creator-title"
      >
        <header className="lesson-creator-head">
          <div className="row">
            <span className="creator-icon">
              <SkillIcon size={20} />
            </span>
            <div>
              <span className="eyebrow">L’ATELIER · CRÉER UNE LEÇON</span>
              <h2 id="lesson-creator-title">{labels[skill].creatorTitle}</h2>
              <p className={wizardStyles.subtitle}>
                Un objectif, des supports adaptés, une séance prête à pratiquer.
              </p>
            </div>
          </div>
          <button
            className="icon-button"
            aria-label="Fermer"
            disabled={busy}
            onClick={() => setOpen(false)}
          >
            <X size={19} />
          </button>
        </header>
        <div className={studioStyles.studio}>
          <aside
            className={studioStyles.rail}
            aria-label="Choisir une compétence"
          >
            <span className={studioStyles.railLabel}>VOTRE COMPÉTENCE</span>
            <div className={studioStyles.skills}>
              {(Object.keys(labels) as LessonSkill[]).map((id) => {
                const Icon = labels[id].icon;
                return (
                  <button
                    type="button"
                    key={id}
                    aria-label={labels[id].title}
                    aria-pressed={skill === id}
                    disabled={busy}
                    style={
                      {
                        "--choice-accent": skillColors[id],
                      } as React.CSSProperties
                    }
                    onClick={() => selectSkill(id)}
                  >
                    <Icon size={20} />
                    <span>
                      {
                        {
                          listening: "Écoute",
                          reading: "Lecture",
                          writing: "Écriture",
                          speaking: "Oral",
                        }[id]
                      }
                    </span>
                  </button>
                );
              })}
            </div>
            <span className={studioStyles.railLabel}>VOTRE PARCOURS</span>
            <nav
              className={`${wizardStyles.steps} ${studioStyles.steps}`}
              aria-label="Étapes de création"
            >
              {[
                {
                  title: "Format",
                  detail: "Compétence et source",
                  icon: Layers,
                },
                {
                  title: "Contenu",
                  detail: "Votre séance sur mesure",
                  icon: SlidersHorizontal,
                },
                {
                  title: "Création",
                  detail: "Vérifier et lancer",
                  icon: Sparkles,
                },
              ].filter((_, index) => lastStep === 3 || index < 2).map(({ title: stepTitle, detail, icon: Icon }, index) => (
                <button
                  type="button"
                  key={stepTitle}
                  disabled={busy || index + 1 > step}
                  aria-current={step === index + 1 ? "step" : undefined}
                  data-complete={index + 1 < step}
                  onClick={() => setStep(index + 1)}
                >
                  <span
                    className={`${wizardStyles.stepIcon} ${studioStyles.stepIcon}`}
                  >
                    {index + 1 < step ? (
                      <Check size={19} />
                    ) : (
                      <Icon size={19} />
                    )}
                  </span>
                  <span>
                    <small>ÉTAPE {index + 1}</small>
                    <b>{stepTitle}</b>
                    <em>{detail}</em>
                  </span>
                </button>
              ))}
            </nav>
          </aside>
          <div className="lesson-creator-body" ref={bodyRef}>
            {plannerActivity && (
              <aside
                className={wizardStyles.plannerContext}
                aria-label="Activité du planificateur"
              >
                <CalendarDays size={22} />
                <div>
                  <small>PRÉPARÉ DEPUIS VOTRE PROGRAMME</small>
                  <b>{plannerActivity}</b>
                  <p>
                    L’objectif et le résultat attendu sont repris ci-dessous.
                    Vous pouvez adapter le format.
                    {skill === "listening" &&
                      source === "ai" &&
                      " Les audios créés suivent cet objectif ; pour étudier le reportage cité, choisissez une source et fournissez son lien."}
                    {skill === "listening" &&
                      source !== "ai" &&
                      " Ajoutez le lien ou le fichier du support à écouter."}
                  </p>
                </div>
              </aside>
            )}
            {step === 1 && (
              <div className="creator-section">
                <div>
                  <span className="eyebrow">SOURCE</span>
                  <h3>Votre point de départ.</h3>
                  <p className={wizardStyles.subtitle}>
                    Créez un support sur mesure ou partez de ce qui vous
                    intéresse.
                  </p>
                </div>
                <div className="creator-source-grid">
                  {sources.map(
                    ({ id, title: sourceTitle, detail, icon: Icon }) => (
                      <button
                        key={id}
                        aria-pressed={id === "link" ? source !== "ai" : source === id}
                        className={(id === "link" ? source !== "ai" : source === id) ? "active" : ""}
                        onClick={() => setSource(id === "link" ? (source === "ai" ? sourceFor(url || text, file) : source) : id)}
                      >
                        <Icon size={19} />
                        <span>
                          <b>{sourceTitle}</b>
                          <small>{detail}</small>
                        </span>
                        {(id === "link" ? source !== "ai" : source === id) && <Check size={15} />}
                      </button>
                    ),
                  )}
                </div>
              </div>
            )}
            {step === 2 && (
              <div className="creator-section creator-content-step">
                <div className="creator-step-intro">
                  <div>
                    <span className="eyebrow">PERSONNALISER LE CONTENU</span>
                    <h3>À quoi doit ressembler cette séance ?</h3>
                    <p>
                      Chaque choix modifie la longueur, le vocabulaire, les
                      questions et la correction.
                    </p>
                  </div>
                  <span className="creator-context-badge">
                    {labels[skill].title}
                  </span>
                </div>
                {skill !== "reading" &&
                  source === "ai" &&
                  exam !== "general" && (
                    <section
                      className="creator-choice-section"
                      style={{ gridTemplateColumns: "minmax(0,1fr)" }}
                    >
                      <div className="creator-choice-label">
                        <b>Format de la séance</b>
                        <small>
                          Choisissez un entraînement ou une épreuve complète.
                        </small>
                      </div>
                      <div className={wizardStyles.formatChoices}>
                        {skill === "listening"
                          ? (["short", "full"] as const).map((scope) => (
                              <button
                                key={scope}
                                className={
                                  listeningScope === scope ? "active" : ""
                                }
                                aria-pressed={listeningScope === scope}
                                onClick={() => setListeningScope(scope)}
                              >
                                <Timer size={23} />
                                <b>
                                  {scope === "full"
                                    ? "Examen complet"
                                    : "Série courte"}
                                </b>
                                <small>
                                  {scope === "full"
                                    ? `${exam === "tcf" ? 39 : 40} questions · ${exam === "tcf" ? 35 : 40} min · niveaux progressifs`
                                    : "12 questions · pratique avec audios variés"}
                                </small>
                              </button>
                            ))
                          : [false, true].map((full) => (
                              <button
                                key={String(full)}
                                className={examFormat === full ? "active" : ""}
                                aria-pressed={examFormat === full}
                                onClick={() => setExamFormat(full)}
                              >
                                <Target size={23} />
                                <b>
                                  {full
                                    ? "Examen complet"
                                    : "Entraînement ciblé"}
                                </b>
                                <small>
                                  {full
                                    ? `${exam === "tcf" ? 3 : 2} tâches · toutes les étapes et bilan`
                                    : "Une tâche, un niveau et un sujet au choix"}
                                </small>
                              </button>
                            ))}
                      </div>
                    </section>
                  )}
                {skill === "listening" &&
                  source === "rfi" &&
                  exam !== "general" && (
                    <section className="creator-choice-section">
                      <div className="creator-choice-label">
                        <b>Format d’écoute</b>
                        <small>
                          Choisissez un extrait qui contient un échange ou un
                          sujet complet.
                        </small>
                      </div>
                      <div className={wizardStyles.formatChoices}>
                        {[false, true].map((clip) => (
                          <button
                            key={String(clip)}
                            className={useSourceClip === clip ? "active" : ""}
                            aria-pressed={useSourceClip === clip}
                            onClick={() => setUseSourceClip(clip)}
                          >
                            <Headphones size={23} />
                            <b>
                              {clip
                                ? "Extrait · questions d’examen"
                                : "Étude du journal"}
                            </b>
                            <small>
                              {clip
                                ? "Deux questions sur l’audio sélectionné, écoute unique en simulation"
                                : "Transcription, vocabulaire et quiz du document"}
                            </small>
                          </button>
                        ))}
                      </div>
                      {useSourceClip && (
                        <>
                          <div className={examStyles.options}>
                            <label className="field">
                              <span>Début · secondes</span>
                              <input
                                type="number"
                                min={0}
                                max={3600}
                                value={clipStart}
                                onChange={(e) =>
                                  setClipStart(Number(e.target.value))
                                }
                              />
                            </label>
                            <label className="field">
                              <span>Fin · secondes</span>
                              <input
                                type="number"
                                min={1}
                                max={3780}
                                value={clipEnd}
                                onChange={(e) =>
                                  setClipEnd(Number(e.target.value))
                                }
                              />
                            </label>
                          </div>
                          <p className="notice">
                            De 1 à 180 secondes. Les questions utilisent la
                            transcription de cet extrait audio. Un extrait sert
                            à s’entraîner ; un examen complet couvre plusieurs
                            types de supports et niveaux.
                          </p>
                        </>
                      )}
                    </section>
                  )}
                {!isFullExam && (
                  <section className="creator-choice-section">
                    <div className="creator-choice-label">
                      <b>
                        {isReadingExam
                          ? "Niveau d’entraînement"
                          : "Niveau visé"}
                      </b>
                      <small>
                        Le texte reste accessible, avec un léger défi au-dessus
                        de ce niveau.
                      </small>
                    </div>
                    <div className="creator-level-options">
                      {["A1", "A2", "B1", "B2", "C1", "C2"].map((value) => (
                        <button
                          key={value}
                          aria-pressed={level === value}
                          className={level === value ? "active" : ""}
                          onClick={() => setLevel(value)}
                        >
                          <span
                            className={wizardStyles.levelBars}
                            aria-hidden="true"
                          >
                            {[1, 2, 3, 4, 5, 6].map((n) => (
                              <i
                                key={n}
                                data-filled={
                                  n <=
                                  ["A1", "A2", "B1", "B2", "C1", "C2"].indexOf(
                                    value,
                                  ) +
                                    1
                                }
                              />
                            ))}
                          </span>
                          <b>{value}</b>
                          <small>
                            {value <= "A2"
                              ? "Fondations"
                              : value <= "B2"
                                ? "Autonome"
                                : "Avancé"}
                          </small>
                        </button>
                      ))}
                    </div>
                  </section>
                )}
                <section className="creator-choice-section">
                  <div className="creator-choice-label">
                    <b>Parcours</b>
                    <small>
                      Choisissez le type de consigne et la logique des
                      questions.
                    </small>
                  </div>
                  <div className="creator-exam-options">
                    {[
                      [
                        "tcf",
                        "TCF Canada",
                        skill === "speaking"
                          ? "3 tâches orales : entretien, interaction et opinion"
                          : skill === "listening"
                            ? "39 QCM · 35 min · compréhension orale progressive"
                            : skill === "writing"
                              ? "Messages, récits et comparaison de points de vue"
                              : "Documents variés et preuves précises dans le texte",
                      ],
                      [
                        "tef",
                        "TEF Canada",
                        skill === "speaking"
                          ? "2 jeux de rôle : obtenir des renseignements, convaincre"
                          : skill === "listening"
                            ? "40 QCM · 40 min · annonces, conversations, chroniques…"
                            : skill === "writing"
                              ? "Suite d’un article et défense d’un point de vue"
                              : "Situations réalistes et compréhension fonctionnelle",
                      ],
                      [
                        "general",
                        "Français général",
                        skill === "listening"
                          ? "Questions adaptées au niveau et au document, sans format d’examen"
                          : "Progression libre sans contrainte d’examen",
                      ],
                    ].map(([value, label, detail]) => (
                      <button
                        key={value}
                        aria-pressed={exam === value}
                        className={exam === value ? "active" : ""}
                        onClick={() => {
                          setExam(value);
                          if (
                            value === "general" &&
                            skill === "listening" &&
                            source === "ai"
                          )
                            setSource("rfi");
                          setReadingOptions((v) => ({
                            ...v,
                            format: value === "general" ? "passage" : v.format,
                            focus: "everyday",
                          }));
                          const nextTask =
                            skill === "writing"
                              ? plannerWritingTask(value, instructions)
                              : skill === "speaking" && plannerActivity
                                ? plannerSpeakingTask(value, instructions)
                                : value === "tef"
                                  ? "sectionA"
                                  : value === "tcf"
                                    ? "task2"
                                    : skill === "speaking"
                                      ? "dialogue"
                                      : "opinion";
                          setTask(nextTask);
                        }}
                      >
                        <span>
                          {value === "general" ? (
                            <Globe2 size={20} />
                          ) : (
                            <GraduationCap size={20} />
                          )}
                        </span>
                        <b>{label}</b>
                        <small>{detail}</small>
                      </button>
                    ))}
                  </div>
                </section>
                {skill === "reading" && source === "ai" && (
                  <section
                    className="creator-choice-section"
                    style={{ gridTemplateColumns: "minmax(0, 1fr)" }}
                  >
                    <ReadingExamOptions
                      value={readingOptions}
                      onChange={(value) => {
                        setReadingOptions(value);
                        setManualPrompt("");
                        setManualResponse("");
                      }}
                      exam={exam}
                      disabled={busy}
                    />
                  </section>
                )}
                {skill === "reading" &&
                  source === "ai" &&
                  readingOptions.format === "passage" && (
                    <section className="creator-choice-section">
                      <div className="creator-choice-label">
                        <b>Profondeur de lecture</b>
                        <small>
                          Une lecture plus longue permet davantage d’inférences
                          et de vocabulaire.
                        </small>
                      </div>
                      <div className="creator-length-options">
                        {[
                          [
                            "standard",
                            "Essentielle",
                            "500–700 mots · quiz de compréhension",
                          ],
                          [
                            "long",
                            "Approfondie",
                            "750–950 mots · analyse dense",
                          ],
                          [
                            "intense",
                            "Immersion",
                            "950–1200 mots · défi avancé",
                          ],
                        ].map(([value, label, detail]) => (
                          <button
                            key={value}
                            aria-pressed={length === value}
                            className={length === value ? "active" : ""}
                            onClick={() => setLength(value)}
                          >
                            <BookOpen size={21} />
                            <b>{label}</b>
                            <small>{detail}</small>
                          </button>
                        ))}
                      </div>
                    </section>
                  )}
                {skill === "writing" && !isCompetencyExam && (
                  <section className="creator-choice-section">
                    <div className="creator-choice-label">
                      <b>Type d’exercice</b>
                      <small>
                        La consigne, la longueur et les critères de correction
                        s’adaptent automatiquement.
                      </small>
                    </div>
                    <WritingTaskOptions
                      exam={exam}
                      value={task}
                      onChange={setTask}
                    />
                  </section>
                )}
                {skill === "speaking" && !isCompetencyExam && (
                  <section className="creator-choice-section">
                    <div className="creator-choice-label">
                      <b>Type d’épreuve orale</b>
                      <small>
                        La consigne, les rôles et les critères d’évaluation
                        s’adaptent à l’examen.
                      </small>
                    </div>
                    <div className="creator-task-options">
                      {(exam === "tcf"
                        ? [
                            [
                              "task1",
                              "Tâche 1",
                              "Entretien dirigé · se présenter et répondre à l’examinateur (2 min, sans préparation)",
                            ],
                            [
                              "task2",
                              "Tâche 2",
                              "Interaction · obtenir des renseignements (2 min de préparation, 3 min 30 d’échange)",
                            ],
                            [
                              "task3",
                              "Tâche 3",
                              "Point de vue argumenté (4 min 30, sans préparation)",
                            ],
                          ]
                        : exam === "tef"
                          ? [
                              [
                                "sectionA",
                                "Section A",
                                "Obtenir des renseignements au téléphone (5 min)",
                              ],
                              [
                                "sectionB",
                                "Section B",
                                "Défendre une proposition et convaincre (10 min)",
                              ],
                            ]
                          : [
                              [
                                "dialogue",
                                "Dialogue naturel",
                                "Échange spontané avec interlocuteur",
                              ],
                              [
                                "opinion",
                                "Monologue argumenté",
                                "Présentation et défense d’idées",
                              ],
                            ]
                      ).map(([value, label, detail]) => (
                        <button
                          key={value}
                          aria-pressed={task === value}
                          className={task === value ? "active" : ""}
                          onClick={() => {
                            setTask(value);

                            setAiThemes([]);
                          }}
                        >
                          <Mic size={21} />
                          <b>{label}</b>
                          <small>{detail}</small>
                        </button>
                      ))}
                    </div>
                  </section>
                )}
                {instructions && (
                  <label className="field">
                    <span>
                      <CalendarDays size={16} />{" "}
                      {isReadingExam
                        ? "Objectif de votre programme · adaptable"
                        : "Consigne de votre programme"}
                    </span>
                    <textarea
                      value={instructions}
                      onChange={(event) => setInstructions(event.target.value)}
                      rows={4}
                    />
                    {isReadingExam && (
                      <small className="muted">
                        Cet objectif sera adapté au format choisi : des
                        documents originaux et des questions propres à l’examen.
                        Une publication citée reste une référence, pas un
                        article importé. Le thème reste facultatif ; sans
                        sélection, les sujets seront variés.
                      </small>
                    )}
                  </label>
                )}
                {source === "ai" &&
                  !isFullExam &&
                  (!isCompetencyExam || skill === "listening") && (
                    <label className="generation-toggle">
                      <input
                        type="checkbox"
                        checked={useTheme}
                        onChange={(event) => setUseTheme(event.target.checked)}
                      />
                      <span>
                        <Globe2 size={18} />
                        <span>
                          <b>Choisir un thème · facultatif</b>
                          <small>
                            Sans sélection, l’IA invente un sujet original hors
                            des thèmes prédéfinis.
                          </small>
                        </span>
                      </span>
                    </label>
                  )}
                {isFullExam && (
                  <p className="notice">
                    Comme à l’examen : plusieurs niveaux de difficulté et des
                    thèmes variés. Aucun niveau ni thème unique à sélectionner.
                  </p>
                )}
                {source === "ai" &&
                  !isFullExam &&
                  (!isCompetencyExam || skill === "listening") &&
                  useTheme && (
                    <section className="theme-studio">
                      <div className="row between">
                        <div>
                          <span className="eyebrow">THÈME</span>
                          <h3>
                            {skill === "speaking"
                              ? "Choisissez un sujet du format d’examen"
                              : "Choisissez une situation utile"}
                          </h3>
                          {skill === "speaking" && (
                            <p className="small muted">
                              Les propositions suivent l’objectif de l’épreuve
                              sélectionnée : entretien, interaction ou
                              argumentation.
                            </p>
                          )}
                        </div>
                        <button
                          className="button small"
                          disabled={themeBusy || provider === "manual"}
                          onClick={() => void generateThemes()}
                        >
                          <WandSparkles size={14} />
                          {themeBusy ? "Recherche…" : "Proposer avec l’IA"}
                        </button>
                      </div>
                      <label className="field">
                        <span>
                          {skill === "speaking"
                            ? "Sujet ou situation d’examen"
                            : "Thème ou objectif personnalisé"}
                        </span>
                        <input
                          value={theme}
                          onChange={(e) => setTheme(e.target.value)}
                          onBlur={(e) => rememberRecentTheme(e.target.value)}
                          placeholder="Ex. demander un changement d’horaire au travail…"
                        />
                      </label>
                      <div className="theme-group">
                        <small>Thèmes fréquents</small>
                        <div>
                          {(skill === "speaking"
                            ? speakingThemes(exam, task)
                            : commonThemes[skill]
                          ).map((item) => (
                            <button
                              key={item}
                              className={theme === item ? "active" : ""}
                              onClick={() => selectTheme(item)}
                            >
                              {item}
                            </button>
                          ))}
                        </div>
                      </div>
                      {aiThemes.length > 0 && (
                        <div className="theme-group ai">
                          <small>Suggestions de l’IA</small>
                          <div>
                            {aiThemes.map((item) => (
                              <button
                                key={item}
                                className={theme === item ? "active" : ""}
                                onClick={() => selectTheme(item)}
                              >
                                {item}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      {recentThemes.length > 0 && (
                        <div className="theme-group recent">
                          <small>Sujets récents</small>
                          <div>
                            {recentThemes.slice(0, 5).map((item) => (
                              <button
                                key={item}
                                onClick={() => selectTheme(item)}
                              >
                                {item}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </section>
                  )}
                {oneField && (
                  <SourceField
                    value={source === "rfi" || source === "youtube" || source === "website" ? url : text}
                    onValue={changeField}
                    file={file}
                    onFile={changeFile}
                  />
                )}
                {!oneField &&
                  (source === "rfi" ||
                  source === "youtube" ||
                  source === "website") && (
                  <label className="field source-url-field">
                    <span>
                      {source === "website"
                        ? "Lien de l’article"
                        : "Lien de la source"}
                    </span>
                    <div className="input-with-icon">
                      <Link2 size={17} />
                      <input
                        type="url"
                        value={url}
                        onChange={(e) => setUrl(e.target.value)}
                        placeholder={
                          source === "rfi"
                            ? "https://www.rfi.fr/…"
                            : source === "youtube"
                              ? "https://www.youtube.com/watch?v=…"
                              : "https://exemple.fr/article…"
                        }
                      />
                    </div>
                    <small>
                      {source === "website"
                        ? "Le texte principal et ses paragraphes seront extraits. Les pages protégées ou sans article ne peuvent pas être importées."
                        : "Le titre, la transcription et l’audio disponibles seront récupérés."}
                    </small>
                  </label>
                )}
                {!oneField && source === "upload" && (
                  <>
                    <label className={`audio-drop ${file ? "ready" : ""}`}>
                      <FileAudio size={25} />
                      <span>
                        <b>{file?.name || "Choisir un fichier audio"}</b>
                        <small>
                          {file
                            ? `${(file.size / 1024 / 1024).toFixed(1)} Mo`
                            : "MP3, WAV ou M4A · 25 Mo maximum"}
                        </small>
                      </span>
                      <input
                        type="file"
                        accept=".mp3,.wav,.m4a"
                        onChange={(e) => setFile(e.target.files?.[0] || null)}
                      />
                    </label>
                    <label className="field">
                      Transcription <em>facultative</em>
                      <textarea
                        rows={5}
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        placeholder="Laissez vide pour la transcrire automatiquement."
                      />
                    </label>
                  </>
                )}
                {!oneField && source === "text" && (
                  <>
                    <label className="field">
                      Titre <em>facultatif</em>
                      <input
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                      />
                    </label>
                    <label className="field">
                      Texte français
                      <textarea
                        rows={9}
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        placeholder="Collez le texte complet ici…"
                      />
                    </label>
                  </>
                )}
                {skill !== "writing" &&
                  skill !== "speaking" &&
                  !isCompetencyExam &&
                  !isSourceClip &&
                  !(
                    skill === "reading" &&
                    source === "ai" &&
                    readingOptions.format === "exam"
                  ) && (
                    <>
                      {!questionsAlways && (<label className="generation-toggle">
                        <input
                          type="checkbox"
                          checked={
                            skill === "reading" && source === "ai" ? true : quiz
                          }
                          disabled={skill === "reading" && source === "ai"}
                          onChange={(e) => setQuiz(e.target.checked)}
                        />
                        <span>
                          <Sparkles size={18} />
                          <span>
                            <b>Analyse et quiz complets</b>
                            <small>
                              Vocabulaire enrichi, connecteurs, QCM
                              chronologiques et pièges expliqués
                            </small>
                          </span>
                        </span>
                      </label>)}
                      {(quiz || (skill === "reading" && source === "ai")) && (
                        <div className="field" style={{ marginTop: "0.5rem" }}>
                          <span>Profondeur du quiz</span>
                          <ChipRow label="Profondeur du quiz">
                            <Chip selected={quizDepth === "auto"} onClick={() => setQuizDepth("auto")}>
                              Adaptée à la durée
                            </Chip>
                            <Chip selected={quizDepth === "compact"} onClick={() => setQuizDepth("compact")}>
                              {countIsCeiling ? "Rapide (jusqu’à 5 QCM)" : "Rapide (5 QCM)"}
                            </Chip>
                            <Chip selected={quizDepth === "full"} onClick={() => setQuizDepth("full")}>
                              {countIsCeiling ? "Approfondi (jusqu’à 15 QCM)" : "Approfondi (15 QCM)"}
                            </Chip>
                          </ChipRow>
                        </div>
                      )}
                    </>
                  )}
                <ErrorMessage message={error} />
                {skill === "reading" &&
                  source === "ai" &&
                  readingOptions.format === "exam" &&
                  !busy && (
                    <button
                      className="revision-text-button"
                      type="button"
                      onClick={() => {
                        examGeneration.reset();
                        setManualPrompt("");
                        setManualResponse("");
                        setError("");
                      }}
                    >
                      Préparer une nouvelle série
                    </button>
                  )}
              </div>
            )}
            {step === 3 && (
              <div className="creator-section creator-review">
                <CreationSummary
                  title={labels[skill].title}
                  level={level}
                  progressive={isFullExam}
                  choices={choices}
                  topic={summaryTopic}
                  instructions={instructions}
                  onEdit={setStep}
                  disabled={busy}
                />
                {skill === "reading" &&
                  source === "ai" &&
                  readingOptions.format === "exam" && (
                    <p className="small" role="status">
                      {examGeneration.progress
                        ? `Questions vérifiées : ${examGeneration.progress.questionsCompleted}/${examGeneration.progress.questionsTotal} · unités de lecture : ${examGeneration.progress.completed}/${examGeneration.progress.total}. `
                        : ""}
                      Documents variés · quatre choix · survol et menu des mots
                      disponibles · pratique ou simulation après création.
                    </p>
                  )}
                {busy && (
                  <div className="creator-generation-status">
                    <LoaderCircle className="spin" size={18} />
                    <span>
                      <b>{generationStage}</b>
                      <small>
                        La fenêtre restera ouverte jusqu’à ce que la leçon soit
                        enregistrée.
                      </small>
                    </span>
                  </div>
                )}
                {manualPrompt && (
                  <ManualExchange
                    prompt={manualPrompt}
                    response={manualResponse}
                    setResponse={setManualResponse}
                  />
                )}
                <ErrorMessage message={error} />
              </div>
            )}
          </div>
        </div>
        <footer className="lesson-creator-footer">
          <span className={wizardStyles.footerContext}>
            <SkillIcon size={16} /> {labels[skill].title}
            <small>{step}/{lastStep}</small>
          </span>
          <button
            className="button"
            disabled={busy}
            onClick={() => (step === 1 ? setOpen(false) : setStep(step - 1))}
          >
            {step > 1 && <ChevronLeft size={16} />}{" "}
            {step === 1 ? "Annuler" : "Retour"}
          </button>
          {step < lastStep ? (
            <button
              className="button primary"
              disabled={step === 2 && !sourceReady}
              onClick={() => setStep(step + 1)}
            >
              Continuer <ChevronRight size={16} />
            </button>
          ) : (
            <button
              className="button primary"
              disabled={
                busy || !ready || (!!manualPrompt && !manualResponse.trim()) || (lastStep === 2 && !sourceReady)
              }
              onClick={create}
            >
              {busy ? (
                <>
                  <LoaderCircle className="spin" size={16} /> Création en cours…
                </>
              ) : manualPrompt ? (
                skill === "reading" && readingOptions.format === "exam" ? (
                  "Valider ce lot et continuer"
                ) : (
                  "Valider et enregistrer"
                )
              ) : (
                "Créer la leçon"
              )}
            </button>
          )}
        </footer>
      </section>
    </div>
  );
}
