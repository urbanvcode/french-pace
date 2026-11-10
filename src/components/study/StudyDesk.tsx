"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import { openTutor } from "@/lib/tutor/open";

import VisualSelect from "@/components/ui/VisualSelect";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import type { Sentence, VocabularyItem, LessonConnector } from "@prisma/client-frenchprep-v4";
import {
  AudioLines,
  BookmarkPlus,
  BotMessageSquare,
  Captions,
  Check,
  Eye,
  EyeOff,
  ExternalLink,
  Headphones,
  Hash,
  Plus,
  Repeat,
  Play,
  PanelRightClose,
  PanelRightOpen,
  NotebookPen,
  Languages,
  Tag,
  Workflow,
  Sparkles,
  Volume2,
  Search,
  X,
} from "lucide-react";
import WordLookup from "./WordLookup";
import SentenceLookup from "./SentenceLookup";
import { ErrorMessage, post } from "../ui";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import FullAnalysisView from "./FullAnalysisView";
import { DeepAnalysisResult } from "@/app/api/lesson-deep-analysis/route";
import { mergeConnectors, normalizeForSearch } from "@/lib/connectors";
import { computeWordIndexAtTime, playFrenchAudio } from "@/lib/audioSettings";
import { useTrackedAudio } from "@/lib/now-playing";
import { sentencesTimedToVoice } from "@/lib/audio/lesson-script";
import type { ListeningAudio } from "@/lib/listening-audio";
import LessonVoice from "./LessonVoice";
import Badge from "@/components/ui/Badge";
import Chip, { ChipRow } from "@/components/ui/Chip";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import SearchField from "@/components/ui/SearchField";
import Slider from "@/components/ui/Slider";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import TextArea from "@/components/ui/TextArea";
import Toggle from "@/components/ui/Toggle";
import t from "@/components/ui/Type.module.css";
import {
  AiIcon,
  CloseIcon,
  HintIcon,
  TrapIcon,
  NoteIcon,
  WordIcon,
  ListenIcon,
  SavedWordIcon,
  SaveWordIcon,
  ConnectorIcon,
  HidePanelIcon,
  KeywordIcon,
  LessonIcon,
  LibraryIcon,
  NumbersIcon,
  ShowPanelIcon,
  TranslateIcon,
  iconSize,
} from "@/components/ui/icons";
import d from "./StudyDesk.module.css";
import { readyAIProvider, useAIProvider } from "@/lib/use-ai-provider";
import { getTranscriptSelectionText } from "@/lib/transcript-selection";
import type { LessonPartName } from "@/lib/lesson-parts";

type Word = Pick<
  VocabularyItem,
  | "id"
  | "french"
  | "english"
  | "definitionFrench"
  | "grammarFrench"
  | "partOfSpeech"
  | "cefrLevel"
  | "contextSentence"
  | "notes"
  | "saved"
>;
type SelectionKind = "word" | "expression" | "sentence" | "passage";
function sourceSentenceExcerpt(context: string, phrase: string): string {
  const target = normalizeForSearch(phrase);
  const sentencesInContext = context.split(/(?<=[.!?…])\s+/u).filter(Boolean);
  const match = sentencesInContext.find((part) =>
    normalizeForSearch(part).includes(target),
  );
  if (match) return match;
  if (context.length <= 260) return context;
  const index = normalizeForSearch(context).indexOf(target);
  if (index < 0) return `${context.slice(0, 250).trimEnd()}…`;
  const start = Math.max(0, index - 100);
  const end = Math.min(context.length, index + phrase.length + 130);
  return `${start ? "…" : ""}${context.slice(start, end).trim()}${end < context.length ? "…" : ""}`;
}
/** A tool's panel: its own glass beside the text, or plain inside the focus take's panel (12.4), so
 * there is never glass inside glass. */
