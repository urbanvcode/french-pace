"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";


import VisualSelect from "@/components/ui/VisualSelect";
import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  Volume2,
  VolumeX,
  Sparkles,
  RefreshCw,
  Plus,
  Trash2,
  MessageSquare,
  Globe,
  CheckCircle2,
  ChevronRight,
  Send,
  Sliders,
  History,
  Info,
  Layers,
  Languages,
  X,
  Lightbulb,
  MoreHorizontal,
  Square,
  PanelLeftClose,
  PanelLeftOpen,
  PenLine,
  AlertTriangle,
  Target,
  Coffee,
  Plane,
  BriefcaseBusiness,
  Utensils,
  Newspaper,
  Home,
  Heart,
  Shuffle,
  MapPin,
  WandSparkles,
} from "lucide-react";
import styles from "./ConversationWorkspace.module.css";
import VoiceRecorder from "./VoiceRecorder";
import SpeakingAudioMenu from "./SpeakingAudioMenu";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import {
  playFrenchAudio,
  stopFrenchAudio,
  getPersonaFromVoice,
  subscribeAudioSettings,
  getAudioSettings,
  saveAudioSettings,
  computeWordIndexAtTime,
  estimateFrenchSpeechDuration,
  RECORDING_STATE_EVENT,
  SPEED_OPTIONS,
} from "@/lib/audioSettings";
import { useAIProvider } from "@/lib/use-ai-provider";

export interface UserCorrection {
  original: string;
  betterWay: string;
  explanation: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  translation?: string;
  durationSec?: number;
  wpm?: number;
  fillerWords?: string[];
  connectors?: string[];
  tip?: string;
  correction?: UserCorrection;
  suggestedReplies?: string[];
  suggestedReplyTranslations?: string[];
  suggestedReplyTags?: string[][];
  continuationTopics?: string[];
  coachActions?: Array<{ label: string; intent: string }>;
  createdAt: number;
}

export interface ConversationSession {
  id: string;
  title: string;
  topic: string;
  level: string;
  createdAt: number;
  messages: ChatMessage[];
}

export interface GuidedConversationLesson {
  promptId: string;
  title: string;
  scenario: string;
  taskType: string;
  level: string;
  tips: string[];
  continuationTopics?: string[];
  coachActions?: Array<{ label: string; intent: string }>;
  responseStructure?: Array<{ step: string; purpose: string }>;
  openingLine?: string;
  openingSuggestions?: PracticeSuggestion[];
}

type SpeakingTaskMode =
  "free" | "interview" | "information" | "persuasion" | "opinion";
type PracticeSuggestion = { french: string; english?: string; tags?: string[] };

