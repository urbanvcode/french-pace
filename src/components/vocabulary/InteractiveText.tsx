// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { formatQuotedNodes } from "@/components/ui/QuotedText";
import {
  frenchHoverParts,
  isLexicalizedElision,
  reflexiveVerbLookup,
} from "@/lib/french-elision";
import { frenchFunctionGloss } from "@/lib/french-function-gloss";
import {
  aroundOf,
  expressionKind,
  properNounLabel,
} from "@/lib/french-local-grammar";
import WordContextHelp from "./WordContextHelp";
import { cachedHoverLookup, hoverLookupKey } from "@/lib/hover-lookup-cache";
import {
  hoveredSentence,
  sentenceContext,
  textOffsetWithin,
} from "@/lib/hover-sentence";
import WordMeaningCheck from "./WordMeaningCheck";
import { verifiedContextForm } from "@/lib/word-context-result";
import type { WordContextResult } from "@/lib/word-context-result";
import { frenchQuantity, splitFrenchQuantities } from "@/lib/french-quantities";
import {
  cleanLexicalText,
  commonFrenchExpressions,
  createExpressionTokenizer,
  expressionGloss,
  isFrenchLookupToken,
} from "@/lib/french-expression-text";
import { savedExpressionCatalog, knownExpressionCatalog } from "@/lib/expression-catalog-client";

import ExplanationHighlight from "./ExplanationHighlight";
import type { AnalysisLexeme } from "@/lib/text-analysis";
import React, {
  useEffect,
  useLayoutEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { formLabelWithPronouns, type WordForm } from "./WordFormAnalysis";
import { englishFormGloss } from "@/lib/english-form-gloss";
import { useWordHoverStyle } from "@/lib/word-hover-style";
import {
  notSavedLine,
  notSavedNextStep,
  touchOnly,
} from "@/lib/word-hover-copy";
import WordHoverFocus from "./WordHoverFocus";
import dynamic from "next/dynamic";
import { normalizeWord } from "@/lib/vocabulary";
import Link from "next/link";
import { AiIcon } from "@/components/ui/icons";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { openTutor } from "@/lib/tutor/open";

/** Opens the tutor beside the page with this word attached, instead of leaving the page. */
const askTutorAboutWord = (word: string, sentence?: string) =>
  openTutor({
    context: { kind: "word", title: `Mot : ${word}`, text: sentence || undefined },
    draft: `Expliquez-moi « ${word} » en détail.`,
  });
import {
  playFrenchAudio,
  getAudioSettings,
  subscribeAudioSettings,
  getKaraokeProgress,
  subscribeKaraokeState,
  KaraokeProgress,
} from "@/lib/audioSettings";
import { ErrorMessage } from "@/components/ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import {
  mergeConnectors,
  normalizeForSearch,
  ConnectorDef,
} from "@/lib/connectors";
import type { CollectionWord } from "./WordCard";
import WordCollectionAction from "./WordCollectionAction";
import type { WordAddJob } from "@/lib/server/word-add-queue";
import WordFrequencyIndicator from "./WordFrequencyIndicator";
import { frequencyRank } from "@/lib/frequency";
import wordMenuStyles from "./WordOptionsMenu.module.css";
import { hostSkill, hostTint } from "@/lib/host-skill";
import type { SkillId } from "@/lib/skill-appearance";
import ControlButton from "@/components/ui/ControlButton";
import Badge from "@/components/ui/Badge";
import AnimatedWord from "@/components/ui/AnimatedWord";
import SoundBars from "@/components/ui/SoundBars";
import IconMark from "@/components/ui/IconMark";
import { wordActionTone } from "@/lib/word-action-tones";
import {
  CheckMeaningIcon,
  CloseIcon,
  GoIcon,
  ListenIcon,
  LoadingIcon,
  PhrasesIcon,
  SaveWordIcon,
  SavedWordIcon,
  WordCardIcon,
  WordIcon,
  iconSize,
} from "@/components/ui/icons";
import { cleanPronunciation, simplifyIpa } from "@/lib/simple-pronunciation";
import { wordDetailsSchema, type WordDetails } from "@/lib/vocabulary";

const WordCard = dynamic(() => import("./WordCard"), { ssr: false });

export interface ConnectorItemProp {
  id?: string;
  connector: string;
  category?: string;
  explanation?: string;
  register?: string;
  cefrLevel?: string;
  sourceVersion?: "original" | "easy" | "both";
}

export interface KeyWordItemProp {
  id?: string;
  french: string;
  english?: string;
  definitionFrench?: string | null;
  grammarFrench?: string | null;
  partOfSpeech?: string | null;
  cefrLevel?: string;
  notes?: string | null;
}

interface InteractiveTextProps {
  language?: "fr" | "en";
  analysisMode?: boolean;
  analysisWords?: AnalysisLexeme[];
  explanationCards?: boolean;
  text: string;
  contextText?: string;
  targetWord?: string;
  targetWordForms?: string[];
  highlightPhrases?: string[];
  /** Grammar patterns to mark, each with a short explanation on hover. */
  grammarPhrases?: { text: string; explanation: string; title?: string }[];
  onWordClick?: (word: string) => void;
  onAnalysisClick?: (
    word: string,
    event?: React.MouseEvent | React.KeyboardEvent,
  ) => boolean | void;
  onAddToVocabulary?: (word: string) => Promise<void>;
  clickToOpen?: boolean;
  /** Each word a tab stop when it opens on click. Off where the keyboard must reach the answers quickly. */
  wordTabStops?: boolean;
  showVocabularyLink?: boolean;
  className?: string;
  connectors?: ConnectorItemProp[];
  highlightConnectors?: boolean;
  keyWords?: KeyWordItemProp[];
  highlightKeyWords?: boolean;
  showKeywordLevelBadge?: boolean;
  showNumberBadge?: boolean;
  highlightNumbers?: boolean;
  activeConnector?: string | null;
  onConnectorHover?: (connector: string | null) => void;
  onConnectorClick?: (connector: string) => void;
  activeWordIndex?: number | null;
  isKaraokeActive?: boolean;
}

interface TextSpan {
  start: number;
  end: number;
  type: "target" | "expression" | "connector" | "keyword" | "number" | "grammar";
  data?: any;
}
const menuJobKey = (value: { word: string; context?: string }) =>
  JSON.stringify([value.word, value.context || ""]);

/** The rest on a word before its popup opens, the quicker switch when one is already up, and
 * how long a popup stays once the pointer leaves, so crossing a gap doesn't make it blink. */
const HOVER_OPEN_DELAY_MS = 180;
const HOVER_SWITCH_DELAY_MS = 60;
const HOVER_CLOSE_DELAY_MS = 120;

