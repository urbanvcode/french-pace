// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useSavedText } from "@/lib/use-saved-text";
import { countGameEvent } from "@/lib/game-events";
import { formatQuotedNodes } from "@/components/ui/QuotedText";
import { vocabularyHeadword } from "@/lib/vocabulary-headword";
import { conjugationEnding } from "@/lib/conjugation-ending";

import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import WordFormAnalysis, { type WordForm } from "./WordFormAnalysis";
import {
  playFrenchAudio,
  getAudioSettings,
  saveAudioSettings,
  subscribeAudioSettings,
} from "@/lib/audioSettings";
import {
  AlertCircle,
  ArrowLeftRight,
  Link2,
  Bookmark,
  BookmarkPlus,
  BookOpenText,
  CheckCheck,
  ChevronRight,
  Clock,
  GraduationCap,
  Gauge,
  Feather,
  Dumbbell,
  Hash,
  Info,
  CircleHelp,
  Languages,
  List,
  Maximize2,
  Network,
  PenTool,
  Send,
  Star,
  Table2,
  Tag,
  XCircle,
} from "lucide-react";
import { AddIcon, AiIcon, BackIcon, CloseIcon, CopyIcon, CorrectIcon, DeleteIcon, HintIcon, ListenIcon, LoadingIcon, MinimizeIcon, RestartIcon, iconSize } from "@/components/ui/icons";
import ControlButton, {
  ControlGroup,
  ControlLink,
} from "@/components/ui/ControlButton";
import Chip from "@/components/ui/Chip";
import Tabs from "@/components/ui/Tabs";
import Badge from "@/components/ui/Badge";
import AnimatedWord from "@/components/ui/AnimatedWord";
import SoundBars from "@/components/ui/SoundBars";
import IconMark from "@/components/ui/IconMark";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { wordActionTone, wordStatusTone } from "@/lib/word-action-tones";
import {
  NextIcon,
  PreviousIcon,
  CancelIcon,
  ConfirmIcon,
  EditIcon,
  ActivityIcon,
  AskQuizIcon,
  SelectedIcon,
  AntonymIcon,
  SynonymIcon,
  ExpressionIcon,
  LinkIcon,
  WordIcon,
  AskPracticeIcon,
  DifficultyIcon,
  EasyIcon,
  ExpandIcon,
  FavoriteIcon,
  HardIcon,
  InSentenceIcon,
  InfoIcon,
  KeywordIcon,
  LessonIcon,
  ListIcon,
  MoreIcon,
  PhrasesIcon,
  RevisionIcon,
  SaveWordIcon,
  TableIcon,
  TranslateIcon,
  TrapIcon,
  WordFamilyIcon,
  learningStatusIcons,
} from "@/components/ui/icons";
import WordQuiz from "./WordQuiz";
import ExerciseStudio from "./ExerciseStudio";
import WordEnrichment from "./WordEnrichment";
import VocabularyProgress from "./VocabularyProgress";
import relationsStyle from "./WordRelations.module.css";
import WordSentences from "./WordSentences";
import WordExampleRow from "./WordExampleRow";
import InteractiveText from "./InteractiveText";
import { frequencyRank } from "@/lib/frequency";
import WordFrequencyIndicator from "./WordFrequencyIndicator";
import { useWordCardResize } from "./useWordCardResize";
import "./WordCardRefresh.css";
import listStyles from "./WordLists.module.css";
import conj from "./WordConjugation.module.css";
import TextField from "@/components/ui/TextField";
import TextArea from "@/components/ui/TextArea";
import WordListPopover from "./WordListPopover";
import { PronunciationText } from "./PronunciationToggle";
import { wordDetailsSchema, type WordDetails } from "@/lib/vocabulary";
import { LoadingRow } from "@/components/ui/Progress";
import { post, ErrorMessage } from "../ui";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useAIProvider } from "@/lib/use-ai-provider";
import { sessionAIKey, withSessionAI } from "@/lib/session-ai-cache";
import {
  COMMON_FRENCH_CONNECTORS,
  CONNECTOR_CATEGORY_LABELS,
  normalizeForSearch,
} from "@/lib/connectors";
import TooltipButton from "@/components/ui/TooltipButton";
import Tooltip from "@/components/ui/Tooltip";

export type CollectionWord = {
  id: string;
  french: string;
  english: string;
  definitionFrench: string | null;
  grammarFrench: string | null;
  partOfSpeech: string | null;
  cefrLevel: string;
  notes: string | null;
  contextSentence: string | null;
  learned: boolean;
  saved?: boolean;
  status?: string | null;
  difficulty?: string | null;
  favorite?: boolean | null;
  repetitions: number;
  details: WordDetails | null;
  /** A tile's light details only (`tileWordDetails`): the card reads the rest when it opens. */
  detailsPending?: boolean;
  /** The forms the tile highlights in its sentence while the details wait. */
  highlightForms?: string[];
};

type Tab = "meaning" | "examples" | "relations" | "forms" | "practice";

interface VocabularyCustomList {
  id: string;
  name: string;
  wordCount: number;
  containsWord: boolean;
}

interface QuizState {
  questionType?: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}
const familyRelationLabels: Record<string, string> = {
  nominalisation: "nom",
  adjectif_derive: "adjectif",
  adverbe_derive: "adverbe",
  forme_feminine: "féminin",
  forme_masculine: "masculin",
  related: "mot lié",
};
type ConjugationMood =
  | "indicatif"
  | "conditionnel"
  | "subjonctif"
  | "impératif"
  | "formes"
  | "constructions";
type ConjugationReference = NonNullable<
  WordDetails["conjugationReference"]
>[number];
const conjugationMoodTabs: { id: ConjugationMood; label: string }[] = [
  { id: "indicatif", label: "Indicatif" },
  { id: "subjonctif", label: "Subjonctif" },
  { id: "conditionnel", label: "Conditionnel" },
  { id: "impératif", label: "Impératif" },
  { id: "formes", label: "Formes" },
  { id: "constructions", label: "Constructions" },
];
const conjugationPersons = [
  { pronoun: "je", person: "1re personne", number: "singulier" },
  { pronoun: "tu", person: "2e personne", number: "singulier" },
  { pronoun: "il/elle/on", person: "3e personne", number: "singulier" },
  { pronoun: "nous", person: "1re personne", number: "pluriel" },
  { pronoun: "vous", person: "2e personne", number: "pluriel" },
  { pronoun: "ils/elles", person: "3e personne", number: "pluriel" },
] as const;

export function buildVisibleConjugations(
  details: WordDetails | null,
): ConjugationReference[] {
  if (details?.conjugationReference?.length)
    return details.conjugationReference;
  if (!details) return [];
  const forms = details.inflections || [];
  const result: ConjugationReference[] = [];
  const moodLabels: Record<string, string> = {
    indicatif: "Indicatif",
    conditionnel: "Conditionnel",
    subjonctif: "Subjonctif",
    impératif: "Impératif",
  };
  const tenseLabels: Record<string, string> = {
    présent: "présent",
    imparfait: "imparfait",
    futur: "futur simple",
    "passé simple": "passé simple · littéraire",
    passé: "passé",
  };
  const finiteGroups = new Map<
    string,
    { mood: string; tense: string; forms: { pronoun: string; form: string }[] }
  >();
  for (const entry of forms) {
    const mood = entry.features.find((feature) => feature in moodLabels);
    const tense = entry.features.find((feature) => feature in tenseLabels);
    const person = entry.features.find((feature) =>
      ["1re personne", "2e personne", "3e personne"].includes(feature),
    );
    const number = entry.features.find((feature) =>
      ["singulier", "pluriel"].includes(feature),
    );
    if (!mood || !tense || !person || !number) continue;
    const pronoun = conjugationPersons.find(
      (candidate) => candidate.person === person && candidate.number === number,
    )?.pronoun;
    if (!pronoun) continue;
    const groupKey = `${mood}:${tense}`;
    const group = finiteGroups.get(groupKey) || { mood, tense, forms: [] };
    if (
      !group.forms.some(
        (form) =>
          form.pronoun === pronoun &&
          form.form.toLocaleLowerCase("fr") ===
            entry.form.toLocaleLowerCase("fr"),
      )
    ) {
      group.forms.push({ pronoun, form: entry.form });
    }
    finiteGroups.set(groupKey, group);
  }
  const tenseOrder = ["présent", "imparfait", "passé simple", "futur", "passé"];
  for (const { mood, tense, forms: paradigmForms } of [
    ...finiteGroups.values(),
  ].sort((a, b) => tenseOrder.indexOf(a.tense) - tenseOrder.indexOf(b.tense))) {
    const label =
      mood === "impératif"
        ? `Impératif ${tenseLabels[tense]}`
        : mood === "indicatif" && tense !== "passé"
          ? tenseLabels[tense].charAt(0).toLocaleUpperCase("fr") +
            tenseLabels[tense].slice(1)
          : mood === "indicatif" && tense === "passé simple"
            ? "Passé simple · littéraire"
            : mood === "subjonctif" && tense === "imparfait"
              ? "Subjonctif imparfait · littéraire"
              : `${moodLabels[mood]} ${tenseLabels[tense]}`;
    result.push({
      mood: mood as ConjugationMood,
      tense,
      label,
      kind: mood === "impératif" ? "impératif" : "simple",
      source: "LEFFF",
      forms: paradigmForms,
      ...(paradigmForms.length < (mood === "impératif" ? 3 : 6)
        ? {
            note: `Le lexique ne fournit que ${paradigmForms.length} forme${paradigmForms.length > 1 ? "s" : ""} pour ce paradigme; les autres restent inconnues.`,
          }
        : {}),
    });
  }
  const passéComposé = details.conjugations?.find(
    (table) => table.tense === "passé composé",
  );
  if (passéComposé)
    result.push({
      mood: "indicatif",
      tense: "passé composé",
      label: "Passé composé",
      kind: "composé",
      source: "IA",
      forms: passéComposé.forms,
      note: "Le participe passé s’accorde selon le sujet et la construction du verbe.",
    });
  const nonPersonal = [
    ...forms
      .filter((entry) => entry.features.includes("infinitif"))
      .map((entry) => ({ pronoun: "Infinitif", form: entry.form })),
    ...forms
      .filter(
        (entry) =>
          entry.features.includes("participe") &&
          entry.features.includes("présent"),
      )
      .flatMap((entry) => [
        { pronoun: "Participe présent", form: entry.form },
        { pronoun: "Gérondif", form: `en ${entry.form}` },
      ]),
    ...forms
      .filter(
        (entry) =>
          entry.features.includes("participe") &&
          entry.features.includes("passé"),
      )
      .map((entry) => ({
        pronoun: `Participe passé · ${entry.features.filter((feature) => ["masculin", "féminin", "singulier", "pluriel"].includes(feature)).join(" ")}`,
        form: entry.form,
      })),
  ];
  if (nonPersonal.length)
    result.push({
      mood: "formes",
      tense: "formes non personnelles",
      label: "Formes non personnelles",
      kind: "non_personnel",
      source: "LEFFF",
      forms: nonPersonal,
    });
  return result;
}

export interface SentenceError {
  original: string;
  corrected: string;
  type:
    | "conjugaison"
    | "grammaire"
    | "orthographe"
    | "accord"
    | "preposition"
    | "vocabulaire"
    | "syntaxe"
    | "registre";
  explanation: string;
  rule?: string;
  example?: string;
}

export interface SentenceEvalState {
  score: number;
  cefrEstimated?: string;
  valid: boolean;
  verdict: string;
  wordUsageStatus: "parfait" | "acceptable" | "incorrect";
  wordUsageFeedback: string;
  summaryFeedback: string;
  breakdown?: {
    grammarScore: number;
    vocabularyScore: number;
    naturalnessScore: number;
  };
  errors: SentenceError[];
  correctedSentence: string;
  nativeAlternative: string;
  nativeAlternativeWhy?: string;
  grammarRuleTip?: string;
}

export function getErrorTypeMeta(type: string) {
  switch (type.toLowerCase()) {
    case "conjugaison":
      return { label: "Conjugaison", colorClass: "purple" };
    case "orthographe":
      return { label: "Orthographe & Accents", colorClass: "coral" };
    case "accord":
      return { label: "Accord", colorClass: "amber" };
    case "preposition":
      return { label: "Préposition", colorClass: "blue" };
    case "grammaire":
      return { label: "Grammaire", colorClass: "amber" };
    case "vocabulaire":
      return { label: "Vocabulaire", colorClass: "teal" };
    case "syntaxe":
      return { label: "Syntaxe & Ordre", colorClass: "indigo" };
    case "registre":
      return { label: "Registre", colorClass: "emerald" };
    default:
      return { label: type, colorClass: "gray" };
  }
}

export function renderAnnotatedSentence(
  sentence: string,
  targetWord: string,
  errors: SentenceError[],
  activeErrorIndex: number | null,
  setActiveErrorIndex: (idx: number | null) => void,
) {
  if (!sentence) return null;

  type Segment = {
    start: number;
    end: number;
    type: "error" | "target";
    errorIndex?: number;
    error?: SentenceError;
    text: string;
  };

  const segments: Segment[] = [];

  // Match errors in sentence
  errors.forEach((err, idx) => {
    if (!err.original) return;
    let pos = 0;
    const lowerSentence = sentence.toLowerCase();
    const lowerOriginal = err.original.toLowerCase();
    while ((pos = lowerSentence.indexOf(lowerOriginal, pos)) !== -1) {
      segments.push({
        start: pos,
        end: pos + err.original.length,
        type: "error",
        errorIndex: idx,
        error: err,
        text: sentence.substring(pos, pos + err.original.length),
      });
      pos += err.original.length;
    }
  });

  // Match target word in sentence
  if (targetWord) {
    let pos = 0;
    const lowerSentence = sentence.toLowerCase();
    const lowerTarget = targetWord.toLowerCase();
    while ((pos = lowerSentence.indexOf(lowerTarget, pos)) !== -1) {
      const end = pos + targetWord.length;
      const overlaps = segments.some(
        (s) => Math.max(s.start, pos) < Math.min(s.end, end),
      );
      if (!overlaps) {
        segments.push({
          start: pos,
          end,
          type: "target",
          text: sentence.substring(pos, end),
        });
      }
      pos += targetWord.length;
    }
  }

  // Sort by start position
  segments.sort((a, b) => a.start - b.start);

  // Filter overlapping
  const cleanSegments: Segment[] = [];
  let lastEnd = 0;
  for (const seg of segments) {
    if (seg.start >= lastEnd) {
      cleanSegments.push(seg);
      lastEnd = seg.end;
    }
  }

  const elements: React.ReactNode[] = [];
  let currentIdx = 0;

  cleanSegments.forEach((seg, i) => {
    if (seg.start > currentIdx) {
      elements.push(
        <span key={`plain-${i}`}>
          {sentence.substring(currentIdx, seg.start)}
        </span>,
      );
    }

    if (seg.type === "error" && seg.error) {
      const isSelected = activeErrorIndex === seg.errorIndex;
      elements.push(
        <SurfaceButton
          key={`err-${i}`}
          className={`eval-token error ${isSelected ? "selected" : ""}`}
          onClick={() => {
            setActiveErrorIndex(isSelected ? null : (seg.errorIndex ?? null));
            const el = document.getElementById(
              `sentence-err-${seg.errorIndex}`,
            );
            if (el) el.scrollIntoView({ behavior: "smooth", block: "nearest" });
          }}
          title={`Faute : ${seg.error.original} → ${seg.error.corrected} (${seg.error.type})`}
        >
          <span className="token-strike">{seg.text}</span>
          <span className="token-arrow">→</span>
          <span className="token-fix">{seg.error.corrected}</span>
        </SurfaceButton>,
      );
    } else if (seg.type === "target") {
      elements.push(
        <span
          key={`target-${i}`}
          className="eval-token target"
          title="Mot cible bien employé"
        >
          {seg.text}
        </span>,
      );
    }

    currentIdx = seg.end;
  });

  if (currentIdx < sentence.length) {
    elements.push(
      <span key="plain-tail">{sentence.substring(currentIdx)}</span>,
    );
  }

  return elements;
}