function getSpeakingTaskMode(taskType?: string): SpeakingTaskMode {
  const task = (taskType || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (task.includes("section b")) return "persuasion";
  if (task.includes("tache 3") || task.includes("opinion")) return "opinion";
  if (task.includes("section a") || task.includes("tache 2"))
    return "information";
  if (task.includes("tache 1")) return "interview";
  return "free";
}

const SUGGESTION_TAG_LABELS: Record<string, string> = {
  reponse_directe: "Réponse directe",
  exemple_concret: "Exemple concret",
  opinion_nuancee: "Opinion nuancée",
  question_precise: "Question précise",
  question_relance: "Relance",
  argument: "Argument",
  repondre_objection: "Répondre à une objection",
  transition: "Transition",
  detail: "Précision",
  conclusion: "Conclusion",
  cloture_politesse: "Clôture polie",
};

function defaultSuggestionTags(mode: SpeakingTaskMode): string[][] {
  const byMode: Record<SpeakingTaskMode, string[][]> = {
    free: [
      ["reponse_directe"],
      ["exemple_concret"],
      ["opinion_nuancee", "question_relance"],
    ],
    interview: [
      ["reponse_directe"],
      ["exemple_concret"],
      ["detail", "transition"],
    ],
    information: [
      ["question_precise"],
      ["detail", "question_relance"],
      ["cloture_politesse"],
    ],
    persuasion: [
      ["argument"],
      ["repondre_objection", "exemple_concret"],
      ["conclusion"],
    ],
    opinion: [
      ["argument"],
      ["exemple_concret", "transition"],
      ["opinion_nuancee", "conclusion"],
    ],
  };
  return byMode[mode];
}

function defaultResponseStructure(mode: SpeakingTaskMode) {
  if (mode === "opinion")
    return [
      {
        step: "Présenter votre position",
        purpose: "Répondez clairement à la question et annoncez votre avis.",
      },
      {
        step: "Développer une raison",
        purpose:
          "Expliquez le bénéfice ou la cause qui soutient votre opinion.",
      },
      {
        step: "Donner un exemple précis",
        purpose:
          "Illustrez l'idée avec une expérience ou une situation concrète.",
      },
      {
        step: "Ajouter une nuance",
        purpose:
          "Reconnaissez une limite ou un autre point de vue et répondez-y.",
      },
      {
        step: "Conclure votre réponse",
        purpose: "Résumez votre position sans répéter tout le paragraphe.",
      },
    ];
  if (mode === "persuasion")
    return [
      {
        step: "Relier votre idée à son besoin",
        purpose:
          "Montrez que vous avez compris ce qui compte pour votre interlocuteur.",
      },
      {
        step: "Présenter un avantage",
        purpose:
          "Choisissez un bénéfice concret plutôt qu'une promesse générale.",
      },
      {
        step: "Appuyer avec un exemple",
        purpose:
          "Montrez comment la proposition fonctionnerait dans la pratique.",
      },
      {
        step: "Répondre à une réserve",
        purpose:
          "Reconnaissez l'objection puis proposez une adaptation ou un compromis.",
      },
      {
        step: "Proposer la prochaine étape",
        purpose: "Terminez par une invitation simple à décider ou à essayer.",
      },
    ];
  return [];
}

function buildLessonOpeningLine(
  lesson: Pick<GuidedConversationLesson, "title" | "scenario">,
  mode: SpeakingTaskMode,
) {
  const title = lesson.title.trim();
  if (mode === "interview")
    return `Pour commencer, pouvez-vous vous présenter et me parler de votre parcours, notamment de ce qui vous amène à ${title.toLowerCase()} ?`;
  if (mode === "information")
    return `Bonjour, vous m’appelez au sujet de « ${title} ». Pour que je vous renseigne utilement, qu’aimeriez-vous savoir en priorité ?`;
  if (mode === "persuasion")
    return `Salut ! Tu voulais me parler de « ${title} ». Explique-moi ce que tu proposes et pourquoi tu penses que cela pourrait me plaire.`;
  if (mode === "opinion")
    return `Vous allez donner votre avis sur « ${title} ». Quelle est votre position, et quel argument vous paraît le plus important ?`;
  return `Pour notre échange sur « ${title} », quel aspect aimeriez-vous aborder en premier ?`;
}

function buildLessonOpeningSuggestions(
  lesson: Pick<
    GuidedConversationLesson,
    "title" | "scenario" | "openingSuggestions"
  >,
  mode: SpeakingTaskMode,
): PracticeSuggestion[] {
  const generated = lesson.openingSuggestions?.filter(
    (item) => item.french.trim().length > 0,
  );
  if (generated?.length === 3) return generated;

  const context = `${lesson.title} ${lesson.scenario}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (mode === "information") {
    const questions: PracticeSuggestion[] = [];
    if (/loyer|prix|tarif|cout|budget|charge|frais/.test(context))
      questions.push({
        french:
          "Pourriez-vous me préciser le montant du loyer et les charges qui sont comprises ?",
        tags: ["question_precise", "detail"],
      });
    if (/transport|metro|bus|proximite|quartier|commerce|adresse/.test(context))
      questions.push({
        french:
          "Quels transports en commun et quels commerces se trouvent à proximité du logement ?",
        tags: ["question_precise", "detail"],
      });
    if (/disponib|date|bail|contrat|condition|caution|depot/.test(context))
      questions.push({
        french:
          "À partir de quelle date le logement est-il disponible et quelles sont les conditions du bail ?",
        tags: ["question_precise", "question_relance"],
      });
    if (/meuble|equipement|inclus/.test(context))
      questions.push({
        french:
          "Le logement est-il meublé, et quels équipements ou services sont inclus ?",
        tags: ["question_precise", "detail"],
      });
    if (/horaire|heure|jour|duree|planning|disponibil/.test(context))
      questions.push({
        french:
          "Quels jours et quels horaires sont possibles, et combien de temps faut-il prévoir ?",
        tags: ["question_precise", "detail"],
      });
    if (/inscription|formation|cours|atelier|programme/.test(context))
      questions.push({
        french:
          "Quel est le contenu du programme et comment faut-il procéder pour s’inscrire ?",
        tags: ["question_precise", "question_relance"],
      });
    if (/emploi|poste|travail|salaire|contrat|recrut/.test(context))
      questions.push({
        french:
          "Pourriez-vous m’en dire plus sur les responsabilités du poste et les conditions du contrat ?",
        tags: ["question_precise", "detail"],
      });
    if (questions.length < 3)
      questions.push({
        french: `Concernant « ${lesson.title} », pourriez-vous me préciser les principales conditions à connaître avant de prendre une décision ?`,
        tags: ["question_precise", "detail"],
      });
    if (questions.length < 3)
      questions.push({
        french:
          "Quelle serait la prochaine étape si je souhaite donner suite à cette annonce ?",
        tags: ["question_relance"],
      });
    return questions.slice(0, 3);
  }

  if (mode === "interview")
    return [
      {
        french:
          "Je m’appelle [votre prénom] et je viens de [votre ville ou pays]. En ce moment, je travaille ou j’étudie dans le domaine de [votre domaine].",
        tags: ["reponse_directe"],
      },
      {
        french:
          "Mon parcours m’a surtout appris à [compétence ou expérience]. J’aimerais maintenant continuer à progresser en français pour [votre objectif concret].",
        tags: ["exemple_concret", "detail"],
      },
      {
        french: `Ce qui m’amène à parler de « ${lesson.title} », c’est mon intérêt pour ce sujet et le lien avec mon projet actuel. Je peux vous expliquer ce qui m’a conduit à ce choix.`,
        tags: ["transition", "exemple_concret"],
      },
    ];

  if (mode === "persuasion")
    return [
      {
        french: `Je voudrais te proposer « ${lesson.title} », parce que cela pourrait vraiment nous être utile. On pourrait commencer simplement et choisir ensemble une option qui nous convient. Qu’en penses-tu ?`,
        tags: ["argument", "question_relance"],
      },
      {
        french: `Je comprends que tu puisses hésiter à propos de « ${lesson.title} ». Pourtant, l’avantage concret serait de pouvoir en profiter sans tout organiser d’un coup; on pourrait faire un essai court et décider ensuite.`,
        tags: ["repondre_objection", "argument"],
      },
      {
        french: `On pourrait adapter « ${lesson.title} » à tes contraintes : fixer un budget, choisir un moment pratique et partager les tâches. Comme ça, tu gardes de la flexibilité tout en profitant de l’idée. Est-ce que ce compromis te conviendrait ?`,
        tags: ["repondre_objection", "conclusion"],
      },
    ];

  if (mode === "opinion")
    return [
      {
        french: `À mon avis, « ${lesson.title} » présente un avantage important pour les personnes concernées. D’abord, cette question touche directement à leur quotidien et à leurs choix. Par exemple, une expérience concrète permettrait de voir les effets de cette situation. Il faut toutefois tenir compte des limites et des besoins différents de chacun. En définitive, je suis favorable à cette approche si elle reste bien encadrée.`,
        tags: ["argument", "conclusion"],
      },
      {
        french: `Je comprends les arguments des deux côtés, mais je penche plutôt pour une solution équilibrée concernant « ${lesson.title} ». Le principal bénéfice serait de répondre au besoin sans négliger les conséquences à long terme. On peut l’illustrer par une situation vécue ou observée dans son entourage. Cependant, cette solution doit être adaptée au contexte plutôt qu’appliquée de la même façon à tous. C’est pourquoi je privilégie une mise en place progressive.`,
        tags: ["opinion_nuancee", "exemple_concret"],
      },
      {
        french: `Pour ma part, je pense que le débat autour de « ${lesson.title} » dépend surtout de la manière dont on met cette idée en pratique. Elle peut apporter un réel progrès, notamment si elle facilite la vie quotidienne. En revanche, sans règles claires, certains risques pourraient apparaître. Il faudrait donc comparer les résultats et écouter les personnes concernées. Cette précaution me semble essentielle avant de généraliser la mesure.`,
        tags: ["opinion_nuancee", "transition", "conclusion"],
      },
    ];

  return [
    {
      french: `J’aimerais d’abord parler de « ${lesson.title} », surtout de la façon dont ce sujet se manifeste dans la vie quotidienne.`,
      tags: ["reponse_directe"],
    },
    {
      french: `Un exemple concret lié à « ${lesson.title} » me vient à l’esprit : je pourrais raconter ce que j’ai observé et ce que j’en ai retenu.`,
      tags: ["exemple_concret"],
    },
    {
      french: `Je pourrais aussi donner un avis plus nuancé sur « ${lesson.title} », en présentant un avantage, une limite et une question à approfondir.`,
      tags: ["opinion_nuancee", "question_relance"],
    },
  ];
}

const STORAGE_KEY = "frenchprep:speaking-sessions";
const DEFAULT_PERSONA_VOICE = "fr_FR-siwis-medium";

const CONVERSATION_TOPICS = [
  "Conversation libre (sans thème)",
  "Café & Vie Quotidienne",
  "Immigration & Installation au Canada",
  "Voyages, Cultures & Aventures",
  "Monde du Travail & Télétravail",
  "Gastronomie, Loisirs & Passions",
  "Actualités & Société",
];

const TOPIC_DETAILS = [
  {
    title: CONVERSATION_TOPICS[0],
    description: "Laissez la discussion suivre son cours.",
    icon: Shuffle,
  },
  {
    title: CONVERSATION_TOPICS[1],
    description: "Les habitudes, les rencontres et la vie de tous les jours.",
    icon: Coffee,
  },
  {
    title: CONVERSATION_TOPICS[2],
    description: "Le logement, les démarches et les nouveaux repères.",
    icon: Home,
  },
  {
    title: CONVERSATION_TOPICS[3],
    description: "Les découvertes, les cultures et les souvenirs de voyage.",
    icon: Plane,
  },
  {
    title: CONVERSATION_TOPICS[4],
    description: "La vie professionnelle, les projets et le télétravail.",
    icon: BriefcaseBusiness,
  },
  {
    title: CONVERSATION_TOPICS[5],
    description: "Les plaisirs, les passions et les bonnes adresses.",
    icon: Utensils,
  },
  {
    title: CONVERSATION_TOPICS[6],
    description: "Les idées, les médias et les sujets de société.",
    icon: Newspaper,
  },
];

const CEFR_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;

export default function FreeFlowConversation({
  targetLevel = "B2",
  guidedLesson,
  onConversationStarted,
  onConversationEnded,
}: {
  targetLevel?: string;
  guidedLesson?: GuidedConversationLesson;
  onConversationStarted?: () => void;
  onConversationEnded?: () => void;
}) {
  const { provider, setProvider } = useAIProvider();
  const taskMode = getSpeakingTaskMode(guidedLesson?.taskType);
  const sessionStorageKey = guidedLesson
    ? `${STORAGE_KEY}:lesson:${guidedLesson.promptId}`
    : STORAGE_KEY;
  const [mounted, setMounted] = useState(false);

  // Sessions state
  const [sessions, setSessions] = useState<ConversationSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>("");

  // Current session parameters
  const [level, setLevel] = useState<string>(
    guidedLesson?.level || targetLevel,
  );
  const [topic, setTopic] = useState<string>(
    guidedLesson?.title || CONVERSATION_TOPICS[0],
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  // Runtime states
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [isPlayingAudioId, setIsPlayingAudioId] = useState<string | null>(null);
  const [autoPlayReply, setAutoPlayReply] = useState(true);
  const [showEnglishTranslations, setShowEnglishTranslations] = useState(false);
  const [textInput, setTextInputState] = useState("");
  function setTextInput(value: string) {
    setTextInputState(value);
    if (activeSessionId) try {
      localStorage.setItem(`${sessionStorageKey}:input:${activeSessionId}`, value);
    } catch {}
  }
  const sessionWasStarted = useRef(false);
  useEffect(() => {
    if (!activeSessionId) return;
    // The first session starts after the page loads. Text typed before then stays: the saved
    // draft must not wipe it. Switching to another session shows that session's own draft.
    const firstSession = !sessionWasStarted.current;
    sessionWasStarted.current = true;
    try {
      localStorage.setItem(`${sessionStorageKey}:active`, activeSessionId);
      const saved = localStorage.getItem(`${sessionStorageKey}:input:${activeSessionId}`) || "";
      setTextInputState((typed) => (firstSession && typed ? typed : saved));
    } catch {}
  }, [activeSessionId, sessionStorageKey]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [practiceSuggestions, setPracticeSuggestions] = useState<
    PracticeSuggestion[]
  >([]);
  const [openPracticePrompt, setOpenPracticePrompt] = useState(
    "Parlez librement d’un souvenir, d’une opinion ou d’un exemple personnel lié à la question.",
  );
  const [isRefreshingSuggestions, setIsRefreshingSuggestions] = useState(false);
  const [autoSendVoice, setAutoSendVoice] = useState(false);
  const [audioSpeed, setAudioSpeed] = useState<number>(
    () => getAudioSettings().speed || 1.0,
  );
  const [correctionMode, setCorrectionMode] = useState(true);
  const [recordConversationActivity, setRecordConversationActivity] =
    useState(!!guidedLesson);
  const [showCoachPanel, setShowCoachPanel] = useState(!!guidedLesson);
  const [coachTips, setCoachTips] = useState<string[]>(
    () => guidedLesson?.tips ?? [],
  );
  const [responseStructure, setResponseStructure] = useState(() =>
    guidedLesson?.responseStructure?.length
      ? guidedLesson.responseStructure
      : defaultResponseStructure(taskMode),
  );
  const [coachActions, setCoachActions] = useState(
    () => guidedLesson?.coachActions ?? [],
  );
  const [showConversationOptions, setShowConversationOptions] = useState(false);
  const [conversationOptionsPosition, setConversationOptionsPosition] =
    useState<{ top: number; left: number } | null>(null);
  const conversationOptionsTriggerRef = useRef<HTMLButtonElement>(null);
  const [isRefreshingCoachTips, setIsRefreshingCoachTips] = useState(false);
  const [coachTipsError, setCoachTipsError] = useState<string | null>(null);
  const [latestCorrection, setLatestCorrection] =
    useState<UserCorrection | null>(null);
  const [continuationTopics, setContinuationTopics] = useState<string[]>(
    () => guidedLesson?.continuationTopics ?? [],
  );
  const [customIntentInput, setCustomIntentInput] = useState("");
  const [activeIntentLabel, setActiveIntentLabel] = useState<string | null>(
    null,
  );
  const [showChatboxGuide, setShowChatboxGuide] = useState(true);
  const [showVoiceDock, setShowVoiceDock] = useState(false);
  const [showHistoryPanel, setShowHistoryPanel] =
    useState<boolean>(!!guidedLesson);
  const [showTopicPicker, setShowTopicPicker] = useState(false);
  const [showNewConversationDialog, setShowNewConversationDialog] =
    useState(false);
  const [newConversationLevel, setNewConversationLevel] = useState(targetLevel);
  const [newConversationTopic, setNewConversationTopic] = useState(
    CONVERSATION_TOPICS[0],
  );
  const [generatedTopics, setGeneratedTopics] = useState<
    Array<{ title: string; description: string }>
  >([]);
  const [isGeneratingTopics, setIsGeneratingTopics] = useState(false);

  // Audio Karaoke Spotlight & Voice Synchronizer state
  const [activeAudioProgress, setActiveAudioProgress] = useState<{
    id: string;
    text: string;
    wordIndex: number;
    currentTime: number;
    duration: number;
  } | null>(null);
  const [isUserScrolledAway, setIsUserScrolledAway] = useState(false);
  const [karaokeEnabled, setKaraokeEnabled] = useState<boolean>(true);
  const [audioEngine, setAudioEngine] = useState<string>("piper");
  const isChatterbox = audioEngine === "chatterbox";
  const chatTimelineRef = useRef<HTMLDivElement>(null);
  const playbackTokenRef = useRef(0);

  const stopActiveAudioAndKaraoke = () => {
    playbackTokenRef.current++;
    stopFrenchAudio();
    setIsPlayingAudioId(null);
    setActiveAudioProgress(null);
    setIsUserScrolledAway(false);
  };

  // Resizable pane widths (persisted in localStorage)
  const [leftPaneWidth, setLeftPaneWidth] = useState<number>(240);
  const [rightPaneWidth, setRightPaneWidth] = useState<number>(340);
  const [isDraggingLeft, setIsDraggingLeft] = useState(false);
  const [isDraggingRight, setIsDraggingRight] = useState(false);
  const showConversationHistory = showHistoryPanel;
  const showConversationCoach = showCoachPanel;
  const historyPreferenceKey = guidedLesson
    ? "frenchprep:speaking:lesson-show-history"
    : "frenchprep:speaking:show-history";
  const coachPackStorageKey = guidedLesson
    ? `frenchprep:speaking:lesson-coach-tips:${guidedLesson.promptId}`
    : activeSessionId
      ? `${sessionStorageKey}:coach:${activeSessionId}`
      : null;
  const visibleSessions = guidedLesson
    ? sessions.filter((session) =>
        session.messages.some((message) => message.role === "user"),
      )
    : sessions;

  const toggleConversationOptions = () => {
    if (showConversationOptions) {
      setShowConversationOptions(false);
      return;
    }
    const rect = conversationOptionsTriggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const menuWidth = 210;
    const menuHeight = 48;
    setConversationOptionsPosition({
      left: Math.max(
        8,
        Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8),
      ),
      top:
        rect.bottom + menuHeight + 8 <= window.innerHeight
          ? rect.bottom + 8
          : Math.max(8, rect.top - menuHeight - 8),
    });
    setShowConversationOptions(true);
  };

  useEffect(() => {
    setMounted(true);
    try {
      const savedGuide = localStorage.getItem(
        "frenchprep:speaking:show-suggestions",
      );
      if (savedGuide !== null) setShowChatboxGuide(savedGuide === "true");
      const savedHistory = localStorage.getItem(historyPreferenceKey);
      if (savedHistory !== null) setShowHistoryPanel(savedHistory === "true");

      if (guidedLesson) {
        const savedCoachPack = localStorage.getItem(coachPackStorageKey!);
        if (savedCoachPack) {
          const parsedCoachPack: unknown = JSON.parse(savedCoachPack);
          if (Array.isArray(parsedCoachPack)) {
            if (parsedCoachPack.every((tip) => typeof tip === "string"))
              setCoachTips(parsedCoachPack);
          } else if (parsedCoachPack && typeof parsedCoachPack === "object") {
            const pack = parsedCoachPack as {
              tips?: unknown;
              continuationTopics?: unknown;
              coachActions?: unknown;
              responseStructure?: unknown;
            };
            if (Array.isArray(pack.tips))
              setCoachTips(
                pack.tips.filter(
                  (tip): tip is string => typeof tip === "string",
                ),
              );
            if (Array.isArray(pack.continuationTopics))
              setContinuationTopics(
                pack.continuationTopics.filter(
                  (tip): tip is string => typeof tip === "string",
                ),
              );
            if (Array.isArray(pack.coachActions))
              setCoachActions(
                pack.coachActions.filter(
                  (action): action is { label: string; intent: string } =>
                    !!action &&
                    typeof action === "object" &&
                    "label" in action &&
                    typeof action.label === "string" &&
                    "intent" in action &&
                    typeof action.intent === "string",
                ),
              );
            if (Array.isArray(pack.responseStructure))
              setResponseStructure(
                pack.responseStructure.filter(
                  (item): item is { step: string; purpose: string } =>
                    !!item &&
                    typeof item === "object" &&
                    "step" in item &&
                    typeof item.step === "string" &&
                    "purpose" in item &&
                    typeof item.purpose === "string",
                ),
              );
          }
        }
      }

      const savedLeft = localStorage.getItem("frenchprep:speaking:left-w");
      if (savedLeft) {
        const parsed = parseInt(savedLeft, 10);
        if (!isNaN(parsed))
          setLeftPaneWidth(Math.max(180, Math.min(380, parsed)));
      }

      const savedRight = localStorage.getItem("frenchprep:speaking:right-w");
      if (savedRight) {
        const parsed = parseInt(savedRight, 10);
        if (!isNaN(parsed))
          setRightPaneWidth(Math.max(300, Math.min(650, parsed)));
      }

      const audioSet = getAudioSettings();
      if (typeof audioSet.speed === "number") setAudioSpeed(audioSet.speed);
      if (typeof audioSet.karaokeEnabled === "boolean")
        setKaraokeEnabled(audioSet.karaokeEnabled);
      if (audioSet.engine) setAudioEngine(audioSet.engine);
    } catch {}

    const unsub = subscribeAudioSettings((s) => {
      if (typeof s.speed === "number") setAudioSpeed(s.speed);
      if (typeof s.karaokeEnabled === "boolean")
        setKaraokeEnabled(s.karaokeEnabled);
      if (s.engine) setAudioEngine(s.engine);
    });

    const onRecordingState = (e: Event) => {
      const detail = (e as CustomEvent<{ recording?: boolean }>).detail;
      if (detail?.recording) {
        stopActiveAudioAndKaraoke();
      }
    };
    window.addEventListener(RECORDING_STATE_EVENT, onRecordingState);

    return () => {
      unsub();
      window.removeEventListener(RECORDING_STATE_EVENT, onRecordingState);
      stopActiveAudioAndKaraoke();
    };
  }, []);

  useEffect(() => {
    if (!activeSessionId || guidedLesson) return;
    let restored = false;
    try {
      const storedCoachPack = localStorage.getItem(coachPackStorageKey || "");
      if (storedCoachPack) {
        const pack = JSON.parse(storedCoachPack) as {
          tips?: unknown;
          continuationTopics?: unknown;
          coachActions?: unknown;
          responseStructure?: unknown;
        };
        if (Array.isArray(pack.tips))
          setCoachTips(
            pack.tips.filter((tip): tip is string => typeof tip === "string"),
          );
        if (Array.isArray(pack.continuationTopics))
          setContinuationTopics(
            pack.continuationTopics.filter(
              (tip): tip is string => typeof tip === "string",
            ),
          );
        if (Array.isArray(pack.coachActions)) {
          setCoachActions(
            pack.coachActions.filter(
              (action): action is { label: string; intent: string } =>
                !!action &&
                typeof action === "object" &&
                "label" in action &&
                typeof action.label === "string" &&
                "intent" in action &&
                typeof action.intent === "string",
            ),
          );
        }
        if (Array.isArray(pack.responseStructure))
          setResponseStructure(
            pack.responseStructure.filter(
              (item): item is { step: string; purpose: string } =>
                !!item &&
                typeof item === "object" &&
                "step" in item &&
                typeof item.step === "string" &&
                "purpose" in item &&
                typeof item.purpose === "string",
            ),
          );
        restored = true;
      }
    } catch {}

    if (!restored) {
      const lastAssistant = messages.findLast(
        (message) => message.role === "assistant",
      );
      setCoachTips(lastAssistant?.tip ? [lastAssistant.tip] : []);
      setResponseStructure([]);
      setContinuationTopics(lastAssistant?.continuationTopics ?? []);
      setCoachActions(lastAssistant?.coachActions ?? []);
    }
  }, [activeSessionId]);

  const toggleKaraoke = () => {
    const next = !karaokeEnabled;
    setKaraokeEnabled(next);
    saveAudioSettings({ karaokeEnabled: next });
  };

  const handleStartDragLeft = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDraggingLeft(true);
    const startX = e.clientX;
    const startW = leftPaneWidth;

    const onMouseMove = (moveEvent: MouseEvent) => {
      const delta = moveEvent.clientX - startX;
      const newW = Math.max(180, Math.min(380, startW + delta));
      setLeftPaneWidth(newW);
      try {
        localStorage.setItem("frenchprep:speaking:left-w", String(newW));
      } catch {}
    };

    const onMouseUp = () => {
      setIsDraggingLeft(false);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  };

  const handleStartDragRight = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDraggingRight(true);
    const startX = e.clientX;
    const startW = rightPaneWidth;

    const onMouseMove = (moveEvent: MouseEvent) => {
      const delta = startX - moveEvent.clientX;
      const newW = Math.max(300, Math.min(650, startW + delta));
      setRightPaneWidth(newW);
      try {
        localStorage.setItem("frenchprep:speaking:right-w", String(newW));
      } catch {}
    };

    const onMouseUp = () => {
      setIsDraggingRight(false);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  };

  // Dynamic Persona (synced with selected audio voice: Céline, Vivienne, etc.)
  const [persona, setPersona] = useState(() =>
    getPersonaFromVoice(DEFAULT_PERSONA_VOICE),
  );

  useEffect(() => {
    setMounted(true);
    setPersona(getPersonaFromVoice());
    setAudioSpeed(getAudioSettings().speed || 1.0);
    const unsub = subscribeAudioSettings((s) => {
      setPersona(getPersonaFromVoice());
      setAudioSpeed(s.speed || 1.0);
    });
    return () => unsub();
  }, []);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Load sessions from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(sessionStorageKey);
      if (stored) {
        const parsed: ConversationSession[] = JSON.parse(stored);
        let unique = parsed.filter(
          (session, index, list) =>
            list.findIndex((item) => item.id === session.id) === index,
        );
        // Older guided lessons stored a generic greeting and generic replies.
        // Refresh only untouched sessions so existing practice history remains intact.
        if (guidedLesson) {
          const openingLine =
            guidedLesson.openingLine ||
            buildLessonOpeningLine(guidedLesson, taskMode);
          const openingSuggestions = buildLessonOpeningSuggestions(
            guidedLesson,
            taskMode,
          );
          unique = unique.map((session) => {
            if (session.messages.some((message) => message.role === "user"))
              return session;
            const openingIndex = session.messages.findIndex(
              (message) => message.role === "assistant",
            );
            if (openingIndex < 0) return session;

            const messages = [...session.messages];
            messages[openingIndex] = {
              ...messages[openingIndex],
              content: openingLine,
              suggestedReplies: openingSuggestions.map(
                (suggestion) => suggestion.french,
              ),
              suggestedReplyTranslations: openingSuggestions.map(
                (suggestion) => suggestion.english || "",
              ),
              suggestedReplyTags: openingSuggestions.map(
                (suggestion) => suggestion.tags || [],
              ),
            };
            return { ...session, messages };
          });
        }
        if (unique.length > 0) {
          setSessions(unique);
          localStorage.setItem(sessionStorageKey, JSON.stringify(unique));
          const selectedId = localStorage.getItem(`${sessionStorageKey}:active`);
          const first = unique.find((session) => session.id === selectedId) || unique[0];
          setActiveSessionId(first.id);
          setLevel(first.level || targetLevel);
          setTopic(first.topic || CONVERSATION_TOPICS[0]);
          setMessages(first.messages || []);
          return;
        }
      }
    } catch (e) {
      console.warn("Failed to load conversation sessions", e);
    }
    // Default initial session
    createNewSession(
      guidedLesson?.level || targetLevel,
      guidedLesson?.title || CONVERSATION_TOPICS[0],
    );
  }, []);

  // Save sessions to localStorage whenever messages change
  const saveSessionState = (
    updatedMessages: ChatMessage[],
    sessionTitle?: string,
  ) => {
    if (!activeSessionId) return;

    setSessions((prev) => {
      const updated = prev.map((s) => {
        if (s.id === activeSessionId) {
          const title =
            sessionTitle ||
            s.title ||
            updatedMessages
              .find((m) => m.role === "user")
              ?.content.slice(0, 32) + "..." ||
            `Conversation du ${new Date().toLocaleDateString("fr-FR")}`;

          return {
            ...s,
            title,
            level,
            topic,
            messages: updatedMessages,
          };
        }
        return s;
      });

      try {
        localStorage.setItem(sessionStorageKey, JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  const createNewSession = (initialLevel = level, initialTopic = topic) => {
    stopActiveAudioAndKaraoke();
    const newId = `session-${typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
    const lessonSuggestions = guidedLesson
      ? buildLessonOpeningSuggestions(guidedLesson, taskMode)
      : [];
    const guidedOpening = guidedLesson
      ? guidedLesson.openingLine ||
        buildLessonOpeningLine(guidedLesson, taskMode)
      : null;
    const initialMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      role: "assistant",
      content:
        guidedOpening ||
        (persona.gender === "female"
          ? initialTopic === CONVERSATION_TOPICS[0]
            ? `Bonjour ! Je m'appelle ${persona.name}. Ravie de discuter avec toi ! On peut parler de tout et de rien en toute liberté. Raconte-moi un peu : qu'as-tu fait de beau aujourd'hui ?`
            : `Bonjour ! Je m'appelle ${persona.name}. Parlons de « ${initialTopic} ». Qu'est-ce que ce sujet t'inspire particulièrement ?`
          : initialTopic === CONVERSATION_TOPICS[0]
            ? `Bonjour ! Je m'appelle ${persona.name}. Ravi de discuter avec toi ! On peut parler de tout et de rien en toute liberté. Raconte-moi un peu : qu'as-tu fait de beau aujourd'hui ?`
            : `Bonjour ! Je m'appelle ${persona.name}. Parlons de « ${initialTopic} ». Qu'est-ce que ce sujet t'inspire particulièrement ?`),
      translation: guidedLesson
        ? "Hello, you are starting a guided oral exam role-play."
        : initialTopic === CONVERSATION_TOPICS[0]
          ? `Hello! My name is ${persona.name}. Glad to chat with you! We can talk about anything freely. Tell me: what did you do today?`
          : `Hello! My name is ${persona.name}. Let's talk about "${initialTopic}". What comes to mind on this topic?`,
      suggestedReplies: guidedLesson
        ? lessonSuggestions.map((suggestion) => suggestion.french)
        : initialTopic === CONVERSATION_TOPICS[0]
          ? [
              "Bonjour ! J'ai passé une bonne journée, j'ai surtout travaillé et pris le temps de pratiquer mon français.",
              "Salut ! Rien de particulier aujourd'hui, je me repose et j'en profite pour discuter un peu.",
              "Bonjour ! C'était une journée bien remplie, mais je suis ravi d'échanger avec toi.",
            ]
          : [
              `Bonjour ! C'est un sujet très pertinent qui me tient particulièrement à cœur.`,
              `Salut ! J'ai pas mal d'idées sur ce thème, surtout par rapport à mon expérience récente.`,
              `Bonjour ! C'est une excellente question, j'ai plusieurs réflexions à partager là-dessus.`,
            ],
      suggestedReplyTranslations: guidedLesson
        ? lessonSuggestions.map((suggestion) => suggestion.english || "")
        : undefined,
      suggestedReplyTags: guidedLesson
        ? lessonSuggestions.map((suggestion) => suggestion.tags || [])
        : undefined,
      createdAt: Date.now(),
    };

    const newSession: ConversationSession = {
      id: newId,
      title: guidedLesson?.title || "Nouvelle conversation",
      level: initialLevel,
      topic: initialTopic,
      messages: [initialMsg],
      createdAt: Date.now(),
    };

    setSessions((prev) => {
      const next = [newSession, ...prev];
      try {
        localStorage.setItem(sessionStorageKey, JSON.stringify(next));
      } catch {}
      return next;
    });

    setActiveSessionId(newId);
    setLevel(initialLevel);
    setTopic(initialTopic);
    setMessages([initialMsg]);
    setCoachTips(guidedLesson?.tips ?? []);
    setCoachActions(guidedLesson?.coachActions ?? []);
    setContinuationTopics(guidedLesson?.continuationTopics ?? []);
    setCoachTipsError(null);
    setErrorMessage(null);
  };

  const switchSession = (session: ConversationSession) => {
    stopActiveAudioAndKaraoke();
    setActiveSessionId(session.id);
    setLevel(session.level || "B2");
    setTopic(session.topic || CONVERSATION_TOPICS[0]);
    setMessages(session.messages || []);
    setErrorMessage(null);
  };

  const deleteSession = (idToDelete: string, e: React.MouseEvent) => {
    e.stopPropagation();
    stopActiveAudioAndKaraoke();
    const remaining = sessions.filter((s) => s.id !== idToDelete);
    setSessions(remaining);
    try {
      localStorage.setItem(sessionStorageKey, JSON.stringify(remaining));
    } catch {}

    if (activeSessionId === idToDelete) {
      if (remaining.length > 0) {
        const nextActive = remaining[0];
        setActiveSessionId(nextActive.id);
        setLevel(nextActive.level || "B2");
        setTopic(nextActive.topic || CONVERSATION_TOPICS[0]);
        setMessages(nextActive.messages || []);
      } else {
        createNewSession();
      }
    }
  };

  useEffect(() => {
    const timeline = chatTimelineRef.current;
    timeline?.scrollTo({
      top: timeline.scrollHeight,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }, [messages, isAiThinking]);

  // Audio Playback with Real-Time Karaoke & Scroll Synchronization
  const handleToggleAudio = async (msgId: string, text: string) => {
    // 1. If clicking the currently playing audio, stop it completely
    if (isPlayingAudioId === msgId) {
      stopActiveAudioAndKaraoke();
      return;
    }

    // 2. Cleanly stop any existing playback before setting state for the new one
    stopActiveAudioAndKaraoke();
    const currentToken = playbackTokenRef.current;

    const currentSpeed = getAudioSettings().speed || audioSpeed || 1.0;
    const estDur = estimateFrenchSpeechDuration(text, currentSpeed);

    setIsPlayingAudioId(msgId);
    setIsUserScrolledAway(false);
    // Instant spotlight initialization: highlight word 0 immediately with estimated duration so karaoke never lags
    setActiveAudioProgress({
      id: msgId,
      text,
      wordIndex: 0,
      currentTime: 0,
      duration: estDur,
    });

    try {
      await playFrenchAudio(text, {
        source: { title: "Conversation libre" },
        speed: currentSpeed,
        onTimeUpdate: (currentTime, duration) => {
          if (currentToken !== playbackTokenRef.current) return;
          if (!karaokeEnabled) return;
          const wIdx = computeWordIndexAtTime(
            text,
            currentTime,
            duration,
            currentSpeed,
          );
          setActiveAudioProgress((prev) => {
            if (currentToken !== playbackTokenRef.current) return null;
            if (prev?.id === msgId && prev.wordIndex === wIdx) return prev;
            return {
              id: msgId,
              text,
              wordIndex: wIdx,
              currentTime,
              duration,
            };
          });
        },
        onEnded: () => {
          if (currentToken !== playbackTokenRef.current) return;
          stopActiveAudioAndKaraoke();
        },
        onError: () => {
          if (currentToken !== playbackTokenRef.current) return;
          stopActiveAudioAndKaraoke();
        },
      });
    } catch {
      if (currentToken === playbackTokenRef.current) {
        stopActiveAudioAndKaraoke();
      }
    }
  };

  // Auto-follow active spoken word during playback
  useEffect(() => {
    if (!activeAudioProgress || isUserScrolledAway || !karaokeEnabled) return;
    const container = chatTimelineRef.current;
    if (!container) return;

    const activeEl = container.querySelector('[data-active-karaoke="true"]');
    if (activeEl) {
      const elRect = activeEl.getBoundingClientRect();
      const contRect = container.getBoundingClientRect();
      if (
        elRect.top < contRect.top + 45 ||
        elRect.bottom > contRect.bottom - 45
      ) {
        activeEl.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
  }, [activeAudioProgress?.wordIndex, isUserScrolledAway, karaokeEnabled]);

  // Detect when user manually scrolls away from the currently spoken word
  const handleTimelineScroll = () => {
    if (!activeAudioProgress) return;
    const container = chatTimelineRef.current;
    if (!container) return;

    const activeEl = container.querySelector('[data-active-karaoke="true"]');
    if (!activeEl) return;

    const elRect = activeEl.getBoundingClientRect();
    const contRect = container.getBoundingClientRect();
    const isOutOfView =
      elRect.bottom < contRect.top - 50 || elRect.top > contRect.bottom + 50;

    if (isOutOfView && !isUserScrolledAway) {
      setIsUserScrolledAway(true);
    } else if (!isOutOfView && isUserScrolledAway) {
      setIsUserScrolledAway(false);
    }
  };

  // Re-synchronize chat view with active speech
  const handleSyncWithAudio = () => {
    setIsUserScrolledAway(false);
    const container = chatTimelineRef.current;
    const activeEl = container?.querySelector('[data-active-karaoke="true"]');
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  const refreshCoachTips = async () => {
    if (isRefreshingCoachTips) return;
    setIsRefreshingCoachTips(true);
    setCoachTipsError(null);
    try {
      const recentExchange = messages
        .slice(-8)
        .map(
          (message) =>
            `${message.role === "user" ? "APPRENANT" : persona.name}: ${message.content}`,
        )
        .join("\n");
      const response = await fetch("/api/speaking/coach-tips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: guidedLesson?.title || topic || "Conversation libre",
          scenario:
            guidedLesson?.scenario ||
            `Sujet de conversation : ${topic}. Échange récent : ${recentExchange || "La conversation n’a pas encore commencé."}`,
          taskType: guidedLesson?.taskType || "Conversation libre",
          level: guidedLesson?.level || level,
          topic,
          conversation: recentExchange,
          taskMode,
          provider,
        }),
      });
      const data = await response.json();
      if (
        !response.ok ||
        !Array.isArray(data.tips) ||
        !Array.isArray(data.continuationTopics) ||
        !Array.isArray(data.coachActions)
      ) {
        throw new Error(data.error || "Impossible d’actualiser les conseils.");
      }
      const nextTips = data.tips.filter(
        (tip: unknown): tip is string => typeof tip === "string",
      );
      if (nextTips.length !== 3) {
        throw new Error("Les conseils reçus sont incomplets. Réessayez.");
      }
      setCoachTips(nextTips);
      setContinuationTopics(data.continuationTopics);
      setCoachActions(data.coachActions);
      const nextResponseStructure = Array.isArray(data.responseStructure)
        ? data.responseStructure.filter(
            (item: unknown): item is { step: string; purpose: string } =>
              !!item &&
              typeof item === "object" &&
              "step" in item &&
              typeof item.step === "string" &&
              "purpose" in item &&
              typeof item.purpose === "string",
          )
        : [];
      setResponseStructure(nextResponseStructure);
      try {
        if (coachPackStorageKey) {
          localStorage.setItem(
            coachPackStorageKey,
            JSON.stringify({
              tips: nextTips,
              continuationTopics: data.continuationTopics,
              coachActions: data.coachActions,
              responseStructure: nextResponseStructure,
            }),
          );
        }
      } catch {}
    } catch (error) {
      setCoachTipsError(
        error instanceof Error
          ? error.message
          : "Impossible d’actualiser les conseils.",
      );
    } finally {
      setIsRefreshingCoachTips(false);
    }
  };

  const refreshSuggestions = async (
    customIntent?: string,
    intentLabel?: string,
  ) => {
    setIsRefreshingSuggestions(true);
    setErrorMessage(null);
    if (intentLabel) setActiveIntentLabel(intentLabel);
    try {
      const recentMessages = messages
        .slice(-8)
        .map(
          (message) =>
            `${message.role === "user" ? "APPRENANT" : persona.name}: ${message.content}`,
        )
        .join("\n");
      const taskBrief = guidedLesson
        ? `Épreuve : ${guidedLesson.taskType}\nSujet : ${guidedLesson.title}\nConsigne : ${guidedLesson.scenario}`
        : `Sujet de conversation : ${topic}`;
      const context = `${taskBrief}\n\nÉchange récent :\n${recentMessages || "Aucun tour n'a encore été échangé."}`;
      const response = await fetch("/api/speaking/suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          context: context || "Conversation générale en français.",
          level,
          taskMode,
          intent: customIntent,
          provider,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success)
        throw new Error(
          data.error || "Impossible de renouveler les suggestions.",
        );
      setPracticeSuggestions(
        data.suggestions.map(
          (suggestion: PracticeSuggestion, index: number) => ({
            ...suggestion,
            tags:
              Array.isArray(suggestion.tags) && suggestion.tags.length
                ? suggestion.tags
                : defaultSuggestionTags(taskMode)[index],
          }),
        ),
      );
      if (data.openPrompt) setOpenPracticePrompt(data.openPrompt);
      if (data.continuationTopics && data.continuationTopics.length > 0) {
        setContinuationTopics(data.continuationTopics);
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Impossible de renouveler les suggestions.",
      );
    } finally {
      setIsRefreshingSuggestions(false);
    }
  };

  const generateTopicIdeas = async () => {
    setIsGeneratingTopics(true);
    setErrorMessage(null);
    try {
      const response = await fetch("/api/speaking/suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "topics",
          context: `Sujets déjà proposés : ${[...CONVERSATION_TOPICS, ...generatedTopics.map((item) => item.title)].join(" ; ")}`,
          level: showNewConversationDialog ? newConversationLevel : level,
          provider,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success || !Array.isArray(data.topicIdeas)) {
        throw new Error(
          data.error || "Impossible de proposer de nouveaux thèmes.",
        );
      }
      setGeneratedTopics((current) =>
        [...data.topicIdeas, ...current].slice(0, 12),
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Impossible de proposer de nouveaux thèmes.",
      );
    } finally {
      setIsGeneratingTopics(false);
    }
  };

  const TopicChoices = ({
    value,
    onSelect,
  }: {
    value: string;
    onSelect: (topic: string) => void;
  }) => (
    <div className={styles.topicChoiceList}>
      {TOPIC_DETAILS.map(({ title, description, icon: Icon }) => (
        <button
          key={title}
          type="button"
          className={`${styles.topicChoice}${value === title ? ` ${styles.topicChoiceSelected}` : ""}`}
          onClick={() => onSelect(title)}
          aria-pressed={value === title}
        >
          <span className={styles.topicIcon}>
            <Icon size={16} />
          </span>
          <span className={styles.topicCopy}>
            <b>{title}</b>
            <small>{description}</small>
          </span>
          {value === title && (
            <CheckCircle2 size={16} className={styles.topicCheck} />
          )}
        </button>
      ))}
      {generatedTopics.length > 0 && (
        <div className={styles.generatedLabel}>
          <WandSparkles size={13} /> Idées personnalisées
        </div>
      )}
      {generatedTopics.map((item) => (
        <button
          key={item.title}
          type="button"
          className={`${styles.topicChoice}${value === item.title ? ` ${styles.topicChoiceSelected}` : ""}`}
          onClick={() => onSelect(item.title)}
          aria-pressed={value === item.title}
        >
          <span className={styles.topicIcon}>
            <Sparkles size={16} />
          </span>
          <span className={styles.topicCopy}>
            <b>{item.title}</b>
            <small>{item.description}</small>
          </span>
          {value === item.title && (
            <CheckCircle2 size={16} className={styles.topicCheck} />
          )}
        </button>
      ))}
      <button
        type="button"
        className={styles.topicGenerate}
        onClick={() => void generateTopicIdeas()}
        disabled={isGeneratingTopics}
      >
        <WandSparkles size={15} className={isGeneratingTopics ? "spin" : ""} />
        {isGeneratingTopics ? "Recherche d’idées…" : "Générer d’autres idées"}
      </button>
    </div>
  );

  // Turn submission handler (either from VoiceRecorder or text input)
  const processTurn = async (userText: string, audioSec = 0) => {
    const cleanText = userText.trim();
    if (!cleanText) return;
    setErrorMessage(null);

    // Stop previous audio and karaoke immediately when user sends a message / waiting for reply
    stopActiveAudioAndKaraoke();

    const userMsgId = `user-${Date.now()}`;
    const wordCount = cleanText.split(/\s+/).filter(Boolean).length;
    const computedWpm =
      audioSec > 0 ? Math.round((wordCount / audioSec) * 60) : 0;

    const userMessage: ChatMessage = {
      id: userMsgId,
      role: "user",
      content: cleanText,
      durationSec: audioSec,
      wpm: computedWpm,
      createdAt: Date.now(),
    };

    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setTextInput("");
    setIsAiThinking(true);
    onConversationStarted?.();

    try {
      const historyPayload = messages.map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const res = await fetch("/api/speaking/conversation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: historyPayload,
          userMessage: cleanText,
          targetLevel: level,
          audioDurationSec: audioSec,
          topic,
          examContext: guidedLesson
            ? `${guidedLesson.taskType}\nSujet : ${guidedLesson.title}\nConsigne complète : ${guidedLesson.scenario}\nJoue exactement le rôle de l’interlocuteur ou de l’examinateur décrit dans cette consigne. Reste dans ce rôle pendant l’échange.`
            : undefined,
          taskMode,
          promptId: guidedLesson?.promptId,
          personaName: persona.name,
          personaGender: persona.gender,
          provider,
          correctionMode,
          // Lesson turns belong to that lesson's local attempt history, not
          // the dashboard's general speaking-activity feed.
          saveToProgress: !guidedLesson && recordConversationActivity,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success || !data.turn) {
        throw new Error(data.error || `Erreur serveur (${res.status})`);
      }

      const turn = data.turn;
      const receivedResponseStructure = Array.isArray(turn.responseStructure)
        ? turn.responseStructure.filter(
            (item: unknown): item is { step: string; purpose: string } =>
              !!item &&
              typeof item === "object" &&
              "step" in item &&
              typeof item.step === "string" &&
              "purpose" in item &&
              typeof item.purpose === "string",
          )
        : null;
      const nextResponseStructure =
        receivedResponseStructure === null ||
        (guidedLesson && receivedResponseStructure.length === 0)
          ? responseStructure
          : receivedResponseStructure;
      setResponseStructure(nextResponseStructure);

      if (turn.userCorrection?.betterWay) {
        setLatestCorrection(turn.userCorrection);
      }
      if (turn.continuationTopics && turn.continuationTopics.length > 0) {
        setContinuationTopics(turn.continuationTopics);
      }
      setCoachActions(
        Array.isArray(turn.coachActions) ? turn.coachActions : [],
      );
      if (!guidedLesson && turn.conversationalTip)
        setCoachTips([turn.conversationalTip]);
      if (coachPackStorageKey) {
        try {
          localStorage.setItem(
            coachPackStorageKey,
            JSON.stringify({
              tips: coachTips,
              continuationTopics: turn.continuationTopics || continuationTopics,
              coachActions: turn.coachActions || [],
              responseStructure: nextResponseStructure,
            }),
          );
        } catch {}
      }

      const assistantMsgId = `assistant-${Date.now()}`;
      const assistantMessage: ChatMessage = {
        id: assistantMsgId,
        role: "assistant",
        content: turn.reply,
        translation: turn.replyEnglishTranslation,
        fillerWords: turn.fillerWordsFound,
        connectors: turn.connectorsFound,
        tip: turn.conversationalTip,
        correction: turn.userCorrection,
        suggestedReplies: turn.suggestedReplies || [],
        suggestedReplyTranslations: turn.suggestedReplyTranslations || [],
        suggestedReplyTags: turn.suggestedReplyTags || [],
        continuationTopics: turn.continuationTopics || [],
        coachActions: turn.coachActions || [],
        createdAt: Date.now(),
      };

      // Also attach correction directly to the user message in history
      const updatedMessagesWithCorrection = nextMessages.map((m) =>
        m.id === userMsgId && turn.userCorrection
          ? { ...m, correction: turn.userCorrection }
          : m,
      );

      const finalMessages = [
        ...updatedMessagesWithCorrection,
        assistantMessage,
      ];
      setMessages(finalMessages);
      setPracticeSuggestions(
        (turn.suggestedReplies || [])
          .slice(0, 3)
          .map((french: string, index: number) => ({
            french,
            english: turn.suggestedReplyTranslations?.[index],
            tags: turn.suggestedReplyTags?.[index]?.length
              ? turn.suggestedReplyTags[index]
              : defaultSuggestionTags(taskMode)[index],
          })),
      );

      // Auto update session title if it was first user message
      const firstUserMsg = nextMessages.find((m) => m.role === "user");
      const titleCandidate =
        firstUserMsg && firstUserMsg.content.length > 3
          ? firstUserMsg.content.slice(0, 32) +
            (firstUserMsg.content.length > 32 ? "…" : "")
          : undefined;

      saveSessionState(finalMessages, titleCandidate);

      if (autoPlayReply) {
        handleToggleAudio(assistantMsgId, turn.reply);
      }
    } catch (err) {
      console.error("[Conversation Error]", err);
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Erreur de communication avec l'assistant.",
      );
    } finally {
      setIsAiThinking(false);
    }
  };

  const activeSuggestions = practiceSuggestions.length
    ? practiceSuggestions
    : (messages.findLast((m) => m.role === "assistant")?.suggestedReplies || [])
        .slice(0, 3)
        .map((french, index) => ({
          french,
          english: messages.findLast((m) => m.role === "assistant")
            ?.suggestedReplyTranslations?.[index],
          tags: messages.findLast((m) => m.role === "assistant")
            ?.suggestedReplyTags?.[index]?.length
            ? messages.findLast((m) => m.role === "assistant")
                ?.suggestedReplyTags?.[index]
            : defaultSuggestionTags(taskMode)[index],
        }));

  return formatQuotedNodes((
    <div
      suppressHydrationWarning
      className={`${styles.workspace} speaking-chat-workspace${guidedLesson ? " lesson-conversation-mode" : ""}${showConversationHistory ? " with-history" : " no-history"}${showConversationCoach ? " with-coach" : " no-coach"}`}
      style={
        {
          display: "grid",
          gridTemplateColumns: [
            showConversationHistory
              ? `var(--left-pane-w, ${guidedLesson ? 260 : leftPaneWidth}px)`
              : null,
            showConversationHistory ? "6px" : null,
            "minmax(0, 1fr)",
            showConversationCoach ? "6px" : null,
            showConversationCoach
              ? `var(--right-pane-w, ${rightPaneWidth}px)`
              : null,
          ]
            .filter(Boolean)
            .join(" "),
          gap: 0,
          height: "760px",
          maxHeight: "86vh",
          "--left-pane-w": `${guidedLesson ? 260 : leftPaneWidth}px`,
          "--right-pane-w": `${rightPaneWidth}px`,
        } as React.CSSProperties
      }
    >
      {/* 1. Left Sidebar: History of Conversations (Collapsible) */}
      {showConversationHistory && (
        <aside
          className={`panel ${styles.history}`}
          style={{
            display: "flex",
            flexDirection: "column",
            padding: "1rem",
            gap: "0.85rem",
            background: "var(--surface, var(--paper))",
            border: "1px solid var(--border, var(--line))",
            borderRadius: "14px",
            height: "100%",
            overflow: "hidden",
          }}
        >
          <div
            className="row between align-center"
            style={{
              paddingBottom: "0.5rem",
              borderBottom: "1px solid var(--border, #f1f5f9)",
            }}
          >
            <span
              className="eyebrow"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                margin: 0,
              }}
            >
              <History size={14} className="accent" />
              {guidedLesson ? "ESSAIS DE LA LEÇON" : "HISTORIQUE"}
            </span>
            <div className="row align-center gap-xs">
              <span className="badge small">{visibleSessions.length}</span>
              <button
                type="button"
                onClick={() => {
                  setShowHistoryPanel(false);
                  try {
                    localStorage.setItem(historyPreferenceKey, "false");
                  } catch {}
                }}
                aria-label={
                  guidedLesson
                    ? "Masquer l’historique de la leçon"
                    : "Masquer l’historique"
                }
                data-tooltip={
                  guidedLesson
                    ? "Masquer l’historique de la leçon"
                    : "Masquer l’historique"
                }
                data-tooltip-placement="left"
                className="button small ghost app-tooltip-trigger"
                style={{
                  padding: "2px 5px",
                  height: 24,
                  color: "var(--text-muted, var(--muted))",
                }}
              >
                <PanelLeftClose size={14} />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (guidedLesson) {
                createNewSession(level, topic);
                return;
              }
              setNewConversationLevel(level);
              setNewConversationTopic(topic);
              setShowNewConversationDialog(true);
            }}
            className="button primary small"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              width: "100%",
              borderRadius: "8px",
            }}
          >
            <Plus size={16} />
            {guidedLesson ? "Nouvel essai" : "Nouvelle conversation"}
          </button>

          {/* Sessions List */}
          <div
            className="stack"
            style={{
              gap: "0.45rem",
              flex: 1,
              overflowY: "auto",
              paddingRight: "2px",
            }}
          >
            {visibleSessions.length === 0 && guidedLesson ? (
              <div className="speaking-lesson-history-empty">
                <History size={17} />
                <span>Vos essais de cette leçon apparaîtront ici.</span>
              </div>
            ) : (
              visibleSessions.map((s) => {
                const isActive = s.id === activeSessionId;
                return (
                  <div
                    key={s.id}
                    onClick={() => switchSession(s)}
                    style={{
                      padding: "0.65rem 0.75rem",
                      borderRadius: "8px",
                      border: `1.5px solid ${isActive ? "var(--accent, #6366f1)" : "var(--border, #f1f5f9)"}`,
                      background: isActive
                        ? "var(--accent-soft, #f5f5ff)"
                        : "var(--surface-sunken, #f8fafc)",
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                      display: "flex",
                      flexDirection: "column",
                      gap: 3,
                    }}
                  >
                    <div className="row between align-center">
                      <span
                        style={{
                          fontWeight: 600,
                          fontSize: "0.85rem",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          maxWidth: "180px",
                          color: isActive
                            ? "var(--accent, #6366f1)"
                            : "inherit",
                        }}
                      >
                        {s.title}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => deleteSession(s.id, e)}
                        style={{
                          background: "transparent",
                          border: "none",
                          color: "var(--text-muted, var(--muted))",
                          cursor: "pointer",
                          padding: 2,
                        }}
                        title="Supprimer la conversation"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>

                    <div
                      className="row between align-center"
                      style={{
                        fontSize: "0.72rem",
                        color: "var(--text-muted, var(--muted))",
                      }}
                    >
                      <span>
                        {new Date(s.createdAt).toLocaleDateString("fr-FR", {
                          day: "numeric",
                          month: "short",
                        })}
                      </span>
                      <span
                        className="badge small"
                        style={{ fontSize: "0.68rem", padding: "1px 5px" }}
                      >
                        {s.level}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      )}

      {/* Resizer Splitter 1: Left History <-> Main Chat (Visible only when history is open) */}
      {showConversationHistory && (
        <div
          className={`pane-resizer pane-resizer-left${isDraggingLeft ? " dragging" : ""}`}
          onMouseDown={handleStartDragLeft}
          title="Glisser pour redimensionner l'historique"
        />
      )}

      {/* 2. Main Chat Room */}
      <section
        className={`panel ${styles.room}`}
        style={{
          display: "flex",
          flexDirection: "column",
          padding: 0,
          background: "var(--surface, var(--paper))",
          border: "1px solid var(--border, var(--line))",
          borderRadius: "14px",
          height: "100%",
          overflow: "hidden",
          position: "relative",
        }}
      >
        {/* Header Bar */}
        <header
          className={styles.header}
          style={{
            padding: "0.85rem 1.25rem",
            borderBottom: "1px solid var(--border, #f1f5f9)",
            background: "var(--surface, var(--paper))",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "0.75rem",
          }}
        >
          {/* Persona & Status */}
          <div className="row align-center gap-sm">
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: "50%",
                background:
                  persona.gender === "female"
                    ? "linear-gradient(135deg, #ec4899 0%, #8b5cf6 100%)"
                    : "linear-gradient(135deg, #6366f1 0%, #4338ca 100%)",
                color: "#ffffff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 700,
                fontSize: "1rem",
                position: "relative",
              }}
            >
              {mounted ? persona.name.charAt(0) : "C"}
              <span
                style={{
                  position: "absolute",
                  bottom: 0,
                  right: 0,
                  width: 11,
                  height: 11,
                  borderRadius: "50%",
                  background: "var(--green-strong)",
                  border: "2px solid var(--paper)",
                }}
              />
            </div>
            <div>
              <div className="row align-center gap-xs">
                <b style={{ fontSize: "0.95rem" }}>{persona.name}</b>
                <span
                  className="badge small"
                  style={{
                    background: "var(--soft)",
                    color: "var(--green)",
                    fontSize: "0.7rem",
                  }}
                >
                  En ligne
                </span>
              </div>
              <small className="muted" style={{ fontSize: "0.75rem" }}>
                {persona.gender === "female"
                  ? "Amie francophone"
                  : "Partenaire de conversation"}{" "}
                · {persona.name}
              </small>
            </div>
          </div>

          <div className={styles.actions}>
            <div className={styles.quickActions}>
              <label
                className={`app-tooltip-trigger ${styles.speedControl}`}
                data-tooltip="Vitesse de lecture audio"
              >
                <span className="sr-only">Vitesse audio</span>
                <VisualSelect
                  value={audioSpeed}
                  onChange={(event) => {
                    const speed = parseFloat(event.target.value);
                    setAudioSpeed(speed);
                    saveAudioSettings({ speed });
                  }}
                  aria-label="Vitesse audio"
                >
                  {SPEED_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </VisualSelect>
              </label>
              <button
                type="button"
                className={`button small ghost app-tooltip-trigger ${styles.headerIcon}`}
                aria-label={
                  autoPlayReply
                    ? "Désactiver la réponse vocale automatique"
                    : "Activer la réponse vocale automatique"
                }
                data-tooltip={
                  autoPlayReply
                    ? "Réponse vocale automatique activée"
                    : "Réponse vocale désactivée"
                }
                aria-pressed={autoPlayReply}
                onClick={() => setAutoPlayReply((value) => !value)}
              >
                {autoPlayReply ? <Volume2 size={17} /> : <VolumeX size={17} />}
              </button>
              <button
                type="button"
                className={`button small ghost app-tooltip-trigger ${styles.headerIcon}`}
                aria-label={
                  showEnglishTranslations
                    ? "Masquer les traductions anglaises"
                    : "Afficher les traductions anglaises"
                }
                data-tooltip={
                  showEnglishTranslations
                    ? "Masquer les traductions anglaises"
                    : "Afficher les traductions anglaises"
                }
                aria-pressed={showEnglishTranslations}
                onClick={() => setShowEnglishTranslations((value) => !value)}
              >
                <Globe size={17} />
              </button>
              <button
                type="button"
                className={`button small ghost app-tooltip-trigger ${styles.headerIcon}`}
                aria-label={
                  correctionMode
                    ? "Désactiver la correction"
                    : "Activer la correction"
                }
                data-tooltip={
                  correctionMode
                    ? "Correction activée"
                    : "Correction désactivée"
                }
                aria-pressed={correctionMode}
                onClick={() => setCorrectionMode((value) => !value)}
              >
                <CheckCircle2 size={17} />
              </button>
              <button
                type="button"
                className={`button small ghost app-tooltip-trigger ${styles.headerIcon}`}
                aria-label={
                  showHistoryPanel
                    ? "Masquer l’historique"
                    : "Afficher l’historique"
                }
                data-tooltip={
                  showHistoryPanel
                    ? "Masquer l’historique"
                    : "Afficher l’historique"
                }
                aria-pressed={showHistoryPanel}
                onClick={() => {
                  const next = !showHistoryPanel;
                  setShowHistoryPanel(next);
                  try {
                    localStorage.setItem(historyPreferenceKey, String(next));
                  } catch {}
                }}
              >
                {showHistoryPanel ? (
                  <PanelLeftClose size={17} />
                ) : (
                  <PanelLeftOpen size={17} />
                )}
              </button>
              <button
                type="button"
                className={`button small ghost app-tooltip-trigger ${styles.headerIcon}`}
                aria-label={
                  showCoachPanel ? "Masquer le coach" : "Afficher le coach"
                }
                data-tooltip={
                  showCoachPanel ? "Masquer le coach" : "Afficher le coach"
                }
                aria-pressed={showCoachPanel}
                onClick={() => setShowCoachPanel((value) => !value)}
              >
                <Sparkles size={17} />
              </button>
              <SpeakingAudioMenu iconOnly />
            </div>
            {guidedLesson && onConversationEnded && (
              <div className={styles.conversationOptions}>
                <button
                  ref={conversationOptionsTriggerRef}
                  type="button"
                  className={`button small ghost app-tooltip-trigger ${styles.headerIcon}`}
                  aria-label="Options de l’échange"
                  aria-haspopup="menu"
                  aria-expanded={showConversationOptions}
                  data-tooltip="Options de l’échange"
                  onClick={toggleConversationOptions}
                >
                  <MoreHorizontal size={18} />
                </button>
              </div>
            )}
            <button
              type="button"
              className={`button small ${guidedLesson ? "ghost" : "primary"} app-tooltip-trigger ${styles.headerIcon}`}
              aria-label={
                guidedLesson
                  ? "Nouvel essai de cette leçon"
                  : "Nouvelle conversation"
              }
              data-tooltip={
                guidedLesson
                  ? "Nouvel essai de cette leçon"
                  : "Nouvelle conversation"
              }
              onClick={() => {
                if (guidedLesson) {
                  createNewSession(level, topic);
                } else {
                  setNewConversationLevel(level);
                  setNewConversationTopic(topic);
                  setShowNewConversationDialog(true);
                }
              }}
            >
              <Plus size={17} />
            </button>
          </div>
          {showConversationOptions &&
            conversationOptionsPosition &&
            typeof document !== "undefined" &&
            createPortal(
              <div
                className={styles.conversationOptionsMenu}
                role="menu"
                style={{
                  position: "fixed",
                  top: conversationOptionsPosition.top,
                  left: conversationOptionsPosition.left,
                  zIndex: 1200,
                }}
              >
                <button
                  type="button"
                  role="menuitem"
                  disabled={isAiThinking}
                  onClick={() => {
                    setShowConversationOptions(false);
                    stopActiveAudioAndKaraoke();
                    onConversationEnded?.();
                  }}
                >
                  <Square size={14} />
                  Terminer l’échange
                </button>
              </div>,
              document.body,
            )}
        </header>
        <details className={styles.settings}>
          <summary>
            <Sliders size={15} />
            <span>Réglages de la séance</span>
            <span className={styles.settingsMeta}>
              <span
                aria-hidden="true"
                className={`${styles.statusLight} ${correctionMode ? styles.statusLightOn : ""}`}
              />
              {level} · {audioSpeed}× ·{" "}
              {correctionMode ? "Correction activée" : "Sans correction"}
            </span>
            <ChevronRight size={15} />
          </summary>
          {/* Settings & Level Segmented Buttons with Proper Spacing */}
          <div className="row align-center gap-md" style={{ flexWrap: "wrap" }}>
            {/* Level Pills */}
            <div className="row align-center gap-xs">
              <span
                className="small muted"
                style={{ fontSize: "0.75rem", marginRight: 4 }}
              >
                Niveau :
              </span>
              <div style={{ display: "flex", gap: "4px" }}>
                {CEFR_LEVELS.map((lvl) => {
                  const isSelected = level === lvl;
                  return (
                    <button
                      aria-pressed={isSelected}
                      key={lvl}
                      type="button"
                      onClick={() => setLevel(lvl)}
                      style={{
                        padding: "0.25rem 0.6rem",
                        borderRadius: "6px",
                        fontSize: "0.78rem",
                        fontWeight: 600,
                        border: `1px solid ${isSelected ? "var(--accent, #6366f1)" : "var(--border, var(--line))"}`,
                        background: isSelected
                          ? "var(--accent, #6366f1)"
                          : "var(--surface, var(--paper))",
                        color: isSelected
                          ? "#ffffff"
                          : "var(--text-muted, var(--muted))",
                        cursor: "pointer",
                        transition: "all 0.15s ease",
                      }}
                    >
                      {lvl}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Topic picker styled like the vocabulary list picker */}
            <div className={styles.topicPickerWrap}>
              <button
                type="button"
                className={styles.topicPickerTrigger}
                aria-label={`Thème : ${topic}`}
                aria-haspopup="dialog"
                aria-expanded={showTopicPicker}
                onClick={() => setShowTopicPicker((open) => !open)}
              >
                <MapPin size={15} />
                <span>{topic}</span>
                <ChevronRight
                  size={15}
                  className={showTopicPicker ? styles.topicChevronOpen : ""}
                />
              </button>
              {showTopicPicker && (
                <div
                  className={styles.topicPopover}
                  role="dialog"
                  aria-label="Choisir un thème de conversation"
                >
                  <div className={styles.topicPopoverHeader}>
                    <div>
                      <span>VOTRE PROCHAINE DISCUSSION</span>
                      <b>Choisissez un thème</b>
                    </div>
                    <button
                      type="button"
                      aria-label="Fermer les thèmes"
                      onClick={() => setShowTopicPicker(false)}
                    >
                      <X size={15} />
                    </button>
                  </div>
                  <TopicChoices
                    value={topic}
                    onSelect={(selected) => {
                      stopActiveAudioAndKaraoke();
                      setTopic(selected);
                      setShowTopicPicker(false);
                    }}
                  />
                </div>
              )}
            </div>
          </div>
          {!guidedLesson && (
            <label className={styles.saveActivity}>
              <input
                type="checkbox"
                checked={recordConversationActivity}
                onChange={(event) =>
                  setRecordConversationActivity(event.target.checked)
                }
              />
              <span>
                <b>Ajouter mes réponses aux activités enregistrées</b>
                <small>
                  Désactivé par défaut pour garder la conversation libre.
                </small>
              </span>
            </label>
          )}
        </details>

        {/* Chat Messages Timeline with Floating Circular Sync Button */}
        <div
          style={{
            flex: 1,
            position: "relative",
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div
            className={styles.timeline}
            role="log"
            aria-label="Conversation"
            aria-live="polite"
            ref={chatTimelineRef}
            onScroll={handleTimelineScroll}
            style={{
              flex: 1,
              overflowY: "auto",
              padding: "1.25rem",
              display: "flex",
              flexDirection: "column",
              gap: "1rem",
              background: "var(--surface-sunken, #f8fafc)",
            }}
          >
            <div className={styles.sessionMarker}>
              <span />À vous de prendre la parole
              <span />
            </div>
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              const isPlaying = isPlayingAudioId === msg.id;

              return (
                <div
                  key={msg.id}
                  className={styles.message}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: isUser ? "flex-end" : "flex-start",
                    width: "100%",
                  }}
                >
                  <div
                    style={{
                      maxWidth: "78%",
                      display: "flex",
                      flexDirection: "column",
                      gap: "4px",
                    }}
                  >
                    <div
                      className={
                        isUser
                          ? "speaking-user-bubble"
                          : "speaking-assistant-bubble"
                      }
                      style={{
                        padding: "0.9rem 1.2rem",
                        borderRadius: isUser
                          ? "18px 18px 4px 18px"
                          : "18px 18px 18px 4px",
                        background: isUser
                          ? "var(--accent, #6366f1)"
                          : "var(--surface, var(--paper))",
                        color: isUser ? "#ffffff" : "var(--text, #1e293b)",
                        border: isUser
                          ? "none"
                          : "1px solid var(--border, var(--line))",
                        boxShadow: "0 2px 5px rgba(0,0,0,0.04)",
                        fontSize: "0.95rem",
                        lineHeight: 1.5,
                        position: "relative",
                      }}
                    >
                      {/* Assistant Header inside bubble */}
                      {!isUser && (
                        <div
                          className="row between align-center"
                          style={{ marginBottom: 6 }}
                        >
                          <span
                            style={{
                              fontSize: "0.75rem",
                              fontWeight: 700,
                              color:
                                persona.gender === "female"
                                  ? "var(--green)"
                                  : "var(--accent, #6366f1)",
                            }}
                          >
                            {persona.name}
                          </span>

                          <button
                            type="button"
                            onClick={() =>
                              handleToggleAudio(msg.id, msg.content)
                            }
                            style={{
                              background: isPlaying
                                ? "var(--accent-soft, #f5f5ff)"
                                : "transparent",
                              border: "none",
                              borderRadius: "4px",
                              cursor: "pointer",
                              padding: "3px 6px",
                              color: isPlaying
                                ? "var(--accent, #6366f1)"
                                : "var(--text-muted, var(--muted))",
                              display: "flex",
                              alignItems: "center",
                              gap: 4,
                              fontSize: "0.75rem",
                            }}
                            title={
                              isPlaying
                                ? "Arrêter la voix"
                                : "Écouter la prononciation"
                            }
                          >
                            {isPlaying ? (
                              <>
                                <VolumeX size={14} />
                                <span
                                  className="speaking-wave"
                                  style={{
                                    display: "inline-flex",
                                    gap: 2,
                                    alignItems: "center",
                                  }}
                                >
                                  <i
                                    style={{
                                      width: 3,
                                      height: 12,
                                      background: "var(--accent, #6366f1)",
                                      borderRadius: 1,
                                    }}
                                  />
                                  <i
                                    style={{
                                      width: 3,
                                      height: 16,
                                      background: "var(--accent, #6366f1)",
                                      borderRadius: 1,
                                    }}
                                  />
                                  <i
                                    style={{
                                      width: 3,
                                      height: 9,
                                      background: "var(--accent, #6366f1)",
                                      borderRadius: 1,
                                    }}
                                  />
                                </span>
                              </>
                            ) : (
                              <>
                                <Volume2 size={14} />
                                <span>Écouter</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}

                      {/* Message text with synchronized karaoke word highlight */}
                      <InteractiveText
                        text={msg.content}
                        className="speaking-interactive-message"
                        isKaraokeActive={
                          !isAiThinking &&
                          karaokeEnabled &&
                          activeAudioProgress?.id === msg.id
                        }
                        activeWordIndex={
                          !isAiThinking && activeAudioProgress?.id === msg.id
                            ? activeAudioProgress.wordIndex
                            : null
                        }
                      />

                      {/* English translation if toggled */}
                      {showEnglishTranslations && msg.translation && (
                        <p
                          style={{
                            margin: "8px 0 0 0",
                            paddingTop: 6,
                            borderTop: `1px dashed ${isUser ? "rgba(255,255,255,0.25)" : "var(--border, var(--line))"}`,
                            fontSize: "0.82rem",
                            fontStyle: "italic",
                            color: isUser
                              ? "rgba(255,255,255,0.85)"
                              : "var(--text-muted, var(--muted))",
                          }}
                        >
                          {msg.translation}
                        </p>
                      )}
                    </div>

                    {/* Inline AI Correction for user utterance when correctionMode is active */}
                    {isUser && correctionMode && msg.correction?.betterWay && (
                      <div className="speaking-user-correction-card">
                        <div className="speaking-user-correction-header">
                          <div className="speaking-user-correction-badge">
                            <Sparkles size={13} />
                            <span>
                              Alternative recommandée · Vous pourriez aussi dire
                              :
                            </span>
                          </div>
                          <div className="speaking-user-correction-actions">
                            <button
                              type="button"
                              onClick={() =>
                                handleToggleAudio(
                                  `correction-${msg.id}`,
                                  msg.correction!.betterWay,
                                )
                              }
                              className="speaking-correction-action-btn"
                              title="Écouter la prononciation de l'alternative"
                            >
                              <Volume2 size={12} />
                              <span>Écouter</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                stopActiveAudioAndKaraoke();
                                setTextInput(msg.correction!.betterWay);
                              }}
                              className="speaking-correction-action-btn insert"
                              title="Insérer cette reformulation dans la zone de texte"
                            >
                              <PenLine size={11} />
                              <span>Réemployer</span>
                            </button>
                          </div>
                        </div>

                        <div className="speaking-user-correction-phrase">
                          «{" "}
                          <InteractiveText
                            text={msg.correction.betterWay}
                            isKaraokeActive={
                              !isAiThinking &&
                              karaokeEnabled &&
                              activeAudioProgress?.id === `correction-${msg.id}`
                            }
                            activeWordIndex={
                              !isAiThinking &&
                              activeAudioProgress?.id === `correction-${msg.id}`
                                ? activeAudioProgress.wordIndex
                                : null
                            }
                          />{" "}
                          »
                        </div>

                        {msg.correction.explanation && (
                          <div className="speaking-user-correction-explanation">
                            <Lightbulb size={13} className="tip-icon" />
                            <span>{msg.correction.explanation}</span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Footnote meta (timestamp, WPM for user) */}
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        fontSize: "0.72rem",
                        color: "var(--text-muted, var(--muted))",
                        padding: "0 4px",
                        justifyContent: isUser ? "flex-end" : "flex-start",
                      }}
                    >
                      <span>
                        {new Date(msg.createdAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                      {isUser && msg.durationSec ? (
                        <>
                          <span>•</span>
                          <span>{msg.durationSec}s de parole</span>
                          {typeof msg.wpm === "number" && msg.wpm > 0 ? (
                            <>
                              <span>•</span>
                              <span>{msg.wpm} mots/min</span>
                            </>
                          ) : null}
                        </>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}

            {/* AI Thinking Animation Indicator */}
            {isAiThinking && (
              <div
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: "8px",
                  width: "100%",
                }}
              >
                <div
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: "50%",
                    background:
                      "linear-gradient(135deg, #6366f1 0%, #4338ca 100%)",
                    color: "#ffffff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontWeight: 700,
                    fontSize: "0.85rem",
                  }}
                >
                  T
                </div>

                <div
                  style={{
                    padding: "0.75rem 1.1rem",
                    borderRadius: "18px 18px 18px 4px",
                    background: "var(--surface, var(--paper))",
                    border: "1px solid var(--border, var(--line))",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.6rem",
                    boxShadow: "0 2px 5px rgba(0,0,0,0.03)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      gap: "4px",
                      alignItems: "center",
                    }}
                  >
                    <span
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: "50%",
                        background: "var(--accent, #6366f1)",
                        animation: "pulse 1.2s infinite ease-in-out",
                      }}
                    />
                    <span
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: "50%",
                        background: "var(--accent, #6366f1)",
                        animation: "pulse 1.2s infinite ease-in-out 0.2s",
                      }}
                    />
                    <span
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: "50%",
                        background: "var(--accent, #6366f1)",
                        animation: "pulse 1.2s infinite ease-in-out 0.4s",
                      }}
                    />
                  </div>
                  <span
                    style={{
                      fontSize: "0.85rem",
                      color: "var(--text-muted, var(--muted))",
                    }}
                  >
                    {persona.name} réfléchit à sa réponse…
                  </span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Toggleable Circular Audio Karaoke Sync Button at the bottom */}
          <button
            type="button"
            onClick={
              isPlayingAudioId && isUserScrolledAway
                ? handleSyncWithAudio
                : toggleKaraoke
            }
            className={`speaking-karaoke-circle-btn ${
              !karaokeEnabled
                ? "disabled"
                : isPlayingAudioId && isUserScrolledAway
                  ? "needs-sync"
                  : isPlayingAudioId
                    ? "playing"
                    : "enabled"
            }`}
            title={
              isPlayingAudioId && isUserScrolledAway
                ? "Synchroniser avec la voix (revenir au mot en cours de lecture)"
                : isPlayingAudioId
                  ? "Lecture synchronisée active · Cliquer pour désactiver le karaoké"
                  : karaokeEnabled
                    ? "Mode Karaoké & Suivi vocal : Activé (cliquer pour désactiver)"
                    : "Mode Karaoké & Suivi vocal : Désactivé (cliquer pour activer)"
            }
            aria-label="Karaoké et synchronisation vocale"
          >
            <Target size={18} />
          </button>
        </div>

        {/* Bottom Input Dock */}
        <footer
          className={styles.composer}
          style={{
            padding: "1rem 1.25rem",
            background: "var(--surface, var(--paper))",
            borderTop: "1px solid var(--border, var(--line))",
            display: "flex",
            flexDirection: "column",
            gap: "0.75rem",
          }}
        >
          {errorMessage && (
            <div
              style={{
                padding: "0.5rem 0.75rem",
                borderRadius: "6px",
                background: "var(--soft)",
                border: "1px solid var(--danger)",
                color: "var(--danger)",
                fontSize: "0.82rem",
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <AlertTriangle size={14} style={{ flexShrink: 0 }} />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Dotted Green Suggestion Guide in Chat Box (Card Layout) */}
          {activeSuggestions.length > 0 && (
            <div className="speaking-chatbox-suggestion-guide">
              <div className="speaking-chatbox-suggestion-header">
                <span className="speaking-chatbox-suggestion-title">
                  <Sparkles size={13} style={{ color: "var(--green)" }} />
                  Un peu d’inspiration
                </span>
                <div className="speaking-chatbox-suggestion-actions">
                  <button
                    type="button"
                    onClick={() => refreshSuggestions()}
                    disabled={isRefreshingSuggestions}
                    className="speaking-chatbox-refresh-btn app-tooltip-trigger"
                    aria-label="Générer trois autres suggestions"
                    data-tooltip="Générer trois autres suggestions"
                  >
                    <RefreshCw
                      size={11}
                      className={isRefreshingSuggestions ? "spin" : ""}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !showChatboxGuide;
                      setShowChatboxGuide(next);
                      try {
                        localStorage.setItem(
                          "frenchprep:speaking:show-suggestions",
                          String(next),
                        );
                      } catch {}
                    }}
                    className="speaking-chatbox-toggle-btn app-tooltip-trigger"
                    aria-label={
                      showChatboxGuide
                        ? "Réduire les suggestions"
                        : "Afficher les suggestions"
                    }
                    data-tooltip={
                      showChatboxGuide
                        ? "Réduire les suggestions"
                        : "Afficher les suggestions"
                    }
                  >
                    {showChatboxGuide ? (
                      <X size={13} />
                    ) : (
                      <Sparkles size={13} />
                    )}
                  </button>
                </div>
              </div>
              {showChatboxGuide ? (
                <div className="speaking-chatbox-suggestion-list">
                  {activeSuggestions.map((sug, idx) => (
                    <div
                      key={`${sug.french}-${idx}`}
                      className="speaking-chatbox-card"
                      onClick={() => {
                        stopActiveAudioAndKaraoke();
                        setTextInput(sug.french);
                      }}
                    >
                      <div className="speaking-card-content">
                        <span className="speaking-card-index">{idx + 1}</span>
                        <div
                          className="speaking-card-copy"
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            minWidth: 0,
                            flex: 1,
                            gap: 2,
                          }}
                        >
                          <span
                            className="speaking-card-tags"
                            aria-label="Type de suggestion"
                          >
                            {(sug.tags?.length
                              ? sug.tags
                              : defaultSuggestionTags(taskMode)[idx]
                            ).map((tag) => (
                              <span className="speaking-card-tag" key={tag}>
                                {SUGGESTION_TAG_LABELS[tag] ||
                                  tag.replaceAll("_", " ")}
                              </span>
                            ))}
                          </span>
                          <span className="speaking-card-text">
                            <InteractiveText
                              text={sug.french}
                              isKaraokeActive={
                                !isAiThinking &&
                                karaokeEnabled &&
                                activeAudioProgress?.id === `suggestion-${idx}`
                              }
                              activeWordIndex={
                                !isAiThinking &&
                                activeAudioProgress?.id === `suggestion-${idx}`
                                  ? activeAudioProgress.wordIndex
                                  : null
                              }
                            />
                          </span>
                          {showEnglishTranslations && sug.english && (
                            <small
                              style={{
                                fontSize: "0.72rem",
                                color: "var(--muted)",
                                fontStyle: "italic",
                                lineHeight: 1.3,
                                overflowWrap: "anywhere",
                              }}
                              lang="en"
                            >
                              {sug.english}
                            </small>
                          )}
                        </div>
                      </div>
                      <div
                        className="speaking-card-actions"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            handleToggleAudio(`suggestion-${idx}`, sug.french)
                          }
                          className="speaking-card-audio-btn app-tooltip-trigger"
                          aria-label="Écouter la prononciation"
                          data-tooltip="Écouter la prononciation"
                        >
                          <Volume2 size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            stopActiveAudioAndKaraoke();
                            setTextInput(sug.french);
                          }}
                          className="speaking-card-insert-btn app-tooltip-trigger"
                          aria-label="Insérer cette suggestion dans le message"
                          data-tooltip="Insérer dans le message"
                        >
                          <PenLine size={11} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div
                  onClick={() => {
                    setShowChatboxGuide(true);
                    try {
                      localStorage.setItem(
                        "frenchprep:speaking:show-suggestions",
                        "true",
                      );
                    } catch {}
                  }}
                  style={{
                    fontSize: "0.75rem",
                    color: "var(--green)",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "2px 4px",
                  }}
                  title="Cliquer pour réafficher les suggestions"
                >
                  <Sparkles size={12} />
                  <span>3 suggestions disponibles · Cliquer pour afficher</span>
                </div>
              )}
            </div>
          )}

          {/* Fallback Text Input Row */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (textInput.trim() && !isAiThinking) {
                processTurn(textInput, 0);
              }
            }}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.5rem",
            }}
          >
            <input
              type="text"
              aria-label="Votre message en français"
              value={textInput}
              onFocus={() => {
                if (isPlayingAudioId || activeAudioProgress) {
                  stopActiveAudioAndKaraoke();
                }
              }}
              onChange={(e) => {
                if (isPlayingAudioId || activeAudioProgress) {
                  stopActiveAudioAndKaraoke();
                }
                setTextInput(e.target.value);
              }}
              placeholder="Ou écrivez votre message en français ici…"
              disabled={isAiThinking}
              style={{
                flex: 1,
                padding: "0.6rem 0.85rem",
                borderRadius: "8px",
                border: "1px solid var(--border, #cbd5e1)",
                fontSize: "0.9rem",
                background: "var(--surface, var(--paper))",
              }}
            />
            <div className={styles.inlineRecorder}>
              <VoiceRecorder
                compact={true}
                detailsOpen={showVoiceDock}
                onDetailsOpenChange={setShowVoiceDock}
                detailsExtra={
                  <label className="speaking-auto-send">
                    <input
                      type="checkbox"
                      checked={autoSendVoice}
                      onChange={(event) =>
                        setAutoSendVoice(event.target.checked)
                      }
                    />
                    <span>
                      <b>Envoi automatique</b>
                      <small>
                        Sinon, relisez votre transcription avant l’envoi.
                      </small>
                    </span>
                  </label>
                }
                onTranscriptionProgress={setTextInput}
                onTranscriptionComplete={(text, sec) => {
                  stopActiveAudioAndKaraoke();
                  if (autoSendVoice) {
                    processTurn(text, sec);
                  } else {
                    setTextInput(text);
                  }
                }}
                language="fr-FR"
                maxDurationSec={guidedLesson ? 3600 : 180}
              />
            </div>
            <button
              type="submit"
              aria-label="Envoyer"
              data-tooltip="Envoyer"
              disabled={!textInput.trim() || isAiThinking}
              className="button primary small app-tooltip-trigger"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 4,
                padding: "0.6rem 0.9rem",
                borderRadius: "8px",
              }}
            >
              <Send size={15} />
              <span>Envoyer</span>
            </button>
          </form>
        </footer>
      </section>

      {/* Resizer Splitter 2: Main Chat <-> Right Coach Panel */}
      {showConversationCoach && (
        <div
          className={`pane-resizer pane-resizer-right${isDraggingRight ? " dragging" : ""}`}
          onMouseDown={handleStartDragRight}
          title="Glisser pour redimensionner le panneau Coach IA"
        />
      )}

      {/* 3. Right Sidebar: Coach, Corrections & AI Response Generators */}
      {showConversationCoach && (
        <aside className={`panel speaking-coach-sidebar ${styles.coach}`}>
          {/* Header: Clickable Blue AI Badge to hide panel */}
          <div
            className="row between align-center"
            style={{
              paddingBottom: "0.5rem",
              borderBottom: "1px solid var(--border, #f1f5f9)",
            }}
          >
            <button
              type="button"
              onClick={() => setShowCoachPanel(false)}
              className="speaking-ai-badge"
              style={{
                cursor: "pointer",
                border: "1px solid var(--line)",
                background: "var(--soft)",
                padding: "4px 9px",
                borderRadius: "7px",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                transition: "all 0.15s ease",
              }}
              title="Cliquer pour masquer le volet Coach IA"
            >
              <Sparkles size={13} style={{ color: "var(--green)" }} />
              <span>Votre coach</span>
            </button>
            <div className="row align-center gap-xs">
              <small
                style={{
                  fontSize: "0.68rem",
                  color: "var(--text-muted, var(--muted))",
                }}
              >
                {guidedLesson ? "Pour cette épreuve" : "Selon votre échange"}
              </small>
              <button
                type="button"
                className="button small ghost speaking-coach-refresh-button"
                aria-label="Actualiser le coach"
                onClick={() => void refreshCoachTips()}
                disabled={isRefreshingCoachTips}
              >
                <RefreshCw
                  size={14}
                  className={isRefreshingCoachTips ? "spin" : undefined}
                />
              </button>
            </div>
          </div>

          {coachTipsError && (
            <p className="speaking-guided-coach-tips-error" role="alert">
              {coachTipsError}
            </p>
          )}

          {coachTips.length > 0 ? (
            <section className="speaking-guided-coach-tips">
              <div className="speaking-guided-coach-tips-header">
                <span className="eyebrow">
                  {guidedLesson
                    ? "CONSEILS POUR CETTE ÉPREUVE"
                    : "CONSEIL POUR CET ÉCHANGE"}
                </span>
              </div>
              <ol>
                {coachTips.map((tip, index) => (
                  <li key={`${index}-${tip}`}>
                    <b>{String(index + 1).padStart(2, "0")}</b>
                    <span>{tip}</span>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          {responseStructure.length > 0 && (
            <section className="speaking-guided-response-structure">
              <div className="speaking-guided-response-structure-heading">
                <Sparkles size={13} />
                <span>Construire une réponse développée</span>
              </div>
              <ol>
                {responseStructure.map((item, index) => (
                  <li key={`${item.step}-${index}`}>
                    <b>{String(index + 1).padStart(2, "0")}</b>
                    <span>
                      <strong>{item.step}</strong>
                      <small>{item.purpose}</small>
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {/* Section 1: AI Correction ("Ce que vous auriez pu dire") - Signature Blue AI */}
          {correctionMode && (
            <div className="speaking-coach-card ai-card">
              <div className="row between align-center">
                <span
                  style={{
                    fontSize: "0.76rem",
                    fontWeight: 700,
                    color: "var(--green)",
                    display: "flex",
                    alignItems: "center",
                    gap: 5,
                  }}
                >
                  <Sparkles size={13} style={{ color: "var(--green)" }} />
                  Une façon plus naturelle
                </span>
                {latestCorrection?.betterWay && (
                  <button
                    type="button"
                    onClick={() =>
                      handleToggleAudio(
                        "coach-correction",
                        latestCorrection.betterWay,
                      )
                    }
                    className="button small ghost"
                    style={{
                      padding: "2px 6px",
                      height: 24,
                      fontSize: "0.72rem",
                      color: "var(--green)",
                      display: "flex",
                      alignItems: "center",
                      gap: 4,
                    }}
                    title="Écouter la version optimisée"
                  >
                    <Volume2 size={12} />
                    <span>Écouter</span>
                  </button>
                )}
              </div>

              {latestCorrection?.betterWay ? (
                <>
                  <div
                    style={{
                      fontSize: "0.86rem",
                      fontWeight: 600,
                      color: "var(--ink)",
                      lineHeight: 1.45,
                    }}
                  >
                    «{" "}
                    <InteractiveText
                      text={latestCorrection.betterWay}
                      isKaraokeActive={
                        !isAiThinking &&
                        karaokeEnabled &&
                        activeAudioProgress?.id === "coach-correction"
                      }
                      activeWordIndex={
                        !isAiThinking &&
                        activeAudioProgress?.id === "coach-correction"
                          ? activeAudioProgress.wordIndex
                          : null
                      }
                    />{" "}
                    »
                  </div>
                  {latestCorrection.explanation && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 6,
                        fontSize: "0.75rem",
                        color: "var(--ink)",
                        lineHeight: 1.4,
                        background: "var(--paper)",
                        padding: "5px 8px",
                        borderRadius: "6px",
                        borderLeft: "2.5px solid var(--green)",
                      }}
                    >
                      <Lightbulb
                        size={13}
                        style={{
                          color: "var(--green)",
                          marginTop: 2,
                          flexShrink: 0,
                        }}
                      />
                      <span>{latestCorrection.explanation}</span>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      stopActiveAudioAndKaraoke();
                      setTextInput(latestCorrection.betterWay);
                    }}
                    style={{
                      marginTop: 2,
                      padding: "0.4rem 0.65rem",
                      borderRadius: "7px",
                      border: "1px dashed var(--line)",
                      background: "var(--paper)",
                      color: "var(--green)",
                      fontSize: "0.75rem",
                      fontWeight: 600,
                      cursor: "pointer",
                      textAlign: "left",
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      transition: "all 0.15s ease",
                    }}
                    title="Insérer cette reformulation dans le champ texte pour vous entraîner"
                  >
                    <PenLine size={12} style={{ color: "var(--green)" }} />
                    <span>Réemployer cette phrase</span>
                  </button>
                </>
              ) : (
                <div
                  style={{
                    fontSize: "0.75rem",
                    color: "var(--muted)",
                    fontStyle: "italic",
                  }}
                >
                  Exprimez-vous à l&apos;oral ou à l&apos;écrit : vos tournures
                  seront analysées avec des suggestions plus naturelles.
                </div>
              )}
            </div>
          )}

          {/* Section 2: Continuation Topics (Autonomous inspiration, no canned sentences) */}
          <details
            className={styles.coachDisclosure}
            style={{ background: "var(--paper)" }}
          >
            <summary
              style={{
                fontSize: "0.75rem",
                fontWeight: 700,
                color: "var(--muted)",
                display: "flex",
                alignItems: "center",
                gap: 5,
              }}
            >
              <Lightbulb size={13} style={{ color: "#f59e0b" }} />
              Pistes pour continuer
            </summary>
            <small
              style={{
                color: "var(--text-muted, var(--muted))",
                fontSize: "0.72rem",
              }}
            >
              {continuationTopics.length
                ? "Choisissez un angle lié à votre sujet et développez-le avec vos mots."
                : "Les pistes apparaîtront à partir de votre premier échange, ou actualisez le coach pour en créer."}
            </small>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "0.35rem",
              }}
            >
              {continuationTopics.map((top, idx) => (
                <div key={idx} className="speaking-continuation-chip">
                  <span
                    style={{
                      color: "var(--green)",
                      fontWeight: 700,
                      fontSize: "0.75rem",
                    }}
                  >
                    •
                  </span>
                  <span>{top}</span>
                </div>
              ))}
            </div>
          </details>

          {/* Section 3: AI Response Generator Buttons & Custom Topic Box */}
          <details className={styles.coachDisclosure}>
            <summary
              style={{
                fontSize: "0.75rem",
                fontWeight: 700,
                color: "var(--green)",
                display: "flex",
                alignItems: "center",
                gap: 5,
              }}
            >
              <Sparkles size={13} style={{ color: "var(--green)" }} />
              Construire votre réponse
            </summary>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "5px" }}>
              {coachActions.map((btn, index) => {
                const ActionIcon = [
                  MessageSquare,
                  Sparkles,
                  CheckCircle2,
                  Info,
                  Target,
                ][index % 5];
                return (
                  <button
                    key={`${index}-${btn.label}`}
                    type="button"
                    disabled={isRefreshingSuggestions}
                    onClick={() => refreshSuggestions(btn.intent, btn.label)}
                    className={`speaking-intent-btn${activeIntentLabel === btn.label ? " active" : ""}`}
                  >
                    <ActionIcon size={11} style={{ color: "var(--green)" }} />
                    <span>{btn.label}</span>
                  </button>
                );
              })}
              {!coachActions.length && (
                <small className="muted">
                  Les approches adaptées à cet échange apparaîtront après la
                  première réponse ou en actualisant le coach.
                </small>
              )}
            </div>

            {/* Custom Intent Input Box */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (customIntentInput.trim() && !isRefreshingSuggestions) {
                  refreshSuggestions(
                    customIntentInput.trim(),
                    customIntentInput.trim(),
                  );
                  setCustomIntentInput("");
                }
              }}
              style={{ display: "flex", gap: "5px", marginTop: "4px" }}
            >
              <input
                type="text"
                value={customIntentInput}
                onChange={(e) => setCustomIntentInput(e.target.value)}
                placeholder="Idée personnalisée (ex: refuser poliment)…"
                disabled={isRefreshingSuggestions}
                style={{
                  flex: 1,
                  padding: "0.4rem 0.6rem",
                  borderRadius: "7px",
                  border: "1px solid var(--line)",
                  fontSize: "0.78rem",
                  background: "var(--paper)",
                }}
              />
              <button
                type="submit"
                disabled={!customIntentInput.trim() || isRefreshingSuggestions}
                className="button primary small"
                style={{
                  padding: "0.4rem 0.75rem",
                  fontSize: "0.75rem",
                  borderRadius: "7px",
                  background: "var(--green)",
                  borderColor: "var(--green)",
                }}
              >
                Générer
              </button>
            </form>
          </details>
        </aside>
      )}

      {showNewConversationDialog &&
        typeof document !== "undefined" &&
        createPortal(
        <div
          className={styles.dialogBackdrop}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget)
              setShowNewConversationDialog(false);
          }}
        >
          <section
            className={styles.newConversationDialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-conversation-title"
          >
            <div className={styles.newConversationHeader}>
              <div className={styles.dialogIcon}>
                <MessageSquare size={18} />
              </div>
              <div>
                <span>UNE NOUVELLE RENCONTRE</span>
                <h2 id="new-conversation-title">On parle de quoi ?</h2>
                <p>Choisissez un niveau et un sujet pour lancer l’échange.</p>
              </div>
              <button
                type="button"
                aria-label="Fermer"
                className={styles.topicClose}
                onClick={() => setShowNewConversationDialog(false)}
              >
                <X size={17} />
              </button>
            </div>
            <div className={styles.levelPicker}>
              <b>Votre niveau</b>
              <div>
                {CEFR_LEVELS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={newConversationLevel === item}
                    className={
                      newConversationLevel === item ? styles.levelSelected : ""
                    }
                    onClick={() => setNewConversationLevel(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
              <small>
                Le partenaire adapte son vocabulaire et son rythme à votre
                niveau.
              </small>
            </div>
            <div className={styles.newTopicSection}>
              <div className={styles.newTopicHeading}>
                <b>Choisissez un sujet</b>
                <small>
                  Sélectionnez une idée ou laissez la conversation libre.
                </small>
              </div>
              <TopicChoices
                value={newConversationTopic}
                onSelect={setNewConversationTopic}
              />
            </div>
            <div className={styles.dialogFooter}>
              <button
                type="button"
                className="button ghost"
                onClick={() => setShowNewConversationDialog(false)}
              >
                Annuler
              </button>
              <button
                type="button"
                className="button primary"
                onClick={() => {
                  createNewSession(newConversationLevel, newConversationTopic);
                  setShowNewConversationDialog(false);
                }}
              >
                <MessageSquare size={15} /> Commencer l’échange
              </button>
            </div>
          </section>
        </div>,
          document.body,
        )}
    </div>
  ));
}
