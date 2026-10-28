"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import { vocabularyHeadword } from "@/lib/vocabulary-headword";

import React, { useState, useEffect, useRef } from "react";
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
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  Link2,
  Bookmark,
  BookmarkPlus,
  BookOpenText,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  GraduationCap,
  Gauge,
  Feather,
  Dumbbell,
  Hash,
  Info,
  CircleHelp,
  Languages,
  Lightbulb,
  List,
  Loader2,
  Maximize2,
  Minimize2,
  Network,
  PenTool,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Star,
  Table2,
  Tag,
  Trash2,
  Volume2,
  Wand2,
  X,
  XCircle,
} from "lucide-react";
import ExerciseStudio from "./ExerciseStudio";
import WordEnrichment from "./WordEnrichment";
import VocabularyProgress from "./VocabularyProgress";
import relationsStyle from "./WordRelations.module.css";
import WordSentences from "./WordSentences";
import InteractiveText from "./InteractiveText";
import { frequencyRank } from "@/lib/frequency";
import WordFrequencyIndicator from "./WordFrequencyIndicator";
import { useWordCardResize } from "./useWordCardResize";
import "./WordCardRefresh.css";
import WordListPopover from "./WordListPopover";
import { PronunciationText } from "./PronunciationToggle";
import type { WordDetails } from "@/lib/vocabulary";
import { post, ErrorMessage } from "../ui";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useAIProvider } from "@/lib/use-ai-provider";
import { sessionAIKey, withSessionAI } from "@/lib/session-ai-cache";
import {
  COMMON_FRENCH_CONNECTORS,
  CONNECTOR_CATEGORY_LABELS,
  normalizeForSearch,
} from "@/lib/connectors";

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
  selectedOption: number | null;
  answered: boolean;
}
function quizTypeLabel(type?: string) {
  const labels: Record<string, string> = {
    phrase_completion: "Phrase à compléter",
    collocation: "Association naturelle",
    preposition_choice: "Préposition en contexte",
    best_reply: "Réponse dans un dialogue",
    register_choice: "Registre adapté",
    paraphrase_choice: "Reformulation",
    error_detection: "Repérer l’erreur",
  };
  return type ? labels[type] || "Question en contexte" : "Question en contexte";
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

function buildVisibleConjugations(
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

interface SentenceError {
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

interface SentenceEvalState {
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

function getErrorTypeMeta(type: string) {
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

function renderAnnotatedSentence(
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
        <button
          type="button"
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
        </button>,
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
  const [exampleTranslations, setExampleTranslations] = useState<number[]>([]);
  const contentRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (contentRef.current) contentRef.current.scrollTop = 0;
  }, [tab, activeWord.id]);
  const [conjugationMood, setConjugationMood] =
    useState<ConjugationMood>("indicatif");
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
        selectedOption: null,
        answered: false,
      }
    : null;

  const [currentQuiz, setCurrentQuiz] = useState<QuizState | null>(initialQuiz);
  const [generatingQuiz, setGeneratingQuiz] = useState(false);

  // Sentence evaluation state
  const [sentenceInput, setSentenceInput] = useState("");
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
        customSettings: { speed: audioSpeed },
        onEnded: () => setPlayingAudioText(null),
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
      setCurrentQuiz({
        ...details.exercise,
        selectedOption: null,
        answered: false,
      });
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
        setSentenceInput("");

        // Reset quiz for the new word
        if (details?.exercise) {
          setCurrentQuiz({
            question: details.exercise.question,
            options: details.exercise.options,
            correctIndex: details.exercise.correctIndex,
            explanation: details.exercise.explanation,
            selectedOption: null,
            answered: false,
          });
        } else {
          setCurrentQuiz(null);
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
    if (details.exercise)
      setCurrentQuiz({
        ...details.exercise,
        selectedOption: null,
        answered: false,
      });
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

  // Answer quiz option
  function handleSelectQuizOption(index: number) {
    if (!currentQuiz || currentQuiz.answered) return;
    setCurrentQuiz({
      ...currentQuiz,
      selectedOption: index,
      answered: true,
    });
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
        setCurrentQuiz({
          questionType: res.quiz.questionType,
          question: res.quiz.question,
          options: res.quiz.options,
          correctIndex: res.quiz.correctIndex,
          explanation: res.quiz.explanation,
          selectedOption: null,
          answered: false,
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
      setActiveErrorIndex(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Impossible d'évaluer la phrase.",
      );
    } finally {
      setEvaluatingSentence(false);
    }
  }

  const tabs: [Tab, string, typeof BookOpenText][] = [
    ["meaning", "Sens", BookOpenText],
    ["examples", "Exemples", Languages],
    ["relations", "Relations", Network],
    ["forms", isVerb ? "Conjugaison" : "Grammaire", Table2],
    ["practice", "Pratiquer", Sparkles],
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
              <span className="badge">{rootWord.cefrLevel}</span>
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
            <div className="word-tile-quick-actions">
              <button
                type="button"
                className="word-audio-btn app-tooltip-trigger"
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
                data-tooltip={
                  tileFavorite ? "Retirer des favoris" : "Ajouter aux favoris"
                }
                aria-label={
                  tileFavorite ? "Retirer des favoris" : "Ajouter aux favoris"
                }
                style={{
                  color: tileFavorite ? "#ca8a04" : "var(--muted)",
                  background: tileFavorite ? "#fef9c3" : "transparent",
                }}
              >
                <Star size={12} fill={tileFavorite ? "currentColor" : "none"} />
              </button>
              <button
                type="button"
                className="word-audio-btn app-tooltip-trigger"
                onClick={(e) => void playAudio(e, rootWord.french)}
                data-tooltip="Écouter la prononciation"
                aria-label="Écouter la prononciation"
              >
                <Volume2 size={13} />
              </button>
            </div>
          </div>

          <div className="word-tile-frequency-row">
            <WordFrequencyIndicator
              rank={frequencyRank(rootWord.french)}
              estimate={rootWord.details?.usageFrequency}
            />
          </div>

          <div className="word-tile-title">
            <h2 lang="fr">{rootHeadword}</h2>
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
            <div className="word-tile-example">
              <span>EN CONTEXTE</span>
              <blockquote lang="fr">
                <InteractiveText
                  text={tileSentence}
                  targetWord={rootWord.french}
                  targetWordForms={targetWordForms}
                />
              </blockquote>
            </div>
          )}

          {tileTags.length > 0 && (
            <div className="word-tags-row">
              {tileTags.slice(0, 2).map((tag) => (
                <span
                  key={tag}
                  className="word-tag-chip"
                  onClick={(e) => handleTagClick(e, tag)}
                  title={`Catégorie : ${tag}`}
                >
                  <Hash size={10} />
                  {tag}
                </span>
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
                {tileStatus === "mastered" ? (
                  <CheckCircle2 size={12} />
                ) : tileStatus === "review" ? (
                  <AlertTriangle size={12} />
                ) : tileStatus === "to_learn" ? (
                  <Bookmark size={12} />
                ) : (
                  <Clock size={12} />
                )}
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
            <button
              type="button"
              className="word-tile-explore app-tooltip-trigger"
              aria-label={`Ouvrir la fiche ${rootHeadword}`}
              data-tooltip="Ouvrir la fiche"
            >
              <ChevronRight size={16} />
            </button>
          </footer>
        </article>
      )}

      {open && (
        <div className="word-modal-backdrop" onMouseDown={closeModal}>
          <section
            ref={cardResize.ref}
            style={cardResize.style}
            className={`lexical-modal word-card-modern${expanded ? " lexical-modal-expanded" : ""}${tab === "relations" ? ` ${relationsStyle.compactModal}` : ""}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="lexical-word-title"
            onMouseDown={(e) => e.stopPropagation()}
          >
            {cardResize.handles}
            <header
              className="lexical-head"
              onPointerMove={(event) => {
                if (
                  event.pointerType === "touch" ||
                  window.matchMedia("(prefers-reduced-motion: reduce)").matches
                )
                  return;
                const rect = event.currentTarget.getBoundingClientRect();
                event.currentTarget.style.setProperty(
                  "--light-shift-x",
                  `${((event.clientX - rect.left) / rect.width - 0.5) * 42}px`,
                );
                event.currentTarget.style.setProperty(
                  "--light-shift-y",
                  `${((event.clientY - rect.top) / rect.height - 0.5) * 26}px`,
                );
                event.currentTarget.style.setProperty(
                  "--word-light-x",
                  `${((event.clientX - rect.left) / rect.width) * 100}%`,
                );
                event.currentTarget.style.setProperty(
                  "--word-light-y",
                  `${((event.clientY - rect.top) / rect.height) * 100}%`,
                );
              }}
              onPointerLeave={(event) => {
                event.currentTarget.style.setProperty("--light-shift-x", "0px");
                event.currentTarget.style.setProperty("--light-shift-y", "0px");
                event.currentTarget.style.setProperty("--word-light-x", "25%");
                event.currentTarget.style.setProperty("--word-light-y", "20%");
              }}
            >
              <div className="lexical-head-main">
                {history.length > 0 && (
                  <button
                    type="button"
                    className="modal-back-btn"
                    onClick={goBackInHistory}
                    title="Revenir au mot précédent"
                  >
                    <ArrowLeft size={13} />
                    Retour à « {history[history.length - 1].french} »
                  </button>
                )}

                <div className="row align-center gap-xs lexical-meta-line">
                  <span className="badge">{activeWord.cefrLevel}</span>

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
                    <span className="small muted row align-center gap-xs">
                      <Loader2 size={12} className="spin text-accent" />
                      Chargement de la fiche…
                    </span>
                  )}
                </div>

                <div className="lexical-title lexical-hero-row">
                  <div className="lexical-title-copy">
                    <h2 id="lexical-word-title" lang="fr">
                      {activeHeadword}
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
                  <span>Famille de mots</span>
                  {(rootWord.details?.familyCards?.length
                    ? rootWord.details.familyCards
                    : [
                        {
                          french: activeWord.french,
                          partOfSpeech: activeWord.partOfSpeech || "nom",
                        },
                      ]
                  ).map((entry) => (
                    <button
                      key={`${entry.french}-${entry.partOfSpeech}`}
                      type="button"
                      aria-pressed={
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
                      <small>{entry.partOfSpeech}</small>
                    </button>
                  ))}
                  <button
                    type="button"
                    className="word-family-complete"
                    aria-label="Compléter la famille de mots"
                    title="Générer ensemble les entrées de la famille"
                    disabled={generatingFamily || loadingInspect}
                    onClick={() => void completeWordFamily()}
                  >
                    {generatingFamily ? (
                      <Loader2 size={16} className="spin" />
                    ) : (
                      <Sparkles size={16} />
                    )}
                  </button>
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
                    <Tag size={12} className="muted" />
                    {tags.map((tag) => (
                      <span
                        key={tag}
                        className="word-tag-chip clickable"
                        onClick={(e) => handleTagClick(e, tag)}
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div className="lexical-title-actions lexical-head-actions">
                <button
                  type="button"
                  className="word-audio-btn large app-tooltip-trigger"
                  onClick={playAudio}
                  aria-label="Écouter la prononciation"
                  data-tooltip="Écouter la prononciation"
                >
                  <Volume2 size={16} />
                </button>
                <button
                  type="button"
                  onClick={cycleSpeed}
                  className="badge small lexical-speed-control app-tooltip-trigger"
                  aria-label={`Vitesse d’élocution : ${audioSpeed.toFixed(2)} fois`}
                  data-tooltip="Changer la vitesse d’élocution"
                >
                  {audioSpeed.toFixed(2)}×
                </button>
                <div className="lexical-list-picker" ref={listPickerRef}>
                  <button
                    type="button"
                    className={
                      "word-audio-btn large lexical-list-trigger app-tooltip-trigger " +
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
                        ? "Dans " +
                          customLists.filter((list) => list.containsWord)
                            .length +
                          " liste(s). Gérer les listes"
                        : "Ajouter à une liste"
                    }
                    aria-haspopup="dialog"
                    aria-expanded={listPickerOpen}
                    aria-controls="lexical-word-list-picker"
                    data-tooltip={
                      customLists.some((list) => list.containsWord)
                        ? "Gérer les listes"
                        : "Ajouter à une liste"
                    }
                  >
                    {customLists.some((list) => list.containsWord) ? (
                      <List size={16} />
                    ) : (
                      <Plus size={17} />
                    )}
                  </button>
                  {listPickerOpen && (
                    <WordListPopover
                      anchor={listPickerRef}
                      word={activeWord.french}
                    >
                      <div className="lexical-list-menu-head">
                        <div>
                          <span>VOS LISTES</span>
                          <strong>Classer ce mot</strong>
                        </div>
                        <button
                          type="button"
                          className="lexical-list-menu-close"
                          aria-label="Fermer les listes"
                          onClick={() => setListPickerOpen(false)}
                        >
                          <X size={15} />
                        </button>
                      </div>
                      <div className="lexical-list-menu-word" lang="fr">
                        {activeWord.french}
                      </div>
                      {listsLoading ? (
                        <div className="lexical-list-menu-state">
                          <Loader2 size={15} className="spin" />
                          Chargement des listes…
                        </div>
                      ) : customLists.length ? (
                        <div className="lexical-list-options">
                          {customLists.map((list) => (
                            <div
                              className="lexical-list-option-group"
                              key={list.id}
                            >
                              <div className="lexical-list-option">
                                <button
                                  type="button"
                                  className={
                                    "lexical-list-option-toggle " +
                                    (list.containsWord ? "selected" : "")
                                  }
                                  onClick={() => void toggleWordList(list)}
                                  disabled={changingListId === list.id}
                                  aria-pressed={list.containsWord}
                                >
                                  <span className="lexical-list-check">
                                    {changingListId === list.id ? (
                                      <Loader2 size={14} className="spin" />
                                    ) : list.containsWord ? (
                                      <Check size={14} />
                                    ) : (
                                      <Plus size={14} />
                                    )}
                                  </span>
                                  <span className="lexical-list-option-copy">
                                    <b>{list.name}</b>
                                    <small>
                                      {list.wordCount} mot
                                      {list.wordCount === 1 ? "" : "s"}
                                    </small>
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  className="lexical-list-edit app-tooltip-trigger"
                                  onClick={() => {
                                    setRenamingListId(list.id);
                                    setRenamingListName(list.name);
                                    setListError("");
                                  }}
                                  aria-label={"Renommer la liste " + list.name}
                                  data-tooltip="Renommer la liste"
                                >
                                  <PenTool size={13} />
                                </button>
                                <button
                                  type="button"
                                  className="lexical-list-delete app-tooltip-trigger"
                                  onClick={() => void deleteWordList(list)}
                                  aria-label={"Supprimer la liste " + list.name}
                                  data-tooltip="Supprimer la liste"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                              {renamingListId === list.id && (
                                <form
                                  className="lexical-list-rename-form"
                                  onSubmit={(event) =>
                                    void renameWordList(event, list)
                                  }
                                >
                                  <input
                                    autoFocus
                                    maxLength={40}
                                    value={renamingListName}
                                    onChange={(event) =>
                                      setRenamingListName(event.target.value)
                                    }
                                    aria-label="Nouveau nom de la liste"
                                  />
                                  <button
                                    type="submit"
                                    className="lexical-list-rename-save"
                                    aria-label="Enregistrer le nom"
                                    disabled={
                                      !renamingListName.trim() || renamingList
                                    }
                                  >
                                    {renamingList ? (
                                      <Loader2 size={13} className="spin" />
                                    ) : (
                                      <Check size={13} />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    className="lexical-list-rename-cancel"
                                    aria-label="Annuler le renommage"
                                    onClick={() => setRenamingListId("")}
                                  >
                                    <X size={13} />
                                  </button>
                                </form>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="lexical-list-empty">
                          <span className="lexical-list-empty-icon">
                            <List size={18} />
                          </span>
                          <b>Vos listes commencent ici</b>
                          <p>
                            Créez des groupes personnels pour retrouver vos mots
                            plus facilement.
                          </p>
                        </div>
                      )}
                      {listError && (
                        <p className="lexical-list-error" role="alert">
                          {listError}
                        </p>
                      )}
                      {showCreateList ? (
                        <form
                          className="lexical-list-create-form"
                          onSubmit={(event) => void createWordList(event)}
                        >
                          <input
                            autoFocus
                            maxLength={40}
                            value={newListName}
                            onChange={(event) =>
                              setNewListName(event.target.value)
                            }
                            placeholder="Nom de la liste"
                            aria-label="Nom de la nouvelle liste"
                          />
                          <button
                            type="submit"
                            className="lexical-list-create-submit"
                            disabled={!newListName.trim() || creatingList}
                          >
                            {creatingList ? (
                              <Loader2 size={14} className="spin" />
                            ) : (
                              <Check size={14} />
                            )}
                            Créer
                          </button>
                          <button
                            type="button"
                            className="lexical-list-create-cancel"
                            aria-label="Annuler la création"
                            onClick={() => {
                              setShowCreateList(false);
                              setNewListName("");
                            }}
                          >
                            <X size={15} />
                          </button>
                        </form>
                      ) : (
                        <button
                          type="button"
                          className="lexical-list-create-open"
                          onClick={() => setShowCreateList(true)}
                        >
                          <Plus size={15} /> Créer une nouvelle liste
                        </button>
                      )}
                    </WordListPopover>
                  )}
                </div>
                <button
                  type="button"
                  disabled={unsavedFamily && open}
                  onClick={toggleFavorite}
                  className={`word-audio-btn large word-favorite-header app-tooltip-trigger ${favorite ? "active" : ""}`}
                  aria-label={
                    favorite ? "Retirer des favoris" : "Ajouter aux favoris"
                  }
                  aria-pressed={favorite}
                  data-tooltip={
                    favorite ? "Retirer des favoris" : "Ajouter aux favoris"
                  }
                >
                  <Star size={16} fill={favorite ? "currentColor" : "none"} />
                </button>
                <button
                  type="button"
                  className="word-audio-btn large lexical-expand app-tooltip-trigger"
                  onClick={() => {
                    cardResize.reset();
                    setExpanded((value) => !value);
                  }}
                  aria-label={
                    expanded ? "Réduire la fiche" : "Agrandir la fiche"
                  }
                  aria-pressed={expanded}
                  data-tooltip={
                    expanded ? "Réduire la fiche" : "Agrandir la fiche"
                  }
                >
                  {expanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                </button>
                <button
                  type="button"
                  className="icon-button lexical-close app-tooltip-trigger"
                  onClick={closeModal}
                  aria-label="Fermer la fiche"
                  data-tooltip="Fermer la fiche"
                >
                  <X size={18} />
                </button>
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
                    <span
                      className="small muted lexical-control-label app-tooltip-trigger"
                      data-tooltip="Classement de révision"
                      tabIndex={0}
                    >
                      Statut <CircleHelp size={12} aria-hidden="true" />
                    </span>
                    {(
                      [
                        ["to_learn", "À apprendre", Bookmark],
                        ["learning", "En cours", Clock],
                        ["review", "À réviser", AlertTriangle],
                        ["mastered", "Acquis", CheckCircle2],
                      ] as const
                    ).map(([st, label, Icon]) => {
                      const isActive = wordStatus === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          disabled={unsavedFamily}
                          onClick={() => updateStatus(st)}
                          className={`button small word-control word-control-icon app-tooltip-trigger status-${st} ${isActive ? "active" : "ghost"}`}
                          aria-label={label}
                          aria-pressed={isActive}
                          data-tooltip={
                            {
                              to_learn: "À apprendre",
                              learning: "En cours",
                              mastered: "Acquis",
                              review: "À réviser",
                            }[st]
                          }
                        >
                          <Icon size={15} aria-hidden="true" />
                        </button>
                      );
                    })}
                  </div>

                  {/* Personal difficulty toggle */}
                  <div className="lexical-control-group lexical-difficulty-group">
                    <span
                      className="small muted lexical-control-label app-tooltip-trigger"
                      data-tooltip="Difficulté personnelle du mot"
                      tabIndex={0}
                    >
                      Difficulté <CircleHelp size={12} aria-hidden="true" />
                    </span>
                    <div
                      className="lexical-difficulty-toggle"
                      role="group"
                      aria-label="Difficulté personnelle"
                    >
                      {(
                        [
                          ["easy", "Facile", Feather],
                          ["medium", "Moyen", Gauge],
                          ["hard", "Difficile", Dumbbell],
                        ] as const
                      ).map(([diff, label, DifficultyIcon]) => {
                        const isActive = difficulty === diff;
                        return (
                          <button
                            key={diff}
                            type="button"
                            disabled={unsavedFamily}
                            onClick={() => updateDifficulty(diff)}
                            className={`button small word-control word-control-icon app-tooltip-trigger difficulty-${diff} ${isActive ? "active" : "ghost"}`}
                            aria-label={`Difficulté : ${label}`}
                            aria-pressed={isActive}
                            data-tooltip={label}
                          >
                            <DifficultyIcon size={15} aria-hidden="true" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </header>

            <nav
              className="lexical-tabs"
              role="tablist"
              aria-label="Contenu de la fiche mot"
            >
              {tabs.map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  className={`app-tooltip-trigger ${tab === id ? "active" : ""}`}
                  aria-label={label}
                  data-tooltip={label}
                  onClick={() => setTab(id)}
                >
                  <Icon size={17} />
                  <span className="word-card-tab-label">{label}</span>
                </button>
              ))}
            </nav>

            <div
              ref={contentRef}
              className={`lexical-content lexical-content-${tab}`}
              role="tabpanel"
              aria-label={tabs.find(([id]) => id === tab)?.[1]}
            >
              {tab === "meaning" && (
                <div className="lexical-two-col">
                  <section>
                    <span className="lexical-label">DÉFINITION & CONTEXTE</span>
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
                        <span className="lexical-label">
                          EMPLOI GRAMMATICAL
                        </span>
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
                          <span className="lexical-label">EN CONTEXTE</span>
                          <div className="lexical-context-example-actions">
                            <button
                              type="button"
                              className="word-audio-btn"
                              onClick={(e) => playAudio(e, displaySentence!)}
                              title="Écouter la phrase en français"
                            >
                              <Volume2 size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={cycleSpeed}
                              className="badge small"
                              title="Vitesse d'élocution (cliquez pour basculer)"
                              style={{
                                cursor: "pointer",
                                fontSize: "0.65rem",
                                padding: "1px 5px",
                              }}
                            >
                              {audioSpeed.toFixed(2)}x
                            </button>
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
                              <summary
                                className="lexical-translate-icon app-tooltip-trigger"
                                aria-label="Voir la traduction"
                                data-tooltip="Voir la traduction"
                              >
                                <Languages size={14} aria-hidden="true" />
                              </summary>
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
                      <span className="lexical-label">REPÈRES</span>
                      <details className="lexical-aside-translation">
                        <summary
                          className="lexical-translate-icon app-tooltip-trigger"
                          aria-label="Aide en anglais"
                          data-tooltip="Aide en anglais"
                        >
                          <Languages size={14} aria-hidden="true" />
                        </summary>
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
                          <b>Piège à éviter</b>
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
                            <summary
                              className="lexical-translate-icon app-tooltip-trigger"
                              aria-label="Aide en anglais (traduction)"
                              data-tooltip="Aide en anglais (traduction)"
                            >
                              <Languages size={13} aria-hidden="true" />
                            </summary>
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
                    <span className={relationsStyle.heroIcon}>
                      <Languages size={23} />
                    </span>
                    <div>
                      <span className="eyebrow">EN CONTEXTE</span>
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
                        <article
                          key={index}
                          className={`${relationsStyle.example} word-example-row`}
                        >
                          <div className={relationsStyle.exampleTop}>
                            <span className={relationsStyle.number}>
                              {String(index + 1).padStart(2, "0")}
                            </span>
                            <small>Exemple en contexte</small>
                            <div className="word-example-actions">
                              <button
                                type="button"
                                className="word-audio-btn app-tooltip-trigger"
                                onClick={(e) => playAudio(e, example.french)}
                                aria-label="Écouter cet exemple en français"
                                data-tooltip="Écouter cet exemple"
                              >
                                <Volume2 size={15} />
                              </button>
                              <button
                                type="button"
                                className="word-audio-btn app-tooltip-trigger"
                                aria-label="Voir la traduction"
                                data-tooltip="Voir la traduction"
                                aria-expanded={exampleTranslations.includes(
                                  index,
                                )}
                                onClick={() =>
                                  setExampleTranslations((current) =>
                                    current.includes(index)
                                      ? current.filter(
                                          (value) => value !== index,
                                        )
                                      : [...current, index],
                                  )
                                }
                              >
                                <Languages size={15} />
                              </button>
                            </div>
                          </div>
                          <div className={relationsStyle.exampleBody}>
                            <div className="row between align-start">
                              <p lang="fr" className={relationsStyle.sentence}>
                                <InteractiveText
                                  text={example.french}
                                  targetWord={activeWord.french}
                                  targetWordForms={targetWordForms}
                                  onWordClick={inspectWord}
                                />
                              </p>
                            </div>
                            {exampleTranslations.includes(index) && (
                              <p className="word-example-english" lang="en">
                                {example.english}
                              </p>
                            )}
                          </div>
                        </article>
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
                    <div>
                      {(
                        [
                          ["synonyms", "Synonymes", Copy],
                          ["antonyms", "Antonymes", ArrowLeftRight],
                          ["collocations", "Combinaisons", Link2],
                          ["family", "Famille", Network],
                          ["expressions", "Expressions", BookOpenText],
                        ] as const
                      ).map(([key, label, Icon]) => (
                        <button
                          key={key}
                          type="button"
                          className="app-tooltip-trigger"
                          aria-label={label}
                          data-tooltip={label}
                          aria-pressed={relationSection === key}
                          onClick={() => setRelationSection(key)}
                        >
                          <Icon size={17} />
                        </button>
                      ))}
                    </div>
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
                    <span className={relationsStyle.heroIcon}>
                      <Network size={23} />
                    </span>
                    <div>
                      <span className="eyebrow">RÉSEAU LEXICAL</span>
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
                            <span className={relationsStyle.icon}>
                              {key === "synonyms" ? (
                                <Copy size={18} />
                              ) : (
                                <ArrowLeftRight size={18} />
                              )}
                            </span>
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
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void inspectWord(
                                          item.form,
                                          item.partOfSpeech,
                                        )
                                      }
                                    >
                                      {item.form}
                                      <ChevronRight
                                        size={14}
                                        aria-hidden="true"
                                      />
                                    </button>
                                    <span>{item.partOfSpeech}</span>
                                  </div>
                                  <p
                                    lang="en"
                                    className={relationsStyle.english}
                                  >
                                    {item.english}
                                  </p>
                                  <details className={relationsStyle.nuance}>
                                    <summary
                                      className="app-tooltip-trigger"
                                      aria-label={`Nuance d’usage : ${item.form}`}
                                      data-tooltip="Nuance d’usage"
                                    >
                                      <Info size={17} aria-hidden="true" />
                                      <span className="word-card-action-text">
                                        Nuance d’usage
                                      </span>
                                    </summary>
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
                        <span className={relationsStyle.icon}>
                          <Link2 size={18} />
                        </span>
                        <div>
                          <h3>Combinaisons fréquentes</h3>
                          <small>Les mots qui s’emploient ensemble</small>
                        </div>
                      </header>
                      {d?.collocations?.length ? (
                        <div className="relation-chips-list">
                          {d.collocations.map((item) => (
                            <button
                              type="button"
                              key={item}
                              className="relation-chip-btn"
                              onClick={() => inspectWord(item)}
                              title={`Explorer « ${item} »`}
                            >
                              <Sparkles size={11} className="text-accent" />
                              {item}
                            </button>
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
                        <span className={relationsStyle.icon}>
                          <Network size={18} />
                        </span>
                        <div>
                          <h3>Famille du mot</h3>
                          <small>Explorez les mots dérivés</small>
                        </div>
                      </header>
                      {d?.wordFamilyRelations?.length ? (
                        <div className="relation-chips-list">
                          {d.wordFamilyRelations.map((item) => (
                            <button
                              type="button"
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
                              <Sparkles size={11} className="text-accent" />
                              {item.form}
                              <small>
                                {familyRelationLabels[item.relationType] ||
                                  "mot lié"}
                              </small>
                            </button>
                          ))}
                        </div>
                      ) : d?.wordFamily?.length ? (
                        <div className="relation-chips-list">
                          {d.wordFamily.map((item) => (
                            <button
                              type="button"
                              key={item}
                              className="relation-chip-btn"
                              onClick={() => inspectWord(item, undefined, true)}
                              title={`Explorer « ${item} »`}
                            >
                              <Sparkles size={11} className="text-accent" />
                              {item}
                            </button>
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
                        <Tag size={15} /> Thèmes associés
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
                            <button
                              type="button"
                              key={tag}
                              className="relation-chip-btn"
                              onClick={(e) => handleTagClick(e, tag)}
                              title={`Filtrer par #${tag}`}
                            >
                              <Hash size={11} className="text-accent" />
                              {tag}
                            </button>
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
                            TABLEAU DE CONJUGAISON
                          </span>
                          <h3>Les formes de « {activeWord.french} »</h3>
                          <p>
                            Les formes simples viennent du lexique; les temps
                            composés précisent leur source et leur auxiliaire.
                          </p>
                        </div>
                        <span className="conjugation-verified-badge">
                          <CheckCircle2 size={13} /> Référence morphologique
                        </span>
                      </div>
                      <div
                        className="conjugation-mood-tabs"
                        role="tablist"
                        aria-label="Modes et formes verbales"
                      >
                        {conjugationMoodTabs.map((mood) => {
                          const count = visibleConjugations.filter(
                            (entry) => entry.mood === mood.id,
                          ).length;
                          if (!count) return null;
                          const MoodIcon = (
                            {
                              indicatif: BookOpenText,
                              subjonctif: Sparkles,
                              conditionnel: Clock,
                              impératif: Send,
                              formes: Table2,
                              constructions: Network,
                            } as const
                          )[mood.id];
                          return (
                            <div
                              key={mood.id}
                              className="word-conjugation-mode"
                            >
                              <button
                                aria-label={mood.label}
                                data-tooltip={`${mood.label} · ${count} tableaux`}
                                type="button"
                                role="tab"
                                aria-selected={conjugationMood === mood.id}
                                className={`app-tooltip-trigger ${conjugationMood === mood.id ? "active" : ""}`}
                                onClick={() => setConjugationMood(mood.id)}
                              >
                                <MoodIcon size={17} />
                              </button>
                              <span>{mood.label}</span>
                            </div>
                          );
                        })}
                      </div>
                      <div className="conjugation-paradigms">
                        {visibleConjugations
                          .filter((entry) => entry.mood === conjugationMood)
                          .map((paradigm) => (
                            <article
                              className="conjugation-paradigm"
                              key={`${paradigm.mood}-${paradigm.tense}`}
                            >
                              <header>
                                <div>
                                  <h4>{paradigm.label}</h4>
                                  <span>
                                    {paradigm.kind === "périphrase"
                                      ? "Construction verbale"
                                      : paradigm.kind === "composé"
                                        ? "Temps composé"
                                        : paradigm.kind === "impératif"
                                          ? "Ordre ou conseil"
                                          : paradigm.kind === "non_personnel"
                                            ? "Sans sujet"
                                            : "Temps simple"}
                                  </span>
                                </div>
                                <span
                                  className={`conjugation-source ${paradigm.source.toLowerCase()}`}
                                  title={
                                    paradigm.source === "LEFFF"
                                      ? "Formes issues du lexique morphologique français LEFFF"
                                      : paradigm.source === "construction"
                                        ? "Construit avec le paradigme attesté de l’auxiliaire"
                                        : "Tableau de la fiche générée"
                                  }
                                >
                                  {paradigm.source === "LEFFF"
                                    ? "LEXIQUE"
                                    : paradigm.source === "construction"
                                      ? "CONSTRUCTION"
                                      : "FICHE"}
                                </span>
                              </header>
                              <div
                                className={`conjugation-form-list ${paradigm.kind === "non_personnel" ? "non-personal" : ""}`}
                              >
                                {paradigm.forms.map((form, index) => (
                                  <div key={`${form.pronoun}-${index}`}>
                                    <span>{form.pronoun}</span>
                                    <b>{form.form}</b>
                                  </div>
                                ))}
                              </div>
                              {paradigm.note && (
                                <p className="conjugation-note">
                                  <Info size={13} />
                                  {paradigm.note}
                                </p>
                              )}
                            </article>
                          ))}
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
                        <div className="conjugation-coverage" role="status">
                          <CheckCircle2 size={14} />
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
                              <button
                                type="button"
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
                              </button>
                            ))}
                          </div>
                        </details>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="lexical-section-title">
                        <div>
                          <span className="eyebrow">GRAMMAIRE & FORMES</span>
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
                                FONCTION DANS LE DISCOURS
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
                              <span className="eyebrow">ADVERBE</span>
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
                                <button
                                  type="button"
                                  onClick={() => inspectWord(activeWord.french)}
                                >
                                  {activeWord.french}
                                </button>
                              </div>
                            </div>
                            {adverbAlternatives.length > 0 && (
                              <div className="lexical-inflection-structure-row">
                                <span>Autres formes LEFFF</span>
                                <div>
                                  {adverbAlternatives.map((entry) => (
                                    <button
                                      type="button"
                                      key={entry.form}
                                      onClick={() => inspectWord(entry.form)}
                                      title={
                                        entry.features.join(" · ") ||
                                        "Forme reconnue"
                                      }
                                    >
                                      {entry.form}
                                    </button>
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
                              <span className="eyebrow">NOM & NOMBRE</span>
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
                                        <button
                                          type="button"
                                          key={form}
                                          onClick={() => inspectWord(form)}
                                        >
                                          {form}
                                        </button>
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
                                  ACCORD DE L’ADJECTIF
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
                                      <button
                                        type="button"
                                        key={form}
                                        onClick={() => inspectWord(form)}
                                      >
                                        {form}
                                      </button>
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
                              <button
                                type="button"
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
                              </button>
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
                        PRATIQUE ACTIVE & CONTEXTUELLE
                      </span>
                      <h3>Entraînez-vous avec « {activeWord.french} »</h3>
                    </div>
                  </div>

                  <div className="practice-mode-tabs">
                    <button
                      type="button"
                      className={`app-tooltip-trigger practice-mode-tab ${practiceMode === "quiz" ? "active" : ""}`}
                      aria-label="Quiz contextuel"
                      data-tooltip="Quiz contextuel"
                      onClick={() => setPracticeMode("quiz")}
                    >
                      <Sparkles size={14} />
                      <span className="word-card-action-text">
                        Quiz contextuel
                      </span>
                    </button>
                    <button
                      type="button"
                      className={`app-tooltip-trigger practice-mode-tab ${practiceMode === "sentence" ? "active" : ""}`}
                      aria-label="Atelier de phrase (Correction IA)"
                      data-tooltip="Atelier de phrase (Correction IA)"
                      onClick={() => setPracticeMode("sentence")}
                    >
                      <PenTool size={14} />
                      <span className="word-card-action-text">
                        Atelier de phrase (Correction IA)
                      </span>
                    </button>
                    <button
                      type="button"
                      className={`app-tooltip-trigger practice-mode-tab ${practiceMode === "interactive" ? "active" : ""}`}
                      aria-label="Formats interactifs"
                      data-tooltip="Formats interactifs"
                      onClick={() => setPracticeMode("interactive")}
                    >
                      <Dumbbell size={14} />
                      <span className="word-card-action-text">
                        Formats interactifs
                      </span>
                    </button>
                  </div>

                  {practiceMode === "interactive" && (
                    <ExerciseStudio key={word.id} targetWord={word.french} />
                  )}
                  {practiceMode === "quiz" && (
                    <div className="modal-quiz-card">
                      {currentQuiz ? (
                        <>
                          <span className="eyebrow">
                            {quizTypeLabel(currentQuiz.questionType)}
                          </span>
                          <p className="question-text">
                            {currentQuiz.question}
                          </p>
                          <div className="modal-quiz-options">
                            {currentQuiz.options.map((opt, idx) => {
                              const isSelected =
                                currentQuiz.selectedOption === idx;
                              const isCorrect =
                                idx === currentQuiz.correctIndex;
                              let statusClass = "";

                              if (currentQuiz.answered) {
                                if (isSelected) {
                                  statusClass = isCorrect
                                    ? "selected-correct"
                                    : "selected-wrong";
                                } else if (isCorrect) {
                                  statusClass = "reveal-correct";
                                }
                              }

                              return (
                                <button
                                  type="button"
                                  key={idx}
                                  className={`modal-quiz-opt ${statusClass}`}
                                  onClick={() => handleSelectQuizOption(idx)}
                                  disabled={currentQuiz.answered}
                                >
                                  <span className="quiz-opt-letter">
                                    {String.fromCharCode(65 + idx)}
                                  </span>
                                  <span>{opt}</span>
                                </button>
                              );
                            })}
                          </div>

                          {currentQuiz.answered && (
                            <div
                              className={`modal-quiz-explanation ${
                                currentQuiz.selectedOption ===
                                currentQuiz.correctIndex
                                  ? "correct"
                                  : "wrong"
                              }`}
                            >
                              <b>
                                {currentQuiz.selectedOption ===
                                currentQuiz.correctIndex
                                  ? "✓ Bravo, réponse exacte !"
                                  : "✗ Attention au piège :"}
                              </b>
                              <p style={{ margin: "4px 0 0" }}>
                                {currentQuiz.explanation}
                              </p>
                            </div>
                          )}

                          <div
                            className="row between align-center"
                            style={{ marginTop: 8 }}
                          >
                            {currentQuiz.answered && (
                              <button
                                type="button"
                                className="button small"
                                onClick={() =>
                                  setCurrentQuiz({
                                    ...currentQuiz,
                                    selectedOption: null,
                                    answered: false,
                                  })
                                }
                              >
                                <RotateCcw size={12} />
                                Réessayer cette question
                              </button>
                            )}

                            <button
                              type="button"
                              className="button small primary"
                              disabled={generatingQuiz}
                              onClick={generateDynamicQuiz}
                              aria-label={
                                generatingQuiz
                                  ? "Création…"
                                  : "Générer un nouveau quiz IA"
                              }
                              data-tooltip="Régénérer le quiz"
                              style={{ marginLeft: "auto" }}
                            >
                              {generatingQuiz ? (
                                <>
                                  <Loader2 size={13} className="spin" />
                                  Création…
                                </>
                              ) : (
                                <>
                                  <Wand2 size={13} />
                                  <span className="word-card-action-text">
                                    Générer un nouveau quiz IA
                                  </span>
                                </>
                              )}
                            </button>
                          </div>
                        </>
                      ) : (
                        <div className="empty-inline">
                          <p>Aucun quiz pré-enregistré pour ce mot.</p>
                          <button
                            type="button"
                            className="button small primary"
                            disabled={generatingQuiz}
                            onClick={generateDynamicQuiz}
                          >
                            {generatingQuiz
                              ? "Création du quiz…"
                              : "⚡ Générer un quiz contextuel IA"}
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {practiceMode === "sentence" && (
                    <div className="sentence-lab-card">
                      <label className="field" style={{ margin: 0 }}>
                        <span className="row between">
                          <b>
                            Écrivez une phrase originale avec «{" "}
                            {activeWord.french} »
                          </b>
                          <small className="muted">
                            {sentenceInput.length} / 400
                          </small>
                        </span>
                        <textarea
                          className="sentence-lab-textarea"
                          value={sentenceInput}
                          onChange={(e) => setSentenceInput(e.target.value)}
                          placeholder={`Ex. Pendant notre voyage, nous avons fait ${activeWord.french} à…`}
                          maxLength={400}
                        />
                      </label>

                      <div className="row end">
                        <button
                          type="button"
                          className="button primary"
                          disabled={
                            evaluatingSentence ||
                            sentenceInput.trim().length < 4
                          }
                          onClick={evaluateSentence}
                        >
                          {evaluatingSentence ? (
                            <>
                              <Loader2 size={14} className="spin" />
                              Évaluation en cours…
                            </>
                          ) : (
                            <>
                              <Send size={14} />
                              Évaluer ma phrase avec l'IA
                            </>
                          )}
                        </button>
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
                                      fill={
                                        i < Math.round(sentenceResult.score)
                                          ? "#e59046"
                                          : "none"
                                      }
                                      stroke="#e59046"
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
                                    <CheckCircle2 size={13} />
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
                                        <Lightbulb size={14} />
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
                              <CheckCircle2 size={18} />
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
                                    <button
                                      type="button"
                                      className="button small"
                                      style={{
                                        padding: "3px 8px",
                                        fontSize: 11,
                                      }}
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
                                          <Copy size={11} />
                                          Insérer
                                        </>
                                      )}
                                    </button>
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
                                    <button
                                      type="button"
                                      className="button small"
                                      style={{
                                        padding: "3px 8px",
                                        fontSize: 11,
                                      }}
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
                                          <Copy size={11} />
                                          Copier
                                        </>
                                      )}
                                    </button>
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
                            <button
                              type="button"
                              className="button small"
                              onClick={() => {
                                setSentenceInput("");
                                setSubmittedSentence("");
                                setSentenceResult(null);
                                setActiveErrorIndex(null);
                              }}
                            >
                              <RotateCcw size={12} />
                              Nouvelle phrase d'entraînement
                            </button>

                            <button
                              type="button"
                              className="button small primary"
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
                              <PenTool size={12} />
                              Modifier ma phrase et réévaluer
                            </button>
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
                <button
                  type="button"
                  className="button danger small lexical-delete-word word-action-icon-button app-tooltip-trigger"
                  disabled={busy || unsavedFamily}
                  onClick={() => void removeWord()}
                  aria-label="Supprimer la fiche"
                  data-tooltip="Supprimer la fiche"
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </div>
              {unsavedFamily ? (
                <button
                  type="button"
                  className="button primary lexical-footer-action word-action-icon-button app-tooltip-trigger"
                  disabled={busy}
                  onClick={() => void saveFamilyPreview()}
                  aria-label="Enregistrer ce mot"
                  data-tooltip="Enregistrer ce mot"
                >
                  {busy ? (
                    <Loader2 size={16} className="spin" aria-hidden="true" />
                  ) : (
                    <BookmarkPlus size={16} aria-hidden="true" />
                  )}
                </button>
              ) : (
                <Link
                  href="/flashcards"
                  className="button primary lexical-footer-action word-action-icon-button app-tooltip-trigger"
                  aria-label="Réviser ce mot"
                  data-tooltip="Réviser ce mot"
                >
                  <RotateCcw size={16} aria-hidden="true" />
                </Link>
              )}
            </footer>
            <ErrorMessage message={error} />
          </section>
        </div>
      )}
      {confirmDialog}
    </>,
  );
}