function tokenizeExpressionTextForParts(value: string) {
  return (value.match(/[\p{L}\p{M}]+(?:[-'’][\p{L}\p{M}]+)*/gu) || []).map(
    cleanLexicalText,
  );
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function ignoreClickForTextSelection(
  event: React.MouseEvent<HTMLElement>,
): boolean {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || !selection.toString().trim())
    return false;

  try {
    if (!selection.getRangeAt(0).intersectsNode(event.currentTarget))
      return false;
  } catch {
    return false;
  }

  event.preventDefault();
  event.stopPropagation();
  return true;
}


const capitalize = (value: string) =>
  value.charAt(0).toLocaleUpperCase("fr") + value.slice(1);

export default function InteractiveText({
  language = "fr",
  analysisMode = false,
  analysisWords = [],
  text,
  explanationCards = false,
  contextText,
  targetWord,
  targetWordForms = [],
  highlightPhrases = [],
  grammarPhrases,
  onWordClick,
  onAnalysisClick,
  onAddToVocabulary,
  clickToOpen = true,
  wordTabStops = true,
  showVocabularyLink = true,
  className = "",
  connectors = [],
  highlightConnectors = false,
  keyWords = [],
  highlightKeyWords = false,
  showKeywordLevelBadge = true,
  showNumberBadge = true,
  highlightNumbers = false,
  activeConnector = null,
  onConnectorHover,
  onConnectorClick,
  activeWordIndex = null,
  isKaraokeActive = false,
}: InteractiveTextProps) {
  const { provider, ready } = useAIProvider();
  const lookupHint = (word: string) =>
    language === "fr"
      ? analysisWords.find(
          (item) =>
            normalizeWord(item.text) === normalizeWord(word) ||
            normalizeWord(item.lemma) === normalizeWord(word),
        )
      : undefined;
  const hintMeaning = (word: string) => {
    const hint = lookupHint(word);
    return hint
      ? {
          french: hint.lemma,
          english: hint.meaning.en,
          definitionFrench: hint.meaning.fr,
          grammarFrench: hint.role.fr,
          partOfSpeech: hint.partOfSpeech,
          detailsJson: JSON.stringify({
            pronunciationSimple: hint.pronunciationSimple,
          }),
        }
      : null;
  };
  async function lookupWord(word: string, context: string, fresh = false) {
    context = sentenceContext(context, word).slice(0, 1200);
    const quantity = language === "fr" ? frenchQuantity(word) : null;
    if (quantity)
      return {
        word: {
          french: quantity.spoken,
          english: quantity.spoken,
          definitionFrench: quantity.label,
        },
        matches: [],
        formAnalysis: null,
        contextualWord: null,
      };
    if (
      language === "fr" &&
      cleanLexicalText(word).toLocaleLowerCase("fr") === "vers"
    ) {
      const gloss = frenchFunctionGloss(word, context);
      if (gloss?.label === "préposition") {
        return {
          word: {
            french: gloss.canonical,
            english: gloss.english,
            definitionFrench:
              "Préposition qui indique une direction ou une approximation dans le temps.",
            partOfSpeech: "préposition",
            saved: false,
          },
          matches: [],
          formAnalysis: {
            form: word,
            canonical: gloss.canonical,
            partOfSpeech: "préposition",
            label: gloss.label,
            kind: "inflection" as const,
          },
          contextualWord: {
            french: gloss.canonical,
            english: gloss.english,
            partOfSpeech: "préposition",
          },
        };
      }
    }
    if (language === "en") {
      const result = await cachedHoverLookup(
        hoverLookupKey(language, word, context),
        async () => {
          const response = await fetch(
            `/api/text-analysis/word?${new URLSearchParams({ word, language })}`,
          );
          if (!response.ok) throw new Error("Recherche indisponible.");
          return response.json();
        },
        fresh,
      );
      return {
        word: result.gloss
          ? {
              french: result.gloss.french,
              english: result.gloss.english,
              definitionFrench: result.gloss.explanation,
              detailsJson: JSON.stringify({
                pronunciationSimple: result.gloss.pronunciationSimple,
              }),
            }
          : null,
        matches: [],
        formAnalysis: null,
        contextualWord: null,
      };
    }
    const hint = hintMeaning(word);
    const result = await cachedHoverLookup(
      hoverLookupKey(language, word, context),
      async () => {
        const response = await fetch(
          `/api/vocabulary/search?${new URLSearchParams({ query: word, context: context.slice(0, 1200), ...(fresh ? { fresh: "1" } : {}) })}`,
        );
        if (!response.ok) throw new Error("Recherche indisponible.");
        return response.json();
      },
      fresh,
    );
    return hint &&
      !result.word &&
      !result.matches?.length &&
      (!result.formAnalysis ||
        result.formAnalysis.partOfSpeech === hint.partOfSpeech)
      ? { ...result, word: hint }
      : result;
  }

  const instanceId = useId();
  const menuRef = useRef<HTMLDivElement>(null);
  const menuSequence = useRef(0);
  // Opened from the keyboard (Enter or Space on a word): the keyboard goes into the menu once,
  // and Escape brings it back to the word (14.2b). A pointer leaves focus where it is.
  const keyboardOpener = useRef<HTMLElement | null>(null);
  const focusedMenu = useRef(0);
  const [menu, setMenu] = useState<{
    word: string;
    x: number;
    y: number;
    anchorX: number;
    anchorY: number;
    sequence: number;
    context?: string;
    /** The clicked word's own sentence, sent by every lookup and check in the menu. */
    sentence: string;
    /** The host screen's competence: the card is neutral and takes its colour for its marks. */
    skill?: SkillId;
  } | null>(null);
  // Speed pass (11 Nov): every text on a page hears every click (below); these say whether this
  // one has anything open to close, so a closed one isn't asked to draw again. A list of 391
  // activities has 782 texts, and each click redrew them all (about 0.5 s).
  const menuOpen = useRef(false);
  menuOpen.current = !!menu;
  /** The card's word is being spoken: its letters light in turn and sound bars show. */
  const [speaking, setSpeaking] = useState(false);
  const [checkedMeaning, setCheckedMeaning] = useState<
    WordContextResult["help"] | null
  >(null);
  const menuQuantity =
    menu && language === "fr" ? frenchQuantity(menu.word) : null;
  const [meaning, setMeaning] = useState<{
    id?: string;
    french?: string;
    english?: string;
    definitionFrench?: string;
    grammarFrench?: string;
    notes?: string;
    contextSentence?: string;
    learned?: boolean;
    status?: string;
    difficulty?: string;
    favorite?: boolean;
    saved?: boolean;
    repetitions?: number;
    detailsJson?: string;
    cefrLevel?: string;
    partOfSpeech?: string;
    formAnalysis?: {
      form: string;
      canonical: string;
      partOfSpeech: string;
      label: string;
      kind: "inflection" | "dérivation";
    } | null;
  } | null>(null);
  const [formAnalysis, setFormAnalysis] = useState<WordForm | null>(null);
  const [matches, setMatches] = useState<NonNullable<typeof meaning>[]>([]);
  const [cardOpen, setCardOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  useLayoutEffect(() => {
    const element = menuRef.current;
    if (!menu || !element) return;
    if (!element.matches(":popover-open")) element.showPopover();
    const fit = () => {
      const viewport = window.visualViewport;
      const width = viewport?.width || window.innerWidth;
      const height = viewport?.height || window.innerHeight;
      const left = viewport?.offsetLeft || 0;
      const top = viewport?.offsetTop || 0;
      const margin = 12;
      element.style.maxHeight = `${Math.max(1, height - margin * 2)}px`;
      element.style.maxWidth = `${Math.max(1, width - margin * 2)}px`;
      // Use layout dimensions so the entrance scale cannot shift placement.
      const x = Math.max(
        left + margin,
        Math.min(menu.x, left + width - element.offsetWidth - margin),
      );
      const y = Math.max(
        top + margin,
        Math.min(menu.y, top + height - element.offsetHeight - margin),
      );
      element.style.left = `${x}px`;
      element.style.top = `${y}px`;
      element.style.setProperty(
        "--word-menu-origin-x",
        `${Math.max(0, Math.min(menu.anchorX - x, element.offsetWidth))}px`,
      );
      element.style.setProperty(
        "--word-menu-origin-y",
        `${Math.max(0, Math.min(menu.anchorY - y, element.offsetHeight))}px`,
      );
    };
    fit();
    if (keyboardOpener.current && focusedMenu.current !== menu.sequence) {
      focusedMenu.current = menu.sequence;
      element
        .querySelector<HTMLElement>("button:not(:disabled), a[href], [tabindex='0']")
        ?.focus({ preventScroll: true });
    }
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    window.addEventListener("resize", fit);
    window.visualViewport?.addEventListener("resize", fit);
    window.visualViewport?.addEventListener("scroll", fit);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", fit);
      window.visualViewport?.removeEventListener("resize", fit);
      window.visualViewport?.removeEventListener("scroll", fit);
    };
  }, [menu]);
  const lookupVersion = useRef(0);
  const hoverVersion = useRef(0);
  const hoverRef = useRef<HTMLDivElement>(null);
  const hoverAnchorRef = useRef<HTMLElement | null>(null);
  const containerRef = useRef<HTMLSpanElement>(null);
  const [quickTranslation, setQuickTranslation] = useState("");
  const [isAddingWord, setIsAddingWord] = useState(false);
  const [addWordError, setAddWordError] = useState("");
  const [queuedWords, setQueuedWords] = useState<Record<string, WordAddJob>>(
    {},
  );
  const queuedWordsRef = useRef(queuedWords);
  queuedWordsRef.current = queuedWords;
  const [mounted, setMounted] = useState(false);
  const [hoverTooltip, setHoverTooltip] = useState<{
    word: string;
    x: number;
    y: number;
    anchorTop: number;
    anchorBottom: number;
    translation?: string;
    formLabel?: string;
    partOfSpeech?: string;
    contextLabel?: string;
    canonical?: string;
    surfaceForm?: string;
    formMeaning?: string;
    baseMeaning?: string;
    loading?: boolean;
  } | null>(null);
  const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const hoverCloseRef = useRef<NodeJS.Timeout | null>(null);
  /** Whether a popup is up, read when the next word is hovered. */
  const hoverOpenRef = useRef(false);
  const hoverShown = useRef(false);
  hoverShown.current = !!hoverTooltip;
  /** The word the popup was last placed for, so only a new word makes it glide. */
  const glideAnchorRef = useRef<HTMLElement | null>(null);
  const hoverStyle = useWordHoverStyle();
  // One setting styles the hover, the word card and the selection toolbar.
  const readingStyle = hoverStyle;
  const focusStyle = readingStyle === "focus";

  const tooltipPosition = (rect: DOMRect) => {
    return {
      x: rect.left + rect.width / 2,
      y: rect.bottom + 12,
      anchorTop: rect.top,
      anchorBottom: rect.bottom,
    };
  };

  useLayoutEffect(() => {
    const element = hoverRef.current;
    if (!element || !hoverTooltip || menu || cardOpen) return;
    // Already up for another word: glide to the new place instead of arriving again. Only for a
    // new word: when the same word's content grows, the popup settles in place at once.
    const wasOpen = element.matches(":popover-open");
    if (!wasOpen) element.showPopover();
    element.toggleAttribute(
      "data-gliding",
      wasOpen && glideAnchorRef.current !== hoverAnchorRef.current,
    );
    glideAnchorRef.current = hoverAnchorRef.current;
    const fit = () => {
      const viewport = window.visualViewport;
      const left = viewport?.offsetLeft || 0;
      const top = viewport?.offsetTop || 0;
      const right = left + (viewport?.width || window.innerWidth);
      const bottom = top + (viewport?.height || window.innerHeight);
      const width = element.offsetWidth;
      const height = element.offsetHeight;
      // Dialogs can move while opening or while lookup content loads.
      // Measure the live word instead of reusing its mouse-enter position.
      const anchor = hoverAnchorRef.current?.getBoundingClientRect();
      const anchorX = anchor ? anchor.left + anchor.width / 2 : hoverTooltip.x;
      const anchorTop = anchor?.top ?? hoverTooltip.anchorTop;
      const anchorBottom = anchor?.bottom ?? hoverTooltip.anchorBottom;
      const x = Math.max(
        left + 12,
        Math.min(anchorX - width / 2, right - width - 12),
      );
      const below = anchorBottom + 12;
      const above = anchorTop - height - 12;
      const placement =
        below + height <= bottom - 12 || above < top + 12 ? "below" : "above";
      const y = Math.max(
        top + 12,
        Math.min(placement === "below" ? below : above, bottom - height - 12),
      );
      element.style.left = `${x}px`;
      element.style.top = `${y}px`;
      element.style.setProperty(
        "--hover-arrow-x",
        `${Math.max(20, Math.min(anchorX - x, width - 20))}px`,
      );
      element.dataset.placement = placement;
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    const dismiss = () => {
      hoverVersion.current++;
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
      setHoverTooltip(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        dismiss();
      }
    };
    window.addEventListener("resize", dismiss);
    window.addEventListener("scroll", dismiss, true);
    window.visualViewport?.addEventListener("resize", dismiss);
    document.addEventListener("keydown", escape, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("scroll", dismiss, true);
      window.visualViewport?.removeEventListener("resize", dismiss);
      document.removeEventListener("keydown", escape, true);
    };
  }, [hoverTooltip, menu, cardOpen]);

  // Global Audio Karaoke Synchronizer
  const [globalKaraoke, setGlobalKaraoke] = useState<KaraokeProgress | null>(
    () => getKaraokeProgress(),
  );
  const [karaokeEnabled, setKaraokeEnabled] = useState<boolean>(
    () => getAudioSettings().karaokeEnabled !== false,
  );

  useEffect(() => {
    const unsubSettings = subscribeAudioSettings((s) => {
      setKaraokeEnabled(s.karaokeEnabled !== false);
    });
    const unsubKaraoke = subscribeKaraokeState((p) => {
      setGlobalKaraoke((prev) => {
        if (!p && !prev) return prev;
        if (
          p &&
          prev &&
          p.text === prev.text &&
          p.wordIndex === prev.wordIndex &&
          p.playing === prev.playing
        ) {
          return prev;
        }
        return p;
      });
    });
    return () => {
      unsubSettings();
      unsubKaraoke();
    };
  }, []);

  const isGlobalMatch = useMemo(() => {
    if (
      !karaokeEnabled ||
      !globalKaraoke ||
      !globalKaraoke.playing ||
      !globalKaraoke.text ||
      !text
    ) {
      return false;
    }
    const cleanPlaying = globalKaraoke.text.trim().toLowerCase();
    const cleanCurrent = text.trim().toLowerCase();
    if (cleanPlaying === cleanCurrent) return true;
    if (cleanCurrent.length >= 8 && cleanPlaying.includes(cleanCurrent))
      return true;
    if (cleanPlaying.length >= 8 && cleanCurrent.includes(cleanPlaying))
      return true;
    return false;
  }, [karaokeEnabled, globalKaraoke, text]);

  const effectiveIsKaraokeActive =
    isKaraokeActive !== undefined ? isKaraokeActive : isGlobalMatch;

  const effectiveActiveWordIndex =
    activeWordIndex !== undefined
      ? activeWordIndex
      : isGlobalMatch && globalKaraoke
        ? globalKaraoke.wordIndex
        : null;

  useEffect(() => {
    setMounted(true);
    return () => {
      hoverVersion.current++;
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
      if (hoverCloseRef.current) clearTimeout(hoverCloseRef.current);
    };
  }, []);
  useEffect(() => {
    hoverOpenRef.current = !!hoverTooltip;
  }, [hoverTooltip]);

  /** The hovered word's own sentence, from where it sits in this text (not its first match). */
  const wordSentence = (
    element: HTMLElement,
    word: string,
    context: string,
  ) => {
    const container = containerRef.current;
    if (!container || !container.contains(element))
      return sentenceContext(context, word);
    return hoveredSentence({
      rendered: container.textContent || "",
      offset: textOffsetWithin(container, element),
      token: element.textContent || word,
      context,
    });
  };

  /** What sits right before and after the hovered word, as the learner sees it. */
  const wordNeighbours = (element: HTMLElement) => {
    const container = containerRef.current;
    if (!container || !container.contains(element)) return undefined;
    const rendered = container.textContent || "";
    const token = element.textContent || "";
    const offset = textOffsetWithin(container, element);
    if (offset < 0) return undefined;
    const before = rendered.slice(0, offset);
    return {
      token,
      around: aroundOf(before, rendered.slice(offset + token.length)),
      atSentenceStart: /(?:^|[.!?…\n])\s*[«"(]?\s*$/u.test(before),
    };
  };

  const handleMouseEnterWord = (
    e: React.MouseEvent,
    word: string,
    context = "",
  ) => {
    const version = ++hoverVersion.current;
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    // Coming from another word: keep its popup up, and move it here sooner.
    if (hoverCloseRef.current) clearTimeout(hoverCloseRef.current);
    hoverCloseRef.current = null;
    const wait = hoverOpenRef.current ? HOVER_SWITCH_DELAY_MS : HOVER_OPEN_DELAY_MS;
    hoverAnchorRef.current = e.currentTarget as HTMLElement;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const position = tooltipPosition(rect);
    const lexicalContext = wordSentence(
      e.currentTarget as HTMLElement,
      word,
      context || contextText || text,
    );
    // The hovered word's neighbours as shown: they settle « le » article or pronoun, « en »
    // pronoun or preposition (french-local-grammar.ts).
    const nearby = wordNeighbours(e.currentTarget as HTMLElement);
    const staticGloss = expressionGloss(word);
    // A fixed expression is labelled as one: « locution prépositive », « locution verbale »…
    // Only a real expression: « se passe » (a pronominal verb) has a space but isn't one.
    const key = cleanLexicalText(word).toLocaleLowerCase("fr");
    const kind =
      language === "fr" &&
      (staticGloss ||
        recognizedExpressions.some(
          (phrase) => cleanLexicalText(phrase).toLocaleLowerCase("fr") === key,
        ))
        ? expressionKind(word)
        : undefined;
    hoverTimeoutRef.current = setTimeout(async () => {
      if (hoverVersion.current !== version) return;
      const number = language === "fr" ? frenchQuantity(word) : null;
      if (number) {
        setHoverTooltip({
          word,
          ...position,
          canonical: number.text,
          translation: number.spoken,
          contextLabel: number.label,
          loading: false,
        });
        return;
      }
      const builtIn =
        language === "fr"
          ? frenchFunctionGloss(word, lexicalContext, nearby?.around)
          : undefined;
      if (builtIn) {
        setHoverTooltip({
          word,
          ...position,
          canonical: builtIn.canonical,
          translation: builtIn.english,
          formLabel: builtIn.label,
          // What the pronoun stands for (« y = à + une chose, ou un lieu »), under the label.
          contextLabel: builtIn.note,
          loading: false,
        });
        return;
      }
      setHoverTooltip({
        word,
        ...position,
        translation: staticGloss,
        contextLabel: staticGloss ? "Sens de l'expression" : undefined,
        partOfSpeech: kind,
        loading: true,
      });
      try {
        const data = await lookupWord(word, lexicalContext);
        const tr =
          data.contextHelp?.meaning ||
          (language === "en" ? data.word?.french : undefined) ||
          data.contextualWord?.english ||
          data.word?.english ||
          data.word?.definitionFrench ||
          [
            ...new Set(
              (data.matches || [])
                .filter(
                  (item: { french: string; partOfSpeech?: string }) =>
                    !data.formAnalysis ||
                    (normalizeWord(item.french) ===
                      normalizeWord(data.formAnalysis.canonical) &&
                      item.partOfSpeech === data.formAnalysis.partOfSpeech),
                )
                .map((item: { english?: string }) => item.english)
                .filter(Boolean),
            ),
          ].join(" / ") ||
          "";
        const formLabel = data.formAnalysis
          ? data.formAnalysis.label
          : undefined;
        // « serait » reads as "would be"; the dictionary's "to be" stays beside it.
        const baseMeaning =
          data.contextualWord?.english || data.word?.english || undefined;
        const formMeaning =
          !data.contextHelp?.meaning &&
          data.formAnalysis?.kind === "inflection" &&
          data.formAnalysis.partOfSpeech === "verbe" &&
          // « s'agit » shown with the « agir » card: that card's meaning isn't s'agir's form.
          (!data.contextualWord ||
            normalizeWord(data.contextualWord.french) ===
              normalizeWord(data.formAnalysis.canonical))
            ? englishFormGloss(baseMeaning, formLabel)
            : undefined;
        setHoverTooltip((prev) =>
          hoverVersion.current === version && prev && prev.word === word
            ? {
                ...prev,
                // No saved card and no built-in meaning: the learner's words are the
                // dictionary, so say it isn't in theirs yet and what to do next.
                translation: tr || staticGloss || notSavedLine(),
                contextLabel:
                  (!tr && !staticGloss && clickToOpen
                    ? notSavedNextStep(touchOnly())
                    : undefined) ||
                  data.contextHelp?.explanation ||
                  data.formAnalysis?.note ||
                  (formLabel?.startsWith("gérondif")
                    ? "En + participe présent : moyen, manière ou simultanéité."
                    : data.contextualWord
                      ? "Sens probable dans cette phrase"
                      : staticGloss
                        ? "Sens de l'expression"
                        : data.matches?.length > 1
                          ? "Sens du dictionnaire ; vérification de la phrase disponible dans les options du mot."
                          : undefined),
                // An expression's kind replaces the form of one of its words.
                formLabel: kind ? undefined : formLabel,
                partOfSpeech:
                  kind ||
                  data.formAnalysis?.partOfSpeech ||
                  data.contextualWord?.partOfSpeech ||
                  data.word?.partOfSpeech ||
                  // « Lula », « RN »: nothing else says what it is.
                  (nearby
                    ? properNounLabel(nearby.token, nearby.atSentenceStart)
                    : undefined),
                canonical:
                  data.formAnalysis?.canonical ||
                  data.contextualWord?.french ||
                  data.word?.french,
                surfaceForm: data.formAnalysis?.form,
                formMeaning,
                baseMeaning: formMeaning ? baseMeaning : undefined,
                loading: false,
              }
            : prev,
        );
      } catch {
        setHoverTooltip((prev) =>
          hoverVersion.current === version && prev && prev.word === word
            ? { ...prev, loading: false }
            : prev,
        );
      }
    }, wait);
  };

  const handleMouseEnterInfo = (
    e: React.MouseEvent,
    label: string,
    description: string,
  ) => {
    hoverVersion.current++;
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    if (hoverCloseRef.current) clearTimeout(hoverCloseRef.current);
    hoverCloseRef.current = null;
    hoverAnchorRef.current = e.currentTarget as HTMLElement;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const position = tooltipPosition(rect);
    hoverTimeoutRef.current = setTimeout(
      () => {
        setHoverTooltip({ ...position, word: label, translation: description });
      },
      hoverOpenRef.current ? HOVER_SWITCH_DELAY_MS : HOVER_OPEN_DELAY_MS,
    );
  };

  // Leaving a word: the popup stays a moment, so crossing the gap to the next word doesn't blink;
  // the next word's hover cancels the close and the popup glides there instead.
  const handleMouseLeaveWord = () => {
    hoverVersion.current++;
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    if (hoverCloseRef.current) clearTimeout(hoverCloseRef.current);
    hoverCloseRef.current = setTimeout(() => {
      hoverCloseRef.current = null;
      setHoverTooltip(null);
    }, HOVER_CLOSE_DELAY_MS);
  };

  useEffect(() => {
    const close = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== instanceId) {
        // Keep the source card mounted when its own text is selected.
        if (
          menuOpen.current &&
          ((event as CustomEvent<string>).detail !== "selection" ||
            !menuRef.current?.contains(window.getSelection()?.anchorNode || null))
        )
          setMenu(null);
        hoverVersion.current++;
        if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
        if (hoverShown.current) setHoverTooltip(null);
      }
    };
    const outside = (event: PointerEvent) => {
      if (!menuOpen.current) return;
      const target = event.target as Node;
      if (
        menuRef.current?.contains(target) ||
        (target as Element)?.closest?.(".selection-tutor-popover") ||
        (target as Element)?.closest?.(".interactive-word") ||
        (target as Element)?.closest?.(".keyword-highlight")
      ) {
        return;
      }
      setMenu(null);
    };
    window.addEventListener("frenchprep:close-word-menus", close);
    document.addEventListener("pointerdown", outside);
    const escape = (event: KeyboardEvent) => {
      if (
        event.key !== "Escape" ||
        !menuRef.current ||
        document.querySelector(
          "[data-learning-help-panel]:popover-open, .selection-tutor-popover:popover-open",
        )
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      setMenu(null);
      const opener = keyboardOpener.current;
      keyboardOpener.current = null;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
    document.addEventListener("keydown", escape, true);
    return () => {
      window.removeEventListener("frenchprep:close-word-menus", close);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape, true);
    };
  }, [instanceId]);

  const openMenu = (
    event: React.MouseEvent | React.KeyboardEvent | HTMLElement,
    word: string,
    context = "",
    knownSentence?: string,
  ) => {
    window.dispatchEvent(
      new CustomEvent("frenchprep:close-word-menus", { detail: instanceId }),
    );
    const target =
      event instanceof HTMLElement
        ? event
        : (event.currentTarget as HTMLElement);
    setHoverTooltip(null);
    keyboardOpener.current =
      !(event instanceof HTMLElement) && "key" in event ? target : null;
    const sentence =
      knownSentence ||
      wordSentence(target, word, context || contextText || text);
    const rect = target.getBoundingClientRect();
    const width = 340;
    setMenu({
      word,
      context: context || contextText || text,
      sentence,
      anchorX: rect.left + rect.width / 2,
      anchorY: rect.top + rect.height / 2,
      sequence: ++menuSequence.current,
      x:
        rect.right + width + 10 < window.innerWidth
          ? rect.right + 8
          : Math.max(10, rect.left - width - 8),
      y: rect.top - 16,
      skill: hostSkill(target),
    });
    setSpeaking(false);
    setMeaning(null);
    setCheckedMeaning(null);
    setFormAnalysis(null);
    setMatches([]);
    setQuickTranslation("");
    setIsAddingWord(false);
    setAddWordError("");
    setChecking(true);
    const version = ++lookupVersion.current;
    lookupWord(word, sentence, true)
      .then((result) => {
        if (lookupVersion.current === version) {
          setCheckedMeaning(result.contextHelp || null);
          setFormAnalysis(result.formAnalysis || null);
          setMeaning(
            result.word
              ? { ...result.word, formAnalysis: result.formAnalysis || null }
              : null,
          );
          setMatches(result.matches || []);
        }
      })
      .catch(() => {
        if (lookupVersion.current === version)
          setQuickTranslation(
            "Recherche indisponible. Vous pouvez réessayer en créant la fiche.",
          );
      })
      .finally(() => {
        if (lookupVersion.current === version) setChecking(false);
      });
  };

  const [savedExpressions, setSavedExpressions] = useState<string[]>(() => knownExpressionCatalog() ?? []);
  useEffect(() => {
    if (!menu) return;
    let active = true;
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      if (refreshTimer) return;
      refreshTimer = setTimeout(() => {
        refreshTimer = undefined;
        const version = ++lookupVersion.current;
        void lookupWord(menu.word, menu.sentence, true)
          .then((result) => {
            if (!active || lookupVersion.current !== version) return;
            setMeaning(
              result.word
                ? { ...result.word, formAnalysis: result.formAnalysis || null }
                : null,
            );
            setFormAnalysis(result.formAnalysis || null);
            setMatches(result.matches || []);
          })
          .catch(() => {
            /* Keep the current menu usable if a refresh fails. */
          })
          .finally(() => {
            if (active && lookupVersion.current === version) setChecking(false);
          });
      }, 0);
    };
    const progress = (event: Event) => {
      const key = menuJobKey(menu);
      const current = queuedWordsRef.current[key];
      if (!current) return;
      const job = (event as CustomEvent<WordAddJob[]>).detail?.find(
        (item) => item.id === current.id,
      );
      if (
        !job ||
        (job.status === current.status &&
          job.error === current.error &&
          job.saved?.id === current.saved?.id)
      )
        return;
      const next = { ...queuedWordsRef.current, [key]: job };
      queuedWordsRef.current = next;
      setQueuedWords(next);
      if (job.status === "completed" && current.status !== "completed")
        refresh();
    };
    window.addEventListener("frenchprep:vocabulary-changed", refresh);
    window.addEventListener("frenchprep:word-queue-status", progress);
    return () => {
      active = false;
      clearTimeout(refreshTimer);
      window.removeEventListener("frenchprep:vocabulary-changed", refresh);
      window.removeEventListener("frenchprep:word-queue-status", progress);
    };
  }, [menu]);
  useEffect(() => {
    let active = true;
    const refresh = () =>
      void savedExpressionCatalog().then((values) => {
        if (active) setSavedExpressions(values);
      });
    refresh();
    window.addEventListener("frenchprep:expressions-changed", refresh);
    return () => {
      active = false;
      window.removeEventListener("frenchprep:expressions-changed", refresh);
    };
  }, []);
  const recognizedExpressions = useMemo(
    () => [...commonFrenchExpressions, ...savedExpressions],
    [savedExpressions],
  );

  const targetWords = useMemo(
    () =>
      Array.from(
        new Set([
          ...[targetWord, ...targetWordForms]
            .map((word) => normalizeWord(word || ""))
            .filter(Boolean),
          ...highlightPhrases
            .map((phrase) =>
              phrase.normalize("NFC").toLocaleLowerCase("fr").trim(),
            )
            .filter(Boolean),
        ]),
      ).sort((a, b) => b.length - a.length),
    [targetWord, targetWordForms, highlightPhrases],
  );

  const tokenizeRecognizedText = useMemo(
    () => createExpressionTokenizer([...recognizedExpressions, ...targetWords]),
    [recognizedExpressions, targetWords],
  );

  // Merge lesson connectors with standard corpus connectors when highlighting is enabled
  const allConnectors = useMemo(() => {
    if (!highlightConnectors) return [];
    return mergeConnectors(connectors);
  }, [highlightConnectors, connectors]);

  // Calculate non-overlapping matched spans in text for:
  // 1. targetWord
  // 2. connectors (multi-word first)
  // 3. keyWords
  const spans = useMemo(() => {
    if (!text) return [];
    const matchedSpans: TextSpan[] = [];

    const isOverlapping = (start: number, end: number) => {
      return matchedSpans.some(
        (s) => Math.max(s.start, start) < Math.min(s.end, end),
      );
    };

    // Whole expressions own their range before individual-word highlighting.
    let expressionOffset = 0;
    for (const token of tokenizeRecognizedText(text)) {
      if (/\s/.test(token.trim()) && isFrenchLookupToken(token)) {
        const connector = allConnectors.find(
          (c) =>
            cleanLexicalText(c.connector).toLocaleLowerCase("fr") ===
            cleanLexicalText(token).toLocaleLowerCase("fr"),
        );
        matchedSpans.push({
          start: expressionOffset,
          end: expressionOffset + token.length,
          type: targetWords.some(
            (target) =>
              cleanLexicalText(target).toLocaleLowerCase("fr") ===
              cleanLexicalText(token).toLocaleLowerCase("fr"),
          )
            ? "target"
            : connector
              ? "connector"
              : "expression",
          data: connector,
        });
      }
      expressionOffset += token.length;
    }

    // 1. Target word
    if (targetWords.length) {
      for (const target of targetWords) {
        const regex = new RegExp(
          `(?<=^|[\\s,.;:!?«»"\'’‘\\(\\)\\[\\]{}—–-])${escapeRegex(target).replace(/[’‘']/g, "['’‘]")}(?=$|[\\s,.;:!?«»"\'’‘\\(\\)\\[\\]{}—–-])`,
          "gi",
        );
        let m: RegExpExecArray | null;
        while ((m = regex.exec(text)) !== null) {
          if (!isOverlapping(m.index, m.index + m[0].length)) {
            matchedSpans.push({
              start: m.index,
              end: m.index + m[0].length,
              type: "target",
            });
          }
        }
      }
    }

    // 1b. Grammar patterns
    for (const item of [...(grammarPhrases || [])].sort(
      (a, b) => b.text.length - a.text.length,
    )) {
      const needle = item.text.trim();
      if (needle.length < 2) continue;
      const regex = new RegExp(
        `(?<=^|[\\s,.;:!?«»"\'’‘\\(\\)\\[\\]{}—–-])${escapeRegex(needle).replace(/[’‘']/g, "['’‘]")}(?=$|[\\s,.;:!?«»"\'’‘\\(\\)\\[\\]{}—–-])`,
        "gi",
      );
      let m: RegExpExecArray | null;
      while ((m = regex.exec(text)) !== null) {
        if (!isOverlapping(m.index, m.index + m[0].length))
          matchedSpans.push({
            start: m.index,
            end: m.index + m[0].length,
            type: "grammar",
            data: item,
          });
      }
    }

    // 2. Connectors (sorted descending by length in allConnectors)
    if (highlightConnectors && allConnectors.length > 0) {
      for (const c of allConnectors) {
        const needle = c.connector.trim();
        if (!needle || needle.length < 2) continue;

        // Custom boundary check handling French accents and quotes
        const pattern = `(?<=^|[\\s,.;:!?«»"\'\\(\\)\\[\\]{}—–-])${escapeRegex(needle)}(?=$|[\\s,.;:!?«»"\'\\(\\)\\[\\]{}—–-])`;
        try {
          const regex = new RegExp(pattern, "gi");
          let m: RegExpExecArray | null;
          while ((m = regex.exec(text)) !== null) {
            const start = m.index;
            const end = m.index + m[0].length;
            if (!isOverlapping(start, end)) {
              matchedSpans.push({
                start,
                end,
                type: "connector",
                data: c,
              });
            }
          }
        } catch {
          // regex fallback
        }
      }
    }

    // 3. Key words
    if (highlightKeyWords && keyWords.length > 0) {
      const sortedWords = [...keyWords].sort(
        (a, b) => (b.french?.length || 0) - (a.french?.length || 0),
      );
      for (const kw of sortedWords) {
        const boundaryStart = "(?<=^|[\\s,.;:!?«»\"'\\(\\)\\[\\]{}—–-])";
        const boundaryEnd = "(?=$|[\\s,.;:!?«»\"'\\(\\)\\[\\]{}—–-])";
        const needle = kw.french?.trim();
        if (!needle || needle.length < 3) continue;
        const alternatives = needle.split(/\s*\/\s*/).flatMap((part) => {
          const clean = part.replace(/\s*\([^)]*\)/g, "").trim();
          const parenthetical = [...part.matchAll(/\(([^)]+)\)/g)]
            .map((match) => match[1].trim())
            .filter((value) => value.length > 1);
          return [clean, ...parenthetical].filter(Boolean);
        });
        const variants = new Set<string>();
        const stopWords = new Set([
          "le",
          "la",
          "les",
          "un",
          "une",
          "des",
          "du",
          "de",
          "d",
          "l",
          "au",
          "aux",
          "et",
          "à",
          "en",
          "par",
          "pour",
          "avec",
          "sans",
          "sous",
          "sur",
          "dans",
          "entre",
          "chez",
          "vers",
          "tout",
          "tous",
        ]);
        const addWordForms = (word: string) => {
          if (word.length < 3) return;
          const lower = word.toLocaleLowerCase("fr");
          variants.add(escapeRegex(word));
          const irregular: Record<string, string[]> = {
            bleu: ["bleue", "bleus", "bleues"],
            blanc: ["blanche", "blancs", "blanches"],
            vert: ["verte", "verts", "vertes"],
            noir: ["noire", "noirs", "noires"],
            gris: ["grise", "grises"],
            violet: ["violette", "violets", "violettes"],
            roux: ["rousse", "rousses"],
            beau: ["belle", "beaux", "belles"],
            nouveau: ["nouvelle", "nouveaux", "nouvelles"],
            vieux: ["vieille", "vieux", "vieilles"],
            premier: ["première", "premiers", "premières"],
            dernier: ["dernière", "derniers", "dernières"],
            deuxième: ["deuxième", "deuxièmes"],
          };
          irregular[lower]?.forEach((form) => variants.add(escapeRegex(form)));
          if (
            lower.endsWith("er") &&
            lower.length > 4 &&
            /^(to\s|to$)/i.test(kw.english || "")
          ) {
            const stem = escapeRegex(word.slice(0, -2));
            variants.add(
              `${stem}(?:er|e|es|ent|ons|ez|ais|ait|aient|ant|é|ée|és|ées)`,
            );
          } else if (
            lower.endsWith("ir") &&
            lower.length > 4 &&
            /^(to\s|to$)/i.test(kw.english || "")
          ) {
            const stem = escapeRegex(word.slice(0, -2));
            variants.add(
              `${stem}(?:ir|is|it|issons|issez|issent|issant|i|ie|ies)`,
            );
          } else if (
            lower.endsWith("re") &&
            lower.length > 4 &&
            /^(to\s|to$)/i.test(kw.english || "")
          ) {
            const stem = escapeRegex(word.slice(0, -2));
            variants.add(`${stem}(?:re|s|t|ons|ez|ent|ant|u|ue|us|ues)`);
          }
          if (lower.endsWith("es") && lower.length > 5)
            variants.add(escapeRegex(word.slice(0, -1)));
          else if (!/[sxz]$/i.test(word)) variants.add(`${escapeRegex(word)}s`);
          if (
            /[bcdfghjklmnpqrstvwxz]$/i.test(word) &&
            !/^(?:adjectif|objectif|chef|boeuf)$/i.test(word)
          )
            variants.add(`${escapeRegex(word)}e(?:s)?`);
          if (lower.endsWith("f"))
            variants.add(`${escapeRegex(word.slice(0, -1))}ve(?:s)?`);
          if (lower.endsWith("eux"))
            variants.add(`${escapeRegex(word.slice(0, -3))}euse(?:s)?`);
          if (lower.endsWith("er") && !/^(to\s|to$)/i.test(kw.english || ""))
            variants.add(`${escapeRegex(word.slice(0, -2))}ère(?:s)?`);
          if (lower.endsWith("et"))
            variants.add(`${escapeRegex(word.slice(0, -2))}ette(?:s)?`);
        };
        for (const alternative of alternatives) {
          variants.add(escapeRegex(alternative));
          const lexical = alternative.replace(
            /^(?:le|la|les|un|une|des|du|de|d['’]|l['’]|au|aux)\s*/i,
            "",
          );
          if (lexical && lexical !== alternative)
            variants.add(escapeRegex(lexical));
          const contentWords =
            lexical.match(/[a-zA-ZÀ-ÿœŒ]+(?:[-’'][a-zA-ZÀ-ÿœŒ]+)*/g) || [];
          for (const word of contentWords)
            if (!stopWords.has(word.toLocaleLowerCase("fr")))
              addWordForms(word);
          if (/^arobase$/i.test(lexical) || /at sign/i.test(kw.english || ""))
            variants.add("@");
          if (/^point$/i.test(lexical) || /dot\s*\(\./i.test(kw.english || ""))
            variants.add("\\.");
        }
        try {
          const regex = new RegExp(
            `${boundaryStart}(?:${[...variants].join("|")})${boundaryEnd}`,
            "gi",
          );
          let m: RegExpExecArray | null;
          while ((m = regex.exec(text)) !== null) {
            const start = m.index;
            const end = m.index + m[0].length;
            if (!isOverlapping(start, end)) {
              matchedSpans.push({
                start,
                end,
                type: "keyword",
                data: kw,
              });
            }
          }
        } catch {
          // fallback
        }
      }
    }

    // 4. Numbers and temporal/quantitative markers
    if (highlightNumbers) {
      const numberRegex =
        /(?<=^|[\s,.;:!?«»"'\(\)\[\]{}—–-])(?:\d{1,4}(?:[.,]\d+)?(?:\s*(?:%|pour cent|pourcent|ans?|mois|semaines?|jours?|heures?|h\b|min(?:utes?)?|secondes?|euros?|dollars?|\$|CAD|millions?|milliards?|milliers?|fois|personnes?|habitants?|candidats?|points?|km|mètres?|kg))?|(?:premier|première|premiers|premières|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|dix-sept|dix-huit|dix-neuf|vingt|trente|quarante|cinquante|soixante)(?:\s+(?:ans?|mois|semaines?|jours?|heures?|minutes?|secondes?|pour cent|fois|personnes?|habitants?|candidats?|points?))?)(?=$|[\s,.;:!?«»"'\(\)\[\]{}—–-])/gi;
      let m: RegExpExecArray | null;
      while ((m = numberRegex.exec(text)) !== null) {
        const start = m.index;
        const end = m.index + m[0].length;
        if (!isOverlapping(start, end)) {
          matchedSpans.push({
            start,
            end,
            type: "number",
          });
        }
      }
    }

    return matchedSpans.sort((a, b) => a.start - b.start);
  }, [
    text,
    tokenizeRecognizedText,
    targetWords,
    grammarPhrases,
    highlightConnectors,
    allConnectors,
    highlightKeyWords,
    keyWords,
    highlightNumbers,
  ]);

  // Helper to render plain text tokens with interactive dictionary lookup and karaoke tracking
  let wordCounter = 0;

  const displayToken = (token: string) =>
    language === "fr" ? token.replace(/\s+(?=[?!;:])/gu, "\u00a0") : token;

  /** A grammar form inside an expression or key word keeps its own mark,
   * nested in the outer one, rather than losing to it. */
  const renderWithGrammar = (
    chunk: string,
    keyPrefix: string,
  ): React.ReactNode[] => {
    const lower = chunk.toLocaleLowerCase("fr");
    const found = (grammarPhrases || [])
      .map((item) => ({
        item,
        at: lower.indexOf(item.text.trim().toLocaleLowerCase("fr")),
      }))
      .filter(({ item, at }) => at >= 0 && item.text.trim().length > 1)
      .sort((a, b) => a.at - b.at)[0];
    if (!found) return [renderKaraokeTokens(chunk, keyPrefix)];
    const end = found.at + found.item.text.trim().length;
    return [
      renderKaraokeTokens(chunk.slice(0, found.at), `${keyPrefix}-a`),
      <mark
        key={`${keyPrefix}-grammar`}
        className="grammar-highlight"
        onMouseEnter={(e) =>
          handleMouseEnterInfo(
            e,
            found.item.title || chunk.slice(found.at, end),
            found.item.explanation,
          )
        }
        onMouseLeave={handleMouseLeaveWord}
      >
        {renderKaraokeTokens(chunk.slice(found.at, end), `${keyPrefix}-g`)}
      </mark>,
      ...renderWithGrammar(chunk.slice(end), `${keyPrefix}-b`),
    ];
  };

  const renderKaraokeTokens = (chunk: string, keyPrefix: string) => {
    const regex =
      // The last case keeps an apostrophe or hyphen that ends a chunk, as « qu' » ending « bien qu' »:
      // without it, « Bien qu'il » showed as « Bien quil ».
      /([a-zA-ZÀ-ÿ0-9]+(?:[-'’][a-zA-ZÀ-ÿ0-9]+)*|[^a-zA-ZÀ-ÿ0-9'’-]+|['’-])/g;
    const tokens = chunk.match(regex) || [chunk];

    return tokens.map((token, idx) => {
      const isWord = /^[a-zA-ZÀ-ÿ0-9]+(?:[-'’][a-zA-ZÀ-ÿ0-9]+)*$/.test(token);
      if (!isWord) {
        return (
          <React.Fragment key={`${keyPrefix}-${idx}`}>
            {displayToken(token)}
          </React.Fragment>
        );
      }

      const currentWordIdx = wordCounter++;
      let karaokeClass = "";
      if (
        effectiveIsKaraokeActive &&
        typeof effectiveActiveWordIndex === "number"
      ) {
        karaokeClass = "karaoke-word-future";
        if (currentWordIdx === effectiveActiveWordIndex) {
          karaokeClass = "karaoke-word-active";
        } else if (currentWordIdx < effectiveActiveWordIndex) {
          karaokeClass = "karaoke-word-past";
        }
      }

      return karaokeClass ? (
        <span
          key={`${keyPrefix}-${idx}`}
          className={`karaoke-word ${karaokeClass}`}
          data-active-karaoke={
            currentWordIdx === effectiveActiveWordIndex ? "true" : undefined
          }
        >
          {token}
        </span>
      ) : (
        <React.Fragment key={`${keyPrefix}-${idx}`}>
          {displayToken(token)}
        </React.Fragment>
      );
    });
  };

  const renderPlainTokens = (chunk: string, keyPrefix: string) => {
    if (!chunk) return null;
    const tokens =
      language === "fr"
        ? splitFrenchQuantities(chunk).flatMap((part) =>
            part.quantity ? [part.text] : tokenizeRecognizedText(part.text),
          )
        : tokenizeRecognizedText(chunk);

    const parts = tokens.flatMap((token) =>
      language === "fr"
        ? frenchHoverParts(token)
        : [{ text: token, lookup: undefined, elided: false }],
    );
    return parts.map(({ text: token, lookup, elided }, idx) => {
      const quantity = language === "fr" ? frenchQuantity(token) : null;
      const isWord =
        !!lookup ||
        !!quantity ||
        // « parce qu' » ends on the elided « que » of the expression.
        /^[\p{L}\p{M}\p{N}]+(?:(?:[-'’]|\s+)[\p{L}\p{M}\p{N}]+)*(?:\s+qu['’])?$/iu.test(token);
      if (!isWord) {
        return (
          <React.Fragment key={`${keyPrefix}-${idx}`}>
            {displayToken(token)}
          </React.Fragment>
        );
      }

      const currentWordIdx = wordCounter;
      const tokenWordCount = token.trim().split(/\s+/).length;
      if (!elided) wordCounter += tokenWordCount;
      let karaokeClass = "";
      if (
        effectiveIsKaraokeActive &&
        typeof effectiveActiveWordIndex === "number"
      ) {
        if (
          effectiveActiveWordIndex >= currentWordIdx &&
          effectiveActiveWordIndex < currentWordIdx + tokenWordCount
        ) {
          karaokeClass = "karaoke-word-active";
        } else if (currentWordIdx < effectiveActiveWordIndex) {
          karaokeClass = "karaoke-word-past";
        } else {
          karaokeClass = "karaoke-word-future";
        }
      }

      const cleaned =
        lookup ||
        (quantity
          ? token.trim()
          : cleanLexicalText(token)
              .toLocaleLowerCase("fr")
              // « d'ailleurs », « d'abord » are words of their own, not « de » + a word.
              .replace(isLexicalizedElision(token) ? /^$/ : /^(?:l|d)['’]/, "")
              .replace(/\s/u.test(token) ? /^$/ : /['’]$/, "")
              .trim());

      // « s'agit » is looked up as the pronominal verb; clicks still report the word itself.
      const hovered =
        (language === "fr" && reflexiveVerbLookup(parts, idx)) || cleaned;
      const isInteractive =
        language === "en"
          ? !!cleaned
          : !!lookup || !!quantity || isFrenchLookupToken(cleaned);

      if (isInteractive) {
        return (
          <span
            key={`${keyPrefix}-${idx}`}
            className={`interactive-word ${karaokeClass}`.trim()}
            data-active-karaoke={
              currentWordIdx === effectiveActiveWordIndex ? "true" : undefined
            }
            onClick={(e) => {
              if (!clickToOpen) return;
              if (ignoreClickForTextSelection(e)) return;
              e.stopPropagation();
              e.preventDefault();
              handleMouseLeaveWord();
              if (onAnalysisClick?.(cleaned, e) === false) {
                setMenu(null);
                return;
              }
              onWordClick?.(cleaned);
              openMenu(e, hovered, contextText || text);
            }}
            onMouseEnter={(e) =>
              handleMouseEnterWord(e, hovered, contextText || text)
            }
            onMouseLeave={handleMouseLeaveWord}
            tabIndex={clickToOpen && wordTabStops ? 0 : undefined}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                if (!clickToOpen) return;
                e.stopPropagation();
                e.preventDefault();
                handleMouseLeaveWord();
                if (onAnalysisClick?.(cleaned, e) === false) {
                  setMenu(null);
                  return;
                }
                openMenu(e, hovered, contextText || text);
              }
            }}
          >
            {token}
          </span>
        );
      }

      if (effectiveIsKaraokeActive) {
        return (
          <span
            key={`${keyPrefix}-${idx}`}
            className={`karaoke-word ${karaokeClass}`.trim()}
            data-active-karaoke={
              currentWordIdx === effectiveActiveWordIndex ? "true" : undefined
            }
          >
            {token}
          </span>
        );
      }

      return (
        <React.Fragment key={`${keyPrefix}-${idx}`}>
          {displayToken(token)}
        </React.Fragment>
      );
    });
  };

  // Normal rendering if no special spans
  if (spans.length === 0) {
    wordCounter = 0;
    return (
      <span
        ref={containerRef}
        onContextMenu={(event) => {
          if (!analysisMode) return;
          const target = (event.target as HTMLElement).closest<HTMLElement>(
            ".interactive-word, .word-highlight",
          );
          if (!target || !event.currentTarget.contains(target)) return;
          event.preventDefault();
          event.stopPropagation();
          openMenu(target, target.textContent || "", contextText || text);
        }}
        lang={language}
        className={`interactive-text-container ${effectiveIsKaraokeActive ? "karaoke-active" : ""} ${className}`.trim()}
      >
        {formatQuotedNodes(renderPlainTokens(text, "plain"))}
        {renderPopoverMenu()}
      </span>
    );
  }

  // Interleaved rendering: plain text -> span -> plain text ...
  wordCounter = 0;
  const elements: React.ReactNode[] = [];
  let cursor = 0;

  spans.forEach((span, sIdx) => {
    // 1. Text before span
    if (span.start > cursor) {
      const chunk = text.slice(cursor, span.start);
      elements.push(renderPlainTokens(chunk, `pre-${sIdx}`));
    }

    // 2. Span content
    const matchedText = text.slice(span.start, span.end);

    if (span.type === "target" || span.type === "expression") {
      elements.push(
        <mark
          key={`target-${span.start}`}
          className={
            span.type === "expression"
              ? "interactive-word interactive-expression"
              : "word-highlight"
          }
          role={clickToOpen ? "button" : undefined}
          tabIndex={clickToOpen && wordTabStops ? 0 : undefined}
          onClick={(event) => {
            if (!clickToOpen) return;
            if (ignoreClickForTextSelection(event)) return;
            event.stopPropagation();
            event.preventDefault();
            handleMouseLeaveWord();
            if (onAnalysisClick?.(matchedText, event) === false) {
              setMenu(null);
              return;
            }
            onWordClick?.(matchedText);
            openMenu(
              event,
              matchedText,
              contextText ||
                text.slice(
                  Math.max(0, span.start - 60),
                  Math.min(text.length, span.end + 60),
                ),
            );
          }}
          onKeyDown={(event) => {
            if (!clickToOpen || (event.key !== "Enter" && event.key !== " "))
              return;
            event.stopPropagation();
            event.preventDefault();
            if (onAnalysisClick?.(matchedText, event) === false) {
              setMenu(null);
              return;
            }
            openMenu(
              event,
              matchedText,
              contextText ||
                text.slice(
                  Math.max(0, span.start - 60),
                  Math.min(text.length, span.end + 60),
                ),
            );
          }}
          onMouseEnter={(e) =>
            handleMouseEnterWord(e, matchedText, contextText || text)
          }
          onMouseLeave={handleMouseLeaveWord}
        >
          {renderWithGrammar(matchedText, `target-${span.start}`)}
        </mark>,
      );
    } else if (span.type === "connector") {
      const c = span.data as ConnectorDef;
      const cat = c.category || "addition";
      const isPulse =
        activeConnector &&
        normalizeForSearch(c.connector) === normalizeForSearch(activeConnector);

      if (explanationCards) {
        elements.push(
          <ExplanationHighlight
            key={`explain-connector-${span.start}`}
            word={matchedText}
            explanation={
              c.explanation || "Ce connecteur relie les idées de votre texte."
            }
            kind="connector"
            onDictionary={(event) => openMenu(event, c.connector)}
          />,
        );
        cursor = span.end;
        return;
      }
      elements.push(
        <mark
          key={`conn-${span.start}`}
          className={`connector-highlight connector-${cat} ${isPulse ? "active-pulse" : ""}`}
          onMouseEnter={(e) => {
            onConnectorHover?.(c.connector);
            handleMouseEnterInfo(
              e,
              c.connector,
              c.explanation || `Connecteur logique · ${cat}`,
            );
          }}
          onMouseLeave={() => {
            onConnectorHover?.(null);
            handleMouseLeaveWord();
          }}
          onClick={(e) => {
            if (ignoreClickForTextSelection(e)) return;
            e.stopPropagation();
            e.preventDefault();
            onConnectorClick?.(c.connector);
            const context = text.slice(
              Math.max(0, span.start - 55),
              Math.min(text.length, span.end + 55),
            );
            openMenu(e, c.connector, context);
          }}
        >
          {renderKaraokeTokens(matchedText, `connector-${span.start}`)}
          <span className="connector-mini-badge" aria-hidden="true">
            {c.cefrLevel ? `${cat} · ${c.cefrLevel}` : cat}
          </span>
        </mark>,
      );
    } else if (span.type === "keyword") {
      const kw = span.data as KeyWordItemProp;
      const level = kw.cefrLevel || "B1";
      if (explanationCards) {
        elements.push(
          <ExplanationHighlight
            key={`explain-word-${span.start}`}
            word={matchedText}
            explanation={kw.definitionFrench || kw.english || ""}
            kind="word"
            onDictionary={(event) => openMenu(event, kw.french)}
          />,
        );
        cursor = span.end;
        return;
      }
      elements.push(
        <mark
          key={`kw-${span.start}`}
          className={`keyword-highlight ${showKeywordLevelBadge ? `level-${level.toLowerCase()}` : "plain-keyword-highlight"}`}
          onMouseEnter={(e) => handleMouseEnterWord(e, matchedText)}
          onMouseLeave={handleMouseLeaveWord}
          onClick={(e) => {
            if (ignoreClickForTextSelection(e)) return;
            e.stopPropagation();
            e.preventDefault();
            if (onAnalysisClick?.(kw.french, e) === false) {
              setMenu(null);
              return;
            }
            openMenu(e, kw.french);
          }}
        >
          {renderWithGrammar(matchedText, `keyword-${span.start}`)}
          {showKeywordLevelBadge && (
            <span className="keyword-mini-badge" aria-hidden="true">
              {level}
            </span>
          )}
        </mark>,
      );
    } else if (span.type === "grammar") {
      elements.push(
        <mark
          key={`grammar-${span.start}`}
          className="grammar-highlight"
          onMouseEnter={(e) =>
            handleMouseEnterInfo(
              e,
              span.data.title || matchedText,
              span.data.explanation,
            )
          }
          onMouseLeave={handleMouseLeaveWord}
        >
          {renderKaraokeTokens(matchedText, `grammar-${span.start}`)}
        </mark>,
      );
    } else if (span.type === "number") {
      const quantity = language === "fr" ? frenchQuantity(matchedText) : null;
      if (quantity) {
        elements.push(renderPlainTokens(matchedText, `num-${span.start}`));
        cursor = span.end;
        return;
      }
      elements.push(
        <mark
          key={`num-${span.start}`}
          className="number-highlight"
          onMouseEnter={(e) =>
            handleMouseEnterInfo(
              e,
              matchedText,
              "Chiffre ou repère dans le texte.",
            )
          }
          onMouseLeave={handleMouseLeaveWord}
        >
          {renderKaraokeTokens(matchedText, `number-${span.start}`)}
          {showNumberBadge && (
            <span className="number-mini-badge" aria-hidden="true">
              repère
            </span>
          )}
        </mark>,
      );
    }

    cursor = span.end;
  });

  // Trailing text
  if (cursor < text.length) {
    elements.push(renderPlainTokens(text.slice(cursor), "post-end"));
  }

  function renderPopoverMenu() {
    if (!mounted || typeof document === "undefined") return null;
    if (!menu && !cardOpen && !hoverTooltip) return null;
    let hasCompleteWordDetails = false;
    let wordDetails: WordDetails | null = null;
    if (meaning?.detailsJson) {
      try {
        const parsed = JSON.parse(meaning.detailsJson);
        hasCompleteWordDetails = wordDetailsSchema.safeParse(parsed).success;
        wordDetails = parsed;
      } catch {}
    }

    const pronunciationText = (() => {
      if (wordDetails?.pronunciationSimple?.trim()) {
        return cleanPronunciation(
          wordDetails.pronunciationSimple,
        ).toUpperCase();
      }
      if (wordDetails?.pronunciation?.trim()) {
        const simplified = simplifyIpa(wordDetails.pronunciation);
        if (simplified) return simplified.toUpperCase();
        return cleanPronunciation(wordDetails.pronunciation).toUpperCase();
      }
      return "";
    })();

    const wordLevel = meaning?.cefrLevel || wordDetails?.cefrLevel;
    const hasPersonalEntry = !!meaning?.id && meaning.saved !== false;
    const hasSavedCard = hasPersonalEntry && hasCompleteWordDetails;
    const wordState = checking
      ? "loading"
      : hasSavedCard
        ? "saved"
        : hasPersonalEntry
          ? "incomplete"
          : "new";
    const englishMeaning = meaning?.english || wordDetails?.english;
    // Lead with the clicked form (« serait ») and its meaning here ("would be").
    const verifiedForm = verifiedContextForm(formAnalysis, checkedMeaning, menu?.word || "");
    const contextualPartOfSpeech = verifiedForm?.partOfSpeech || meaning?.partOfSpeech;
    const clickedForm =
      verifiedForm &&
      normalizeWord(verifiedForm.form) !== normalizeWord(verifiedForm.canonical)
        ? verifiedForm
        : null;
    const formMeaning =
      clickedForm &&
      !checkedMeaning &&
      clickedForm.kind === "inflection" &&
      clickedForm.partOfSpeech === "verbe"
        ? englishFormGloss(englishMeaning, clickedForm.label)
        : undefined;
    const job = menu ? queuedWords[menuJobKey(menu)] || null : null;
    const generationPending =
      !!job &&
      ["queued", "processing", "paused", "pausing", "waiting_input"].includes(
        job.status,
      );
    const trackQueued = (job: WordAddJob) => {
      if (!menu) return;
      const next = { ...queuedWordsRef.current, [menuJobKey(menu)]: job };
      queuedWordsRef.current = next;
      setQueuedWords(next);
      if (job.status === "completed")
        window.dispatchEvent(new Event("frenchprep:vocabulary-changed"));
    };
    const showSavedWord = (saved: NonNullable<typeof meaning>) => {
      if (!menu || menuSequence.current !== menu.sequence) return;
      setMeaning({ ...saved, saved: true });
      setChecking(false);
    };

    /** Speaks the card's word; its letters light in turn until the sound ends. */
    const speakWord = (spoken: string) => {
      setSpeaking(true);
      const done = () => setSpeaking(false);
      void playFrenchAudio(spoken, {
        source: { title: "Mot du texte" },
        onEnded: done,
        onStop: done,
      }).catch(done);
    };

    return createPortal(
      <>
        {hoverTooltip && !menu && !cardOpen && (
          <div
            className="interactive-word-hover-tooltip"
            role="tooltip"
            popover="manual"
            ref={hoverRef}
            style={{
              position: "fixed",
              margin: 0,
              border: 0,
              padding: 0,
              background: "transparent",
              inset: "auto",
              left: hoverTooltip.x,
              top: hoverTooltip.y,
              zIndex: 9999,
              pointerEvents: "none",
            }}
          >
            {hoverStyle === "focus" ? (
              <div className="interactive-word-hover-box word-hover-box-focus material-popover">
                {/* Keyed by word: moving to another word cross-fades the content, not the box. */}
                <div className="word-hover-swap" key={hoverTooltip.word}>
                  <WordHoverFocus data={hoverTooltip} />
                </div>
              </div>
            ) : (
              <div className="interactive-word-hover-box material-popover">
                <div className="word-hover-swap" key={hoverTooltip.word}>
                {(() => {
                  const base = hoverTooltip.canonical || hoverTooltip.word;
                  const inflected =
                    !!hoverTooltip.surfaceForm &&
                    normalizeWord(hoverTooltip.surfaceForm) !==
                      normalizeWord(base);
                  return (
                    <span className="word-hover-heading">
                      <strong className="word-hover-headword" lang="fr">
                        {inflected ? hoverTooltip.surfaceForm : base}
                      </strong>
                      {inflected && (
                        <span className="word-hover-lemma" lang="fr">
                          <span aria-hidden="true">←</span> {base}
                        </span>
                      )}
                    </span>
                  );
                })()}
                {(hoverTooltip.partOfSpeech || hoverTooltip.formLabel) && (
                  <span className="word-hover-grammar">
                    {[hoverTooltip.partOfSpeech, hoverTooltip.formLabel]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                )}
                {hoverTooltip.formMeaning ? (
                  <span className="word-hover-meaning" lang="en">
                    {hoverTooltip.formMeaning}
                    <span className="word-hover-base-meaning">
                      {hoverTooltip.canonical} · {hoverTooltip.baseMeaning}
                    </span>
                  </span>
                ) : (
                  hoverTooltip.translation && (
                    <span className="word-hover-meaning">
                      {formatQuotedNodes(hoverTooltip.translation)}
                    </span>
                  )
                )}
                {hoverTooltip.contextLabel && (
                  <span className="word-hover-note">
                    {formatQuotedNodes(hoverTooltip.contextLabel)}
                  </span>
                )}
                {hoverTooltip.loading && (
                  <span className="word-hover-status">
                    <LoadingIcon size={iconSize.xs} className="spin" aria-hidden="true" />
                    Recherche…
                  </span>
                )}
                {!hoverTooltip.loading &&
                  !hoverTooltip.translation &&
                  !hoverTooltip.formLabel && (
                    <span className="word-hover-status">
                      {clickToOpen
                        ? "Cliquer pour le dictionnaire"
                        : "Sens indisponible"}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
        {menu && (
          <div
            key={menu.sequence}
            ref={menuRef}
            popover="manual"
            className={`tutor-word-menu global-word-menu material-popover ${wordMenuStyles.menu}${containerRef.current?.closest(".easy-news-digest-dialog") ? " easy-news-digest-word-menu" : ""}`}
            role="dialog"
            aria-label={`Actions pour ${menu.word}`}
            data-word-state={wordState}
            data-style={readingStyle}
            data-host-skill={menu.skill}
            data-checking={checking ? "true" : undefined}
            style={
              {
                inset: "auto",
                margin: 0,
                left: menu.x,
                top: menu.y,
                "--card-tint": hostTint(menu.skill),
              } as React.CSSProperties
            }
          >
            <ControlButton
              variant="icon"
              tooltip="Fermer"
              aria-label="Fermer les actions du mot"
              className={`word-popover-close ${wordMenuStyles.close}`}
              onClick={() => setMenu(null)}
            >
              <CloseIcon size={iconSize.md} />
            </ControlButton>
            {menuQuantity ? (
              <div className={`${wordMenuStyles.content} motion-fade-in`}>
                <div className={`word-popover-header ${wordMenuStyles.header}`}>
                  <span className={wordMenuStyles.kicker}>
                    {menuQuantity.label}
                  </span>
                  <h3 className={`word-popover-title ${wordMenuStyles.title}`}>
                    {menuQuantity.text}
                  </h3>
                  <div
                    className={`word-popover-translation ${wordMenuStyles.meaning}`}
                    lang="fr"
                  >
                    {menuQuantity.spoken}
                  </div>
                </div>
                <div className={`tutor-word-actions ${wordMenuStyles.actions}`}>
                  <SurfaceButton
                    className={wordMenuStyles.row}
                    data-word-action="audio"
                    onClick={() => speakWord(menuQuantity.spoken)}
                  >
                    <IconMark tint={wordActionTone.audio}>
                      {speaking ? <SoundBars /> : <ListenIcon size={iconSize.md} />}
                    </IconMark>
                    <span>Écouter {menuQuantity.spoken}</span>
                  </SurfaceButton>
                </div>
              </div>
            ) : (
              <div className={`${wordMenuStyles.content} motion-fade-in`}>
                {/\s/.test(menu.word) && (
                  <div className={`word-expression-context ${wordMenuStyles.expression}`}>
                    <span className={wordMenuStyles.kicker}>
                      Expression complète
                    </span>
                    <span>Consulter un mot séparément :</span>
                    <div className={wordMenuStyles.parts}>
                      {[
                        ...new Set(tokenizeExpressionTextForParts(menu.word)),
                      ].map((part) => (
                        <SurfaceButton
                          key={part}
                          className={wordMenuStyles.part}
                          lang="fr"
                          onClick={(event) =>
                            openMenu(event, part, menu.context, menu.sentence)
                          }
                        >
                          {part}
                        </SurfaceButton>
                      ))}
                    </div>
                  </div>
                )}
                <div className={`word-popover-header ${wordMenuStyles.header}`}>
                  {!focusStyle && (
                    <div className={wordMenuStyles.badges}>
                      {meaning?.partOfSpeech && (
                        <Badge className="word-popover-pos">
                          {capitalize(meaning.partOfSpeech)}
                        </Badge>
                      )}
                      {wordLevel && (
                        <Badge className="word-popover-badge-cefr">
                          {wordLevel}
                        </Badge>
                      )}
                      {!hasSavedCard && !checking && (
                        <Badge
                          className={`word-popover-status-tag ${wordMenuStyles.newBadge}`}
                        >
                          {hasPersonalEntry ? "À compléter" : "Nouveau"}
                        </Badge>
                      )}
                    </div>
                  )}

                  <div className={`word-popover-body ${wordMenuStyles.body}`}>
                    <div className={wordMenuStyles.titleLine}>
                      {(() => {
                        const title =
                          clickedForm?.form || meaning?.french || menu.word;
                        return (
                          <h3
                            className={`word-popover-title ${wordMenuStyles.title}`}
                            lang="fr"
                            aria-label={/\s/.test(title) ? undefined : title}
                          >
                            {/\s/.test(title) ? (
                              title
                            ) : (
                              <AnimatedWord text={title} lit={speaking} />
                            )}
                          </h3>
                        );
                      })()}
                      {focusStyle && (
                        <ControlButton
                          variant="icon"
                          tooltip="Écouter"
                          aria-label="Écouter"
                          tinted
                          className={wordMenuStyles.titleAudio}
                          style={
                            {
                              "--control-tint": wordActionTone.audio,
                            } as React.CSSProperties
                          }
                          data-word-action="audio"
                          data-speaking={speaking || undefined}
                          disabled={language === "en" && !meaning?.french}
                          onClick={() =>
                            speakWord(
                              clickedForm?.form || meaning?.french || menu.word,
                            )
                          }
                        >
                          {speaking ? (
                            <SoundBars />
                          ) : (
                            <ListenIcon size={iconSize.md} />
                          )}
                        </ControlButton>
                      )}
                    </div>

                    {/* The saved pronunciation is the infinitive's, not the clicked form's. */}
                    {pronunciationText && !clickedForm ? (
                      <div
                        className={`word-popover-pronunciation ${wordMenuStyles.pronunciation}`}
                        aria-label="Prononciation"
                      >
                        {pronunciationText}
                      </div>
                    ) : null}

                    {checking ? (
                      <div className={wordMenuStyles.cardSkeleton} role="status">
                        <span>Recherche dans votre collection…</span>
                        <i />
                        <i />
                        <i />
                      </div>
                    ) : formMeaning ? (
                      <div
                        className={`word-popover-translation ${wordMenuStyles.meaning} motion-fade-in`}
                        lang="en"
                      >
                        {formMeaning}
                      </div>
                    ) : checkedMeaning || englishMeaning ? (
                      <div
                        className={`word-popover-translation ${wordMenuStyles.meaning} motion-fade-in`}
                        lang="en"
                      >
                        {checkedMeaning?.meaning || englishMeaning}
                      </div>
                    ) : !meaning && !checking && matches.length > 0 ? (
                      <div className={wordMenuStyles.note}>
                        <p className="word-popover-empty-lead">
                          Plusieurs sens dans votre collection
                        </p>
                        <p className="word-popover-empty-sub">
                          Consultez les sens enregistrés ou vérifiez le sens
                          dans cette phrase.
                        </p>
                      </div>
                    ) : null}

                    {clickedForm && (
                      <div
                        className={wordMenuStyles.formOrigin}
                        aria-label="Analyse de la forme cliquée"
                      >
                        <span>
                          {clickedForm.kind === "dérivation"
                            ? "Même famille que"
                            : clickedForm.partOfSpeech === "verbe"
                              ? "Infinitif :"
                              : "Mot de base :"}{" "}
                          <strong lang="fr">{clickedForm.canonical}</strong>
                          {formMeaning && englishMeaning && (
                            <span lang="en"> · {englishMeaning}</span>
                          )}
                        </span>
                        <span>
                          {formatQuotedNodes(
                            formLabelWithPronouns(clickedForm.label),
                          )}
                        </span>
                      </div>
                    )}

                    {checkedMeaning && (
                      <section
                        className={`word-popover-definition ${wordMenuStyles.checked} motion-unfold`}
                        data-context-check-result="true"
                        aria-label="Sens dans cette phrase"
                      >
                        <span className={wordMenuStyles.checkedLabel}>
                          <CheckMeaningIcon size={iconSize.sm} />
                          Sens dans cette phrase
                        </span>
                        <p>{formatQuotedNodes(checkedMeaning.role)}</p>
                        <p>{formatQuotedNodes(checkedMeaning.explanation)}</p>
                      </section>
                    )}

                    {meaning?.definitionFrench && (
                      <div
                        className={`word-popover-definition ${wordMenuStyles.definition}`}
                      >
                        <p>{formatQuotedNodes(meaning.definitionFrench)}</p>
                      </div>
                    )}
                    {!hasSavedCard &&
                      !checking &&
                      matches.length === 0 &&
                      // The focus card says it with its « Ajouter » button
                      // unless a card is being made or failed.
                      (!focusStyle ||
                        generationPending ||
                        isAddingWord ||
                        !!job?.error ||
                        job?.status === "failed" ||
                        job?.status === "stopped") && (
                        <div
                          className={`${wordMenuStyles.addGuidance} motion-fade-in`}
                          role={
                            generationPending || isAddingWord
                              ? "status"
                              : job?.status === "failed"
                                ? "alert"
                                : undefined
                          }
                        >
                          <span
                            className={wordMenuStyles.guidanceIcon}
                            aria-hidden="true"
                          >
                            {generationPending || isAddingWord ? (
                              <LoadingIcon
                                size={iconSize.md}
                                className={
                                  job?.status === "paused" ? "" : "spin"
                                }
                              />
                            ) : (
                              <SaveWordIcon size={iconSize.md} />
                            )}
                          </span>
                          <div className={wordMenuStyles.guidanceCopy}>
                            <strong className="word-popover-empty-lead">
                              {generationPending || isAddingWord
                                ? job?.status === "paused" ||
                                  job?.status === "pausing"
                                  ? "Création en pause"
                                  : "Votre fiche se prépare"
                                : job?.status === "failed" ||
                                    job?.status === "stopped"
                                  ? "Création interrompue"
                                  : hasPersonalEntry
                                    ? "Complétez votre fiche"
                                    : "Ajoutez ce mot à votre dictionnaire"}
                            </strong>
                            <p>
                              {generationPending || isAddingWord
                                ? job?.status === "paused" ||
                                  job?.status === "pausing"
                                  ? "Reprenez la création depuis la file. Votre progression est conservée."
                                  : "Vous pouvez continuer à lire. La fiche apparaîtra ici dès qu’elle sera prête."
                                : job?.status === "failed" ||
                                    job?.status === "stopped"
                                  ? "Réessayez pour reprendre la préparation de votre fiche."
                                  : "Gardez son sens et ses exemples pour le retrouver et le réviser."}
                            </p>
                            {!generationPending && !isAddingWord && (
                              <div className={wordMenuStyles.guidanceBenefits}>
                                <span>Sens</span>
                                <span>Exemples</span>
                                <span>Révision</span>
                              </div>
                            )}
                            {job?.error && (
                              <p className={wordMenuStyles.generationError}>
                                {job.error}
                              </p>
                            )}
                          </div>
                        </div>
                      )}
                    {focusStyle && (
                      <div className={wordMenuStyles.factPills}>
                        {contextualPartOfSpeech && (
                          <Badge>{capitalize(contextualPartOfSpeech)}</Badge>
                        )}
                        {wordLevel && <Badge>{wordLevel}</Badge>}
                        {verifiedForm && !clickedForm && (
                          <Badge aria-label="Analyse de la forme cliquée">
                            {capitalize(
                              verifiedForm!.label.replace(
                                /^forme attestée · /,
                                "",
                              ),
                            )}
                          </Badge>
                        )}
                        {!checking && (
                          <Badge className={wordMenuStyles.frequencyBadge}>
                            <WordFrequencyIndicator
                              rank={frequencyRank(
                                meaning?.french ||
                                  formAnalysis?.canonical ||
                                  menu.word,
                              )}
                              estimate={wordDetails?.usageFrequency}
                            />
                          </Badge>
                        )}
                        {hasSavedCard ? (
                          <Badge
                            data-pill="saved"
                            className="motion-fade-in"
                            icon={<SavedWordIcon size={iconSize.xs} />}
                          >
                            Dans votre dictionnaire
                          </Badge>
                        ) : (
                          !checking && (
                            <Badge
                              data-pill="new"
                              className={wordMenuStyles.newBadge}
                            >
                              {hasPersonalEntry ? "À compléter" : "Nouveau"}
                            </Badge>
                          )
                        )}
                      </div>
                    )}
                    {!focusStyle &&
                      hasSavedCard &&
                      job?.status === "completed" && (
                        <div
                          className={`${wordMenuStyles.savedNotice} motion-fade-in`}
                          role="status"
                        >
                          <SavedWordIcon size={iconSize.sm} />
                          Ajouté à votre dictionnaire
                        </div>
                      )}
                    {!focusStyle && verifiedForm && !clickedForm && (
                      <div
                        className={wordMenuStyles.formSummary}
                        aria-label="Analyse de la forme cliquée"
                      >
                        {verifiedForm?.label}
                      </div>
                    )}

                    {quickTranslation && (
                      <div className={wordMenuStyles.note}>
                        <span className={wordMenuStyles.kicker}>
                          Traduction rapide
                        </span>
                        <strong lang="en">{quickTranslation}</strong>
                      </div>
                    )}
                    {!focusStyle && !checking && (
                      <div className={wordMenuStyles.frequencyRow}>
                        <span>Fréquence d’usage</span>
                        <WordFrequencyIndicator
                          rank={frequencyRank(
                            meaning?.french ||
                              formAnalysis?.canonical ||
                              menu.word,
                          )}
                          estimate={wordDetails?.usageFrequency}
                        />
                      </div>
                    )}
                  </div>
                </div>

                <div className={`tutor-word-actions ${wordMenuStyles.actions}`}>
                  {language === "fr" && (
                    <WordMeaningCheck
                      key={`verify:${menu.sequence}`}
                      word={menu.word}
                      sentence={menu.sentence.slice(0, 1200)}
                      provider={provider}
                      ready={ready}
                      onResolved={(help) => {
                        if (menuSequence.current === menu.sequence)
                          setCheckedMeaning(help);
                      }}
                    />
                  )}
                  {language === "fr" && (
                    <WordContextHelp
                      key={`${menu.word}:${menu.sentence}`}
                      word={menu.word}
                      sentence={menu.sentence.slice(0, 4000)}
                      provider={provider}
                      ready={ready}
                    />
                  )}
                  {matches.map((item) => (
                    <SurfaceButton
                      key={item.id}
                      className={`word-menu-match-button ${wordMenuStyles.row}`}
                      data-word-match
                      onClick={() => {
                        setMeaning(item);
                        setMatches([]);
                      }}
                    >
                      <IconMark tint={wordActionTone.card}>
                        <WordIcon size={iconSize.md} />
                      </IconMark>
                      <span>
                        {item.french} · {item.partOfSpeech} · {item.english}
                      </span>
                    </SurfaceButton>
                  ))}

                  <SurfaceButton
                    className={wordMenuStyles.row}
                    data-word-action="audio"
                    hidden={focusStyle}
                    disabled={language === "en" && !meaning?.french}
                    onClick={() =>
                      speakWord(
                        clickedForm?.form || meaning?.french || menu.word,
                      )
                    }
                  >
                    <IconMark tint={wordActionTone.audio}>
                      {speaking ? <SoundBars /> : <ListenIcon size={iconSize.md} />}
                    </IconMark>
                    <span>Écouter</span>
                  </SurfaceButton>
                  {!checking && !hasSavedCard && language === "fr" && (
                    <WordContextHelp
                      key={`translate:${menu.word}:${menu.sentence}`}
                      action="translate"
                      word={menu.word}
                      sentence={menu.sentence.slice(0, 4000)}
                      provider={provider}
                      ready={ready}
                    />
                  )}
                  {(
                    (language === "fr"
                      ? ["examples"]
                      : ["explain", "examples"]) as ("explain" | "examples")[]
                  ).map((action) => (
                    <WordContextHelp
                      key={`${action}:${menu.word}:${menu.sentence}`}
                      action={action}
                      word={menu.word}
                      sentence={menu.sentence.slice(0, 4000)}
                      provider={provider}
                      ready={ready}
                    />
                  ))}

                  {hasPersonalEntry && meaning?.id ? (
                    <>
                      {!hasSavedCard && (
                        <WordCollectionAction
                          key={`complete:${menu.word}`}
                          word={meaning.french || menu.word}
                          context={menu.sentence}
                          existing
                          keepOpen
                          pending={generationPending}
                          retryJobId={
                            job && ["failed", "stopped"].includes(job.status)
                              ? job.id
                              : undefined
                          }
                          disabled={checking}
                          onAdd={onAddToVocabulary}
                          onBusyChange={(busy) => {
                            if (menuSequence.current === menu.sequence)
                              setIsAddingWord(busy);
                          }}
                          onErrorChange={(error) => {
                            if (menuSequence.current === menu.sequence)
                              setAddWordError(error);
                          }}
                          onQueued={trackQueued}
                          onSaved={showSavedWord}
                        />
                      )}
                      <SurfaceButton
                        className={wordMenuStyles.row}
                        data-word-action="card"
                        onClick={() => {
                          setCardOpen(true);
                          setMenu(null);
                        }}
                      >
                        <IconMark tint={wordActionTone.card}>
                          <WordCardIcon size={iconSize.md} />
                        </IconMark>
                        <span>Ouvrir la fiche</span>
                      </SurfaceButton>
                      {showVocabularyLink ? (
                        <SurfaceButton
                          className={wordMenuStyles.row}
                          data-word-action="secondary"
                          href={`/vocabulary?mode=dictionary&view=collection&open=${encodeURIComponent(
                            meaning.id,
                          )}`}
                        >
                          <IconMark tint={wordActionTone.consult}>
                            <GoIcon size={iconSize.md} />
                          </IconMark>
                          <span>Consulter la fiche</span>
                        </SurfaceButton>
                      ) : (
                        <SurfaceButton
                          className={wordMenuStyles.row}
                          data-word-action="secondary"
                          onClick={() => askTutorAboutWord(menu.word, menu.context || contextText || text)}
                        >
                          <IconMark tint={wordActionTone.tutor}>
                          <AiIcon size={iconSize.md} />
                        </IconMark>
                          <span>Demander au tuteur</span>
                        </SurfaceButton>
                      )}
                      {showVocabularyLink && (
                        <SurfaceButton
                          className={`word-menu-full-span ${wordMenuStyles.row}`}
                          data-word-action="secondary"
                          onClick={() => askTutorAboutWord(menu.word, menu.context || contextText || text)}
                        >
                          <IconMark tint={wordActionTone.tutor}>
                          <AiIcon size={iconSize.md} />
                        </IconMark>
                          <span>Demander au tuteur</span>
                        </SurfaceButton>
                      )}
                    </>
                  ) : (
                    <>
                      {(language === "fr" || !!meaning?.french) && (
                        <WordCollectionAction
                          key={menu.word}
                          word={
                            meaning?.french ||
                            // « s'agit » is saved as « s'agir », the verb it belongs to.
                            (/^(?:s'|se )/u.test(menu.word)
                              ? formAnalysis?.canonical
                              : undefined) ||
                            menu.word
                          }
                          context={menu.sentence}
                          existing={false}
                          keepOpen
                          pending={generationPending}
                          retryJobId={
                            job && ["failed", "stopped"].includes(job.status)
                              ? job.id
                              : undefined
                          }
                          disabled={checking}
                          onAdd={onAddToVocabulary}
                          onBusyChange={(busy) => {
                            if (menuSequence.current === menu.sequence)
                              setIsAddingWord(busy);
                          }}
                          onErrorChange={(error) => {
                            if (menuSequence.current === menu.sequence)
                              setAddWordError(error);
                          }}
                          onQueued={trackQueued}
                          onSaved={showSavedWord}
                        />
                      )}
                      <SurfaceButton
                        className={wordMenuStyles.row}
                        data-word-action="secondary"
                        onClick={() => askTutorAboutWord(menu.word, menu.context || contextText || text)}
                      >
                        <IconMark tint={wordActionTone.tutor}>
                          <AiIcon size={iconSize.md} />
                        </IconMark>
                        <span>Demander au tuteur</span>
                      </SurfaceButton>
                    </>
                  )}
                </div>

                {addWordError && (
                  <div className={wordMenuStyles.error} role="alert">
                    <ErrorMessage message={addWordError} report="Word menu: save a word" />
                  </div>
                )}
              </div>
            )}
          </div>
        )}
        {cardOpen && meaning?.id && (
          <WordCard
            key={meaning.id}
            modalOnly
            initialOpen
            formAnalysis={formAnalysis}
            onClose={() => setCardOpen(false)}
            word={
              {
                id: meaning.id,
                french: meaning.french || menu?.word || "",
                english: meaning.english || "",
                definitionFrench: meaning.definitionFrench || null,
                grammarFrench: meaning.grammarFrench || null,
                partOfSpeech: meaning.partOfSpeech || null,
                cefrLevel: meaning.cefrLevel || "B1",
                notes: meaning.notes || null,
                contextSentence: meaning.contextSentence || null,
                learned: Boolean(meaning.learned),
                status: meaning.status || null,
                difficulty: meaning.difficulty || null,
                favorite: Boolean(meaning.favorite),
                repetitions: meaning.repetitions || 0,
                details: meaning.detailsJson
                  ? (() => {
                      try {
                        return JSON.parse(meaning.detailsJson);
                      } catch {
                        return null;
                      }
                    })()
                  : null,
              } as CollectionWord
            }
          />
        )}
      </>,
      containerRef.current?.closest("dialog[open]") || document.body,
    );
  }

  return (
    <span
      ref={containerRef}
      onContextMenu={(event) => {
        if (!analysisMode) return;
        const target = (event.target as HTMLElement).closest<HTMLElement>(
          ".interactive-word, .word-highlight",
        );
        if (!target || !event.currentTarget.contains(target)) return;
        event.preventDefault();
        event.stopPropagation();
        openMenu(target, target.textContent || "", contextText || text);
      }}
      lang={language}
      className={`interactive-text-container ${effectiveIsKaraokeActive ? "karaoke-active" : ""} ${className}`.trim()}
    >
      {formatQuotedNodes(elements)}
      {renderPopoverMenu()}
    </span>
  );
}