export interface WordCardProps {
  word: CollectionWord;
  compact?: boolean;
  modalOnly?: boolean;
  onTagClick?: (tag: string) => void;
  initialOpen?: boolean;
  onClose?: () => void;
  formAnalysis?: WordForm | null;
}

export default function WordCard({
  word,
  compact = false,
  modalOnly = false,
  onTagClick,
  initialOpen = false,
  onClose,
  formAnalysis,
}: WordCardProps) {
  const { confirm, confirmDialog } = useConfirmDialog();
  const router = useRouter();
  const { provider } = useAIProvider();

  const [rootWord, setRootWord] = useState<CollectionWord>(word);
  const [activeWord, setActiveWord] = useState<CollectionWord>(word);
  useEffect(() => {
    setRootWord(word);
  }, [word]);
  const [history, setHistory] = useState<CollectionWord[]>([]);
  const [wordStatus, setWordStatus] = useState<
    "to_learn" | "learning" | "mastered" | "review"
  >((word.status as any) || (word.learned ? "mastered" : "to_learn"));
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">(
    (word.difficulty as any) || "medium",
  );
  const [favorite, setFavorite] = useState<boolean>(Boolean(word.favorite));
  const [customLists, setCustomLists] = useState<VocabularyCustomList[]>([]);
  const [listsLoading, setListsLoading] = useState(false);
  const [listPickerOpen, setListPickerOpen] = useState(false);
  const [showCreateList, setShowCreateList] = useState(false);
  const [newListName, setNewListName] = useState("");
  const [creatingList, setCreatingList] = useState(false);
  const [renamingListId, setRenamingListId] = useState("");
  const [renamingListName, setRenamingListName] = useState("");
  const [renamingList, setRenamingList] = useState(false);
  const [changingListId, setChangingListId] = useState("");
  const [listError, setListError] = useState("");
  const listPickerRef = useRef<HTMLDivElement>(null);
  const [deleted, setDeleted] = useState(false);
  const [open, setOpen] = useState(initialOpen);
  const [expanded, setExpanded] = useState(false);
  const cardResize = useWordCardResize(open);
  // Each opening counts toward the Curieux and Érudit badges.
  useEffect(() => {
    if (open) countGameEvent("cards");
  }, [open]);
  // Speed pass (11 Nov): the vocabulary page's tiles carry light details; the whole card is read
  // here when it opens, and its body waits for it, so nothing acts on the light copy.
  const [detailsError, setDetailsError] = useState("");
  const detailsPending = Boolean(rootWord.detailsPending);
  useEffect(() => {
    if (!open || !rootWord.detailsPending) return;
    const id = rootWord.id;
    let live = true;
    setDetailsError("");
    fetch(`/api/vocabulary/${encodeURIComponent(id)}`, { cache: "no-store" })
      .then(async (response) => {
        const saved = await response.json();
        if (!response.ok || saved.id !== id)
          throw new Error(saved.error || "Impossible de charger la fiche.");
        let details: WordDetails | null = null;
        try {
          const parsed = wordDetailsSchema.safeParse(JSON.parse(saved.detailsJson || "null"));
          if (parsed.success) details = parsed.data;
        } catch {}
        if (!live) return;
        const full = (current: CollectionWord): CollectionWord =>
          current.id === id
            ? { ...current, details, detailsPending: false, highlightForms: undefined }
            : current;
        setRootWord(full);
        setActiveWord(full);
      })
      .catch((cause) => {
        if (live)
          setDetailsError(cause instanceof Error ? cause.message : "Impossible de charger la fiche.");
      });
    return () => {
      live = false;
    };
  }, [open, rootWord.id, rootWord.detailsPending]);
  useEffect(() => {
    if (initialOpen) {
      setOpen(true);
      setExpanded(false);
    }
  }, [initialOpen]);
  useEffect(() => {
    setActiveWord(rootWord);
    setHistory([]);
    setWordStatus((rootWord.status as typeof wordStatus) || "to_learn");
    setDifficulty((rootWord.difficulty as typeof difficulty) || "medium");
    setFavorite(Boolean(rootWord.favorite));
    setTab("meaning");
  }, [open]);

  const [tab, setTab] = useState<Tab>("meaning");
  const [relationSection, setRelationSection] = useState("synonyms");
  const contentRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (contentRef.current) contentRef.current.scrollTop = 0;
  }, [tab, activeWord.id]);
  /* The card opens on the page itself (or the open dialog it belongs to), never inside its tile:
   * a tile mid-animation carries a transform, which would hold a fixed backdrop inside it. */
  const placeRef = useRef<HTMLSpanElement>(null);
  const [portalHost, setPortalHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!open) return;
    setPortalHost(
      placeRef.current?.closest<HTMLElement>("dialog[open]") || document.body,
    );
  }, [open]);
  const [conjugationMood, setConjugationMood] =
    useState<ConjugationMood>("indicatif");
  /** The one tense shown (12.19, the user's choice: one tense at a time); "" is the mood's first. */
  const [conjugationTense, setConjugationTense] = useState("");
  const [conjugationNote, setConjugationNote] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loadingInspect, setLoadingInspect] = useState(false);
  const [generatingFamily, setGeneratingFamily] = useState(false);
  const [familyProgress, setFamilyProgress] = useState<{
    preparedWords?: number;
    preparedFamilies?: number;
  }>({});
  const [error, setError] = useState("");
  const unsavedFamily =
    activeWord.saved === false || activeWord.id.startsWith("family-preview:");
  async function saveFamilyPreview() {
    setBusy(true);
    try {
      const result = await post("/api/vocabulary/family/save", {
        details: activeWord.details,
        parentId: rootWord.id.startsWith("family-preview:")
          ? undefined
          : rootWord.id,
      });
      setActiveWord({
        ...result.word,
        learned: !!result.word.learnedAt,
        details: result.word.detailsJson
          ? JSON.parse(result.word.detailsJson)
          : activeWord.details,
      });
      setWordStatus(result.word.status);
      setFavorite(result.word.favorite);
      setDifficulty(result.word.difficulty);
      setRootWord((current) => ({
        ...current,
        ...(current.id.startsWith("family-preview:") &&
        current.french === activeWord.french
          ? { id: result.word.id }
          : {}),
        details: current.details
          ? {
              ...current.details,
              familyPreviews: current.details.familyPreviews.map((p) =>
                p.french === activeWord.french
                  ? { ...p, entryId: result.word.id }
                  : p,
              ),
            }
          : null,
      }));
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible d’enregistrer.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!open || unsavedFamily) return;
    let cancelled = false;
    setListsLoading(true);
    setListError("");
    fetch(`/api/vocabulary/lists?wordId=${encodeURIComponent(activeWord.id)}`, {
      cache: "no-store",
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok)
          throw new Error(result.error || "Impossible de charger les listes.");
        return result as { lists: VocabularyCustomList[] };
      })
      .then((result) => {
        if (!cancelled) setCustomLists(result.lists || []);
      })
      .catch((cause) => {
        if (!cancelled)
          setListError(
            cause instanceof Error
              ? cause.message
              : "Impossible de charger les listes.",
          );
      })
      .finally(() => {
        if (!cancelled) setListsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeWord.id, open]);

  useEffect(() => {
    if (!listPickerOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!listPickerRef.current?.contains(event.target as Node))
        setListPickerOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setListPickerOpen(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [listPickerOpen]);
  const closeModal = () => {
    setOpen(false);
    setExpanded(false);
    onClose?.();
  };
  // Escape closes the card itself, not the window it was opened over. What is open on top of the
  // card (a word's menu, a confirmation) has its Escape first.
  const escape = useRef(closeModal);
  useEffect(() => {
    escape.current = closeModal;
  });
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      const host = placeRef.current?.closest("dialog[open]");
      if ([...document.querySelectorAll("dialog[open]")].some((dialog) => dialog !== host && !dialog.contains(host ?? null))) return;
      event.preventDefault();
      escape.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function saveWordControls(change: Record<string, unknown>) {
    if (activeWord.id.startsWith("family-preview:")) return;
    const response = await fetch("/api/vocabulary/status", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: activeWord.id, ...change }),
    });
    if (!response.ok) {
      const message = await response.text();
      throw new Error(message || "La mise à jour a échoué.");
    }
    if (activeWord.id === rootWord.id)
      setRootWord((current) => ({ ...current, ...change }));
  }

  async function updateStatus(
    newStatus: "to_learn" | "learning" | "mastered" | "review",
  ) {
    setWordStatus(newStatus);
    try {
      await saveWordControls({ status: newStatus });
    } catch (e) {
      setError(e instanceof Error ? e.message : "La mise à jour a échoué.");
    }
  }

  async function updateDifficulty(newDiff: "easy" | "medium" | "hard") {
    setDifficulty(newDiff);
    try {
      await saveWordControls({ difficulty: newDiff });
    } catch (e) {
      setError(e instanceof Error ? e.message : "La mise à jour a échoué.");
    }
  }

  async function toggleFavorite(e?: React.MouseEvent) {
    if (e) e.stopPropagation();
    const nextFav = !favorite;
    setFavorite(nextFav);
    try {
      await saveWordControls({ favorite: nextFav });
    } catch (e) {
      setError(e instanceof Error ? e.message : "La mise à jour a échoué.");
    }
  }

  async function toggleWordList(list: VocabularyCustomList) {
    const inList = !list.containsWord;
    setChangingListId(list.id);
    setListError("");
    setCustomLists((current) =>
      current.map((item) =>
        item.id === list.id
          ? {
              ...item,
              containsWord: inList,
              wordCount: Math.max(0, item.wordCount + (inList ? 1 : -1)),
            }
          : item,
      ),
    );
    try {
      const response = await fetch("/api/vocabulary/lists", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          listId: list.id,
          wordId: activeWord.id,
          inList,
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Impossible de modifier cette liste.");
    } catch (cause) {
      setCustomLists((current) =>
        current.map((item) =>
          item.id === list.id
            ? {
                ...item,
                containsWord: list.containsWord,
                wordCount: list.wordCount,
              }
            : item,
        ),
      );
      setListError(
        cause instanceof Error
          ? cause.message
          : "Impossible de modifier cette liste.",
      );
    } finally {
      setChangingListId("");
    }
  }

  async function createWordList(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newListName.trim();
    if (!name) return;
    setCreatingList(true);
    setListError("");
    try {
      const response = await fetch("/api/vocabulary/lists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, wordId: activeWord.id }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Impossible de créer cette liste.");
      setCustomLists((current) => [result.list, ...current]);
      setNewListName("");
      setShowCreateList(false);
    } catch (cause) {
      setListError(
        cause instanceof Error
          ? cause.message
          : "Impossible de créer cette liste.",
      );
    } finally {
      setCreatingList(false);
    }
  }

  async function renameWordList(
    event: React.FormEvent<HTMLFormElement>,
    list: VocabularyCustomList,
  ) {
    event.preventDefault();
    const name = renamingListName.trim();
    if (!name) return;
    if (name === list.name) {
      setRenamingListId("");
      return;
    }
    setRenamingList(true);
    setListError("");
    try {
      const response = await fetch("/api/vocabulary/lists", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listId: list.id, name }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Impossible de renommer cette liste.");
      setCustomLists((current) =>
        current.map((item) =>
          item.id === list.id ? { ...item, name: result.list.name } : item,
        ),
      );
      setRenamingListId("");
    } catch (cause) {
      setListError(
        cause instanceof Error
          ? cause.message
          : "Impossible de renommer cette liste.",
      );
    } finally {
      setRenamingList(false);
    }
  }

  async function deleteWordList(list: VocabularyCustomList) {
    if (
      !(await confirm({
        title: `Supprimer la liste « ${list.name} » ?`,
        message:
          "La liste et son classement seront supprimés. Les fiches de vocabulaire resteront dans votre collection.",
        confirmLabel: "Supprimer la liste",
        destructive: true,
      }))
    )
      return;
    setListError("");
    try {
      const response = await fetch("/api/vocabulary/lists", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listId: list.id }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Impossible de supprimer cette liste.");
      setCustomLists((current) =>
        current.filter((item) => item.id !== list.id),
      );
    } catch (cause) {
      setListError(
        cause instanceof Error
          ? cause.message
          : "Impossible de supprimer cette liste.",
      );
    }
  }

  async function removeWord() {
    if (
      !(await confirm({
        title: `Supprimer « ${activeWord.french} » ?`,
        message: "Cette fiche sera retirée de votre vocabulaire.",
        confirmLabel: "Supprimer la fiche",
        destructive: true,
      }))
    )
      return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        `/api/vocabulary/${encodeURIComponent(activeWord.id)}`,
        { method: "DELETE" },
      );
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Impossible de supprimer ce mot.");
      setDeleted(true);
      closeModal();
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible de supprimer ce mot.",
      );
    } finally {
      setBusy(false);
    }
  }

  // Practice state
  const [practiceMode, setPracticeMode] = useState<
    "quiz" | "sentence" | "interactive"
  >("quiz");
  const initialQuiz: QuizState | null = activeWord.details?.exercise
    ? {
        question: activeWord.details.exercise.question,
        options: activeWord.details.exercise.options,
        correctIndex: activeWord.details.exercise.correctIndex,
        explanation: activeWord.details.exercise.explanation,
      }
    : null;

  const [currentQuiz, setCurrentQuiz] = useState<QuizState | null>(initialQuiz);
  // A new question starts a new quiz screen, even when the model repeats the old one.
  const [quizSerial, setQuizSerial] = useState(0);
  function showQuiz(quiz: QuizState | null) {
    setCurrentQuiz(quiz);
    setQuizSerial((serial) => serial + 1);
  }
  const [generatingQuiz, setGeneratingQuiz] = useState(false);

  // Sentence evaluation state
  const [sentenceInput, setSentenceInput, forgetSentence] = useSavedText(`sentence:${activeWord.french}`);
  const [submittedSentence, setSubmittedSentence] = useState("");
  const [activeErrorIndex, setActiveErrorIndex] = useState<number | null>(null);
  const [copiedState, setCopiedState] = useState<"corrected" | "native" | null>(
    null,
  );
  const [evaluatingSentence, setEvaluatingSentence] = useState(false);
  const [sentenceResult, setSentenceResult] =
    useState<SentenceEvalState | null>(null);

  async function copyToClipboard(text: string, type: "corrected" | "native") {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedState(type);
      setTimeout(() => setCopiedState(null), 2000);
    } catch {}
  }

  // On-demand translations for sentences and mistake traps if not pre-generated
  const [extraTranslations, setExtraTranslations] = useState<{
    [key: string]: string;
  }>({});
  const [translatingKey, setTranslatingKey] = useState<string | null>(null);

  async function fetchTranslationIfNeeded(text: string, key: string) {
    if (extraTranslations[key]) return;
    setTranslatingKey(key);
    try {
      const res = await withSessionAI<{ translation: string }>(
        sessionAIKey("word-card-translation", provider, text),
        () =>
          post<{ translation: string }>("/api/vocabulary/translate", {
            text,
            provider,
          }),
      );
      if (res.translation) {
        setExtraTranslations((prev) => ({ ...prev, [key]: res.translation }));
      }
    } catch {
    } finally {
      setTranslatingKey(null);
    }
  }

  const d = activeWord.details;
  const activeHeadword = vocabularyHeadword(
    activeWord.french,
    activeWord.partOfSpeech,
    d?.gender,
    d?.grammarFrench,
  );
  const rootHeadword = vocabularyHeadword(
    rootWord.french,
    rootWord.partOfSpeech,
    rootWord.details?.gender,
    rootWord.details?.grammarFrench,
  );
  const isVerb =
    activeWord.partOfSpeech === "verbe" || d?.partOfSpeech === "verbe";
  const visibleConjugations = isVerb ? buildVisibleConjugations(d) : [];
  const targetWordForms = Array.from(
    // Highlight the verb itself rather than an auxiliary or a whole construction.
    new Set(
      [
        ...(d?.inflections || []).map((entry) => entry.form),
        ...(d?.conjugations || []).flatMap((table) =>
          table.forms.map((form) => form.form),
        ),
        ...visibleConjugations.flatMap((paradigm) =>
          paradigm.forms.map((form) => form.form.replace(/^en\s+/i, "").trim()),
        ),
      ].filter((form) => !isVerb || !/\s/.test(form.trim())),
    ),
  );
  const inflectionGroups = Array.from(
    (d?.inflections || []).reduce((groups, inflection) => {
      const existing = groups.get(inflection.form) || new Set<string>();
      inflection.features.forEach((feature) => existing.add(feature));
      groups.set(inflection.form, existing);
      return groups;
    }, new Map<string, Set<string>>()),
    ([form, features]) => ({ form, features: Array.from(features) }),
  );
  const representedVerbForms = new Set(
    visibleConjugations.flatMap((paradigm) =>
      paradigm.forms.map((form) =>
        form.form
          .replace(/^en\s+/i, "")
          .trim()
          .toLocaleLowerCase("fr"),
      ),
    ),
  );
  const unrepresentedVerbForms = inflectionGroups.filter(
    (entry) =>
      !representedVerbForms.has(entry.form.trim().toLocaleLowerCase("fr")),
  );
  const isAdverb =
    activeWord.partOfSpeech === "adverbe" || d?.partOfSpeech === "adverbe";
  const adverbAlternatives = inflectionGroups.filter(
    (entry) =>
      entry.form.trim().toLocaleLowerCase("fr") !==
      activeWord.french.trim().toLocaleLowerCase("fr"),
  );
  const adverbIsInvariant = isAdverb && adverbAlternatives.length === 0;
  const connectorDefinition = COMMON_FRENCH_CONNECTORS.find(
    (entry) =>
      normalizeForSearch(entry.connector) ===
      normalizeForSearch(activeWord.french),
  );
  const isConnector =
    activeWord.partOfSpeech === "connecteur" || Boolean(connectorDefinition);
  const nounFormRows = ["masculin", "féminin"].flatMap((gender) =>
    ["singulier", "pluriel"].flatMap((number) => {
      const forms = inflectionGroups
        .filter(
          (entry) =>
            entry.features.includes(gender) && entry.features.includes(number),
        )
        .map((entry) => entry.form);
      return forms.length
        ? [{ gender, number, forms: Array.from(new Set(forms)) }]
        : [];
    }),
  );
  const adjectiveFormRows = [
    { gender: "masculin", number: "singulier", label: "Masculin singulier" },
    { gender: "féminin", number: "singulier", label: "Féminin singulier" },
    { gender: "masculin", number: "pluriel", label: "Masculin pluriel" },
    { gender: "féminin", number: "pluriel", label: "Féminin pluriel" },
  ].flatMap((slot) => {
    const forms = inflectionGroups
      .filter(
        (entry) =>
          entry.features.includes(slot.gender) &&
          entry.features.includes(slot.number),
      )
      .map((entry) => entry.form);
    return forms.length ? [{ ...slot, forms: Array.from(new Set(forms)) }] : [];
  });
  const structuredNonVerbForms = new Set(
    [
      ...(activeWord.partOfSpeech === "nom"
        ? nounFormRows
        : activeWord.partOfSpeech === "adjectif"
          ? adjectiveFormRows
          : []
      ).flatMap((row) => row.forms),
      ...(isAdverb ? inflectionGroups.map((entry) => entry.form) : []),
    ].map((form) => form.trim().toLocaleLowerCase("fr")),
  );
  const unclassifiedNonVerbForms = inflectionGroups.filter(
    (entry) =>
      !structuredNonVerbForms.has(entry.form.trim().toLocaleLowerCase("fr")),
  );
  const nonVerbResidualNote =
    activeWord.partOfSpeech === "nom" || activeWord.partOfSpeech === "adjectif"
      ? "Formes reconnues que le lexique ne permet pas de classer par genre ou par nombre."
      : "Formes conservées dans la référence lexicale, sans catégorie morphologique plus précise.";
  const tags =
    d?.tags && Array.isArray(d.tags) && d.tags.length > 0 ? d.tags : [];
  const displayExample =
    d?.examples?.find(
      (example) =>
        example.french !== activeWord.contextSentence &&
        example.french.length <= 350 &&
        example.english?.trim(),
    ) || d?.examples?.find((example) => example.french.length <= 350);
  const displaySentence =
    displayExample?.french ||
    (activeWord.contextSentence && activeWord.contextSentence.length <= 350
      ? activeWord.contextSentence
      : null);
  const contextSentenceEnglish = displayExample?.english;

  function handleTagClick(e: React.MouseEvent, tag: string) {
    if (onTagClick) {
      e.stopPropagation();
      onTagClick(tag);
    }
  }

  const [audioSpeed, setAudioSpeed] = useState<number>(() => {
    try {
      return getAudioSettings().speed;
    } catch {
      return 1.0;
    }
  });
  const [playingAudioText, setPlayingAudioText] = useState<string | null>(null);

  useEffect(() => {
    return subscribeAudioSettings((s) => {
      setAudioSpeed(s.speed);
    });
  }, []);

  async function playAudio(e?: React.MouseEvent, textToSpeak?: string) {
    if (e) e.stopPropagation();
    const text = textToSpeak || activeWord.french;
    if (!text) return;

    try {
      setPlayingAudioText(text);
      await playFrenchAudio(text, {
        source: { title: "Carte de mot" },
        customSettings: { speed: audioSpeed },
        onSpeedChange: setAudioSpeed,
        onEnded: () => setPlayingAudioText(null),
        onStop: () => setPlayingAudioText(null),
        onError: () => setPlayingAudioText(null),
      });
    } catch {
      setPlayingAudioText(null);
    }
  }

  function cycleSpeed(e: React.MouseEvent) {
    e.stopPropagation();
    const speeds = [1.0, 0.85, 0.75, 1.15];
    const currentIndex = speeds.findIndex(
      (s) => Math.abs(s - audioSpeed) < 0.05,
    );
    const nextSpeed = speeds[(currentIndex + 1) % speeds.length];
    saveAudioSettings({ speed: nextSpeed });
    setAudioSpeed(nextSpeed);
  }

  // Look up a clicked word: checks local database first to avoid spending AI quota!
  async function inspectWord(
    query: string,
    partOfSpeech?: string,
    familySwitch = false,
  ) {
    if (
      !query ||
      (query.toLowerCase() === activeWord.french.toLowerCase() &&
        (!partOfSpeech || partOfSpeech === activeWord.partOfSpeech))
    )
      return;
    const preview = rootWord.details?.familyPreviews?.find(
      (item) =>
        item.french.toLocaleLowerCase("fr") === query.toLocaleLowerCase("fr") &&
        (!partOfSpeech || item.partOfSpeech === partOfSpeech),
    );
    if (familySwitch && query === rootWord.french) {
      setActiveWord(rootWord);
      setWordStatus(
        (rootWord.status as "to_learn" | "learning" | "mastered" | "review") ||
          (rootWord.learned ? "mastered" : "to_learn"),
      );
      setFavorite(Boolean(rootWord.favorite));
      setDifficulty(
        (rootWord.difficulty as "easy" | "medium" | "hard") || "medium",
      );
      setTab("meaning");
      return;
    }
    if (preview) {
      if (preview.entryId) {
        const r = await fetch(
          `/api/vocabulary/${encodeURIComponent(preview.entryId)}`,
        );
        if (r.ok) {
          const saved = await r.json();
          if (saved.id) {
            setActiveWord({
              ...saved,
              learned: !!saved.learnedAt,
              details: saved.detailsJson ? JSON.parse(saved.detailsJson) : null,
            });
            setWordStatus(saved.status);
            setFavorite(saved.favorite);
            setDifficulty(saved.difficulty);
            setTab("meaning");
            return;
          }
        }
      }
      const details = { ...preview.details, familyPreviews: [] } as WordDetails;
      setActiveWord({
        id: `family-preview:${preview.french}`,
        french: details.french,
        english: details.english,
        definitionFrench: details.definitionFrench,
        grammarFrench: details.grammarFrench,
        partOfSpeech: details.partOfSpeech,
        cefrLevel: details.cefrLevel,
        notes: details.notes,
        contextSentence: details.examples[0]?.french || null,
        learned: false,
        repetitions: 0,
        details,
      });
      setTab("meaning");
      setWordStatus("to_learn");
      setFavorite(false);
      setDifficulty("medium");
      showQuiz(details.exercise ?? null);
      return;
    }
    setLoadingInspect(true);
    setError("");
    try {
      const res = familySwitch
        ? await (async () => {
            const result = await fetch(
              `/api/vocabulary/search?query=${encodeURIComponent(query)}&partOfSpeech=${encodeURIComponent(partOfSpeech || "")}`,
            );
            if (!result.ok)
              throw new Error("Impossible de consulter cette fiche.");
            const found = await result.json();
            if (!found.word || !found.word.saved)
              throw new Error(
                "Actualisez la fiche d’origine pour préparer cet aperçu de famille.",
              );
            return found;
          })()
        : await post("/api/vocabulary/search", {
            query,
            partOfSpeech,
            level: activeWord.cefrLevel || "B1",
            provider: provider === "manual" ? "gemini" : provider,
          });

      if (res.word) {
        let details: WordDetails | null = null;
        try {
          details =
            typeof res.word.detailsJson === "string"
              ? JSON.parse(res.word.detailsJson)
              : res.word.detailsJson;
        } catch {}

        const newWord: CollectionWord = {
          id: res.word.id,
          french: res.word.french,
          english: res.word.english,
          definitionFrench: res.word.definitionFrench,
          grammarFrench: res.word.grammarFrench,
          partOfSpeech: res.word.partOfSpeech,
          cefrLevel: res.word.cefrLevel,
          notes: res.word.notes,
          contextSentence: res.word.contextSentence,
          learned: !!res.word.learnedAt,
          status: res.word.status,
          difficulty: res.word.difficulty,
          favorite: res.word.favorite,
          repetitions: res.word.repetitions || 0,
          details,
        };

        if (!familySwitch) setHistory((prev) => [...prev, activeWord]);
        setActiveWord(newWord);
        setWordStatus(
          (newWord.status as "to_learn" | "learning" | "mastered" | "review") ||
            (newWord.learned ? "mastered" : "to_learn"),
        );
        setDifficulty(
          (newWord.difficulty as "easy" | "medium" | "hard") || "medium",
        );
        setFavorite(Boolean(newWord.favorite));
        setTab("meaning");
        setSentenceResult(null);

        // Reset quiz for the new word
        if (details?.exercise) {
          showQuiz({
            question: details.exercise.question,
            options: details.exercise.options,
            correctIndex: details.exercise.correctIndex,
            explanation: details.exercise.explanation,
          });
        } else {
          showQuiz(null);
        }
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Impossible de charger la fiche.",
      );
    } finally {
      setLoadingInspect(false);
    }
  }

  function goBackInHistory() {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((prevH) => prevH.slice(0, -1));
    setActiveWord(prev);
    setTab("meaning");
  }

  function applyEnrichedDetails(details: WordDetails) {
    if (activeWord.id === rootWord.id)
      setRootWord((current) => ({
        ...current,
        english: details.english,
        definitionFrench: details.definitionFrench,
        grammarFrench: details.grammarFrench,
        details,
      }));

    setActiveWord((current) => ({
      ...current,
      english: details.english,
      definitionFrench: details.definitionFrench,
      grammarFrench: details.grammarFrench,
      partOfSpeech: details.partOfSpeech,
      notes: details.notes,
      contextSentence: details.examples?.[0]?.french || current.contextSentence,
      details,
    }));
    if (details.exercise) showQuiz({ ...details.exercise });
    setTab("meaning");
  }

  async function completeWordFamily() {
    if (generatingFamily || loadingInspect) return;
    setGeneratingFamily(true);
    setError("");
    try {
      let result = await post("/api/vocabulary/enrich", {
        id: rootWord.id,
        provider,
        onlyIfIncomplete: true,
      });
      while (result.draftId && !result.ready && !result.prompt) {
        setFamilyProgress(result);
        result = await post("/api/vocabulary/enrich", {
          id: rootWord.id,
          provider,
          onlyIfIncomplete: true,
          draftId: result.draftId,
        });
      }
      if (result.prompt)
        throw new Error(
          "Réessayez d’actualiser la fiche avec votre connexion IA.",
        );
      if (result.details) applyEnrichedDetails(result.details);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible de compléter la famille.",
      );
    } finally {
      setGeneratingFamily(false);
    }
  }

  // Generate dynamic quiz question with AI
  async function generateDynamicQuiz() {
    setGeneratingQuiz(true);
    setError("");
    try {
      const res = await post("/api/vocabulary/quiz", {
        word: activeWord.french,
        level: activeWord.cefrLevel || "B1",
        provider: provider === "manual" ? "gemini" : provider,
        previousQuestion: currentQuiz?.question,
      });

      if (res.quiz) {
        showQuiz({
          questionType: res.quiz.questionType,
          question: res.quiz.question,
          options: res.quiz.options,
          correctIndex: res.quiz.correctIndex,
          explanation: res.quiz.explanation,
        });
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossible de générer un quiz dynamique.",
      );
    } finally {
      setGeneratingQuiz(false);
    }
  }

  // Evaluate user sentence production with AI
  async function evaluateSentence() {
    if (!sentenceInput.trim()) return;
    setEvaluatingSentence(true);
    setError("");
    const toEvaluate = sentenceInput.trim();
    try {
      const res = await post("/api/vocabulary/evaluate-sentence", {
        word: activeWord.french,
        sentence: toEvaluate,
        level: activeWord.cefrLevel || "B1",
        provider: provider === "manual" ? "gemini" : provider,
      });

      setSubmittedSentence(toEvaluate);
      setSentenceResult(res);
      forgetSentence();
      setActiveErrorIndex(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Impossible d'évaluer la phrase.",
      );
    } finally {
      setEvaluatingSentence(false);
    }
  }

  const tabs: [Tab, string, typeof LessonIcon][] = [
    ["meaning", "Sens", LessonIcon],
    ["examples", "Exemples", PhrasesIcon],
    ["relations", "Relations", WordFamilyIcon],
    ["forms", isVerb ? "Conjugaison" : "Grammaire", TableIcon],
    ["practice", "Pratiquer", AskPracticeIcon],
  ];

  const tileStatus =
    rootWord.status || (rootWord.learned ? "mastered" : "to_learn");
  const tileFavorite = Boolean(rootWord.favorite);
  const tileTags = rootWord.details?.tags || [];
  const tileExample = rootWord.details?.examples?.[0];
  const tileSentence = tileExample?.french || rootWord.contextSentence;
  if (deleted) return null;

  return formatQuotedNodes(
    <>
      {!modalOnly && (
        <article
          className={`word-tile word-tile-modern ${compact ? "word-tile-compact" : ""}`}
          onClick={() => setOpen(true)}
          tabIndex={0}
          onKeyDown={(e) => {
            if (
              (e.key === "Enter" || e.key === " ") &&
              e.target === e.currentTarget
            ) {
              e.preventDefault();
              setOpen(true);
            }
          }}
        >
          <div className="word-tile-top">
            <div className="word-tile-meta">
              <Badge>{rootWord.cefrLevel}</Badge>
              <span className="word-kind">
                {rootWord.partOfSpeech || "mot"}
              </span>
              {rootWord.details?.register &&
                rootWord.details.register !== "courant" && (
                  <span className="word-register-badge">
                    {rootWord.details?.register}
                  </span>
                )}
            </div>
            <ControlGroup className="word-tile-quick-actions">
              <ControlButton
                variant="icon"
                className="word-tile-favorite"
                aria-pressed={tileFavorite}
                onClick={async (e) => {
                  e.stopPropagation();
                  try {
                    const response = await fetch("/api/vocabulary/status", {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        id: rootWord.id,
                        favorite: !tileFavorite,
                      }),
                    });
                    if (!response.ok)
                      throw new Error("La mise à jour a échoué.");
                    setRootWord((current) => ({
                      ...current,
                      favorite: !tileFavorite,
                    }));
                    if (activeWord.id === rootWord.id)
                      setFavorite(!tileFavorite);
                  } catch (e) {
                    setError(
                      e instanceof Error
                        ? e.message
                        : "La mise à jour a échoué.",
                    );
                  }
                }}
                tooltip={
                  tileFavorite ? "Retirer des favoris" : "Ajouter aux favoris"
                }
                aria-label={
                  tileFavorite ? "Retirer des favoris" : "Ajouter aux favoris"
                }
              >
                <FavoriteIcon
                  size={iconSize.md}
                  fill={tileFavorite ? "currentColor" : "none"}
                />
              </ControlButton>
              <ControlButton
                variant="icon"
                className="word-tile-listen"
                onClick={(e) => void playAudio(e, rootWord.french)}
                tooltip="Écouter la prononciation"
                aria-label="Écouter la prononciation"
              >
                {playingAudioText === rootWord.french ? (
                  <SoundBars />
                ) : (
                  <ListenIcon size={iconSize.md} />
                )}
              </ControlButton>
            </ControlGroup>
          </div>

          <div className="word-tile-frequency-row">
            <WordFrequencyIndicator
              rank={frequencyRank(rootWord.french)}
              estimate={rootWord.details?.usageFrequency}
            />
          </div>

          <div className="word-tile-title">
            {/* Plain text in the list; the letters only while the word is spoken, so 36 tiles don't
                send a span per letter (12.19, measured on /vocabulary). */}
            <h2 lang="fr" aria-label={rootHeadword}>
              {playingAudioText === rootWord.french ? (
                <AnimatedWord text={rootHeadword} rise={false} lit />
              ) : (
                rootHeadword
              )}
            </h2>
          </div>

          <div className="word-tile-pronunciation" aria-label="Prononciation">
            <PronunciationText
              word={rootWord.french}
              ipa={rootWord.details?.pronunciation}
              simplified={rootWord.details?.pronunciationSimple}
            />
          </div>
          <p className="word-tile-translation" lang="en">
            {rootWord.english}
          </p>

          <p className="word-tile-def">
            {rootWord.details?.definitionFrench ||
              rootWord.definitionFrench ||
              rootWord.notes ||
              "Ouvrez la fiche pour enrichir ce mot."}
          </p>

          {tileSentence && !compact && (
            <section className="word-tile-example" aria-label="En contexte">
              <span className="word-tile-example-label">
                <IconMark tint={wordActionTone.context} size="bare">
                  <InSentenceIcon size={iconSize.sm} />
                </IconMark>
                En contexte
              </span>
              <blockquote lang="fr">
                <InteractiveText
                  text={tileSentence}
                  targetWord={rootWord.french}
                  targetWordForms={rootWord.detailsPending ? rootWord.highlightForms : targetWordForms}
                />
              </blockquote>
            </section>
          )}

          {tileTags.length > 0 && (
            <div className="word-tags-row">
              {tileTags.slice(0, 2).map((tag) => (
                <SurfaceButton
                  key={tag}
                  className="word-tag-chip"
                  onClick={(e) => handleTagClick(e, tag)}
                  title={`Catégorie : ${tag}`}
                >
                  <KeywordIcon size={iconSize.xs} aria-hidden="true" />
                  {tag}
                </SurfaceButton>
              ))}
              {tileTags.length > 2 && (
                <span
                  className="word-tile-tag-count"
                  aria-label={`${tileTags.length - 2} autres catégories dans la fiche`}
                >
                  +{tileTags.length - 2}
                </span>
              )}
            </div>
          )}

          <footer>
            <div className="word-tile-progress">
              <span className={`word-status-pill status-${tileStatus}`}>
                {(() => {
                  const StatusGlyph =
                    learningStatusIcons[tileStatus] ||
                    learningStatusIcons.learning;
                  return (
                    <IconMark tint={wordStatusTone[tileStatus]} size="bare">
                      <StatusGlyph size={iconSize.sm} />
                    </IconMark>
                  );
                })()}
                {tileStatus === "mastered"
                  ? "Acquis"
                  : tileStatus === "review"
                    ? "À réviser"
                    : tileStatus === "to_learn"
                      ? "À apprendre"
                      : "En cours"}
              </span>
              <small>
                {rootWord.repetitions
                  ? `${rootWord.repetitions} révision${rootWord.repetitions > 1 ? "s" : ""}`
                  : "Pas encore révisé"}
              </small>
            </div>
            <ControlButton
              variant="icon"
              className="word-tile-explore"
              aria-label={`Ouvrir la fiche ${rootHeadword}`}
              tooltip="Ouvrir la fiche"
            >
              <MoreIcon size={iconSize.md} />
            </ControlButton>
          </footer>
        </article>
      )}

      <span ref={placeRef} hidden />
      {open &&
        portalHost &&
        createPortal(
        <div className="word-modal-backdrop material-scrim" onMouseDown={closeModal}>
          <section
            ref={cardResize.ref}
            style={cardResize.style}
            className={`lexical-modal word-card-modern material-popover${expanded ? " lexical-modal-expanded" : ""}${tab === "relations" ? ` ${relationsStyle.compactModal}` : ""}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="lexical-word-title"
            onMouseDown={(e) => e.stopPropagation()}
          >
            {cardResize.handles}
            {detailsPending ? (
              <div className="lexical-head">
                <h2 id="lexical-word-title" lang="fr">{rootHeadword}</h2>
                {detailsError ? (
                  <ErrorMessage message={detailsError} report="Word card: details" />
                ) : (
                  <LoadingRow>Ouverture de la fiche…</LoadingRow>
                )}
              </div>
            ) : (<>
            <header className="lexical-head">
              <div className="lexical-head-main">
                {history.length > 0 && (
                  <ControlButton
                    variant="quiet"
                    size="comfortable"
                    className="modal-back-btn"
                    onClick={goBackInHistory}
                    tooltip="Revenir au mot précédent"
                    icon={<BackIcon size={iconSize.md} />}
                  >
                    Retour à « {history[history.length - 1].french} »
                  </ControlButton>
                )}

                <div className="lexical-meta-line">
                  <Badge>{activeWord.cefrLevel}</Badge>

                  <span className="word-kind">{activeWord.partOfSpeech}</span>
                  <WordFrequencyIndicator
                    rank={frequencyRank(activeWord.french)}
                    estimate={d?.usageFrequency}
                    detailed
                  />
                  {d?.register && d.register !== "courant" && (
                    <span className="word-register-badge">{d.register}</span>
                  )}
                  {loadingInspect && (
                    <span className="lexical-loading" role="status">
                      <LoadingIcon size={iconSize.xs} className="spin" />
                      Chargement de la fiche…
                    </span>
                  )}
                </div>

                <div className="lexical-title lexical-hero-row">
                  <div className="lexical-title-copy">
                    <h2
                      id="lexical-word-title"
                      lang="fr"
                      aria-label={activeHeadword}
                    >
                      <AnimatedWord
                        key={activeWord.id}
                        text={activeHeadword}
                        lit={playingAudioText === activeWord.french}
                      />
                    </h2>
                    <div
                      className="lexical-pronunciation"
                      aria-label="Prononciation"
                    >
                      <PronunciationText
                        word={activeWord.french}
                        ipa={d?.pronunciation}
                        simplified={d?.pronunciationSimple}
                      />
                    </div>
                    <p lang="en">{activeWord.english}</p>
                  </div>
                </div>

                <div
                  className="word-family-switcher"
                  role="group"
                  aria-label="Entrées de la famille de mots"
                >
                  <span className="lexical-row-label">
                    <IconMark tint={wordActionTone.card} size="bare">
                      <WordFamilyIcon size={iconSize.sm} />
                    </IconMark>
                    Famille de mots
                  </span>
                  {(rootWord.details?.familyCards?.length
                    ? rootWord.details.familyCards
                    : [
                        {
                          french: activeWord.french,
                          partOfSpeech: activeWord.partOfSpeech || "nom",
                        },
                      ]
                  ).map((entry) => (
                    <Chip
                      key={`${entry.french}-${entry.partOfSpeech}`}
                      className="word-family-entry"
                      selected={
                        entry.french === activeWord.french &&
                        entry.partOfSpeech === activeWord.partOfSpeech
                      }
                      disabled={loadingInspect || generatingFamily}
                      onClick={() =>
                        void inspectWord(entry.french, entry.partOfSpeech, true)
                      }
                    >
                      {vocabularyHeadword(
                        entry.french,
                        entry.partOfSpeech,
                        entry.french === rootWord.french
                          ? rootWord.details?.gender
                          : rootWord.details?.familyPreviews?.find(
                              (preview) =>
                                preview.french === entry.french &&
                                preview.partOfSpeech === entry.partOfSpeech,
                            )?.details.gender,
                      )}
                      {" "}
                      <small>{entry.partOfSpeech}</small>
                    </Chip>
                  ))}
                  <ControlButton
                    variant="icon"
                    className="word-family-complete"
                    aria-label="Compléter la famille de mots"
                    tooltip="Générer ensemble les entrées de la famille"
                    disabled={generatingFamily || loadingInspect}
                    onClick={() => void completeWordFamily()}
                  >
                    {generatingFamily ? (
                      <LoadingIcon size={iconSize.md} className="spin" />
                    ) : (
                      <AiIcon size={iconSize.md} />
                    )}
                  </ControlButton>
                </div>

                {d?.familyNote &&
                  !d.familyPreviews.length &&
                  (d.familyCards?.length || 0) <= 1 && (
                    <p className="small muted word-family-empty-note">
                      {formatQuotedNodes(d.familyNote)}
                    </p>
                  )}
                {generatingFamily && (
                  <VocabularyProgress
                    busy
                    words={familyProgress.preparedWords}
                    families={familyProgress.preparedFamilies}
                    label="Préparation des fiches de famille…"
                  />
                )}
                {formAnalysis && activeWord.id === word.id && (
                  <WordFormAnalysis analysis={formAnalysis} />
                )}
                {tags.length > 0 && (
                  <div className="modal-tags-list">
                    {tags.map((tag) => (
                      <SurfaceButton
                        key={tag}
                        className="word-tag-chip"
                        onClick={(e) => handleTagClick(e, tag)}
                        title={`Catégorie : ${tag}`}
                      >
                        <KeywordIcon size={iconSize.xs} aria-hidden="true" />
                        {tag}
                      </SurfaceButton>
                    ))}
                  </div>
                )}
              </div>
              <div className="lexical-title-actions lexical-head-actions">
                <ControlGroup aria-label="Outils de la fiche">
                <ControlButton
                  variant="icon"
                  className="lexical-listen"
                  onClick={playAudio}
                  aria-label="Écouter la prononciation"
                  tooltip="Écouter la prononciation"
                >
                  {playingAudioText === activeWord.french ? (
                    <SoundBars />
                  ) : (
                    <ListenIcon size={iconSize.md} />
                  )}
                </ControlButton>
                <ControlButton
                  variant="icon"
                  onClick={cycleSpeed}
                  className="lexical-speed-control"
                  aria-label={`Vitesse d’élocution : ${audioSpeed.toFixed(2)} fois`}
                  tooltip="Changer la vitesse d’élocution"
                >
                  {audioSpeed.toFixed(2)}×
                </ControlButton>
                <div className="lexical-list-picker" ref={listPickerRef}>
                  <ControlButton
                    variant="icon"
                    className={
                      "lexical-list-trigger " +
                      (customLists.some((list) => list.containsWord)
                        ? "active"
                        : "")
                    }
                    onClick={() => {
                      if (unsavedFamily) return;
                      setListPickerOpen((current) => !current);
                      setListError("");
                    }}
                    aria-label={
                      customLists.some((list) => list.containsWord)
                        ? "Dans" +
                          customLists.filter((list) => list.containsWord)
                            .length +" liste(s). Gérer les listes"
                        : "Ajouter à une liste"
                    }
                    aria-haspopup="dialog"
                    aria-expanded={listPickerOpen}
                    aria-controls={listPickerOpen ? "lexical-word-list-picker" : undefined}
                    tooltip={
                      customLists.some((list) => list.containsWord)
                        ? "Gérer les listes"
                        : "Ajouter à une liste"
                    }
                  >
                    {customLists.some((list) => list.containsWord) ? (
                      <ListIcon size={iconSize.md} />
                    ) : (
                      <AddIcon size={iconSize.md} />
                    )}
                  </ControlButton>
                  {listPickerOpen && (
                    <WordListPopover
                      anchor={listPickerRef}
                      word={activeWord.french}
                    >
                      <div className={listStyles.head}>
                        <div>
                          <span className={listStyles.kicker}>Vos listes</span>
                          <strong>Classer ce mot</strong>
                          <span className={listStyles.word} lang="fr">
                            {activeWord.french}
                          </span>
                        </div>
                        <ControlButton
                          variant="icon"
                          aria-label="Fermer les listes"
                          tooltip="Fermer"
                          onClick={() => setListPickerOpen(false)}
                        >
                          <CloseIcon size={iconSize.md} />
                        </ControlButton>
                      </div>
                      {listsLoading ? (
                        <div className={listStyles.state} role="status">
                          <LoadingIcon size={iconSize.sm} className="spin" />
                          Chargement des listes…
                        </div>
                      ) : customLists.length ? (
                        <div className={listStyles.options}>
                          {customLists.map((list) => (
                            <div className={listStyles.group} key={list.id}>
                              <div className={listStyles.option}>
                                <SurfaceButton
                                  className={listStyles.toggle}
                                  onClick={() => void toggleWordList(list)}
                                  disabled={changingListId === list.id}
                                  aria-pressed={list.containsWord}
                                >
                                  <IconMark
                                    tint={
                                      list.containsWord
                                        ? wordActionTone.card
                                        : undefined
                                    }
                                  >
                                    {changingListId === list.id ? (
                                      <LoadingIcon
                                        size={iconSize.sm}
                                        className="spin"
                                      />
                                    ) : list.containsWord ? (
                                      <CorrectIcon size={iconSize.sm} />
                                    ) : (
                                      <AddIcon size={iconSize.sm} />
                                    )}
                                  </IconMark>
                                  <span className={listStyles.copy}>
                                    <b>{list.name}</b>
                                    <small>
                                      {list.wordCount} mot
                                      {list.wordCount === 1 ? "" : "s"}
                                    </small>
                                  </span>
                                </SurfaceButton>
                                <ControlButton
                                  variant="icon"
                                  size="inline"
                                  onClick={() => {
                                    setRenamingListId(list.id);
                                    setRenamingListName(list.name);
                                    setListError("");
                                  }}
                                  aria-label={"Renommer la liste" + list.name}
                                  tooltip="Renommer la liste"
                                >
                                  <EditIcon size={iconSize.sm} />
                                </ControlButton>
                                <ControlButton
                                  variant="icon"
                                  size="inline"
                                  danger
                                  onClick={() => void deleteWordList(list)}
                                  aria-label={"Supprimer la liste" + list.name}
                                  tooltip="Supprimer la liste"
                                >
                                  <DeleteIcon size={iconSize.sm} />
                                </ControlButton>
                              </div>
                              {renamingListId === list.id && (
                                <form
                                  className={listStyles.form}
                                  onSubmit={(event) =>
                                    void renameWordList(event, list)
                                  }
                                >
                                  <TextField
                                    label="Nouveau nom de la liste"
                                    autoFocus
                                    maxLength={40}
                                    value={renamingListName}
                                    onChange={(event) =>
                                      setRenamingListName(event.target.value)
                                    }
                                  />
                                  <ControlButton
                                    variant="icon"
                                    type="submit"
                                    aria-label="Enregistrer le nom"
                                    tooltip="Enregistrer le nom"
                                    disabled={
                                      !renamingListName.trim() || renamingList
                                    }
                                  >
                                    {renamingList ? (
                                      <LoadingIcon
                                        size={iconSize.sm}
                                        className="spin"
                                      />
                                    ) : (
                                      <ConfirmIcon size={iconSize.sm} />
                                    )}
                                  </ControlButton>
                                  <ControlButton
                                    variant="icon"
                                    aria-label="Annuler le renommage"
                                    tooltip="Annuler"
                                    onClick={() => setRenamingListId("")}
                                  >
                                    <CancelIcon size={iconSize.sm} />
                                  </ControlButton>
                                </form>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className={listStyles.empty}>
                          <IconMark tint={wordActionTone.card}>
                            <ListIcon size={iconSize.md} />
                          </IconMark>
                          <b>Vos listes commencent ici</b>
                          <p>
                            Créez des groupes personnels pour retrouver vos mots
                            plus facilement.
                          </p>
                        </div>
                      )}
                      {listError && (
                        <p className={listStyles.error} role="alert">
                          {listError}
                        </p>
                      )}
                      {showCreateList ? (
                        <form
                          className={listStyles.form}
                          onSubmit={(event) => void createWordList(event)}
                        >
                          <TextField
                            label="Nom de la nouvelle liste"
                            autoFocus
                            maxLength={40}
                            value={newListName}
                            onChange={(event) =>
                              setNewListName(event.target.value)
                            }
                            placeholder="Nom de la liste"
                          />
                          <ControlButton
                            type="submit"
                            size="comfortable"
                            tinted
                            disabled={!newListName.trim() || creatingList}
                            icon={
                              creatingList ? (
                                <LoadingIcon
                                  size={iconSize.md}
                                  className="spin"
                                />
                              ) : (
                                <ConfirmIcon size={iconSize.md} />
                              )
                            }
                          >
                            Créer
                          </ControlButton>
                          <ControlButton
                            variant="icon"
                            aria-label="Annuler la création"
                            tooltip="Annuler"
                            onClick={() => {
                              setShowCreateList(false);
                              setNewListName("");
                            }}
                          >
                            <CancelIcon size={iconSize.md} />
                          </ControlButton>
                        </form>
                      ) : (
                        <ControlButton
                          size="comfortable"
                          variant="quiet"
                          className={listStyles.create}
                          onClick={() => setShowCreateList(true)}
                          icon={<AddIcon size={iconSize.md} />}
                        >
                          Créer une nouvelle liste
                        </ControlButton>
                      )}
                    </WordListPopover>
                  )}
                </div>
                <ControlButton
                  variant="icon"
                  disabled={unsavedFamily && open}
                  onClick={toggleFavorite}
                  className={`word-favorite-header ${favorite ? "active" : ""}`}
                  aria-label={
                    favorite ? "Retirer des favoris" : "Ajouter aux favoris"
                  }
                  aria-pressed={favorite}
                  tooltip={
                    favorite ? "Retirer des favoris" : "Ajouter aux favoris"
                  }
                >
                  <FavoriteIcon
                    size={iconSize.md}
                    fill={favorite ? "currentColor" : "none"}
                  />
                </ControlButton>
                <ControlButton
                  variant="icon"
                  className="lexical-expand"
                  onClick={() => {
                    cardResize.reset();
                    setExpanded((value) => !value);
                  }}
                  aria-label={
                    expanded ? "Réduire la fiche" : "Agrandir la fiche"
                  }
                  aria-pressed={expanded}
                  tooltip={
                    expanded ? "Réduire la fiche" : "Agrandir la fiche"
                  }
                >
                  {expanded ? (
                    <MinimizeIcon size={iconSize.md} />
                  ) : (
                    <ExpandIcon size={iconSize.md} />
                  )}
                </ControlButton>
                </ControlGroup>
                <ControlButton
                  variant="icon"
                  size="row"
                  className="lexical-close"
                  onClick={closeModal}
                  aria-label="Fermer la fiche"
                  tooltip="Fermer la fiche"
                >
                  <CloseIcon size={iconSize.md} />
                </ControlButton>
              </div>
              <div className="lexical-learning-tools">
                {/* Word Lifecycle & Difficulty Toolbar */}
                <div className="lexical-control-toolbar">
                  {/* Status pills */}
                  <div
                    className="lexical-control-group lexical-status-group"
                    role="group"
                    aria-label="Statut du mot"
                  >
                    <Tooltip text="Classement de révision">
                      <span className="lexical-control-label" tabIndex={0}>
                        Statut
                        <InfoIcon size={iconSize.xs} aria-hidden="true" />
                      </span>
                    </Tooltip>
                    <ControlGroup aria-label="Statut du mot">
                    {(
                      [
                        ["to_learn", "À apprendre", learningStatusIcons.to_learn],
                        ["learning", "En cours", learningStatusIcons.learning],
                        ["review", "À réviser", learningStatusIcons.review],
                        ["mastered", "Acquis", learningStatusIcons.mastered],
                      ] as const
                    ).map(([st, label, Icon]) => {
                      const isActive = wordStatus === st;
                      return (
                        <ControlButton
                          key={st}
                          variant="icon"
                          disabled={unsavedFamily}
                          onClick={() => updateStatus(st)}
                          className={`word-control word-control-icon status-${st} ${isActive ? "active" : "ghost"}`}
                          style={
                            {
                              "--status-tint": wordStatusTone[st],
                            } as React.CSSProperties
                          }
                          aria-label={label}
                          aria-pressed={isActive}
                          tooltip={
                            {
                              to_learn: "À apprendre",
                              learning: "En cours",
                              mastered: "Acquis",
                              review: "À réviser",
                            }[st]
                          }
                        >
                          <Icon size={iconSize.md} aria-hidden="true" />
                        </ControlButton>
                      );
                    })}
                    </ControlGroup>
                  </div>

                  {/* Personal difficulty toggle */}
                  <div className="lexical-control-group lexical-difficulty-group">
                    <Tooltip text="Difficulté personnelle du mot">
                      <span className="lexical-control-label" tabIndex={0}>
                        Difficulté
                        <InfoIcon size={iconSize.xs} aria-hidden="true" />
                      </span>
                    </Tooltip>
                    <ControlGroup
                      className="lexical-difficulty-toggle"
                      aria-label="Difficulté personnelle"
                    >
                      {(
                        [
                          ["easy", "Facile", EasyIcon],
                          ["medium", "Moyen", DifficultyIcon],
                          ["hard", "Difficile", HardIcon],
                        ] as const
                      ).map(([diff, label, DifficultyGlyph]) => {
                        const isActive = difficulty === diff;
                        return (
                          <ControlButton
                            key={diff}
                            variant="icon"
                            disabled={unsavedFamily}
                            onClick={() => updateDifficulty(diff)}
                            className={`word-control word-control-icon difficulty-${diff} ${isActive ? "active" : "ghost"}`}
                            aria-label={`Difficulté : ${label}`}
                            aria-pressed={isActive}
                            tooltip={label}
                          >
                            <DifficultyGlyph size={iconSize.md} aria-hidden="true" />
                          </ControlButton>
                        );
                      })}
                    </ControlGroup>
                  </div>
                </div>
              </div>
            </header>

            <Tabs
              className="lexical-tabs"
              label="Contenu de la fiche mot"
              items={tabs.map(([id, label, Icon]) => ({
                id,
                label,
                icon: <Icon size={iconSize.md} />,
              }))}
              value={tab}
              onChange={setTab}
            />

            <div
              ref={contentRef}
              className={`lexical-content lexical-content-${tab}`}
              role="tabpanel"
              aria-label={tabs.find(([id]) => id === tab)?.[1]}
            >
              {tab === "meaning" && (
                <div className="lexical-two-col">
                  <section>
                    <h3 className="lexical-label">Définition et contexte</h3>
                    <p className="lexical-lead">
                      <InteractiveText
                        text={
                          d?.definitionFrench ||
                          activeWord.definitionFrench ||
                          activeWord.notes ||
                          ""
                        }
                        targetWord={activeWord.french}
                        targetWordForms={targetWordForms}
                        onWordClick={inspectWord}
                      />
                    </p>
                    {(d?.grammarFrench || activeWord.grammarFrench) && (
                      <>
                        <h3 className="lexical-label">Emploi grammatical</h3>
                        <p>
                          <InteractiveText
                            text={
                              d?.grammarFrench || activeWord.grammarFrench || ""
                            }
                            targetWord={activeWord.french}
                            targetWordForms={targetWordForms}
                            onWordClick={inspectWord}
                          />
                        </p>
                      </>
                    )}
                    {displaySentence && (
                      <blockquote className="lexical-context-example">
                        <div className="lexical-context-example-head">
                          <h3 className="lexical-label">
                            <IconMark tint={wordActionTone.context} size="bare">
                              <InSentenceIcon size={iconSize.sm} />
                            </IconMark>
                            En contexte
                          </h3>
                          <div className="lexical-context-example-actions">
                            <ControlButton
                              variant="icon"
                              size="inline"
                              className="lexical-listen"
                              onClick={(e) => playAudio(e, displaySentence!)}
                              aria-label="Écouter la phrase en français"
                              tooltip="Écouter la phrase"
                            >
                              {playingAudioText === displaySentence ? (
                                <SoundBars />
                              ) : (
                                <ListenIcon size={iconSize.sm} />
                              )}
                            </ControlButton>
                            <ControlButton
                              variant="icon"
                              size="inline"
                              onClick={cycleSpeed}
                              className="lexical-speed-control"
                              aria-label={`Vitesse d’élocution : ${audioSpeed.toFixed(2)} fois`}
                              tooltip="Changer la vitesse d’élocution"
                            >
                              {audioSpeed.toFixed(2)}×
                            </ControlButton>
                            <details
                              className="lexical-context-translation"
                              onToggle={(e) => {
                                const isOpen = (e.target as HTMLDetailsElement)
                                  .open;
                                if (
                                  isOpen &&
                                  !contextSentenceEnglish &&
                                  !extraTranslations["context_" + activeWord.id]
                                ) {
                                  fetchTranslationIfNeeded(
                                    displaySentence!,
                                    "context_" + activeWord.id,
                                  );
                                }
                              }}
                            >
                              <Tooltip text="Voir la traduction">
<summary
                                className="lexical-translate-icon"
                                aria-label="Voir la traduction"
                              >
                                <TranslateIcon size={iconSize.sm} aria-hidden="true" />
                              </summary>
</Tooltip>
                              <p lang="en">
                                {contextSentenceEnglish ||
                                  extraTranslations[
                                    "context_" + activeWord.id
                                  ] ||
                                  (translatingKey === "context_" + activeWord.id
                                    ? "Traduction en cours…"
                                    : "Chargement…")}
                              </p>
                            </details>
                          </div>
                        </div>
                        <p className="lexical-context-example-text">
                          <InteractiveText
                            text={displaySentence}
                            targetWord={activeWord.french}
                            targetWordForms={targetWordForms}
                            onWordClick={inspectWord}
                          />
                        </p>
                      </blockquote>
                    )}
                  </section>
                  <aside>
                    <div className="lexical-aside-title">
                      <h3 className="lexical-label">Repères</h3>
                      <details className="lexical-aside-translation">
                        <Tooltip text="Aide en anglais">
<summary
                          className="lexical-translate-icon"
                          aria-label="Aide en anglais"
                        >
                          <TranslateIcon size={iconSize.sm} aria-hidden="true" />
                        </summary>
</Tooltip>
                        <p lang="en">{activeWord.english}</p>
                      </details>
                    </div>
                    <dl>
                      <div>
                        <dt>Registre</dt>
                        <dd>{d?.register || "courant"}</dd>
                      </div>
                      {d?.gender && d.gender !== "sans objet" && (
                        <div>
                          <dt>Genre</dt>
                          <dd>{d.gender}</dd>
                        </div>
                      )}
                      {d?.plural && (
                        <div>
                          <dt>Pluriel</dt>
                          <dd>{d.plural}</dd>
                        </div>
                      )}
                    </dl>
                    {d?.commonMistake && (
                      <div className="lexical-trap">
                        <div className="lexical-trap-heading">
                          <b>
                            <IconMark tint={wordStatusTone.review} size="bare">
                              <TrapIcon size={iconSize.sm} />
                            </IconMark>
                            Piège à éviter
                          </b>
                          <details
                            className="lexical-trap-translation"
                            onToggle={(e) => {
                              const isOpen = (e.target as HTMLDetailsElement)
                                .open;
                              if (
                                isOpen &&
                                !d.commonMistakeEnglish &&
                                !extraTranslations["mistake_" + activeWord.id]
                              ) {
                                fetchTranslationIfNeeded(
                                  d.commonMistake,
                                  "mistake_" + activeWord.id,
                                );
                              }
                            }}
                          >
                            <Tooltip text="Aide en anglais (traduction)">
<summary
                              className="lexical-translate-icon"
                              aria-label="Aide en anglais (traduction)"
                            >
                              <TranslateIcon size={iconSize.sm} aria-hidden="true" />
                            </summary>
</Tooltip>
                            <p lang="en">
                              {d.commonMistakeEnglish ||
                                extraTranslations["mistake_" + activeWord.id] ||
                                (translatingKey === "mistake_" + activeWord.id
                                  ? "Traduction en cours…"
                                  : "Chargement…")}
                            </p>
                          </details>
                        </div>
                        <p>
                          <InteractiveText
                            text={d.commonMistake}
                            targetWord={activeWord.french}
                            targetWordForms={targetWordForms}
                            onWordClick={inspectWord}
                          />
                        </p>
                      </div>
                    )}
                  </aside>
                </div>
              )}

              {tab === "examples" && (
                <section className={relationsStyle.tab}>
                  <div className={relationsStyle.intro}>
                    <div>
                      <h3>Des phrases que vous pouvez réutiliser</h3>
                      <p>
                        Écoutez, explorez les mots et affichez la traduction à
                        votre rythme.
                      </p>
                    </div>
                  </div>
                  {d?.examples?.length ? (
                    <div className={relationsStyle.examples}>
                      {d.examples.map((example, index) => (
                        <WordExampleRow
                          key={index}
                          number={index + 1}
                          playing={playingAudioText === example.french}
                          onListen={() => void playAudio(undefined, example.french)}
                          sentence={
                            <InteractiveText
                              text={example.french}
                              targetWord={activeWord.french}
                              targetWordForms={targetWordForms}
                              onWordClick={inspectWord}
                            />
                          }
                          english={example.english}
                        />
                      ))}
                    </div>
                  ) : (
                    <p className="empty-inline">
                      Générez la fiche complète pour obtenir des exemples
                      analysés.
                    </p>
                  )}
                  <WordSentences
                    key={activeWord.id}
                    id={activeWord.id}
                    word={activeWord.french}
                    targetWordForms={targetWordForms}
                    onWordClick={inspectWord}
                  />
                </section>
              )}

              {tab === "relations" && (
                <section
                  className={`${relationsStyle.tab} ${relationsStyle.relations}`}
                >
                  <nav
                    className="word-relation-browser"
                    aria-label="Catégories de relations"
                  >
                    <ControlGroup aria-label="Catégories">
                      {(
                        [
                          ["synonyms", "Synonymes", SynonymIcon],
                          ["antonyms", "Antonymes", AntonymIcon],
                          ["collocations", "Combinaisons", LinkIcon],
                          ["family", "Famille", WordFamilyIcon],
                          ["expressions", "Expressions", ExpressionIcon],
                        ] as const
                      ).map(([key, label, Icon]) => (
                        <ControlButton
                          key={key}
                          variant="icon"
                          aria-label={label}
                          tooltip={label}
                          aria-pressed={relationSection === key}
                          onClick={() => setRelationSection(key)}
                        >
                          <Icon size={iconSize.md} />
                        </ControlButton>
                      ))}
                    </ControlGroup>
                    <span>
                      {
                        (
                          {
                            synonyms: "Sens proches",
                            antonyms: "Sens opposés",
                            collocations: "Combinaisons fréquentes",
                            family: "Famille du mot",
                            expressions: "Expressions idiomatiques",
                          } as Record<string, string>
                        )[relationSection]
                      }
                    </span>
                  </nav>
                  <div className={relationsStyle.intro}>
                    <div>
                      <span className="eyebrow">Réseau lexical</span>
                      <h3>Les liens autour de « {activeWord.french} »</h3>
                      <p className="muted">
                        Explorez les mots proches, les opposés et les usages en
                        contexte.
                      </p>
                    </div>
                  </div>
                  <div className={relationsStyle.grid}>
                    {["synonyms", "antonyms"].map((section) => {
                      const key = section as "synonyms" | "antonyms";
                      return (
                        <section
                          className={`${relationsStyle.card} word-relation-card`}
                          data-active={relationSection === key}
                          key={key}
                        >
                          <header className={relationsStyle.heading}>
                            <IconMark
                              tint={wordActionTone.card}
                              className={relationsStyle.icon}
                            >
                              {key === "synonyms" ? (
                                <SynonymIcon size={iconSize.md} />
                              ) : (
                                <AntonymIcon size={iconSize.md} />
                              )}
                            </IconMark>
                            <div>
                              <h3>
                                {key === "synonyms" ? "Synonymes" : "Antonymes"}
                              </h3>
                              <small>
                                {key === "synonyms"
                                  ? "Des mots de sens proche"
                                  : "Des mots de sens opposé"}
                              </small>
                            </div>
                          </header>
                          {d?.[key]?.length ? (
                            <div className={relationsStyle.entries}>
                              {d[key].map((item) => (
                                <div
                                  key={item.form}
                                  className={relationsStyle.entry}
                                >
                                  <div className={relationsStyle.term}>
                                    <SurfaceButton
                                      lang="fr"
                                      onClick={() =>
                                        void inspectWord(
                                          item.form,
                                          item.partOfSpeech,
                                        )
                                      }
                                    >
                                      {item.form}
                                      <MoreIcon
                                        size={iconSize.sm}
                                        aria-hidden="true"
                                      />
                                    </SurfaceButton>
                                    <span>{item.partOfSpeech}</span>
                                  </div>
                                  <p
                                    lang="en"
                                    className={relationsStyle.english}
                                  >
                                    {item.english}
                                  </p>
                                  <details className={relationsStyle.nuance}>
                                    <Tooltip text="Nuance d’usage">
                                    <summary
                                      aria-label={`Nuance d’usage : ${item.form}`}
                                    >
                                      <InfoIcon size={iconSize.md} aria-hidden="true" />
                                      <span className="word-card-action-text">
                                        Nuance d’usage
                                      </span>
                                    </summary>
                                    </Tooltip>
                                    <p className={relationsStyle.distinction}>
                                      {item.distinction}
                                    </p>
                                  </details>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className={relationsStyle.empty}>
                              {d?.[`${key}Note`] ||
                                "Cette section sera ajoutée lors de l’actualisation de la fiche."}
                            </p>
                          )}
                        </section>
                      );
                    })}
                  </div>

                  <div className={relationsStyle.grid}>
                    <div
                      className={`${relationsStyle.card} word-relation-card`}
                      data-active={relationSection === "collocations"}
                    >
                      <header className={relationsStyle.heading}>
                        <IconMark
                          tint={wordActionTone.card}
                          className={relationsStyle.icon}
                        >
                          <LinkIcon size={iconSize.md} />
                        </IconMark>
                        <div>
                          <h3>Combinaisons fréquentes</h3>
                          <small>Les mots qui s’emploient ensemble</small>
                        </div>
                      </header>
                      {d?.collocations?.length ? (
                        <div className="relation-chips-list">
                          {d.collocations.map((item) => (
                            <SurfaceButton
                              key={item}
                              className="relation-chip-btn"
                              onClick={() => inspectWord(item)}
                              title={`Explorer « ${item} »`}
                            >
                              <WordIcon size={iconSize.xs} aria-hidden="true" />
                              {item}
                            </SurfaceButton>
                          ))}
                        </div>
                      ) : (
                        <small className="muted">
                          Aucune collocation enregistrée.
                        </small>
                      )}
                    </div>

                    <div
                      className={`${relationsStyle.card} word-relation-card`}
                      data-active={relationSection === "family"}
                    >
                      <header className={relationsStyle.heading}>
                        <IconMark
                          tint={wordActionTone.card}
                          className={relationsStyle.icon}
                        >
                          <WordFamilyIcon size={iconSize.md} />
                        </IconMark>
                        <div>
                          <h3>Famille du mot</h3>
                          <small>Explorez les mots dérivés</small>
                        </div>
                      </header>
                      {d?.wordFamilyRelations?.length ? (
                        <div className="relation-chips-list">
                          {d.wordFamilyRelations.map((item) => (
                            <SurfaceButton
                              key={`${item.form}-${item.relationType}`}
                              className="relation-chip-btn"
                              onClick={() =>
                                inspectWord(
                                  item.form,
                                  item.partOfSpeech || undefined,
                                  true,
                                )
                              }
                              title={item.note || `Explorer « ${item.form} »`}
                            >
                              <WordIcon size={iconSize.xs} aria-hidden="true" />
                              {item.form}
                              <small>
                                {familyRelationLabels[item.relationType] ||
                                  "mot lié"}
                              </small>
                            </SurfaceButton>
                          ))}
                        </div>
                      ) : d?.wordFamily?.length ? (
                        <div className="relation-chips-list">
                          {d.wordFamily.map((item) => (
                            <SurfaceButton
                              key={item}
                              className="relation-chip-btn"
                              onClick={() => inspectWord(item, undefined, true)}
                              title={`Explorer « ${item} »`}
                            >
                              <WordIcon size={iconSize.xs} aria-hidden="true" />
                              {item}
                            </SurfaceButton>
                          ))}
                        </div>
                      ) : (
                        <small className="muted">
                          Aucun mot de la même famille enregistré.
                        </small>
                      )}
                    </div>
                  </div>

                  {tags.length > 0 && (
                    <div className={relationsStyle.tags}>
                      <span>
                        <KeywordIcon size={iconSize.sm} aria-hidden="true" />
                        Thèmes associés
                      </span>
                      <div className="relation-chips-list">
                        {tags
                          .filter(
                            (tag, index) =>
                              tags.findIndex(
                                (other) =>
                                  normalizeForSearch(other) ===
                                  normalizeForSearch(tag),
                              ) === index,
                          )
                          .map((tag) => (
                            <SurfaceButton
                              key={tag}
                              className="relation-chip-btn"
                              onClick={(e) => handleTagClick(e, tag)}
                              title={`Filtrer par #${tag}`}
                            >
                              <KeywordIcon size={iconSize.xs} aria-hidden="true" />
                              {tag}
                            </SurfaceButton>
                          ))}
                      </div>
                    </div>
                  )}

                  {!d && (
                    <p className="empty-inline">
                      Enrichissez la fiche pour afficher les collocations et la
                      famille du mot.
                    </p>
                  )}
                </section>
              )}

              {tab === "forms" && (
                <section
                  className={
                    isVerb ? "lexical-verb-forms" : "lexical-other-forms"
                  }
                >
                  {isVerb ? (
                    <>
                      <div className="lexical-section-title conjugation-heading">
                        <div>
                          <span className="eyebrow">
                            Tableau de conjugaison
                          </span>
                          <h3>Les formes de « {activeWord.french} »</h3>
                          <p>
                            Les formes simples viennent du lexique; les temps
                            composés précisent leur source et leur auxiliaire.
                          </p>
                        </div>
                        <span className={conj.verified}>
                          <SelectedIcon size={iconSize.sm} aria-hidden="true" />
                          Référence morphologique
                        </span>
                      </div>
                      <Tabs
                        className={conj.moods}
                        label="Modes et formes verbales"
                        items={conjugationMoodTabs
                          .map((mood) => ({
                            mood,
                            count: visibleConjugations.filter(
                              (entry) => entry.mood === mood.id,
                            ).length,
                          }))
                          .filter(({ count }) => count > 0)
                          .map(({ mood, count }) => ({
                            id: mood.id,
                            label: mood.label,
                            count,
                            ariaLabel: `${mood.label} · ${count} tableaux`,
                          }))}
                        value={conjugationMood}
                        onChange={(mood) => {
                          setConjugationMood(mood);
                          setConjugationTense("");
                          setConjugationNote(false);
                        }}
                      />
                      {(() => {
                        const inMood = visibleConjugations.filter(
                          (entry) => entry.mood === conjugationMood,
                        );
                        const paradigm =
                          inMood.find(
                            (entry) => entry.tense === conjugationTense,
                          ) || inMood[0];
                        if (!paradigm) return null;
                        // Every tense in mood order, so the arrows can walk across moods too.
                        const all = conjugationMoodTabs.flatMap((mood) =>
                          visibleConjugations.filter(
                            (entry) => entry.mood === mood.id,
                          ),
                        );
                        const at = all.indexOf(paradigm);
                        const go = (step: number) => {
                          const next = all[at + step];
                          if (!next) return;
                          setConjugationMood(next.mood as ConjugationMood);
                          setConjugationTense(next.tense);
                          setConjugationNote(false);
                        };
                        const line = (form: { pronoun: string; form: string }) =>
                          [form.pronoun, form.form].filter(Boolean).join(" ");
                        const spoken = paradigm.forms.map(line).join(", ");
                        return (
                          <div className={conj.view}>
                            {inMood.length > 1 && (
                              <div
                                className={conj.tenseChoice}
                                role="group"
                                aria-label="Temps"
                              >
                                {inMood.map((entry) => (
                                  <Chip
                                    key={entry.tense}
                                    selected={entry.tense === paradigm.tense}
                                    onClick={() => {
                                      setConjugationTense(entry.tense);
                                      setConjugationNote(false);
                                    }}
                                  >
                                    {entry.label}
                                  </Chip>
                                ))}
                              </div>
                            )}
                            <article
                              className={`${conj.tense} motion-fade-in`}
                              key={`${paradigm.mood}-${paradigm.tense}`}
                              aria-label={paradigm.label}
                            >
                              <header className={conj.head}>
                                <div>
                                  <h4>{paradigm.label}</h4>
                                  <span
                                    title={
                                      paradigm.source === "LEFFF"
                                        ? "Formes issues du lexique morphologique français LEFFF"
                                        : paradigm.source === "construction"
                                          ? "Construit avec le paradigme attesté de l’auxiliaire"
                                          : "Tableau de la fiche générée"
                                    }
                                  >
                                    {paradigm.kind === "périphrase"
                                      ? "Construction verbale"
                                      : paradigm.kind === "composé"
                                        ? "Temps composé"
                                        : paradigm.kind === "impératif"
                                          ? "Ordre ou conseil"
                                          : paradigm.kind === "non_personnel"
                                            ? "Sans sujet"
                                            : "Temps simple"}
                                    {" · "}
                                    {paradigm.source === "LEFFF"
                                      ? "Lexique"
                                      : paradigm.source === "construction"
                                        ? "Construction"
                                        : "Fiche"}
                                  </span>
                                </div>
                                <div className={conj.tools}>
                                  <ControlGroup aria-label="Parcourir les temps">
                                    <ControlButton
                                      variant="icon"
                                      aria-label="Temps précédent"
                                      tooltip={
                                        all[at - 1]
                                          ? `Précédent : ${all[at - 1].label}`
                                          : "Premier temps"
                                      }
                                      disabled={at <= 0}
                                      onClick={() => go(-1)}
                                    >
                                      <PreviousIcon size={iconSize.md} />
                                    </ControlButton>
                                    <span className={conj.position}>
                                      {at + 1} / {all.length}
                                    </span>
                                    <ControlButton
                                      variant="icon"
                                      aria-label="Temps suivant"
                                      tooltip={
                                        all[at + 1]
                                          ? `Suivant : ${all[at + 1].label}`
                                          : "Dernier temps"
                                      }
                                      disabled={at >= all.length - 1}
                                      onClick={() => go(1)}
                                    >
                                      <NextIcon size={iconSize.md} />
                                    </ControlButton>
                                  </ControlGroup>
                                  {paradigm.note && (
                                    <ControlButton
                                      variant="icon"
                                      aria-label="Note sur ce temps"
                                      tooltip={
                                        conjugationNote
                                          ? "Masquer la note"
                                          : "Note sur ce temps"
                                      }
                                      aria-expanded={conjugationNote}
                                      onClick={() =>
                                        setConjugationNote((value) => !value)
                                      }
                                    >
                                      <InfoIcon size={iconSize.sm} />
                                    </ControlButton>
                                  )}
                                  <ControlButton
                                    variant="icon"
                                    className={conj.listen}
                                    aria-label={`Écouter : ${paradigm.label}`}
                                    tooltip="Écouter tout le temps"
                                    onClick={(e) => void playAudio(e, spoken)}
                                  >
                                    {playingAudioText === spoken ? (
                                      <SoundBars />
                                    ) : (
                                      <ListenIcon size={iconSize.sm} />
                                    )}
                                  </ControlButton>
                                </div>
                              </header>
                              {conjugationNote && paradigm.note && (
                                <p className={`${conj.note} motion-fade-in`}>
                                  {paradigm.note}
                                </p>
                              )}
                              <div
                                className={`${conj.forms} ${paradigm.kind === "non_personnel" ? conj.single : ""}`}
                              >
                                {paradigm.forms.map((form, index) => {
                                  const { stem, ending } = conjugationEnding(
                                    form.form,
                                    form.pronoun,
                                    paradigm.tense,
                                    paradigm.mood,
                                    paradigm.kind,
                                  );
                                  const said = line(form);
                                  return (
                                    <div key={`${form.pronoun}-${index}`}>
                                      <span>{form.pronoun}</span>
                                      <b lang="fr">
                                        {stem}
                                        {ending && (
                                          <strong className="word-conjugation-ending">
                                            {ending}
                                          </strong>
                                        )}
                                      </b>
                                      <ControlButton
                                        variant="icon"
                                        size="inline"
                                        className={conj.listen}
                                        aria-label={`Écouter : ${said}`}
                                        tooltip="Écouter"
                                        onClick={(e) => void playAudio(e, said)}
                                      >
                                        {playingAudioText === said ? (
                                          <SoundBars />
                                        ) : (
                                          <ListenIcon size={iconSize.sm} />
                                        )}
                                      </ControlButton>
                                    </div>
                                  );
                                })}
                              </div>
                            </article>
                          </div>
                        );
                      })()}
                      <div>
                        {!visibleConjugations.some(
                          (entry) => entry.mood === conjugationMood,
                        ) && (
                          <div className="empty-inline">
                            Aucune forme de ce mode n’est disponible dans la
                            fiche.
                          </div>
                        )}
                      </div>
                      {inflectionGroups.length > 0 && (
                        <div className={conj.coverage} role="status">
                          <SelectedIcon size={iconSize.sm} aria-hidden="true" />
                          <span>
                            {inflectionGroups.length -
                              unrepresentedVerbForms.length}{" "}
                            / {inflectionGroups.length} formes du lexique sont
                            réparties dans les tableaux.
                          </span>
                        </div>
                      )}
                      {unrepresentedVerbForms.length > 0 && (
                        <details className="lexical-inflection-reference">
                          <summary>
                            Autres formes reconnues —{" "}
                            {unrepresentedVerbForms.length}
                          </summary>
                          <p>
                            Ces formes sont conservées ici car le lexique ne
                            fournit pas assez d’informations pour les placer
                            dans un paradigme.
                          </p>
                          <div>
                            {unrepresentedVerbForms.map((entry) => (
                              <SurfaceButton
                                key={entry.form}
                                className="lexical-inflection-chip"
                                onClick={() => inspectWord(entry.form)}
                                title={
                                  entry.features.join(" · ") || "Forme attestée"
                                }
                              >
                                <span>{entry.form}</span>
                                {entry.features.length > 0 && (
                                  <small>{entry.features.join(" · ")}</small>
                                )}
                              </SurfaceButton>
                            ))}
                          </div>
                        </details>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="lexical-section-title">
                        <div>
                          <span className="eyebrow">Grammaire et formes</span>
                          <h3>Grammaire du mot</h3>
                        </div>
                      </div>
                      <div className="lexical-grammar">
                        <BookOpenText size={20} />
                        <p>
                          <InteractiveText
                            text={
                              d?.grammarFrench ||
                              activeWord.grammarFrench ||
                              "Générez la fiche complète pour afficher les formes grammaticales."
                            }
                            targetWord={activeWord.french}
                            targetWordForms={targetWordForms}
                            onWordClick={inspectWord}
                          />
                        </p>
                      </div>
                      {isConnector && (
                        <div className="lexical-inflection-structure">
                          <header>
                            <div>
                              <span className="eyebrow">
                                Fonction dans le discours
                              </span>
                              <h4>
                                {connectorDefinition
                                  ? CONNECTOR_CATEGORY_LABELS[
                                      connectorDefinition.category
                                    ]
                                  : "Connecteur logique"}
                              </h4>
                            </div>
                            {connectorDefinition && (
                              <span>
                                Registre {connectorDefinition.register}
                              </span>
                            )}
                          </header>
                          <p className="connector-function-description">
                            {connectorDefinition?.explanation ||
                              `« ${activeWord.french} » relie des mots ou des idées. Son rôle précis dépend de la phrase où il est employé.`}
                          </p>
                          <div className="connector-function-form">
                            Expression étudiée <b>{activeWord.french}</b>
                          </div>
                        </div>
                      )}
                      {isAdverb && (
                        <div className="lexical-inflection-structure">
                          <header>
                            <div>
                              <span className="eyebrow">Adverbe</span>
                              <h4>
                                {adverbIsInvariant
                                  ? "Forme invariable"
                                  : "Formes reconnues"}
                              </h4>
                            </div>
                            {adverbIsInvariant && <span>Invariable</span>}
                          </header>
                          <div className="lexical-inflection-structure-grid">
                            <div className="lexical-inflection-structure-row">
                              <span>Forme de référence</span>
                              <div>
                                <SurfaceButton
                                  onClick={() => inspectWord(activeWord.french)}
                                >
                                  {activeWord.french}
                                </SurfaceButton>
                              </div>
                            </div>
                            {adverbAlternatives.length > 0 && (
                              <div className="lexical-inflection-structure-row">
                                <span>Autres formes LEFFF</span>
                                <div>
                                  {adverbAlternatives.map((entry) => (
                                    <SurfaceButton
                                      key={entry.form}
                                      onClick={() => inspectWord(entry.form)}
                                      title={
                                        entry.features.join(" · ") ||
                                        "Forme reconnue"
                                      }
                                    >
                                      {entry.form}
                                    </SurfaceButton>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                          <p className="lexical-inflection-source">
                            Les adverbes ne s’accordent généralement pas. Les
                            variantes ne sont affichées que si le lexique en
                            reconnaît.
                          </p>
                        </div>
                      )}
                      {activeWord.partOfSpeech === "nom" && (
                        <div className="lexical-inflection-structure">
                          <header>
                            <div>
                              <span className="eyebrow">Nom et nombre</span>
                              <h4>Singulier et pluriel</h4>
                            </div>
                            <span>
                              {d?.gender && d.gender !== "sans objet"
                                ? d.gender
                                : "genre à confirmer"}
                            </span>
                          </header>
                          <div className="lexical-inflection-structure-grid">
                            {(["singulier", "pluriel"] as const).map(
                              (number) => {
                                const forms = Array.from(
                                  new Set(
                                    nounFormRows
                                      .filter((row) => row.number === number)
                                      .flatMap((row) => row.forms),
                                  ),
                                );
                                const fallback =
                                  number === "singulier"
                                    ? activeWord.french
                                    : !forms.length &&
                                        d?.plural &&
                                        d.plural !== activeWord.french
                                      ? d.plural
                                      : null;
                                const displayedForms = forms.length
                                  ? forms
                                  : fallback
                                    ? [fallback]
                                    : [];
                                if (!displayedForms.length) return null;
                                return (
                                  <div
                                    className="lexical-inflection-structure-row"
                                    key={number}
                                  >
                                    <span>
                                      {number === "singulier"
                                        ? "Singulier"
                                        : "Pluriel"}
                                    </span>
                                    <div>
                                      {displayedForms.map((form) => (
                                        <SurfaceButton
                                          key={form}
                                          onClick={() => inspectWord(form)}
                                        >
                                          {form}
                                        </SurfaceButton>
                                      ))}
                                    </div>
                                  </div>
                                );
                              },
                            )}
                          </div>
                          <p className="lexical-inflection-source">
                            Formes classées selon leur genre et leur nombre à
                            partir du lexique morphologique.
                          </p>
                        </div>
                      )}
                      {activeWord.partOfSpeech === "adjectif" &&
                        adjectiveFormRows.length > 0 && (
                          <div className="lexical-inflection-structure">
                            <header>
                              <div>
                                <span className="eyebrow">
                                  Accord de l’adjectif
                                </span>
                                <h4>Genre et nombre</h4>
                              </div>
                            </header>
                            <div className="lexical-inflection-structure-grid adjective">
                              {adjectiveFormRows.map((row) => (
                                <div
                                  className="lexical-inflection-structure-row"
                                  key={`${row.gender}-${row.number}`}
                                >
                                  <span>{row.label}</span>
                                  <div>
                                    {row.forms.map((form) => (
                                      <SurfaceButton
                                        key={form}
                                        onClick={() => inspectWord(form)}
                                      >
                                        {form}
                                      </SurfaceButton>
                                    ))}
                                  </div>
                                </div>
                              ))}
                            </div>
                            <p className="lexical-inflection-source">
                              Formes d’accord reconnues dans le lexique
                              morphologique français.
                            </p>
                          </div>
                        )}
                      {unclassifiedNonVerbForms.length > 0 && (
                        <details className="lexical-inflection-reference">
                          <summary>
                            Autres formes grammaticales —{" "}
                            {unclassifiedNonVerbForms.length}
                          </summary>
                          <p>{nonVerbResidualNote}</p>
                          <div>
                            {unclassifiedNonVerbForms.map((entry) => (
                              <SurfaceButton
                                key={entry.form}
                                className="lexical-inflection-chip"
                                onClick={() => inspectWord(entry.form)}
                                title={
                                  entry.features.join(" · ") || "Forme attestée"
                                }
                              >
                                <span>{entry.form}</span>
                                {entry.features.length > 0 && (
                                  <small>{entry.features.join(" · ")}</small>
                                )}
                              </SurfaceButton>
                            ))}
                          </div>
                        </details>
                      )}
                    </>
                  )}
                </section>
              )}

              {tab === "practice" && (
                <section className="lexical-practice">
                  <div className="lexical-section-title">
                    <div>
                      <span className="eyebrow">
                        Pratique active et contextuelle
                      </span>
                      <h3>Entraînez-vous avec « {activeWord.french} »</h3>
                    </div>
                  </div>

                  <Tabs
                    className="practice-mode-tabs"
                    label="Façons de pratiquer"
                    items={[
                      {
                        id: "quiz" as const,
                        label: "Quiz",
                        ariaLabel: "Quiz contextuel",
                        icon: <AskQuizIcon size={iconSize.md} />,
                      },
                      {
                        id: "sentence" as const,
                        label: "Atelier de phrase",
                        ariaLabel: "Atelier de phrase (Correction IA)",
                        icon: <AskPracticeIcon size={iconSize.md} />,
                      },
                      {
                        id: "interactive" as const,
                        label: "Formats interactifs",
                        ariaLabel: "Formats interactifs",
                        icon: <ActivityIcon size={iconSize.md} />,
                      },
                    ]}
                    value={practiceMode}
                    onChange={setPracticeMode}
                  />

                  {practiceMode === "interactive" && (
                    <ExerciseStudio key={word.id} targetWord={word.french} inCard />
                  )}
                  {practiceMode === "quiz" && (
                    <div className="modal-quiz-card">
                      {currentQuiz ? (
                        <WordQuiz key={quizSerial} quiz={currentQuiz} />
                      ) : (
                        <p className="empty-inline">
                          Aucun quiz pré-enregistré pour ce mot.
                        </p>
                      )}
                      <div className="row between align-center">
                        <ControlButton
                          variant={currentQuiz ? "secondary" : "primary"}
                          size="comfortable"
                          disabled={generatingQuiz}
                          onClick={generateDynamicQuiz}
                          icon={
                            generatingQuiz ? (
                              <LoadingIcon size={iconSize.md} className="motion-turn" />
                            ) : (
                              <AiIcon size={iconSize.md} />
                            )
                          }
                        >
                          {generatingQuiz
                            ? "Création du quiz…"
                            : currentQuiz
                              ? "Générer un nouveau quiz IA"
                              : "Générer un quiz contextuel IA"}
                        </ControlButton>
                      </div>
                    </div>
                  )}

                  {practiceMode === "sentence" && (
                    <div className="sentence-lab-card">
                      <TextArea
                        className="field sentence-lab-field"
                        label={`Écrivez une phrase originale avec « ${activeWord.french} »`}
                        status={`${sentenceInput.length} / 400`}
                        rows={4}
                        value={sentenceInput}
                        onChange={(e) => setSentenceInput(e.target.value)}
                        placeholder={`Ex. Pendant notre voyage, nous avons fait ${activeWord.french} à…`}
                        maxLength={400}
                        id="sentence-lab-input"
                      />

                      <div className="row end">
                        <ControlButton
                          size="comfortable"
                          tinted
                          className="sentence-lab-submit"
                          disabled={
                            evaluatingSentence ||
                            sentenceInput.trim().length < 4
                          }
                          onClick={evaluateSentence}
                          icon={
                            evaluatingSentence ? (
                              <LoadingIcon size={iconSize.md} className="spin" />
                            ) : (
                              <AiIcon size={iconSize.md} />
                            )
                          }
                        >
                          {evaluatingSentence
                            ? "Évaluation en cours…"
                            : "Évaluer ma phrase avec l'IA"}
                        </ControlButton>
                      </div>

                      {sentenceResult && (
                        <div className="sentence-eval-result">
                          {/* Hero Verdict & Score Banner */}
                          <div className="sentence-eval-hero">
                            <div className="sentence-hero-top">
                              <div className="row align-center gap-xs">
                                <span className="sentence-score-stars">
                                  {Array.from({ length: 5 }).map((_, i) => (
                                    <Star
                                      key={i}
                                      size={16}
                                      style={{
                                        fill:
                                          i < Math.round(sentenceResult.score)
                                            ? "var(--orange)"
                                            : "none",
                                        stroke: "var(--orange)",
                                      }}
                                    />
                                  ))}
                                  <span style={{ marginLeft: 6 }}>
                                    {sentenceResult.score} / 5
                                  </span>
                                </span>

                                {sentenceResult.cefrEstimated && (
                                  <span className="sentence-cefr-badge">
                                    <GraduationCap size={12} />
                                    Niveau {sentenceResult.cefrEstimated}
                                  </span>
                                )}
                              </div>

                              <span
                                className={`word-usage-pill ${sentenceResult.wordUsageStatus || "parfait"}`}
                                title={sentenceResult.wordUsageFeedback}
                              >
                                {sentenceResult.wordUsageStatus ===
                                "parfait" ? (
                                  <>
                                    <SelectedIcon size={13} />
                                    Mot cible : Emploi parfait
                                  </>
                                ) : sentenceResult.wordUsageStatus ===
                                  "acceptable" ? (
                                  <>
                                    <AlertCircle size={13} />
                                    Mot cible : Acceptable
                                  </>
                                ) : (
                                  <>
                                    <XCircle size={13} />
                                    Mot cible : Contexte à revoir
                                  </>
                                )}
                              </span>
                            </div>

                            <h4 className="sentence-verdict-title">
                              {sentenceResult.verdict}
                            </h4>

                            {sentenceResult.breakdown && (
                              <div className="criteria-pills-row">
                                <span className="criteria-chip">
                                  📝 Grammaire :{" "}
                                  <b>
                                    {sentenceResult.breakdown.grammarScore}/5
                                  </b>
                                </span>
                                <span className="criteria-chip">
                                  📚 Vocabulaire :{" "}
                                  <b>
                                    {sentenceResult.breakdown.vocabularyScore}/5
                                  </b>
                                </span>
                                <span className="criteria-chip">
                                  🗣️ Naturel :{" "}
                                  <b>
                                    {sentenceResult.breakdown.naturalnessScore}
                                    /5
                                  </b>
                                </span>
                              </div>
                            )}

                            <div className="eval-feedbacks-block">
                              <p className="eval-summary-text">
                                <b>Bilan pédagogique : </b>
                                {sentenceResult.summaryFeedback ||
                                  (sentenceResult as any).feedback}
                              </p>
                              {sentenceResult.wordUsageFeedback && (
                                <p className="eval-word-context-text">
                                  <b>Emploi de « {activeWord.french} » : </b>
                                  {sentenceResult.wordUsageFeedback}
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Annotated Original Sentence Banner */}
                          <div className="eval-original-banner">
                            <div className="eval-banner-label">
                              <span>Votre phrase analysée</span>
                              <small>
                                Cliquez sur une faute pour afficher la règle
                              </small>
                            </div>
                            <div className="eval-sentence-display">
                              {renderAnnotatedSentence(
                                submittedSentence || sentenceInput,
                                activeWord.french,
                                sentenceResult.errors,
                                activeErrorIndex,
                                setActiveErrorIndex,
                              )}
                            </div>
                          </div>

                          {/* Detailed Error Breakdown Cards */}
                          {sentenceResult.errors &&
                          sentenceResult.errors.length > 0 ? (
                            <div className="sentence-errors-container">
                              <div className="sentence-errors-title">
                                <span>
                                  Fautes identifiées & règles (
                                  {sentenceResult.errors.length})
                                </span>
                                <small className="muted">
                                  Cliquez pour mettre en évidence
                                </small>
                              </div>
                              {sentenceResult.errors.map((err, idx) => {
                                const typeMeta = getErrorTypeMeta(err.type);
                                const isSelected = activeErrorIndex === idx;
                                return (
                                  <div
                                    id={`sentence-err-${idx}`}
                                    key={idx}
                                    className={`sentence-error-card type-${err.type} ${isSelected ? "selected" : ""}`}
                                    onClick={() =>
                                      setActiveErrorIndex(
                                        isSelected ? null : idx,
                                      )
                                    }
                                  >
                                    <div className="sentence-error-top">
                                      <div className="sentence-error-diff">
                                        <del>{err.original}</del>
                                        <span>→</span>
                                        <ins>{err.corrected}</ins>
                                      </div>
                                      <span
                                        className={`error-type-tag ${typeMeta.colorClass}`}
                                      >
                                        {typeMeta.label}
                                      </span>
                                    </div>

                                    <p className="err-explanation">
                                      {err.explanation}
                                    </p>

                                    {err.rule && (
                                      <div className="err-rule-box">
                                        <HintIcon size={14} />
                                        <span>
                                          <b>Règle à mémoriser : </b>
                                          {err.rule}
                                        </span>
                                      </div>
                                    )}

                                    {err.example && (
                                      <div className="err-example-box">
                                        <span>
                                          <b>Exemple : </b>« {err.example} »
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div
                              style={{
                                padding: "14px 18px",
                                background: "var(--soft)",
                                borderRadius: 10,
                                border: "1px solid var(--green)",
                                color: "var(--green)",
                                display: "flex",
                                alignItems: "center",
                                gap: 10,
                              }}
                            >
                              <SelectedIcon size={18} />
                              <div>
                                <b>Parfait ! Aucune faute détectée.</b>
                                <p
                                  style={{
                                    margin: "2px 0 0",
                                    fontSize: 12,
                                    color: "var(--green)",
                                  }}
                                >
                                  Votre phrase est irréprochable au niveau
                                  grammatical et orthographique.
                                </p>
                              </div>
                            </div>
                          )}

                          {/* Dual Comparison Cards: Corrected vs Native Alternative */}
                          <div className="sentence-versions-grid">
                            {sentenceResult.correctedSentence && (
                              <div className="sentence-version-box">
                                <header>
                                  <div className="version-title-wrap">
                                    <span className="version-main-title">
                                      Correction fidèle
                                    </span>
                                    <span className="version-sub-title">
                                      Respecte votre structure
                                    </span>
                                  </div>
                                  <div className="row align-center gap-xs">
                                    <ControlButton
                                      onClick={() => {
                                        setSentenceInput(
                                          sentenceResult.correctedSentence,
                                        );
                                        copyToClipboard(
                                          sentenceResult.correctedSentence,
                                          "corrected",
                                        );
                                      }}
                                      title="Insérer dans la zone de texte"
                                    >
                                      {copiedState === "corrected" ? (
                                        <>
                                          <CheckCheck
                                            size={11}
                                            className="text-accent"
                                          />
                                          Inséré !
                                        </>
                                      ) : (
                                        <>
                                          <CopyIcon size={11} />
                                          Insérer
                                        </>
                                      )}
                                    </ControlButton>
                                  </div>
                                </header>
                                <p className="version-quote" lang="fr">
                                  « {sentenceResult.correctedSentence} »
                                </p>
                              </div>
                            )}

                            {(sentenceResult.nativeAlternative ||
                              (sentenceResult as any).improvedSentence) && (
                              <div className="sentence-version-box highlight">
                                <header>
                                  <div className="version-title-wrap">
                                    <span className="version-main-title">
                                      Variante native conseillée
                                    </span>
                                    <span className="version-sub-title">
                                      Plus naturelle & idiomatique
                                    </span>
                                  </div>
                                  <div className="row align-center gap-xs">
                                    <ControlButton
                                      onClick={() => {
                                        const text =
                                          sentenceResult.nativeAlternative ||
                                          (sentenceResult as any)
                                            .improvedSentence;
                                        copyToClipboard(text, "native");
                                      }}
                                      title="Copier la variante"
                                    >
                                      {copiedState === "native" ? (
                                        <>
                                          <CheckCheck
                                            size={11}
                                            className="text-accent"
                                          />
                                          Copié !
                                        </>
                                      ) : (
                                        <>
                                          <CopyIcon size={11} />
                                          Copier
                                        </>
                                      )}
                                    </ControlButton>
                                  </div>
                                </header>
                                <p className="version-quote" lang="fr">
                                  «{" "}
                                  {sentenceResult.nativeAlternative ||
                                    (sentenceResult as any)
                                      .improvedSentence}{" "}
                                  »
                                </p>
                                {sentenceResult.nativeAlternativeWhy && (
                                  <div className="native-why-box">
                                    <b>Pourquoi cette tournure ? </b>
                                    {sentenceResult.nativeAlternativeWhy}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Global Rule Tip */}
                          {(sentenceResult.grammarRuleTip ||
                            (sentenceResult as any).tip) && (
                            <div className="grammar-rule-tip">
                              <GraduationCap size={20} />
                              <div>
                                <b>Règle clé à retenir : </b>
                                {sentenceResult.grammarRuleTip ||
                                  (sentenceResult as any).tip}
                              </div>
                            </div>
                          )}

                          {/* Bottom Actions Bar */}
                          <div className="eval-actions-bar">
                            <ControlButton
                              icon={<RestartIcon size={iconSize.sm} aria-hidden />}
                              onClick={() => {
                                setSentenceInput("");
                                setSubmittedSentence("");
                                setSentenceResult(null);
                                setActiveErrorIndex(null);
                              }}
                            >
                              Nouvelle phrase d'entraînement
                            </ControlButton>

                            <ControlButton
                              variant="primary"
                              icon={<PenTool size={iconSize.sm} aria-hidden />}
                              onClick={() => {
                                const textarea = document.querySelector(
                                  ".sentence-lab-textarea",
                                ) as HTMLTextAreaElement;
                                if (textarea) {
                                  textarea.focus();
                                  textarea.scrollIntoView({
                                    behavior: "smooth",
                                    block: "center",
                                  });
                                }
                              }}
                            >
                              Modifier ma phrase et réévaluer
                            </ControlButton>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </section>
              )}
            </div>

            <footer className="lexical-footer">
              <div className="lexical-footer-tools">
                {!unsavedFamily && (
                  <WordEnrichment
                    id={activeWord.id}
                    regenerate={Boolean(d)}
                    compact={true}
                    onComplete={(details) =>
                      applyEnrichedDetails(details as WordDetails)
                    }
                  />
                )}
                <ControlButton
                  variant="icon"
                  danger
                  className="lexical-delete-word"
                  disabled={busy || unsavedFamily}
                  onClick={() => void removeWord()}
                  aria-label="Supprimer la fiche"
                  tooltip="Supprimer la fiche"
                >
                  <DeleteIcon size={iconSize.md} aria-hidden="true" />
                </ControlButton>
              </div>
              {unsavedFamily ? (
                <ControlButton
                  size="comfortable"
                  tinted
                  className="lexical-footer-action"
                  disabled={busy}
                  onClick={() => void saveFamilyPreview()}
                  aria-label="Enregistrer ce mot"
                  icon={
                    busy ? (
                      <LoadingIcon size={iconSize.md} className="spin" />
                    ) : (
                      <SaveWordIcon size={iconSize.md} />
                    )
                  }
                >
                  Enregistrer
                </ControlButton>
              ) : (
                <ControlLink
                  href="/flashcards"
                  size="comfortable"
                  tinted
                  className="lexical-footer-action"
                  aria-label="Réviser ce mot"
                  icon={<RevisionIcon size={iconSize.md} />}
                >
                  Réviser
                </ControlLink>
              )}
            </footer>
            <ErrorMessage message={error} report="Word card" />
            </>)}
          </section>
        </div>,
          portalHost,
        )}
      {confirmDialog}
    </>,
  );
}