function SidePanel({
  focus,
  className = "",
  children,
  ...props
}: { focus: boolean; className?: string; children: ReactNode } & Record<string, unknown>) {
  return focus ? (
    <div className={className} {...props}>
      {children}
    </div>
  ) : (
    <Surface material="panel" padding="none" className={className} {...props}>
      {children}
    </Surface>
  );
}
function categoryLabel(cat: string) {
  return cat === "consequence"
    ? "Conséquence"
    : cat === "but"
      ? "But"
      : cat.charAt(0).toUpperCase() + cat.slice(1);
}
const categories = [
  "cause",
  "consequence",
  "opposition",
  "concession",
  "condition",
  "addition",
  "but",
];
export default function StudyDesk({
  audioUrl: lessonAudioUrl,
  sentences: lessonSentences,
  words,
  connectors,
  timingSource: lessonTimingSource,
  mode = "reading",
  videoId,
  missingParts = [],
  layout = "desk",
}: {
  /**
   * "desk": the study app's layout, text and tools side by side. Two takes to compare (12.4): "focus",
   * the text leads alone with the tools on a rail that opens a panel beside it; "margin", no side
   * panel at all, the tools' notes sit in the text's margin beside their sentence.
   */
  layout?: "desk" | "focus" | "margin";
  /** Parts a partial lesson doesn't have yet, so an empty panel doesn't claim there is nothing. */
  missingParts?: LessonPartName[];
  mode?: "listening" | "reading";
  videoId?: string;
  audioUrl: string | null;
  sentences: Sentence[];
  words: Word[];
  connectors: LessonConnector[];
  timingSource: string;
}) {
  const { provider } = useAIProvider();
  const audio = useRef<HTMLAudioElement>(null);
  // A voice replaces the lesson's audio and its timings only while it is the one chosen.
  const [voice, setVoice] = useState<ListeningAudio | null>(null);
  const audioUrl = voice?.url ?? lessonAudioUrl;
  const timingSource = voice ? "voice" : lessonTimingSource;
  const sentences = useMemo(
    () =>
      voice
        ? sentencesTimedToVoice(lessonSentences, voice.segments)
        : lessonSentences,
    [lessonSentences, voice],
  );
  const deepAnalysisRequest = useRef(false);
  const lastFollowedSentence = useRef<string | null>(null);
  const explainSelectionRef = useRef<(range: Range) => void>(() => {});
  const [showTranscript, setShowTranscript] = useState(mode !== "listening");
  const loop = useRef<{ start: number; end: number } | null>(null);
  const [time, setTime] = useState(0),
    [speed, setSpeed] = useState("1"),
    [karaokeEnabled, setKaraokeEnabled] = useState(true),
    [audioPlaying, setAudioPlaying] = useState(false),
    [translation, setTranslation] = useState(false),
    [highlight, setHighlight] = useState(true),
    [highlightKeyWords, setHighlightKeyWords] = useState(true),
    [highlightNumbers, setHighlightNumbers] = useState(false),
    [activeConnector, setActiveConnector] = useState<string | null>(null),
    [hoveredPassageTerm, setHoveredPassageTerm] = useState<{
      word: string;
      sentenceId: string;
    } | null>(null),
    [selectedCategory, setSelectedCategory] = useState<string | null>(null),
    [selected, setSelected] = useState<Word | null>(null),
    [selectedKind, setSelectedKind] = useState<SelectionKind | null>(null),
    [saved, setSaved] = useState(
      new Set(words.filter((w) => w.saved).map((w) => w.id)),
    ),
    [error, setError] = useState(""),
    [looping, setLooping] = useState<number | null>(null),
    [pending, setPending] = useState(false),
    [sideOpen, setSideOpen] = useState(layout === "desk"),
    [sideWidth, setSideWidth] = useState(340),
    [sideTab, setSideTab] = useState<
      "words" | "connectors" | "analysis" | "notes"
    >("words"),
    [deepAnalysis, setDeepAnalysis] = useState<DeepAnalysisResult | null>(null),
    [loadingAnalysis, setLoadingAnalysis] = useState(false),
    [wordFilter, setWordFilter] = useState<"all" | "learning" | "saved">("all"),
    [wordSearch, setWordSearch] = useState(""),
    [openWord, setOpenWord] = useState<string | null>(null),
    [marginKind, setMarginKind] = useState<"words" | "connectors" | "analysis" | "notes">("words"),
    [connectorSearch, setConnectorSearch] = useState(""),
    [wordFocusRequest, setWordFocusRequest] = useState<{
      term: string;
      sequence: number;
    } | null>(null),
    [connectorFocusRequest, setConnectorFocusRequest] = useState<{
      connector: string;
      sequence: number;
    } | null>(null),
    [notes, setNotes] = useState("");
  const lessonId = sentences[0]?.lessonId || "lesson";
  useTrackedAudio(audio, audioUrl, {
    title: "Écoute de la leçon",
    // Listening first, then rebuilding the meaning: the text is what comes after.
    hideText: true,
    speeds: [0.75, 0.85, 1, 1.25],
    setSpeed: (rate) => {
      setSpeed(String(rate));
      if (audio.current) audio.current.playbackRate = rate;
    },
  });
  const hasTimedSubtitles = sentences.some(
    (sentence) => sentence.startTimeMs !== null && sentence.endTimeMs !== null,
  );
  const currentTimedSentence = karaokeEnabled
    ? sentences.find(
        (sentence) =>
          sentence.startTimeMs !== null &&
          sentence.endTimeMs !== null &&
          time >= sentence.startTimeMs &&
          time < sentence.endTimeMs,
      )
    : undefined;
  const deepAnalysisCacheKey = `frenchprep:analysis:${lessonId}:${mode}`;
  useEffect(() => {
    if (
      mode !== "listening" ||
      !audioPlaying ||
      !showTranscript ||
      !currentTimedSentence ||
      lastFollowedSentence.current === currentTimedSentence.id
    )
      return;
    lastFollowedSentence.current = currentTimedSentence.id;
    document
      .getElementById(`sentence-${currentTimedSentence.id}`)
      ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [audioPlaying, currentTimedSentence, mode, showTranscript]);
  useEffect(() => {
    setNotes(localStorage.getItem(`frenchprep:notes:${lessonId}`) || "");
  }, [lessonId]);
  useEffect(() => {
    setDeepAnalysis(null);
    try {
      const cached = localStorage.getItem(deepAnalysisCacheKey);
      if (cached) setDeepAnalysis(JSON.parse(cached) as DeepAnalysisResult);
    } catch {
      // A damaged local cache should not prevent the learner from creating a fresh analysis.
    }
  }, [deepAnalysisCacheKey]);

  const allMergedConnectors = useMemo(() => {
    return mergeConnectors(connectors);
  }, [connectors]);

  const inTextConnectors = useMemo(() => {
    return allMergedConnectors.filter((c) =>
      sentences.some((s) =>
        normalizeForSearch(s.frenchText).includes(
          normalizeForSearch(c.connector),
        ),
      ),
    );
  }, [allMergedConnectors, sentences]);

  const [connectorScope, setConnectorScope] = useState<"text" | "all">("text");

  const baseConnectors = useMemo(() => {
    if (connectorScope === "text" && inTextConnectors.length > 0) {
      return inTextConnectors;
    }
    return allMergedConnectors;
  }, [connectorScope, inTextConnectors, allMergedConnectors]);

  const filteredConnectors = useMemo(() => {
    const query = normalizeForSearch(connectorSearch.trim());
    return baseConnectors.filter((connector) => {
      if (selectedCategory && connector.category !== selectedCategory)
        return false;
      return !query || normalizeForSearch(connector.connector).includes(query);
    });
  }, [baseConnectors, selectedCategory, connectorSearch]);

  const filteredWords = useMemo(() => {
    let list = words;
    if (wordFilter === "learning") {
      list = list.filter((w) => !saved.has(w.id));
    } else if (wordFilter === "saved") {
      list = list.filter((w) => saved.has(w.id));
    }
    if (wordSearch.trim()) {
      const q = normalizeForSearch(wordSearch);
      list = list.filter(
        (w) =>
          normalizeForSearch(w.french).includes(q) ||
          (w.english && normalizeForSearch(w.english).includes(q)) ||
          (w.definitionFrench &&
            normalizeForSearch(w.definitionFrench).includes(q)),
      );
    }
    return list;
  }, [words, wordFilter, wordSearch, saved]);

  useEffect(() => {
    if (sideTab !== "words" || !wordFocusRequest) return;
    const frame = window.requestAnimationFrame(() => {
      const key = normalizeForSearch(wordFocusRequest.term);
      const card = Array.from(
        document.querySelectorAll<HTMLElement>(
          ".workspace-side [data-word-key]",
        ),
      ).find((item) => item.dataset.wordKey === key);
      const match = filteredWords.find((w) => normalizeForSearch(w.french) === key);
      if (match) setOpenWord(match.id || match.french);
      card?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [sideTab, wordFocusRequest, filteredWords.length]);

  useEffect(() => {
    if (sideTab !== "connectors" || !sideOpen || !connectorFocusRequest) return;
    const frame = window.requestAnimationFrame(() => {
      const key = normalizeForSearch(connectorFocusRequest.connector);
      const cards = Array.from(
        document.querySelectorAll<HTMLElement>(
          ".workspace-side [data-connector-key]",
        ),
      );
      const card = cards.find(
        (item) => normalizeForSearch(item.dataset.connectorKey || "") === key,
      );
      if (card) {
        setOpenWord(`link:${card.dataset.connectorText || ""}`);
        card.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [sideTab, sideOpen, connectorFocusRequest, filteredConnectors.length]);

  const findSentenceForQuote = (needle: string) => {
    const norm = normalizeForSearch(needle)
      .replace(/…|\.{2,}/g, " ")
      .replace(/^[\s«»“”‘’"'.,;:!?—–-]+|[\s«»“”‘’"'.,;:!?—–-]+$/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!norm) return undefined;
    return sentences.find((sentence) =>
      normalizeForSearch(sentence.frenchText).includes(norm),
    );
  };

  const connectorExcerpt = (
    text: string,
    connector: string,
    maxLength = 190,
  ) => {
    const parts = text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [text];
    const term = normalizeForSearch(connector);
    const sentence = (
      parts.find((part) => normalizeForSearch(part).includes(term)) || text
    ).trim();
    if (sentence.length <= maxLength) return sentence;

    const index = Math.max(0, normalizeForSearch(sentence).indexOf(term));
    let start = Math.max(0, index - 62);
    if (start > 0) {
      const boundary = sentence.indexOf(" ", start);
      if (boundary >= 0 && boundary < index) start = boundary + 1;
    }
    let end = Math.min(sentence.length, start + maxLength);
    if (end < sentence.length) {
      const boundary = sentence.lastIndexOf(" ", end);
      if (boundary > index + term.length) end = boundary;
    }
    return `${start > 0 ? "…" : ""}${sentence.slice(start, end).trim()}${end < sentence.length ? "…" : ""}`;
  };

  const scrollToSentenceOrQuote = (needle: string) => {
    const target = findSentenceForQuote(needle);
    if (target) {
      const el = document.getElementById(`sentence-${target.id}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.classList.add("sentence-flash");
        setTimeout(() => el.classList.remove("sentence-flash"), 1600);
      }
    }
  };

  const fetchDeepAnalysis = async (force = false) => {
    if (deepAnalysisRequest.current) return;
    if (!force) {
      try {
        const cached = localStorage.getItem(deepAnalysisCacheKey);
        if (cached) {
          setDeepAnalysis(JSON.parse(cached));
          return;
        }
      } catch {}
    }

    deepAnalysisRequest.current = true;
    setLoadingAnalysis(true);
    setError("");
    try {
      const raw = sentences.map((s) => s.frenchText).join("\n\n");
      const res = await post<DeepAnalysisResult>("/api/lesson-deep-analysis", {
        lessonId,
        rawText: raw,
        skill: mode,
        level: words[0]?.cefrLevel || "B2",
        provider,
      });
      setDeepAnalysis(res);
      try {
        localStorage.setItem(deepAnalysisCacheKey, JSON.stringify(res));
      } catch {}
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Impossible de charger l'analyse.",
      );
    } finally {
      deepAnalysisRequest.current = false;
      setLoadingAnalysis(false);
    }
  };
  async function save(id: string, action = "save") {
    setPending(true);
    try {
      const result = await post("/api/flashcards", { id, action });
      setSaved((prev) => new Set(prev).add(id));
      // A Save right after the page opens runs before the first read of the connection ends,
      // so the `ready` and `provider` this handler captured can still be the starting values.
      const connection = result.needsEnrichment
        ? await readyAIProvider()
        : null;
      if (
        result.needsEnrichment &&
        result.itemId &&
        connection?.ready &&
        connection.provider !== "manual"
      ) {
        try {
          await post("/api/vocabulary/enrich", {
            id: result.itemId,
            provider: connection.provider,
            onlyIfIncomplete: true,
          });
        } catch {
          setError(
            "Mot enregistré, mais la fiche complète n'a pas pu être créée. Vous pourrez la relancer depuis Vocabulaire.",
          );
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setPending(false);
    }
  }
  async function seek(s: Sentence, repeat = false) {
    if (!audio.current || s.startTimeMs === null) return;
    audio.current.currentTime = s.startTimeMs / 1000;
    loop.current =
      repeat && s.endTimeMs !== null
        ? { start: s.startTimeMs / 1000, end: s.endTimeMs / 1000 }
        : null;
    setLooping(repeat ? s.orderIndex : null);
    try {
      await audio.current.play();
    } catch {
      setError(
        "Playback could not start. Try the play control or check the source link.",
      );
    }
  }
  function openSelection(word: Word, kind: SelectionKind = "word") {
    setSelected(word);
    setSelectedKind(kind);
    setSideTab("words");
    setSideOpen(true);
  }
  function explainSelection(event?: React.MouseEvent, selectedRange?: Range) {
    const selection = window.getSelection();
    const range =
      selectedRange || (selection?.rangeCount ? selection.getRangeAt(0) : null);
    if (!range || (!selectedRange && selection?.isCollapsed)) return;

    const transcriptForNode = (node: Node) => {
      const element =
        node.nodeType === Node.ELEMENT_NODE
          ? (node as Element)
          : node.parentElement;
      return element?.closest<HTMLElement>(".transcript") ?? null;
    };
    const transcript = transcriptForNode(range.startContainer);
    if (!transcript || transcriptForNode(range.endContainer) !== transcript)
      return;

    let phrase = getTranscriptSelectionText(range);
    phrase = phrase.replace(/\s+/g, " ").trim();
    const transcriptSentences = Array.from(
      transcript.querySelectorAll<HTMLElement>(".sentence"),
    );
    const touchedSentenceIndexes = transcriptSentences
      .filter((element) => {
        try {
          return range.intersectsNode(element);
        } catch {
          return false;
        }
      })
      .map((element) => Number(element.dataset.sentenceIndex))
      .filter(Number.isInteger);
    const context =
      touchedSentenceIndexes.length > 0
        ? sentences
            .slice(
              Math.min(...touchedSentenceIndexes),
              Math.max(...touchedSentenceIndexes) + 1,
            )
            .map((sentence) => sentence.frenchText)
            .join("\n\n")
        : "";
    const normalizedPhrase = phrase.replace(/\s+/g, " ").trim();
    const normalizedContext = context.replace(/\s+/g, " ").trim();
    const terminalCount = (phrase.match(/[.!?…]+/gu) || []).length;
    const wholeContext = normalizedPhrase === normalizedContext;
    const selectionKind: SelectionKind =
      terminalCount > 1
        ? "passage"
        : /[.!?…]["»”')\]]?$/u.test(phrase)
          ? "sentence"
          : /\s/u.test(phrase)
            ? "expression"
            : "word";
    if (!phrase || phrase.length > 30000 || !normalizedContext) return;
    if (event?.type === "contextmenu") event.preventDefault();
    openSelection(
      {
        id: "",
        french: phrase,
        english: "",
        definitionFrench: null,
        grammarFrench: null,
        partOfSpeech: phrase.includes(" ") ? "groupe de mots" : null,
        cefrLevel: "",
        contextSentence: context,
        notes: null,
        saved: false,
      },
      touchedSentenceIndexes.length > 1 || (wholeContext && terminalCount > 1)
        ? "passage"
        : selectionKind,
    );
  }
  function captureTranscriptSelection() {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.toString().trim())
      return;

    const range = selection.getRangeAt(0).cloneRange();
    window.setTimeout(() => explainSelection(undefined, range), 0);
  }
  explainSelectionRef.current = (range) => explainSelection(undefined, range);
  useEffect(() => {
    const handleStudySelection = (event: Event) => {
      const detail = (event as CustomEvent<{ range?: Range }>).detail;
      if (detail?.range) explainSelectionRef.current(detail.range);
    };
    window.addEventListener(
      "frenchprep:explain-study-selection",
      handleStudySelection,
    );
    return () =>
      window.removeEventListener(
        "frenchprep:explain-study-selection",
        handleStudySelection,
      );
  }, []);
  function plain(text: string, context: string, offset: number) {
    return text.split(/([\p{L}]+(?:[’'-][\p{L}]+)*)/gu).map((part, i) =>
      i % 2 === 1 ? (
        <button
          key={`plain-${offset}-${i}`}
          className="lexical plain-word"
          onClick={() =>
            openSelection({
              id: "",
              french: part,
              english: "",
              partOfSpeech: null,
              cefrLevel: "",
              contextSentence: context,
              notes: null,
              definitionFrench: null,
              grammarFrench: null,
              saved: false,
            })
          }
        >
          {part}
        </button>
      ) : (
        part
      ),
    );
  }
  function renderText(text: string) {
    const terms = [
      ...words.map((w) => ({ term: w.french, word: w, category: "" })),
      ...connectors.map((c) => ({
        term: c.connector,
        word: words.find(
          (w) => w.french.toLowerCase() === c.connector.toLowerCase(),
        ),
        category: c.category,
      })),
    ].sort((a, b) => b.term.length - a.term.length);
    const escaped = [...new Set(terms.map((t) => t.term.toLowerCase()))]
      .filter(Boolean)
      .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    if (!escaped.length) return plain(text, text, 0);
    const regex = new RegExp(
      `(?<![\\p{L}])(${escaped.join("|")})(?![\\p{L}])`,
      "giu",
    );
    const nodes: React.ReactNode[] = [];
    let last = 0;
    for (const m of text.matchAll(regex)) {
      const start = m.index!;
      nodes.push(...plain(text.slice(last, start), text, last));
      const term = terms.find(
        (t) => t.term.toLowerCase() === m[0].toLowerCase(),
      )!;
      const connector = connectors.find(
        (c) => c.connector.toLowerCase() === m[0].toLowerCase(),
      );
      const className =
        highlight && connector ? `connector-${connector.category}` : "";
      nodes.push(
        term.word ? (
          <button
            key={start}
            className={`lexical ${className}`}
            onFocus={() => openSelection(term.word!)}
            onClick={() => openSelection(term.word!)}
            aria-label={`Look up ${m[0]}`}
          >
            {m[0]}
          </button>
        ) : (
          <mark
            key={start}
            className={className}
            style={{ background: "transparent" }}
          >
            {m[0]}
          </mark>
        ),
      );
      last = start + m[0].length;
    }
    nodes.push(...plain(text.slice(last), text, last));
    return nodes;
  }
  /** The notes that belong beside one sentence, for the margin take (12.4). */
  function marginNotes(sentence: (typeof sentences)[number]) {
    const text = normalizeForSearch(sentence.frenchText);
    const sameSentence = (quote?: string) =>
      !!quote && findSentenceForQuote(quote)?.id === sentence.id;
    const notesHere: { key: string; term: ReactNode; detail?: ReactNode; meta?: ReactNode; listen?: string; save?: () => void; saved?: boolean; jump?: string }[] = [];
    if (marginKind === "words")
      for (const w of words)
        if (sameSentence(w.contextSentence || undefined))
          notesHere.push({
            key: `w:${w.id}`,
            term: <InteractiveText text={w.french} showVocabularyLink={false} />,
            meta: [w.cefrLevel, w.partOfSpeech].filter(Boolean).join(" · "),
            detail: w.definitionFrench ? (
              <InteractiveText text={w.definitionFrench} showVocabularyLink={false} />
            ) : (
              w.english
            ),
            listen: w.french,
            save: () => save(w.id),
            saved: saved.has(w.id),
          });
    if (marginKind === "connectors")
      for (const link of inTextConnectors)
        if (text.includes(normalizeForSearch(link.connector)))
          notesHere.push({
            key: `c:${link.connector}`,
            term: <InteractiveText text={link.connector} showVocabularyLink={false} />,
            meta: categoryLabel(link.category),
            detail: <InteractiveText text={link.explanation} showVocabularyLink={false} />,
            listen: link.connector,
            save: () => save(link.connector, "connector"),
            saved: saved.has(link.connector),
          });
    if (marginKind === "analysis" && deepAnalysis) {
      deepAnalysis.progression.forEach((step, index) => {
        if (sameSentence(step.quote))
          notesHere.push({
            key: `p:${index}`,
            term: (
              <>
                <span className={d.noteNumber}>{index + 1}</span>
                <InteractiveText text={step.title} showVocabularyLink={false} />
              </>
            ),
            meta: <InteractiveText text={step.step} showVocabularyLink={false} />,
            detail: <InteractiveText text={step.explanation} showVocabularyLink={false} />,
          });
      });
      deepAnalysis.grammarPoints.forEach((point, index) => {
        if (sameSentence(point.exampleFromText))
          notesHere.push({
            key: `g:${index}`,
            term: <InteractiveText text={point.structure} showVocabularyLink={false} />,
            meta: "Grammaire",
            detail: <InteractiveText text={point.explanation} showVocabularyLink={false} />,
          });
      });
    }
    return (
      <aside className={d.margin} aria-label={`Notes de la phrase ${sentence.orderIndex + 1}`}>
        {notesHere.map((note, index) => (
          <div
            key={note.key}
            className={`${d.note} motion-enter`}
            style={{ "--motion-order": index } as React.CSSProperties}
          >
            <span className={d.noteHead}>
              <span className={d.noteTerm} lang="fr">
                {note.term}
              </span>
              {note.listen && (
                <ControlGroup bare className={d.noteActions} aria-label="Actions">
                  <ControlButton
                    variant="icon"
                    tooltip={`Écouter ${note.listen}`}
                    onClick={() => void playFrenchAudio(note.listen!, { source: { title: "Note de la leçon" } })}
                  >
                    <ListenIcon size={iconSize.sm} />
                  </ControlButton>
                  {note.save && (
                    <ControlButton
                      variant="icon"
                      tooltip={note.saved ? `${note.listen} est déjà enregistré` : `Retenir ${note.listen}`}
                      aria-pressed={!!note.saved}
                      disabled={note.saved || pending}
                      onClick={note.save}
                    >
                      {note.saved ? <SavedWordIcon size={iconSize.sm} /> : <SaveWordIcon size={iconSize.sm} />}
                    </ControlButton>
                  )}
                </ControlGroup>
              )}
            </span>
            {note.meta && <span className={t.meta}>{note.meta}</span>}
            {note.detail && <span className={`${t.meta} ${d.noteDetail}`}>{note.detail}</span>}
          </div>
        ))}
      </aside>
    );
  }

  return formatQuotedNodes((
    <div className={`adaptive-workspace ${d.desk}`} data-mode={mode} data-layout={layout} data-side-open={sideOpen || undefined}>
      <Surface
        material="panel"
        padding="none"
        tint={mode === "listening" ? "listening" : "reading"}
        className={`workspace-toolbar ${d.toolbar} motion-fade-in`}
      >
        <ol className={d.steps} aria-label="Étapes de la leçon">
          <li aria-current="step">
            <span className={d.stepNumber}>1</span>
            {mode === "listening" ? "Écouter" : "Lire"}
          </li>
          <li>
            <span className={d.stepNumber}>2</span>
            {mode === "listening" ? "Vérifier" : "Analyser"}
          </li>
          <li>
            <span className={d.stepNumber}>3</span>
            Pratiquer
          </li>
        </ol>
        <div className={d.toolbarActions}>
          {sideOpen && layout === "desk" && (
            <Slider
              compact
              className={d.panelSize}
              label="Panneau"
              min={280}
              max={480}
              step={10}
              value={sideWidth}
              onChange={setSideWidth}
            />
          )}
          {layout === "desk" && (
          <ControlButton
            size="row"
            aria-expanded={sideOpen}
            aria-controls="study-tools-panel"
            icon={
              sideOpen ? (
                <HidePanelIcon size={iconSize.md} />
              ) : (
                <ShowPanelIcon size={iconSize.md} />
              )
            }
            onClick={() => setSideOpen((value) => !value)}
          >
            {sideOpen ? "Masquer les outils" : "Afficher les outils"}
          </ControlButton>
          )}
        </div>
      </Surface>
      <div
        className={`study-grid ${d.grid}`}
        style={
          layout === "focus"
            ? undefined
            : {
                gridTemplateColumns: sideOpen
                  ? `minmax(0, 1fr) ${sideWidth}px`
                  : "minmax(0, 1fr)",
              }
        }
      >
        <div className="stack">
          {mode === "listening" && videoId && (
            <div className="panel">
              <iframe
                className="video-player"
                src={`https://www.youtube-nocookie.com/embed/${videoId}`}
                aria-label="Lesson video"
                allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
              <p className="small muted">
                La vidéo reste indépendante du minutage du texte.
              </p>
            </div>
          )}
          {mode === "listening" && lessonSentences.length > 0 && (
            <LessonVoice
              lessonId={lessonId}
              hasMedia={!!lessonAudioUrl || !!videoId}
              onSelect={(next) => {
                loop.current = null;
                setLooping(null);
                setTime(0);
                setAudioPlaying(false);
                setVoice(next);
              }}
            />
          )}
          {mode === "listening" && !audioUrl && !videoId && !lessonSentences.length && (
            <p className="notice">
              Cette leçon ne contient aucun média lisible.
            </p>
          )}
          {audioUrl && mode === "listening" && (
            <section className="player">
              <div className="study-player-header">
                <span className="row small">
                  <Headphones size={18} /> Écoutez, puis reconstruisez le sens.
                </span>
                <div className="study-audio-controls">
                  <span
                    className="study-karaoke-tooltip app-tooltip-trigger"
                    data-tooltip={
                      hasTimedSubtitles
                        ? karaokeEnabled
                          ? "Karaoké activé : le texte suit la voix."
                          : "Activer le suivi mot à mot."
                        : "Synchronisation indisponible : cette source ne contient pas de sous-titres minutés."
                    }
                  >
                    <button
                      type="button"
                      className={`study-karaoke-toggle ${karaokeEnabled && hasTimedSubtitles ? "active" : ""}`}
                      aria-label="Karaoké synchronisé"
                      aria-pressed={karaokeEnabled && hasTimedSubtitles}
                      disabled={!hasTimedSubtitles}
                      onClick={() => setKaraokeEnabled((enabled) => !enabled)}
                    >
                      <Captions size={15} />
                      <span>Karaoké</span>
                    </button>
                  </span>
                  <label className="row small study-speed-control">
                    Vitesse
                    <VisualSelect
                      aria-label="Vitesse de lecture audio"
                      value={speed}
                      onChange={(e) => {
                        setSpeed(e.target.value);
                        if (audio.current)
                          audio.current.playbackRate = Number(e.target.value);
                      }}
                    >
                      {["0.75", "0.85", "1", "1.25"].map((s) => (
                        <option key={s} value={s}>
                          {s}×
                        </option>
                      ))}
                    </VisualSelect>
                  </label>
                </div>
              </div>
              <audio
                ref={audio}
                controls
                preload="metadata"
                src={audioUrl}
                onLoadedMetadata={(event) => {
                  // A new source starts at normal speed; the learner's choice stays.
                  event.currentTarget.playbackRate = Number(speed);
                }}
                onPlay={() => setAudioPlaying(true)}
                onPause={() => setAudioPlaying(false)}
                onEnded={() => setAudioPlaying(false)}
                onError={() =>
                  setError(
                    "The audio is unavailable. Your transcript is still saved; try the original source.",
                  )
                }
                onTimeUpdate={() => {
                  const el = audio.current;
                  if (!el) return;
                  if (loop.current && el.currentTime >= loop.current.end)
                    el.currentTime = loop.current.start;
                  setTime(el.currentTime * 1000);
                }}
              />
              {looping !== null && (
                <button
                  className="text-button small"
                  onClick={() => {
                    loop.current = null;
                    setLooping(null);
                  }}
                >
                  Arrêter la répétition · phrase {looping + 1}
                </button>
              )}
              <p className="small muted study-timing-note">
                <AudioLines size={14} aria-hidden="true" />
                {timingSource === "voice"
                  ? "Minutage issu de la voix."
                  : timingSource === "none"
                  ? "Cette source ne fournit pas de minutage vérifié."
                  : timingSource === "ai-estimated"
                    ? "Minutage estimé par IA : vérifiez-le avec l’audio."
                    : "Minutage issu des sous-titres."}
              </p>
            </section>
          )}
          <Surface
            as="section"
            material="panel"
            padding="none"
            className={d.textPanel}
          >
            {mode === "listening" && (
              <div
                className="stack"
                style={{ marginBottom: showTranscript ? 20 : 0 }}
              >
                <div className="row between">
                  <h2>
                    {showTranscript
                      ? "Vérifiez ce que vous avez entendu"
                      : "Laissez l’oreille guider le sens."}
                  </h2>
                  <button
                    type="button"
                    className="study-icon-button app-tooltip-trigger"
                    data-tooltip={
                      showTranscript ? "Masquer le texte" : "Afficher le texte"
                    }
                    aria-label={
                      showTranscript ? "Masquer le texte" : "Afficher le texte"
                    }
                    onClick={() => setShowTranscript(!showTranscript)}
                  >
                    {showTranscript ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
                {!showTranscript && (
                  <p className="small muted">
                    Écoutez et répondez au quiz avant d’afficher le texte.
                  </p>
                )}
              </div>
            )}
            {showTranscript && (
              <>
                <div className={`transcript-toolbar ${d.textHead}`}>
                  <h2 className={t.panelTitle}>Lire entre les mots</h2>
                  <ControlGroup
                    className="transcript-actions"
                    aria-label="Outils de lecture"
                  >
                    <ControlButton
                      variant="icon"
                      tooltip={
                        translation
                          ? "Masquer la traduction"
                          : "Afficher la traduction"
                      }
                      aria-pressed={translation}
                      onClick={() => setTranslation((value) => !value)}
                    >
                      <TranslateIcon size={iconSize.md} />
                    </ControlButton>
                    <ControlButton
                      variant="icon"
                      tooltip={
                        highlight
                          ? "Masquer les connecteurs"
                          : "Surligner les connecteurs"
                      }
                      aria-pressed={highlight}
                      onClick={() => setHighlight((value) => !value)}
                    >
                      <ConnectorIcon size={iconSize.md} />
                    </ControlButton>
                    <ControlButton
                      variant="icon"
                      tooltip={`Mots clés (${words.length})`}
                      aria-label={`Surligner les mots clés (${words.length})`}
                      aria-pressed={highlightKeyWords}
                      onClick={() => setHighlightKeyWords((value) => !value)}
                    >
                      <KeywordIcon size={iconSize.md} />
                    </ControlButton>
                    <ControlButton
                      variant="icon"
                      tooltip={
                        highlightNumbers
                          ? "Masquer les chiffres et repères"
                          : "Surligner les chiffres et repères"
                      }
                      aria-pressed={highlightNumbers}
                      onClick={() => setHighlightNumbers((value) => !value)}
                    >
                      <NumbersIcon size={iconSize.md} />
                    </ControlButton>
                    <ControlButton
                      variant="icon"
                      tooltip="Analyse du texte"
                      aria-label="Ouvrir l’analyse du texte"
                      onClick={() => {
                        setSideTab("analysis");
                        if (!deepAnalysis && !loadingAnalysis) {
                          void fetchDeepAnalysis();
                        }
                        if (!sideOpen) setSideOpen(true);
                      }}
                    >
                      <AiIcon size={iconSize.md} />
                    </ControlButton>
                  </ControlGroup>
                </div>
                {layout === "margin" && (
                  <Tabs
                    className={d.marginChoice}
                    label="Notes dans la marge"
                    size="row"
                    value={marginKind}
                    onChange={(next) => {
                      setMarginKind(next);
                      if (next === "analysis" && !deepAnalysis && !loadingAnalysis)
                        void fetchDeepAnalysis();
                    }}
                    items={[
                      { id: "words", label: "Mots", icon: <WordIcon size={iconSize.sm} /> },
                      { id: "connectors", label: "Liens", icon: <ConnectorIcon size={iconSize.sm} /> },
                      { id: "analysis", label: "Analyse", icon: <AiIcon size={iconSize.sm} /> },
                      { id: "notes", label: "Notes", icon: <NoteIcon size={iconSize.sm} /> },
                    ]}
                  />
                )}
                {layout === "margin" && marginKind === "analysis" && (
                  <div className={`${d.marginLead} motion-fade-in`}>
                    {deepAnalysis ? (
                      <>
                        <span className={t.panelTitle}>
                          <InteractiveText text={deepAnalysis.theme} showVocabularyLink={false} />
                        </span>
                        <span className={t.body}>
                          <InteractiveText text={deepAnalysis.summary} showVocabularyLink={false} />
                        </span>
                        <span className={`${t.label} ${d.withIcon}`}>
                          <HintIcon size={iconSize.sm} aria-hidden="true" /> Le réflexe à retenir
                        </span>
                        <span className={t.body}>
                          <InteractiveText text={deepAnalysis.examTip} showVocabularyLink={false} />
                        </span>
                      </>
                    ) : (
                      <span className={t.meta}>
                        {loadingAnalysis ? "Analyse du texte en cours…" : "L’analyse du texte n’est pas encore prête."}
                      </span>
                    )}
                  </div>
                )}
                <p className={`${t.meta} transcript-help`}>
                  Survolez un mot pour ses options. Sélectionnez une expression,
                  une phrase ou un passage pour l’expliquer simplement dans son
                  contexte.
                </p>
                <div
                  className="transcript"
                  lang="fr"
                  onMouseUp={captureTranscriptSelection}
                  onKeyUp={captureTranscriptSelection}
                  onContextMenu={(event) => explainSelection(event)}
                >
                  {sentences.map((s, sentenceIndex) => (
                    <div
                      key={s.id}
                      id={`sentence-${s.id}`}
                      data-sentence-index={sentenceIndex}
                      className={`sentence ${currentTimedSentence?.id === s.id ? "current" : ""} ${hoveredPassageTerm?.sentenceId === s.id ? "quote-source-hover" : ""} ${layout === "margin" ? d.marginRow : ""}`}
                    >
                      {layout === "margin" && marginNotes(s)}
                      <div className="sentence-tools">
                        <span className="muted">
                          {String(s.orderIndex + 1).padStart(2, "0")}
                        </span>
                        {audioUrl &&
                          mode === "listening" &&
                          s.startTimeMs !== null && (
                            <>
                              <button
                                className="text-button row"
                                onClick={() => seek(s)}
                              >
                                <Play size={11} />
                                {Math.floor(s.startTimeMs / 60000)}:
                                {String(
                                  Math.floor(s.startTimeMs / 1000) % 60,
                                ).padStart(2, "0")}
                              </button>
                              <button
                                className="text-button"
                                aria-label={`Repeat sentence ${s.orderIndex + 1}`}
                                onClick={() => seek(s, true)}
                              >
                                <Repeat size={12} />
                              </button>
                            </>
                          )}
                      </div>
                      <InteractiveText
                        className="lesson-karaoke-sync"
                        text={s.frenchText}
                        activeWordIndex={
                          karaokeEnabled &&
                          currentTimedSentence?.id === s.id &&
                          s.startTimeMs !== null &&
                          s.endTimeMs !== null
                            ? computeWordIndexAtTime(
                                s.frenchText,
                                (time - s.startTimeMs) / 1000,
                                (s.endTimeMs - s.startTimeMs) / 1000,
                              )
                            : null
                        }
                        isKaraokeActive={
                          karaokeEnabled && currentTimedSentence?.id === s.id
                        }
                        targetWord={
                          hoveredPassageTerm?.sentenceId === s.id
                            ? hoveredPassageTerm?.word
                            : undefined
                        }
                        connectors={allMergedConnectors}
                        highlightConnectors={highlight}
                        keyWords={words}
                        highlightKeyWords={highlightKeyWords}
                        highlightNumbers={highlightNumbers}
                        activeConnector={activeConnector}
                        onConnectorHover={setActiveConnector}
                        onConnectorClick={(conn) => {
                          setActiveConnector(conn);
                          setSideOpen(true);
                          setSideTab("connectors");
                          setConnectorScope("text");
                          setSelectedCategory(null);
                          setConnectorSearch(conn);
                          setConnectorFocusRequest((previous) => ({
                            connector: conn,
                            sequence: (previous?.sequence || 0) + 1,
                          }));
                        }}
                        onWordClick={(word) => {
                          const found = words.find(
                            (w) =>
                              normalizeForSearch(w.french) ===
                              normalizeForSearch(word),
                          );
                          setSideOpen(true);
                          setSideTab("words");
                          if (found) {
                            setWordFilter("all");
                            setWordSearch(found.french);
                            setSelected(null);
                            setSelectedKind(null);
                            setWordFocusRequest((previous) => ({
                              term: found.french,
                              sequence: (previous?.sequence || 0) + 1,
                            }));
                          } else {
                            setWordSearch("");
                            openSelection({
                              id: "",
                              french: word,
                              english: "",
                              definitionFrench: null,
                              grammarFrench: null,
                              partOfSpeech: null,
                              cefrLevel: "",
                              contextSentence: s.frenchText,
                              notes: null,
                              saved: false,
                            });
                          }
                        }}
                      />
                      {translation && (
                        <p className="translation" lang="en">
                          {s.englishText ||
                            (missingParts.includes("translations")
                              ? "Traduction pas encore disponible."
                              : "Analysez cette leçon pour ajouter la traduction.")}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
                {layout === "margin" && marginKind === "analysis" && !!deepAnalysis?.trapsAndNuances.length && (
                  <div className={`${d.marginTail} motion-fade-in`}>
                    <span className={`${t.label} ${d.withIcon}`}>
                      <TrapIcon size={iconSize.sm} aria-hidden="true" /> Points de vigilance
                    </span>
                    {deepAnalysis.trapsAndNuances.map((trap, index) => (
                      <div key={index} className={d.marginTailItem}>
                        <span className={d.noteTerm}>
                          <InteractiveText text={trap.title} showVocabularyLink={false} />
                        </span>
                        <span className={t.meta}>
                          <InteractiveText text={trap.warning} showVocabularyLink={false} />
                        </span>
                        <span className={t.meta}>
                          <InteractiveText text={trap.remedy} showVocabularyLink={false} />
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {layout === "margin" && marginKind === "notes" && (
                  <div className={`${d.marginTail} motion-fade-in`}>
                    <TextArea
                      label="Mes notes sur ce texte"
                      status="Enregistré sur cet appareil"
                      value={notes}
                      onChange={(event) => {
                        setNotes(event.target.value);
                        localStorage.setItem(`frenchprep:notes:${lessonId}`, event.target.value);
                      }}
                      placeholder="Idées principales, mots à revoir, questions…"
                    />
                  </div>
                )}
              </>
            )}
          </Surface>
          <ErrorMessage message={error} />
        </div>
        {layout === "focus" && showTranscript && (
          <ControlGroup
            className={d.rail}
            aria-label="Outils de la leçon"
          >
            {([
              ["words", "Mots de la leçon", <WordIcon key="words" size={iconSize.md} />],
              ["connectors", "Liens logiques", <ConnectorIcon key="links" size={iconSize.md} />],
              ["analysis", "Analyse du texte", <AiIcon key="analysis" size={iconSize.md} />],
              ["notes", "Mes notes", <NoteIcon key="notes" size={iconSize.md} />],
            ] as const).map(([tool, name, icon]) => {
              const current = sideOpen && sideTab === tool;
              return (
                <ControlButton
                  key={tool}
                  variant="icon"
                  tooltip={current ? `Fermer : ${name}` : name}
                  aria-label={name}
                  aria-pressed={current}
                  aria-controls="study-tools-panel"
                  onClick={() => {
                    if (current) return setSideOpen(false);
                    setSideTab(tool);
                    setSideOpen(true);
                    if (tool === "analysis" && !deepAnalysis && !loadingAnalysis)
                      void fetchDeepAnalysis();
                  }}
                >
                  {icon}
                </ControlButton>
              );
            })}
          </ControlGroup>
        )}
        {sideOpen && (
          <aside
            id="study-tools-panel"
            className={`stack sticky workspace-side ${layout === "focus" ? `${d.sheet} material-panel motion-fade-in` : ""}`}
            aria-label={layout === "focus" ? "Outils de la leçon" : undefined}
            onKeyDown={(event) => {
              if (layout === "focus" && event.key === "Escape") setSideOpen(false);
            }}
          >
            {layout === "focus" && (
              <header className={d.sheetHead}>
                <span className={d.sheetMark} aria-hidden="true">
                  {sideTab === "words" ? (
                    <WordIcon size={iconSize.lg} />
                  ) : sideTab === "connectors" ? (
                    <ConnectorIcon size={iconSize.lg} />
                  ) : sideTab === "analysis" ? (
                    <AiIcon size={iconSize.lg} />
                  ) : (
                    <NoteIcon size={iconSize.lg} />
                  )}
                </span>
                <div className={d.sheetTitle}>
                  <h2 className={t.panelTitle}>
                    {sideTab === "words"
                      ? "Mots de la leçon"
                      : sideTab === "connectors"
                        ? "Liens logiques"
                        : sideTab === "analysis"
                          ? "Analyse du texte"
                          : "Mes notes"}
                  </h2>
                  <span className={t.meta}>
                    {sideTab === "words"
                      ? `${words.length} mots clés du texte, à écouter et à retenir`
                      : sideTab === "connectors"
                        ? "Les mots charnières qui enchaînent les idées"
                        : sideTab === "analysis"
                          ? "Le fil du texte, la grammaire utile et les pièges"
                          : "Elles restent sur cet appareil"}
                  </span>
                </div>
                <ControlButton
                  variant="icon"
                  tooltip="Fermer le panneau"
                  onClick={() => setSideOpen(false)}
                >
                  <CloseIcon size={iconSize.md} />
                </ControlButton>
              </header>
            )}
            {!showTranscript ? (
              <div className="practice-card">
                <span className="eyebrow">STRATÉGIE D’ÉCOUTE</span>
                <h3>
                  Saisir l’idée,
                  <br />
                  puis le détail.
                </h3>
                <p>
                  À la première écoute, identifiez le sujet et l’intention. À la
                  deuxième, repérez les faits qui justifient vos réponses.
                </p>
              </div>
            ) : (
              <>
                {layout !== "focus" && (
                <Tabs
                  className={d.sideTabs}
                  label="Outils de la leçon"
                  idPrefix="study-side"
                  fill
                  value={sideTab}
                  onChange={(next) => {
                    setSideTab(next);
                    if (next === "analysis" && !deepAnalysis && !loadingAnalysis)
                      void fetchDeepAnalysis();
                  }}
                  items={[
                    { id: "words", label: "Mots" },
                    { id: "connectors", label: "Liens" },
                    { id: "analysis", label: "Analyse" },
                    { id: "notes", label: "Notes" },
                  ]}
                />
                )}
                {sideTab === "words" && (
                  <SidePanel focus={layout === "focus"} className={`lesson-word-bank ${d.sidePanel}`}
                    aria-live="polite"
                  >
                    <div className={d.sideHead}>
                      <h3 className={t.panelTitle}>Mots de la leçon</h3>
                      <Badge>
                        {filteredWords.length} / {words.length} mots
                      </Badge>
                    </div>
                    <SearchField
                      label="Rechercher un mot, une définition…"
                      placeholder="Rechercher un mot, une définition…"
                      value={wordSearch}
                      onChange={(e) => setWordSearch(e.target.value)}
                    />
                    <ChipRow label="Filtrer les mots">
                      <Chip
                        selected={wordFilter === "all"}
                        count={words.length}
                        onClick={() => setWordFilter("all")}
                      >
                        Tous
                      </Chip>
                      <Chip
                        selected={wordFilter === "learning"}
                        count={words.filter((w) => !saved.has(w.id)).length}
                        onClick={() => setWordFilter("learning")}
                      >
                        À apprendre
                      </Chip>
                      <Chip
                        selected={wordFilter === "saved"}
                        count={words.filter((w) => saved.has(w.id)).length}
                        onClick={() => setWordFilter("saved")}
                      >
                        Mémorisés
                      </Chip>
                    </ChipRow>

                    {/* Active Selection Banner if learner clicked a word or phrase in transcript */}
                    {selected && (
                      <section
                        className={`selected-word-banner is-${selectedKind || "word"}`}
                        style={{ marginTop: 10 }}
                        aria-label={
                          selectedKind === "sentence" ||
                          selectedKind === "passage"
                            ? "Texte sélectionné"
                            : selectedKind === "expression"
                              ? "Groupe de mots sélectionné"
                              : "Mot sélectionné"
                        }
                      >
                        <header className="selection-panel-header">
                          <div>
                            <span className="selection-panel-kicker">
                              {selectedKind === "passage"
                                ? "PASSAGE SÉLECTIONNÉ"
                                : selectedKind === "sentence"
                                  ? "PHRASE SÉLECTIONNÉE"
                                  : selectedKind === "expression"
                                    ? "GROUPE DE MOTS SÉLECTIONNÉ"
                                    : "MOT SÉLECTIONNÉ"}
                            </span>
                            {(selected.cefrLevel ||
                              selected.partOfSpeech ||
                              selectedKind === "expression") && (
                              <div className="selection-panel-title-row">
                                {selected.cefrLevel && (
                                  <span className="selection-level">
                                    {selected.cefrLevel}
                                  </span>
                                )}
                                {selected.partOfSpeech && (
                                  <span className="selection-part-of-speech">
                                    {selected.partOfSpeech}
                                  </span>
                                )}
                                {selectedKind === "expression" &&
                                  !selected.partOfSpeech &&
                                  !selected.cefrLevel && (
                                    <span className="selection-part-of-speech">
                                      groupe de mots
                                    </span>
                                  )}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            className="selection-close"
                            aria-label="Fermer la sélection"
                            onClick={() => {
                              setSelected(null);
                              setSelectedKind(null);
                            }}
                          >
                            <X size={16} />
                          </button>
                        </header>
                        <h3
                          className={`selection-panel-term ${selected.french.trim().split(/\s+/u).length > 14 ? "selection-panel-term--dense" : selected.french.trim().split(/\s+/u).length > 8 ? "selection-panel-term--compact" : ""}`}
                          lang="fr"
                        >
                          <InteractiveText
                            text={selected.french}
                            showVocabularyLink={false}
                          />
                        </h3>
                        {selectedKind === "sentence" ||
                        selectedKind === "passage" ||
                        selectedKind === "expression" ? (
                          <>
                            <SentenceLookup
                              key={`${sentences[0]?.lessonId || ""}:${selectedKind}:${selected.french}:${selected.contextSentence || ""}`}
                              lessonId={sentences[0]?.lessonId || ""}
                              text={selected.french}
                              context={
                                selected.contextSentence || selected.french
                              }
                              kind={selectedKind}
                            />
                            {selectedKind === "expression" &&
                              selected.contextSentence && (
                                <div className="selection-source">
                                  <div className="selection-source-heading">
                                    <span>PHRASE SOURCE</span>
                                    <button
                                      type="button"
                                      aria-label="Voir la phrase dans le texte"
                                      onClick={() =>
                                        scrollToSentenceOrQuote(
                                          selected.contextSentence!,
                                        )
                                      }
                                    >
                                      <ExternalLink size={12} />
                                    </button>
                                  </div>
                                  <p lang="fr">
                                    «{" "}
                                    <InteractiveText
                                      text={sourceSentenceExcerpt(
                                        selected.contextSentence,
                                        selected.french,
                                      )}
                                      showVocabularyLink={false}
                                    />{" "}
                                    »
                                  </p>
                                </div>
                              )}
                          </>
                        ) : (
                          <>
                            {!selected.id && selectedKind === "word" && (
                              <WordLookup
                                key={`${sentences[0]?.lessonId || ""}:${selected.french}:${selected.contextSentence || ""}`}
                                lessonId={sentences[0]?.lessonId || ""}
                                french={selected.french}
                                context={selected.contextSentence || ""}
                                onResult={(word) => openSelection(word, "word")}
                              />
                            )}
                            {selected.definitionFrench && (
                              <div className="selection-definition">
                                <span>EN CONTEXTE</span>
                                <p>
                                  <InteractiveText
                                    text={selected.definitionFrench}
                                    showVocabularyLink={false}
                                  />
                                </p>
                              </div>
                            )}
                            {selected.grammarFrench && (
                              <p className="selection-grammar">
                                <InteractiveText
                                  text={selected.grammarFrench}
                                  showVocabularyLink={false}
                                />
                              </p>
                            )}
                            {selected.english && (
                              <details className="word-bank-english">
                                <summary>Afficher en anglais</summary>
                                <p lang="en">{selected.english}</p>
                              </details>
                            )}
                            {selected.contextSentence &&
                              selectedKind === "word" && (
                                <div className="selection-source">
                                  <div className="selection-source-heading">
                                    <span>PHRASE SOURCE</span>
                                    <button
                                      type="button"
                                      aria-label="Voir la phrase dans le texte"
                                      onClick={() =>
                                        scrollToSentenceOrQuote(
                                          selected.contextSentence!,
                                        )
                                      }
                                    >
                                      <ExternalLink size={12} />
                                    </button>
                                  </div>
                                  <p lang="fr">
                                    «{" "}
                                    <InteractiveText
                                      text={sourceSentenceExcerpt(
                                        selected.contextSentence,
                                        selected.french,
                                      )}
                                      showVocabularyLink={false}
                                    />{" "}
                                    »
                                  </p>
                                </div>
                              )}
                            <footer className="selection-panel-footer">
                              <button
                                type="button"
                                className="selection-icon-action"
                                aria-label={`Écouter ${selected.french}`}
                                onClick={() =>
                                  void playFrenchAudio(selected.french, { source: { title: "Mot de la leçon" } })
                                }
                              >
                                <Volume2 size={16} />
                              </button>
                              {selected.id && selectedKind === "word" && (
                                <button
                                  type="button"
                                  className={`selection-icon-action ${saved.has(selected.id) ? "is-saved" : ""}`}
                                  aria-label={
                                    saved.has(selected.id)
                                      ? "Déjà dans le vocabulaire"
                                      : `Retenir ${selected.french}`
                                  }
                                  disabled={saved.has(selected.id) || pending}
                                  onClick={() => save(selected.id)}
                                >
                                  {saved.has(selected.id) ? (
                                    <Check size={16} />
                                  ) : (
                                    <Plus size={16} />
                                  )}
                                </button>
                              )}
                              <button
                                type="button"
                                className="selection-tutor-action"
                                aria-label={`Demander au tuteur à propos de ${selected.french}`}
                                onClick={() =>
                                  openTutor({
                                    context: {
                                      kind: "word",
                                      title: `Mot : ${selected.french}`,
                                      text: selected.contextSentence || undefined,
                                    },
                                    draft: `Expliquez-moi « ${selected.french} » dans cette phrase, avec des équivalents pour le TCF ou le TEF.`,
                                  })
                                }
                              >
                                <Sparkles size={15} />
                              </button>
                            </footer>
                          </>
                        )}
                      </section>
                    )}

                    {/* Full Word Bank List */}
                    <ul className={d.wordList}>
                      {filteredWords.map((w, wordIndex) => {
                        const isSaved = saved.has(w.id);
                        const sourceSentence = w.contextSentence
                          ? findSentenceForQuote(w.contextSentence)
                          : undefined;
                        const key = w.id || w.french;
                        const open = openWord === key;
                        return (
                          <li
                            key={key}
                            className={`${d.wordRow} motion-enter`}
                            style={{ "--motion-order": Math.min(wordIndex, 8) } as React.CSSProperties}
                            data-word-key={normalizeForSearch(w.french)}
                            data-open={open || undefined}
                            data-saved={isSaved || undefined}
                            onMouseEnter={() =>
                              setHoveredPassageTerm(
                                sourceSentence
                                  ? {
                                      word: w.french,
                                      sentenceId: sourceSentence.id,
                                    }
                                  : null,
                              )
                            }
                            onMouseLeave={() => setHoveredPassageTerm(null)}
                          >
                            <SurfaceButton
                              className={d.wordToggle}
                              aria-expanded={open}
                              aria-label={`${w.french} : ${open ? "replier" : "voir dans le texte et en détail"}`}
                              onClick={() => {
                                setOpenWord(open ? null : key);
                                if (!open)
                                  scrollToSentenceOrQuote(w.contextSentence || w.french);
                              }}
                            />
                            <div className={d.wordHead}>
                              <span className={d.wordTerm} lang="fr">
                                <InteractiveText
                                  text={w.french}
                                  showVocabularyLink={false}
                                />
                              </span>
                              {w.cefrLevel && <Badge>{w.cefrLevel}</Badge>}
                              {w.partOfSpeech && (
                                <span className={t.meta}>{w.partOfSpeech}</span>
                              )}
                            </div>
                            <ControlGroup
                              bare
                              className={d.wordActions}
                              aria-label={`Actions pour ${w.french}`}
                            >
                              <ControlButton
                                variant="icon"
                                tooltip={`Écouter ${w.french}`}
                                onClick={() => void playFrenchAudio(w.french, { source: { title: "Mot de la leçon" } })}
                              >
                                <ListenIcon size={iconSize.md} />
                              </ControlButton>
                              <ControlButton
                                variant="icon"
                                tooltip={isSaved ? `${w.french} est déjà enregistré` : `Retenir ${w.french}`}
                                aria-pressed={isSaved}
                                disabled={isSaved || pending}
                                onClick={() => save(w.id)}
                              >
                                {isSaved ? (
                                  <SavedWordIcon size={iconSize.md} />
                                ) : (
                                  <SaveWordIcon size={iconSize.md} />
                                )}
                              </ControlButton>
                            </ControlGroup>
                            {(w.definitionFrench || w.english) && (
                              <span className={`${t.meta} ${d.wordMeaning}`} lang={w.definitionFrench ? "fr" : "en"}>
                                {w.definitionFrench ? (
                                  <InteractiveText text={w.definitionFrench} showVocabularyLink={false} />
                                ) : (
                                  w.english
                                )}
                              </span>
                            )}
                            {open && (
                              <div className={`${d.wordDetail} motion-unfold`}>
                                {w.contextSentence && (
                                  <div className={d.wordContext}>
                                    <span className={t.label}>
                                      {sourceSentence
                                        ? mode === "reading"
                                          ? "Dans le texte"
                                          : "Dans la transcription"
                                        : "Exemple d’usage"}
                                    </span>
                                    <span className={d.wordQuote} lang="fr">
                                      «{" "}
                                      <InteractiveText
                                        text={w.contextSentence}
                                        targetWord={w.french}
                                        showVocabularyLink={false}
                                      />{" "}
                                      »
                                    </span>
                                  </div>
                                )}
                                {w.english && w.definitionFrench && (
                                  <span className={`${t.meta} ${d.wordEnglish}`} lang="en">
                                    <TranslateIcon size={iconSize.xs} aria-hidden="true" /> {w.english}
                                  </span>
                                )}
                                <div className={d.wordFoot}>
                                  <span className={t.meta}>
                                    {w.grammarFrench || w.notes || "Vocabulaire clé"}
                                  </span>
                                  <ControlButton
                                    variant="icon"
                                    tooltip={`Demander au tuteur IA à propos de ${w.french}`}
                                    onClick={() =>
                                      openTutor({
                                        context: {
                                          kind: "word",
                                          title: `Mot : ${w.french}`,
                                          text: w.contextSentence || undefined,
                                        },
                                        draft: `Expliquez-moi « ${w.french} » dans cette phrase, avec des astuces pour l’utiliser aux examens.`,
                                      })
                                    }
                                  >
                                    <AiIcon size={iconSize.md} />
                                  </ControlButton>
                                </div>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                      {!filteredWords.length && (
                        <p className={`${t.meta} ${d.empty}`}>
                          {words.length === 0
                            ? missingParts.includes("vocabulary")
                              ? "Le vocabulaire n’est pas encore disponible. Survolez le texte pour enregistrer des expressions."
                              : "Aucun mot-clé répertorié pour cette leçon. Survolez le texte pour enregistrer des expressions."
                            : "Aucun mot ne correspond à ce filtre."}
                        </p>
                      )}
                  </SidePanel>
                )}
                {sideTab === "connectors" && (
                  <SidePanel focus={layout === "focus"} className={d.sidePanel}>
                    <div className={d.sideHead}>
                      <div className={d.sideHeadCopy}>
                        <h3 className={t.panelTitle}>Liens logiques</h3>
                        <span className={t.meta}>
                          Les mots charnières qui enchaînent les idées de ce texte.
                        </span>
                      </div>
                      <Badge>{filteredConnectors.length}</Badge>
                    </div>
                    <SearchField
                      label="Rechercher un connecteur"
                      placeholder="Rechercher un connecteur…"
                      value={connectorSearch}
                      onChange={(event) => setConnectorSearch(event.target.value)}
                    />
                    {categories
                      .filter((cat) => filteredConnectors.some((x) => x.category === cat))
                      .map((cat) => {
                        const group = filteredConnectors.filter((x) => x.category === cat);
                        return (
                          <section key={cat} className={d.linkGroup} aria-label={categoryLabel(cat)}>
                            <h4 className={`${t.label} ${d.linkGroupHead}`}>
                              {categoryLabel(cat)}
                              <span className={t.meta}>{group.length}</span>
                            </h4>
                            <ul className={d.wordList}>
                              {group.map((c, index) => {
                                const occurrences = sentences.filter((s) =>
                                  normalizeForSearch(s.frenchText).includes(normalizeForSearch(c.connector)),
                                );
                                const isSaved = saved.has(c.connector);
                                const key = `link:${c.connector}`;
                                const open = openWord === key;
                                const contextExcerpt = occurrences[0]?.frenchText
                                  ? connectorExcerpt(occurrences[0].frenchText, c.connector)
                                  : "";
                                return (
                                  <li
                                    key={c.connector}
                                    className={`${d.wordRow} motion-enter`}
                                    data-connector-text={c.connector}
                                    style={{ "--motion-order": Math.min(index, 8) } as React.CSSProperties}
                                    data-connector-key={normalizeForSearch(c.connector)}
                                    data-open={open || undefined}
                                    onMouseEnter={() => setActiveConnector(c.connector)}
                                    onMouseLeave={() => setActiveConnector(null)}
                                  >
                                    <SurfaceButton
                                      className={d.wordToggle}
                                      aria-expanded={open}
                                      aria-label={`${c.connector} : ${open ? "replier" : "voir dans le texte et en détail"}`}
                                      onClick={() => {
                                        setOpenWord(open ? null : key);
                                        if (!open) scrollToSentenceOrQuote(c.connector);
                                      }}
                                    />
                                    <div className={d.wordHead}>
                                      <span className={d.wordTerm} lang="fr">
                                        <InteractiveText text={c.connector} showVocabularyLink={false} />
                                      </span>
                                      <span className={t.meta}>
                                        {occurrences.length > 0
                                          ? `${occurrences.length}× dans le texte`
                                          : "Référentiel"}
                                        {c.register ? ` · ${c.register}` : ""}
                                      </span>
                                    </div>
                                    <ControlGroup bare className={d.wordActions} aria-label={`Actions pour ${c.connector}`}>
                                      <ControlButton
                                        variant="icon"
                                        tooltip={`Prononcer « ${c.connector} »`}
                                        onClick={() =>
                                          void playFrenchAudio(c.connector, { source: { title: "Connecteur de la leçon" } })
                                        }
                                      >
                                        <ListenIcon size={iconSize.md} />
                                      </ControlButton>
                                      <ControlButton
                                        variant="icon"
                                        tooltip={isSaved ? `« ${c.connector} » est déjà enregistré` : `Retenir « ${c.connector} »`}
                                        aria-pressed={isSaved}
                                        disabled={isSaved || pending}
                                        onClick={() => save(c.connector, "connector")}
                                      >
                                        {isSaved ? <SavedWordIcon size={iconSize.md} /> : <SaveWordIcon size={iconSize.md} />}
                                      </ControlButton>
                                    </ControlGroup>
                                    <span className={`${t.meta} ${d.wordMeaning}`}>
                                      <InteractiveText text={c.explanation} showVocabularyLink={false} />
                                    </span>
                                    {open && (
                                      <div className={`${d.wordDetail} motion-unfold`}>
                                        {contextExcerpt && (
                                          <div className={d.wordContext}>
                                            <span className={t.label}>Dans le texte</span>
                                            <span className={d.wordQuote} lang="fr">
                                              «{" "}
                                              <InteractiveText
                                                text={contextExcerpt}
                                                targetWord={c.connector}
                                                showVocabularyLink={false}
                                              />{" "}
                                              »
                                            </span>
                                          </div>
                                        )}
                                        <div className={d.wordFoot}>
                                          <span className={t.meta}>
                                            {occurrences.length > 0
                                              ? `${occurrences.length} occurrence${occurrences.length === 1 ? "" : "s"}`
                                              : "Référentiel TCF/TEF"}
                                          </span>
                                          <ControlButton
                                            variant="icon"
                                            tooltip={`Demander au tuteur IA à propos de ${c.connector}`}
                                            onClick={() =>
                                              openTutor({
                                                context: {
                                                  kind: "lesson-sentence",
                                                  title: `Connecteur : ${c.connector}`,
                                                  text: contextExcerpt || c.explanation,
                                                },
                                                draft: `Expliquez-moi l’usage de « ${c.connector} » (${c.category}), avec des équivalents et des exemples d’examen.`,
                                              })
                                            }
                                          >
                                            <AiIcon size={iconSize.md} />
                                          </ControlButton>
                                        </div>
                                      </div>
                                    )}
                                  </li>
                                );
                              })}
                            </ul>
                          </section>
                        );
                      })}
                    {!filteredConnectors.length && (
                      <p className={`${t.meta} ${d.empty}`}>
                        {connectorScope === "text" && inTextConnectors.length === 0
                          ? missingParts.includes("connectors")
                            ? "Les connecteurs de ce document ne sont pas encore disponibles."
                            : "Aucun connecteur explicite détecté dans ce document."
                          : "Aucun connecteur ne correspond à cette recherche."}
                      </p>
                    )}
                    <Toggle
                      layout="row"
                      label="Tout le référentiel"
                      hint={`Ajouter les ${allMergedConnectors.length} connecteurs utiles au TCF / TEF, au-delà de ce texte.`}
                      checked={connectorScope === "all"}
                      onChange={(event) => {
                        setConnectorScope(event.target.checked ? "all" : "text");
                        setSelectedCategory(null);
                        setConnectorSearch("");
                      }}
                    />
                  </SidePanel>
                )}
                {sideTab === "analysis" && (
                  <SidePanel focus={layout === "focus"} className={d.sidePanel}>
                  <FullAnalysisView
                    analysis={deepAnalysis}
                    loading={loadingAnalysis}
                    onRefresh={() => void fetchDeepAnalysis(true)}
                    skill={mode}
                    onSelectSentence={scrollToSentenceOrQuote}
                  />
                  </SidePanel>
                )}
                {sideTab === "notes" && (
                  <SidePanel focus={layout === "focus"} className={`lesson-notes ${d.sidePanel}`}>
                    <div className={d.sideHeadCopy}>
                      <h3 className={t.panelTitle}>Mes notes</h3>
                      <span className={t.meta}>
                        Vos notes restent sur cet appareil.
                      </span>
                    </div>
                    <TextArea
                      label="Notes de la leçon"
                      status="Enregistré automatiquement"
                      value={notes}
                      onChange={(event) => {
                        setNotes(event.target.value);
                        localStorage.setItem(
                          `frenchprep:notes:${lessonId}`,
                          event.target.value,
                        );
                      }}
                      placeholder="Idées principales, mots à revoir, questions…"
                    />
                  </SidePanel>
                )}
              </>
            )}
          </aside>
        )}
      </div>
    </div>
  ));
}
