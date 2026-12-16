// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import { openTutor } from "@/lib/tutor/open";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import type {
  Sentence,
  VocabularyItem,
  LessonConnector,
} from "@prisma/client-frenchprep-v4";
import { ExternalLink, Repeat } from "lucide-react";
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
import AudioTransport from "@/components/ui/AudioTransport";
import Surface from "@/components/ui/Surface";
import SkillMark from "@/components/ui/SkillMark";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import TextArea from "@/components/ui/TextArea";
import Toggle from "@/components/ui/Toggle";
import t from "@/components/ui/Type.module.css";
import {
  AddIcon,
  ConfirmIcon,
  AiIcon,
  CloseIcon,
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
  KaraokeIcon,
  SpeedIcon,
  TimingIcon,
  StopIcon,
  LoopIcon,
  PlayIcon,
  RevealIcon,
  ConcealIcon,
  iconSize,
} from "@/components/ui/icons";
import d from "./StudyDesk.module.css";
import { useSideGlide } from "@/lib/use-glide";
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
}: { focus: boolean; className?: string; children: ReactNode } & Record<
  string,
  unknown
>) {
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
   * "focus" (12.4, the user's pick for reading): the text leads alone, and the tools sit on a rail
   * beside it, each opening its panel next to the text, which slides left to make room. "desk": the
   * study app's layout, text and tools side by side, kept for listening.
   */
  layout?: "desk" | "focus";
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
    [duration, setDuration] = useState(0),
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
  // The reading card and the rail slide aside as a tool's panel opens beside them (12.4).
  const textColumn = useRef<HTMLDivElement | null>(null);
  const railRef = useRef<HTMLDivElement | null>(null);
  useSideGlide([textColumn, railRef], sideOpen);
  // A tool chosen in the sheet starts at its own top, not where the last tool was scrolled to.
  useEffect(() => {
    document.getElementById("study-tools-panel")?.scrollTo({ top: 0 });
  }, [sideTab]);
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
  // The file's length can arrive before the page hydrates, so its event is missed: read it once.
  useEffect(() => {
    const el = audio.current;
    if (el && el.readyState >= 1 && Number.isFinite(el.duration)) setDuration(el.duration);
  }, [audioUrl]);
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
      const match = filteredWords.find(
        (w) => normalizeForSearch(w.french) === key,
      );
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
        <SurfaceButton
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
        </SurfaceButton>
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
          <SurfaceButton
            key={start}
            className={`lexical ${className}`}
            onFocus={() => openSelection(term.word!)}
            onClick={() => openSelection(term.word!)}
            aria-label={`Look up ${m[0]}`}
          >
            {m[0]}
          </SurfaceButton>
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
  /** The four tools' round buttons, on the rail beside the text and, on a phone, in the open sheet. */
  const railButtons = (
    <>
      {(
        [
          [
            "words",
            "Mots de la leçon",
            <WordIcon key="words" size={iconSize.md} />,
          ],
          [
            "connectors",
            "Liens logiques",
            <ConnectorIcon key="links" size={iconSize.md} />,
          ],
          [
            "analysis",
            "Analyse du texte",
            <AiIcon key="analysis" size={iconSize.md} />,
          ],
          ["notes", "Mes notes", <NoteIcon key="notes" size={iconSize.md} />],
        ] as const
      ).map(([tool, name, icon]) => {
        const current = sideOpen && sideTab === tool;
        return (
          <ControlButton
            key={tool}
            variant="icon"
            tooltip={current ? `Fermer : ${name}` : name}
            aria-label={name}
            aria-pressed={current}
            aria-controls={sideOpen ? "study-tools-panel" : undefined}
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
    </>
  );

  return formatQuotedNodes(
    <div
      className={`adaptive-workspace ${d.desk}`}
      data-mode={mode}
      data-layout={layout}
      data-side-open={sideOpen || undefined}
    >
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
              aria-controls={sideOpen ? "study-tools-panel" : undefined}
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
        <div className="stack" ref={textColumn}>
          {mode === "listening" && videoId && (
            <Surface as="section" material="panel" padding="none" className={d.video}>
              <iframe
                className="video-player"
                src={`https://www.youtube-nocookie.com/embed/${videoId}`}
                aria-label="Lesson video"
                allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
              <p className={t.meta}>
                La vidéo reste indépendante du minutage du texte.
              </p>
            </Surface>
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
          {mode === "listening" &&
            !audioUrl &&
            !videoId &&
            !lessonSentences.length && (
              <p className="notice">
                Cette leçon ne contient aucun média lisible.
              </p>
            )}
          {audioUrl && mode === "listening" && (
            <Surface
              as="section"
              material="panel"
              padding="none"
              tint="listening"
              className={`${d.player} motion-fade-in`}
              aria-label="Lecteur de la leçon"
            >
              <div className={d.playerHead}>
                <span className={d.playerPrompt}>
                  <ListenIcon size={iconSize.md} aria-hidden="true" />
                  Écoutez, puis reconstruisez le sens.
                </span>
                <div className={d.playerOptions}>
                  <ControlButton
                    size="row"
                    variant="quiet"
                    className={d.karaoke}
                    icon={<KaraokeIcon size={iconSize.md} />}
                    tooltip={
                      hasTimedSubtitles
                        ? karaokeEnabled
                          ? "Karaoké activé : le texte suit la voix."
                          : "Activer le suivi mot à mot."
                        : "Synchronisation indisponible : cette source ne contient pas de sous-titres minutés."
                    }
                    aria-label="Karaoké synchronisé"
                    aria-pressed={karaokeEnabled && hasTimedSubtitles}
                    aria-disabled={!hasTimedSubtitles || undefined}
                    onClick={() => {
                      if (hasTimedSubtitles) setKaraokeEnabled((enabled) => !enabled);
                    }}
                  >
                    Karaoké
                  </ControlButton>
                  <span className={d.speed}>
                    <SpeedIcon size={iconSize.md} aria-hidden="true" />
                    <span className={d.speedLabel}>Vitesse</span>
                    <Tabs
                      size="row"
                      fill
                      className={d.speedTabs}
                      label="Vitesse de lecture audio"
                      idPrefix="lesson-speed"
                      value={speed}
                      onChange={(next) => {
                        setSpeed(next);
                        if (audio.current) audio.current.playbackRate = Number(next);
                      }}
                      items={["0.75", "0.85", "1", "1.25"].map((s) => ({
                        id: s,
                        label: `${s}×`,
                        ariaLabel: `Vitesse ${s}×`,
                      }))}
                    />
                  </span>
                </div>
              </div>
              <AudioTransport
                skill="listening"
                playing={audioPlaying}
                time={time / 1000}
                duration={duration}
                playLabel="Écouter la leçon"
                onToggle={() => {
                  const el = audio.current;
                  if (!el) return;
                  if (el.paused)
                    void el.play().catch(() =>
                      setError(
                        "Playback could not start. Try the play control or check the source link.",
                      ),
                    );
                  else el.pause();
                }}
                onSeek={(seconds) => {
                  if (!audio.current) return;
                  audio.current.currentTime = seconds;
                  setTime(seconds * 1000);
                }}
              />
              <audio
                ref={audio}
                preload="metadata"
                src={audioUrl}
                onLoadedMetadata={(event) => {
                  // A new source starts at normal speed; the learner's choice stays.
                  event.currentTarget.playbackRate = Number(speed);
                  setDuration(event.currentTarget.duration || 0);
                }}
                onDurationChange={(event) =>
                  setDuration(
                    Number.isFinite(event.currentTarget.duration)
                      ? event.currentTarget.duration
                      : 0,
                  )
                }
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
              <div className={d.playerFoot}>
                <span className={d.timing}>
                  <TimingIcon size={iconSize.sm} aria-hidden="true" />
                  {timingSource === "voice"
                    ? "Minutage issu de la voix."
                    : timingSource === "none"
                      ? "Cette source ne fournit pas de minutage vérifié."
                      : timingSource === "ai-estimated"
                        ? "Minutage estimé par IA : vérifiez-le avec l’audio."
                        : "Minutage issu des sous-titres."}
                </span>
                {looping !== null && (
                  <ControlButton
                    size="row"
                    variant="quiet"
                    className="motion-fade-in"
                    icon={<StopIcon size={iconSize.md} />}
                    onClick={() => {
                      loop.current = null;
                      setLooping(null);
                    }}
                  >
                    Arrêter la répétition · phrase {looping + 1}
                  </ControlButton>
                )}
              </div>
            </Surface>
          )}
          <Surface
            as="section"
            material="panel"
            padding="none"
            className={d.textPanel}
          >
            {mode === "listening" && (
              <div className={d.listenHead} data-open={showTranscript || undefined}>
                <div className={d.listenHeadRow}>
                  <h2 className={t.panelTitle}>
                    {showTranscript
                      ? "Vérifiez ce que vous avez entendu"
                      : "Laissez l’oreille guider le sens."}
                  </h2>
                  <ControlButton
                    variant="icon"
                    size="row"
                    tooltip={showTranscript ? "Masquer le texte" : "Afficher le texte"}
                    aria-pressed={showTranscript}
                    onClick={() => setShowTranscript(!showTranscript)}
                  >
                    {showTranscript ? (
                      <ConcealIcon size={iconSize.md} />
                    ) : (
                      <RevealIcon size={iconSize.md} />
                    )}
                  </ControlButton>
                </div>
                {!showTranscript && (
                  <p className={t.meta}>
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
                      className={`sentence ${currentTimedSentence?.id === s.id ? "current" : ""} ${hoveredPassageTerm?.sentenceId === s.id ? "quote-source-hover" : ""}`}
                    >
                      <div className="sentence-tools">
                        <span className="muted">
                          {String(s.orderIndex + 1).padStart(2, "0")}
                        </span>
                        {audioUrl &&
                          mode === "listening" &&
                          s.startTimeMs !== null && (
                            <span className={d.sentencePlay}>
                              <ControlButton
                                variant="quiet"
                                className={d.sentenceTime}
                                icon={<PlayIcon size={iconSize.xs} />}
                                tooltip={`Écouter depuis la phrase ${s.orderIndex + 1}`}
                                onClick={() => seek(s)}
                              >
                                {Math.floor(s.startTimeMs / 60000)}:
                                {String(
                                  Math.floor(s.startTimeMs / 1000) % 60,
                                ).padStart(2, "0")}
                              </ControlButton>
                              <ControlButton
                                variant="icon"
                                className={d.sentenceLoop}
                                tooltip={`Répéter la phrase ${s.orderIndex + 1}`}
                                aria-label={`Repeat sentence ${s.orderIndex + 1}`}
                                aria-pressed={looping === s.orderIndex}
                                onClick={() => seek(s, true)}
                              >
                                <LoopIcon size={iconSize.sm} />
                              </ControlButton>
                            </span>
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
              </>
            )}
          </Surface>
          <ErrorMessage message={error} report="Study desk" />
        </div>
        {layout === "focus" && showTranscript && (
          <ControlGroup
            ref={railRef}
            className={d.rail}
            aria-label="Outils de la leçon"
          >
            {railButtons}
          </ControlGroup>
        )}
        {sideOpen && (
          <aside
            id="study-tools-panel"
            className={`stack sticky workspace-side ${layout === "focus" ? `${d.sheet} material-panel motion-fade-in` : ""}`}
            aria-label={layout === "focus" ? "Outils de la leçon" : undefined}
            onKeyDown={(event) => {
              if (layout === "focus" && event.key === "Escape")
                setSideOpen(false);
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
                <ControlGroup
                  className={d.sheetRail}
                  aria-label="Outils de la leçon"
                >
                  {railButtons}
                </ControlGroup>
              </header>
            )}
            {!showTranscript ? (
              <Surface
                as="section"
                material="panel"
                padding="none"
                className={`${d.strategy} motion-fade-in`}
                aria-label="Stratégie d’écoute"
              >
                <span className={d.strategyKicker}>
                  <SkillMark skill="listening" size="sm" />
                  <span className={t.label}>Stratégie d’écoute</span>
                </span>
                <h3 className={t.panelTitle}>Saisir l’idée, puis le détail.</h3>
                <ol className={d.strategySteps}>
                  <li>
                    <span className={d.strategyNumber}>1</span>
                    <span className={t.meta}>
                      À la première écoute, identifiez le sujet et l’intention.
                    </span>
                  </li>
                  <li>
                    <span className={d.strategyNumber}>2</span>
                    <span className={t.meta}>
                      À la deuxième, repérez les faits qui justifient vos réponses.
                    </span>
                  </li>
                </ol>
              </Surface>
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
                      if (
                        next === "analysis" &&
                        !deepAnalysis &&
                        !loadingAnalysis
                      )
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
                  <SidePanel
                    focus={layout === "focus"}
                    className={`lesson-word-bank ${d.sidePanel}`}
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
                          <SurfaceButton
                            type="button"
                            className="selection-close"
                            aria-label="Fermer la sélection"
                            onClick={() => {
                              setSelected(null);
                              setSelectedKind(null);
                            }}
                          >
                            <CloseIcon size={16} />
                          </SurfaceButton>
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
                                    <SurfaceButton
                                      type="button"
                                      aria-label="Voir la phrase dans le texte"
                                      onClick={() =>
                                        scrollToSentenceOrQuote(
                                          selected.contextSentence!,
                                        )
                                      }
                                    >
                                      <ExternalLink size={12} />
                                    </SurfaceButton>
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
                                    <SurfaceButton
                                      type="button"
                                      aria-label="Voir la phrase dans le texte"
                                      onClick={() =>
                                        scrollToSentenceOrQuote(
                                          selected.contextSentence!,
                                        )
                                      }
                                    >
                                      <ExternalLink size={12} />
                                    </SurfaceButton>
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
                              <SurfaceButton
                                type="button"
                                className="selection-icon-action"
                                aria-label={`Écouter ${selected.french}`}
                                onClick={() =>
                                  void playFrenchAudio(selected.french, {
                                    source: { title: "Mot de la leçon" },
                                  })
                                }
                              >
                                <ListenIcon size={16} />
                              </SurfaceButton>
                              {selected.id && selectedKind === "word" && (
                                <SurfaceButton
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
                                    <ConfirmIcon size={16} />
                                  ) : (
                                    <AddIcon size={16} />
                                  )}
                                </SurfaceButton>
                              )}
                              <SurfaceButton
                                type="button"
                                className="selection-tutor-action"
                                aria-label={`Demander au tuteur à propos de ${selected.french}`}
                                onClick={() =>
                                  openTutor({
                                    context: {
                                      kind: "word",
                                      title: `Mot : ${selected.french}`,
                                      text:
                                        selected.contextSentence || undefined,
                                    },
                                    draft: `Expliquez-moi « ${selected.french} » dans cette phrase, avec des équivalents pour le TCF ou le TEF.`,
                                  })
                                }
                              >
                                <AiIcon size={15} />
                              </SurfaceButton>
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
                            style={
                              {
                                "--motion-order": Math.min(wordIndex, 8),
                              } as React.CSSProperties
                            }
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
                                  scrollToSentenceOrQuote(
                                    w.contextSentence || w.french,
                                  );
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
                                onClick={() =>
                                  void playFrenchAudio(w.french, {
                                    source: { title: "Mot de la leçon" },
                                  })
                                }
                              >
                                <ListenIcon size={iconSize.md} />
                              </ControlButton>
                              <ControlButton
                                variant="icon"
                                tooltip={
                                  isSaved
                                    ? `${w.french} est déjà enregistré`
                                    : `Retenir ${w.french}`
                                }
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
                              <span
                                className={`${t.meta} ${d.wordMeaning}`}
                                lang={w.definitionFrench ? "fr" : "en"}
                              >
                                {w.definitionFrench ? (
                                  <InteractiveText
                                    text={w.definitionFrench}
                                    showVocabularyLink={false}
                                  />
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
                                  <span
                                    className={`${t.meta} ${d.wordEnglish}`}
                                    lang="en"
                                  >
                                    <TranslateIcon
                                      size={iconSize.xs}
                                      aria-hidden="true"
                                    />{" "}
                                    {w.english}
                                  </span>
                                )}
                                <div className={d.wordFoot}>
                                  <span className={t.meta}>
                                    {w.grammarFrench ||
                                      w.notes ||
                                      "Vocabulaire clé"}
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
                          Les mots charnières qui enchaînent les idées de ce
                          texte.
                        </span>
                      </div>
                      <Badge>{filteredConnectors.length}</Badge>
                    </div>
                    <SearchField
                      label="Rechercher un connecteur"
                      placeholder="Rechercher un connecteur…"
                      value={connectorSearch}
                      onChange={(event) =>
                        setConnectorSearch(event.target.value)
                      }
                    />
                    {categories
                      .filter((cat) =>
                        filteredConnectors.some((x) => x.category === cat),
                      )
                      .map((cat) => {
                        const group = filteredConnectors.filter(
                          (x) => x.category === cat,
                        );
                        return (
                          <section
                            key={cat}
                            className={d.linkGroup}
                            aria-label={categoryLabel(cat)}
                          >
                            <h4 className={`${t.label} ${d.linkGroupHead}`}>
                              {categoryLabel(cat)}
                              <span className={t.meta}>{group.length}</span>
                            </h4>
                            <ul className={d.wordList}>
                              {group.map((c, index) => {
                                const occurrences = sentences.filter((s) =>
                                  normalizeForSearch(s.frenchText).includes(
                                    normalizeForSearch(c.connector),
                                  ),
                                );
                                const isSaved = saved.has(c.connector);
                                const key = `link:${c.connector}`;
                                const open = openWord === key;
                                const contextExcerpt = occurrences[0]
                                  ?.frenchText
                                  ? connectorExcerpt(
                                      occurrences[0].frenchText,
                                      c.connector,
                                    )
                                  : "";
                                return (
                                  <li
                                    key={c.connector}
                                    className={`${d.wordRow} motion-enter`}
                                    data-connector-text={c.connector}
                                    style={
                                      {
                                        "--motion-order": Math.min(index, 8),
                                      } as React.CSSProperties
                                    }
                                    data-connector-key={normalizeForSearch(
                                      c.connector,
                                    )}
                                    data-open={open || undefined}
                                    onMouseEnter={() =>
                                      setActiveConnector(c.connector)
                                    }
                                    onMouseLeave={() =>
                                      setActiveConnector(null)
                                    }
                                  >
                                    <SurfaceButton
                                      className={d.wordToggle}
                                      aria-expanded={open}
                                      aria-label={`${c.connector} : ${open ? "replier" : "voir dans le texte et en détail"}`}
                                      onClick={() => {
                                        setOpenWord(open ? null : key);
                                        if (!open)
                                          scrollToSentenceOrQuote(c.connector);
                                      }}
                                    />
                                    <div className={d.wordHead}>
                                      <span className={d.wordTerm} lang="fr">
                                        <InteractiveText
                                          text={c.connector}
                                          showVocabularyLink={false}
                                        />
                                      </span>
                                      <span className={t.meta}>
                                        {occurrences.length > 0
                                          ? `${occurrences.length}× dans le texte`
                                          : "Référentiel"}
                                        {c.register ? ` · ${c.register}` : ""}
                                      </span>
                                    </div>
                                    <ControlGroup
                                      bare
                                      className={d.wordActions}
                                      aria-label={`Actions pour ${c.connector}`}
                                    >
                                      <ControlButton
                                        variant="icon"
                                        tooltip={`Prononcer « ${c.connector} »`}
                                        onClick={() =>
                                          void playFrenchAudio(c.connector, {
                                            source: {
                                              title: "Connecteur de la leçon",
                                            },
                                          })
                                        }
                                      >
                                        <ListenIcon size={iconSize.md} />
                                      </ControlButton>
                                      <ControlButton
                                        variant="icon"
                                        tooltip={
                                          isSaved
                                            ? `« ${c.connector} » est déjà enregistré`
                                            : `Retenir « ${c.connector} »`
                                        }
                                        aria-pressed={isSaved}
                                        disabled={isSaved || pending}
                                        onClick={() =>
                                          save(c.connector, "connector")
                                        }
                                      >
                                        {isSaved ? (
                                          <SavedWordIcon size={iconSize.md} />
                                        ) : (
                                          <SaveWordIcon size={iconSize.md} />
                                        )}
                                      </ControlButton>
                                    </ControlGroup>
                                    <span
                                      className={`${t.meta} ${d.wordMeaning}`}
                                    >
                                      <InteractiveText
                                        text={c.explanation}
                                        showVocabularyLink={false}
                                      />
                                    </span>
                                    {open && (
                                      <div
                                        className={`${d.wordDetail} motion-unfold`}
                                      >
                                        {contextExcerpt && (
                                          <div className={d.wordContext}>
                                            <span className={t.label}>
                                              Dans le texte
                                            </span>
                                            <span
                                              className={d.wordQuote}
                                              lang="fr"
                                            >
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
                                                  text:
                                                    contextExcerpt ||
                                                    c.explanation,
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
                        {connectorScope === "text" &&
                        inTextConnectors.length === 0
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
                        setConnectorScope(
                          event.target.checked ? "all" : "text",
                        );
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
                  <SidePanel
                    focus={layout === "focus"}
                    className={`lesson-notes ${d.sidePanel}`}
                  >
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
    </div>,
  );
}
