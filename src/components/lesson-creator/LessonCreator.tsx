"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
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
} from "lucide-react";
import { ErrorMessage, ManualExchange, post } from "@/components/ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import { getLearningPreferences } from "@/components/settings/LearningPreferences";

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

export default function LessonCreator() {
  const router = useRouter();
  const { provider, ready } = useAIProvider();
  const [open, setOpen] = useState(false);
  const [skill, setSkill] = useState<LessonSkill>("listening");
  const [step, setStep] = useState(1);
  const [source, setSource] = useState<Source>("rfi");
  const [level, setLevel] = useState(
    () => getLearningPreferences().defaultLevel,
  );
  const [exam, setExam] = useState("tcf");
  const [length, setLength] = useState("standard");
  const [task, setTask] = useState("task2");
  const [theme, setTheme] = useState("vie quotidienne au Canada");
  const [instructions, setInstructions] = useState("");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [quiz, setQuiz] = useState(true);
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
    const listener = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          skill?: LessonSkill;
          theme?: string;
          instructions?: string;
          level?: string;
          exam?: string;
          step?: number;
        }>
      ).detail;
      const next = detail?.skill || "listening";
      const nextExam =
        detail?.exam || (next === "speaking" ? "tcf" : undefined);
      const nextTask =
        next === "speaking" ? defaultSpeakingTask(nextExam || exam) : "";
      setSkill(next);
      setInstructions(detail?.instructions || "");
      setTheme(
        detail?.theme ||
          (next === "speaking"
            ? speakingThemes(nextExam || exam, nextTask)[0]
            : commonThemes[next][0]),
      );
      setTitle(detail?.theme?.split(".")[0] || "");
      setAiThemes([]);
      if (detail?.level) setLevel(detail.level);
      if (nextExam) {
        setExam(nextExam);
        setTask(
          nextExam === "tef"
            ? "sectionA"
            : next === "speaking"
              ? "task2"
              : "task1",
        );
      } else if (next === "speaking") setTask(nextTask);
      setUrl("");
      setText("");
      setFile(null);
      setSource(
        next === "listening" ? "rfi" : next === "reading" ? "ai" : "ai",
      );
      setStep(detail?.step === 2 ? 2 : 1);
      setError("");
      setManualPrompt("");
      setManualResponse("");
      setSavedLessonId("");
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
    if (!open) return;
    const close = (event: KeyboardEvent) =>
      event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);

  const sourceReady = useMemo(() => {
    if (source === "ai") return theme.trim().length >= 2;
    if (source === "rfi" || source === "youtube" || source === "website")
      return url.trim().length > 5;
    if (source === "upload") return !!file;
    return text.trim().length > 20;
  }, [source, theme, url, file, text]);

  const sources: {
    id: Source;
    title: string;
    detail: string;
    icon: typeof Headphones;
  }[] =
    skill === "listening"
      ? [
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

  function selectSkill(next: LessonSkill) {
    setSkill(next);
    setSource(next === "listening" ? "rfi" : "ai");
    setError("");
    setManualPrompt("");
    setSavedLessonId("");
    if (next === "speaking") {
      const nextTask = defaultSpeakingTask(exam);
      setTask(nextTask);
      setTheme(speakingThemes(exam, nextTask)[0]);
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
    if (source !== "ai") return;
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
      if (skill === "reading" && source === "ai") {
        setGenerationStage("Rédaction du texte et création du quiz…");
        const questionCount =
          quizDepth === "compact" ? 5 : quizDepth === "full" ? 15 : undefined;
        const result = await post("/api/reading/generate", {
          level,
          theme,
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
          theme,
          instructions,
          provider,
          response: manualResponse || undefined,
        });
        if (result.prompt) {
          setManualPrompt(result.prompt);
          return;
        }
        rememberTheme();
        router.push(`/writing?prompt=${result.id}`);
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
            theme,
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
        router.push(`/speaking?mode=lesson&promptId=${result.id}`);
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
      router.push(`/study/${id}?mode=${skill}`);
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
  return (
    <div
      className="lesson-creator-backdrop"
      role="presentation"
      onMouseDown={(event) =>
        event.target === event.currentTarget && setOpen(false)
      }
    >
      <section
        className="lesson-creator"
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
              <span className="eyebrow">CRÉATEUR DE LEÇON</span>
              <h2 id="lesson-creator-title">{labels[skill].creatorTitle}</h2>
            </div>
          </div>
          <button
            className="icon-button"
            aria-label="Fermer"
            onClick={() => setOpen(false)}
          >
            <X size={19} />
          </button>
        </header>
        <div className="creator-progress">
          {[1, 2, 3].map((number) => (
            <div key={number} className={number <= step ? "active" : ""}>
              <span>{number < step ? <Check size={14} /> : number}</span>
              <b>
                {number === 1
                  ? "Format"
                  : number === 2
                    ? "Contenu"
                    : "Création"}
              </b>
            </div>
          ))}
        </div>
        <div className="lesson-creator-body">
          {step === 1 && (
            <div className="creator-section">
              <div>
                <span className="eyebrow">COMPÉTENCE</span>
                <h3>Que voulez-vous travailler ?</h3>
              </div>
              <div className="creator-skill-grid">
                {(Object.keys(labels) as LessonSkill[]).map((id) => {
                  const Icon = labels[id].icon;
                  return (
                    <button
                      key={id}
                      className={skill === id ? "active" : ""}
                      onClick={() => selectSkill(id)}
                    >
                      <Icon size={20} />
                      <span>
                        <b>{labels[id].title}</b>
                        <small>
                          {id === "listening"
                            ? "Audio et transcription"
                            : id === "reading"
                              ? "Texte et compréhension"
                              : "Consigne et correction"}
                        </small>
                      </span>
                    </button>
                  );
                })}
              </div>
              <div>
                <span className="eyebrow">SOURCE</span>
                <h3>Comment commencer ?</h3>
              </div>
              <div className="creator-source-grid">
                {sources.map(
                  ({ id, title: sourceTitle, detail, icon: Icon }) => (
                    <button
                      key={id}
                      className={source === id ? "active" : ""}
                      onClick={() => setSource(id)}
                    >
                      <Icon size={19} />
                      <span>
                        <b>{sourceTitle}</b>
                        <small>{detail}</small>
                      </span>
                      {source === id && <Check size={15} />}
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
              <section className="creator-choice-section">
                <div className="creator-choice-label">
                  <b>Niveau visé</b>
                  <small>
                    Le texte reste accessible, avec un léger défi au-dessus de
                    ce niveau.
                  </small>
                </div>
                <div className="creator-level-options">
                  {["A1", "A2", "B1", "B2", "C1", "C2"].map((value) => (
                    <button
                      key={value}
                      className={level === value ? "active" : ""}
                      onClick={() => setLevel(value)}
                    >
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
              <section className="creator-choice-section">
                <div className="creator-choice-label">
                  <b>Parcours</b>
                  <small>
                    Choisissez le type de consigne et la logique des questions.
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
                          : "Questions rapides, preuves précises et pièges plausibles",
                    ],
                    [
                      "tef",
                      "TEF Canada",
                      skill === "speaking"
                        ? "2 jeux de rôle : obtenir des renseignements, convaincre"
                        : skill === "listening"
                          ? "40 QCM · 40 min · annonces, conversations, chroniques…"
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
                      className={exam === value ? "active" : ""}
                      onClick={() => {
                        setExam(value);
                        const nextTask =
                          value === "tef"
                            ? "sectionA"
                            : value === "tcf"
                              ? "task2"
                              : skill === "speaking"
                                ? "dialogue"
                                : "opinion";
                        setTask(nextTask);
                        if (skill === "speaking")
                          setTheme(speakingThemes(value, nextTask)[0]);
                      }}
                    >
                      <span>
                        {exam === value ? <Check size={15} /> : <span />}
                      </span>
                      <b>{label}</b>
                      <small>{detail}</small>
                    </button>
                  ))}
                </div>
              </section>
              {skill === "reading" && source === "ai" && (
                <section className="creator-choice-section">
                  <div className="creator-choice-label">
                    <b>Profondeur de lecture</b>
                    <small>
                      Une lecture plus longue permet davantage d’inférences et
                      de vocabulaire.
                    </small>
                  </div>
                  <div className="creator-length-options">
                    {[
                      ["standard", "Essentielle", "500–700 mots · 5 questions"],
                      ["long", "Approfondie", "750–950 mots · analyse dense"],
                      ["intense", "Immersion", "950–1200 mots · défi avancé"],
                    ].map(([value, label, detail]) => (
                      <button
                        key={value}
                        className={length === value ? "active" : ""}
                        onClick={() => setLength(value)}
                      >
                        <b>{label}</b>
                        <small>{detail}</small>
                      </button>
                    ))}
                  </div>
                </section>
              )}
              {skill === "writing" && (
                <section className="creator-choice-section">
                  <div className="creator-choice-label">
                    <b>Type d’exercice</b>
                    <small>
                      La consigne, la longueur et les critères de correction
                      s’adaptent automatiquement.
                    </small>
                  </div>
                  <div className="creator-task-options">
                    {(exam === "tcf"
                      ? [
                          ["task1", "Tâche 1", "Message court et précis"],
                          [
                            "task2",
                            "Tâche 2",
                            "Récit ou compte rendu structuré",
                          ],
                          ["task3", "Tâche 3", "Opinion argumentée"],
                        ]
                      : exam === "tef"
                        ? [
                            [
                              "sectionA",
                              "Section A",
                              "Compléter un article ou un fait divers",
                            ],
                            [
                              "sectionB",
                              "Section B",
                              "Défendre un point de vue",
                            ],
                          ]
                        : [
                            ["opinion", "Opinion", "Argumenter clairement"],
                            [
                              "email",
                              "Courriel",
                              "Écrire avec le bon registre",
                            ],
                            [
                              "summary",
                              "Synthèse",
                              "Organiser plusieurs idées",
                            ],
                          ]
                    ).map(([value, label, detail]) => (
                      <button
                        key={value}
                        className={task === value ? "active" : ""}
                        onClick={() => setTask(value)}
                      >
                        <b>{label}</b>
                        <small>{detail}</small>
                      </button>
                    ))}
                  </div>
                </section>
              )}
              {skill === "speaking" && (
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
                        className={task === value ? "active" : ""}
                        onClick={() => {
                          setTask(value);
                          setTheme(speakingThemes(exam, value)[0]);
                          setAiThemes([]);
                        }}
                      >
                        <b>{label}</b>
                        <small>{detail}</small>
                      </button>
                    ))}
                  </div>
                </section>
              )}
              {instructions && (
                <label className="field">
                  <span>Consigne de votre programme</span>
                  <textarea
                    value={instructions}
                    onChange={(event) => setInstructions(event.target.value)}
                    rows={4}
                  />
                </label>
              )}
              {source === "ai" && (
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
                          <button key={item} onClick={() => selectTheme(item)}>
                            {item}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              )}
              {(source === "rfi" ||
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
              {source === "upload" && (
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
              {source === "text" && (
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
              <ErrorMessage message={error} />
            </div>
          )}
          {step === 3 && (
            <div className="creator-section creator-review">
              <div className="creator-summary">
                <span className="creator-icon">
                  <Sparkles size={22} />
                </span>
                <div className="creator-summary-content">
                  <span className="eyebrow">PRÊT À CRÉER</span>
                  <h3>
                    {labels[skill].title} · {level}
                  </h3>
                  {skill === "speaking" ? (
                    <div className="creator-summary-meta">
                      <div>
                        <small>Examen / parcours</small>
                        <b>{speakingExamLabel}</b>
                      </div>
                      <div>
                        <small>Épreuve sélectionnée</small>
                        <b>{speakingTaskLabel}</b>
                      </div>
                      <div>
                        <small>Niveau visé</small>
                        <b>{level}</b>
                      </div>
                      <div className="creator-summary-topic">
                        <small>Sujet</small>
                        <b>
                          {source === "ai"
                            ? theme
                            : source === "upload"
                              ? file?.name
                              : source === "text"
                                ? title || "Texte importé"
                                : url}
                        </b>
                      </div>
                    </div>
                  ) : skill === "listening" ? (
                    <div className="creator-summary-meta">
                      <div>
                        <small>Examen / parcours</small>
                        <b>{examLabel}</b>
                      </div>
                      <div>
                        <small>Format de cette leçon</small>
                        <b>
                          {quiz
                            ? `Quiz d’écoute · ${quizDepth === "full" ? "15" : quizDepth === "compact" ? "5" : "adaptatif"} QCM`
                            : "Écoute sans quiz"}
                        </b>
                      </div>
                      <div>
                        <small>Niveau visé</small>
                        <b>{level}</b>
                      </div>
                      <div className="creator-summary-topic">
                        <small>Document</small>
                        <b>
                          {source === "rfi"
                            ? "Article RFI · titre et transcription récupérés à l’import"
                            : source === "upload"
                              ? file?.name || "Audio importé"
                              : source === "text"
                                ? title || "Transcription importée"
                                : theme}
                        </b>
                      </div>
                    </div>
                  ) : (
                    <p>
                      {source === "ai"
                        ? theme
                        : source === "upload"
                          ? file?.name
                          : source === "text"
                            ? title || "Texte importé"
                            : url}
                    </p>
                  )}
                </div>
              </div>
              {skill !== "writing" && skill !== "speaking" && (
                <>
                  <label className="generation-toggle">
                    <input
                      type="checkbox"
                      checked={quiz}
                      onChange={(e) => setQuiz(e.target.checked)}
                    />
                    <span>
                      <Sparkles size={18} />
                      <span>
                        <b>Analyse et quiz complets</b>
                        <small>
                          Vocabulaire enrichi, connecteurs, QCM chronologiques
                          et pièges expliqués
                        </small>
                      </span>
                    </span>
                  </label>
                  {quiz && (
                    <div className="field" style={{ marginTop: "0.5rem" }}>
                      <span>Profondeur du quiz</span>
                      <div className="segmented">
                        <button
                          type="button"
                          className={quizDepth === "auto" ? "active" : ""}
                          onClick={() => setQuizDepth("auto")}
                        >
                          Adaptée à la durée
                        </button>
                        <button
                          type="button"
                          className={quizDepth === "compact" ? "active" : ""}
                          onClick={() => setQuizDepth("compact")}
                        >
                          Rapide (5 QCM)
                        </button>
                        <button
                          type="button"
                          className={quizDepth === "full" ? "active" : ""}
                          onClick={() => setQuizDepth("full")}
                        >
                          Approfondi (15 QCM)
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
              <div className="creator-output-list">
                <span>
                  <Check size={15} /> Contenu structuré et calibré au niveau{" "}
                  {level}
                </span>
                <span>
                  <Check size={15} /> Minuteur de préparation et d’expression
                </span>
                <span>
                  <Check size={15} />{" "}
                  {skill === "speaking"
                    ? `Simulation ${speakingExamLabel} · ${speakingTaskLabel}`
                    : skill === "writing"
                      ? "Correction détaillée après votre réponse"
                      : "Quiz avec preuve et analyse des pièges"}
                </span>
              </div>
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
        <footer className="lesson-creator-footer">
          <button
            className="button"
            onClick={() => (step === 1 ? setOpen(false) : setStep(step - 1))}
          >
            {step > 1 && <ChevronLeft size={16} />}{" "}
            {step === 1 ? "Annuler" : "Retour"}
          </button>
          {step < 3 ? (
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
                busy || !ready || (!!manualPrompt && !manualResponse.trim())
              }
              onClick={create}
            >
              {busy ? (
                <>
                  <LoaderCircle className="spin" size={16} /> Création en cours…
                </>
              ) : manualPrompt ? (
                "Valider et enregistrer"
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
