"use client";
import { formatQuotedNodes } from "@/components/ui/QuotedText";
import { frenchFunctionGloss } from "@/lib/french-function-gloss";
import WordContextHelp from "./WordContextHelp";
import { cachedHoverLookup, hoverLookupKey } from "@/lib/hover-lookup-cache";
import { frenchQuantity, splitFrenchQuantities } from "@/lib/french-quantities";
import {
  cleanLexicalText,
  commonFrenchExpressions,
  commonFrenchExpressionGlosses,
  createExpressionTokenizer,
  isFrenchLookupToken,
} from "@/lib/french-expression-text";
import { savedExpressionCatalog } from "@/lib/expression-catalog-client";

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
import WordFormAnalysis, { type WordForm } from "./WordFormAnalysis";
import dynamic from "next/dynamic";
import { normalizeWord } from "@/lib/vocabulary";
import Link from "next/link";
import {
  BotMessageSquare,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Languages,
  Loader2,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import {
  playFrenchAudio,
  getAudioSettings,
  subscribeAudioSettings,
  getKaraokeProgress,
  subscribeKaraokeState,
  KaraokeProgress,
} from "@/lib/audioSettings";
import { post, ErrorMessage } from "@/components/ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import { sessionAIKey, withSessionAI } from "@/lib/session-ai-cache";
import {
  mergeConnectors,
  normalizeForSearch,
  ConnectorDef,
} from "@/lib/connectors";
import type { CollectionWord } from "./WordCard";
import WordCollectionAction from "./WordCollectionAction";
import WordFrequencyIndicator from "./WordFrequencyIndicator";
import { frequencyRank } from "@/lib/frequency";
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
  onWordClick?: (word: string) => void;
  onAnalysisClick?: (
    word: string,
    event?: React.MouseEvent | React.KeyboardEvent,
  ) => boolean | void;
  onAddToVocabulary?: (word: string) => Promise<void>;
  clickToOpen?: boolean;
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
  type: "target" | "expression" | "connector" | "keyword" | "number";
  data?: any;
}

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

/** Keep dictionary sense ranking local to the sentence containing the hovered item. */
function sentenceContext(context: string, word: string) {
  const source = context.replace(/\r/g, "");
  const lower = source.toLocaleLowerCase("fr");
  const needle = word.toLocaleLowerCase("fr");
  const index = lower.indexOf(needle);
  if (index < 0) return source;
  const before = source.slice(0, index);
  const after = source.slice(index + word.length);
  const start =
    Math.max(
      before.lastIndexOf("."),
      before.lastIndexOf("!"),
      before.lastIndexOf("?"),
      before.lastIndexOf("\n"),
    ) + 1;
  const ends = [".", "!", "?", "\n"]
    .map((mark) => after.indexOf(mark))
    .filter((at) => at >= 0);
  const end = ends.length ? Math.min(...ends) : after.length;
  return source.slice(start, index + word.length + end).trim() || source;
}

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
  onWordClick,
  onAnalysisClick,
  onAddToVocabulary,
  clickToOpen = true,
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
  const { provider } = useAIProvider();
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
    if (hint)
      return {
        word: hint,
        matches: [],
        formAnalysis: null,
        contextualWord: hint,
      };
    return cachedHoverLookup(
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
  }

  const instanceId = useId();
  const menuRef = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<{
    word: string;
    x: number;
    y: number;
    context?: string;
  } | null>(null);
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
      const rect = element.getBoundingClientRect();
      element.style.left = `${Math.max(left + margin, Math.min(menu.x, left + width - rect.width - margin))}px`;
      element.style.top = `${Math.max(top + margin, Math.min(menu.y, top + height - rect.height - margin))}px`;
    };
    fit();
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
  const containerRef = useRef<HTMLSpanElement>(null);
  const [quickTranslation, setQuickTranslation] = useState("");
  const [isAddingWord, setIsAddingWord] = useState(false);
  const [addWordError, setAddWordError] = useState("");
  const [mounted, setMounted] = useState(false);
  const [hoverTooltip, setHoverTooltip] = useState<{
    word: string;
    x: number;
    y: number;
    placement?: "above" | "below";
    translation?: string;
    formLabel?: string;
    contextLabel?: string;
    canonical?: string;
    surfaceForm?: string;
    loading?: boolean;
  } | null>(null);
  const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const tooltipPosition = (rect: DOMRect) => {
    const halfWidth = Math.min(160, Math.max(0, window.innerWidth / 2 - 12));
    let x = Math.max(
      halfWidth,
      Math.min(window.innerWidth - halfWidth, rect.left + rect.width / 2),
    );
    let y = rect.top < 92 ? rect.bottom + 7 : rect.top - 7;
    const placement = rect.top < 92 ? ("below" as const) : ("above" as const);
    // Hover cards are portaled into the active dialog so they render above it.
    // Dialog entrance transforms make fixed descendants use dialog-local
    // coordinates, so convert the word's viewport position before rendering.
    // Native popovers use viewport coordinates and escape modal clipping.
    return {
      x,
      y,
      placement,
    };
  };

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
  }, []);

  const handleMouseEnterWord = (
    e: React.MouseEvent,
    word: string,
    context = "",
  ) => {
    const version = ++hoverVersion.current;
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const position = tooltipPosition(rect);
    const lexicalContext = sentenceContext(
      context || contextText || text,
      word,
    );
    const staticGloss =
      commonFrenchExpressionGlosses[
        cleanLexicalText(word).toLocaleLowerCase("fr")
      ];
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
          ? frenchFunctionGloss(word, lexicalContext)
          : undefined;
      if (builtIn) {
        setHoverTooltip({
          word,
          ...position,
          canonical: builtIn.canonical,
          translation: builtIn.english,
          formLabel: builtIn.label,
          loading: false,
        });
        return;
      }
      setHoverTooltip({
        word,
        ...position,
        translation: staticGloss,
        contextLabel: staticGloss ? "Sens de l'expression" : undefined,
        loading: true,
      });
      try {
        const data = await lookupWord(word, lexicalContext);
        const tr =
          (language === "en" ? data.word?.french : undefined) ||
          data.contextualWord?.english ||
          data.word?.english ||
          data.word?.definitionFrench ||
          (data.matches?.length
            ? "Plusieurs fiches : cliquez pour choisir le sens."
            : "");
        const formLabel = data.formAnalysis
          ? data.formAnalysis.label
          : undefined;
        setHoverTooltip((prev) =>
          hoverVersion.current === version && prev && prev.word === word
            ? {
                ...prev,
                translation: tr || staticGloss,
                contextLabel: formLabel?.startsWith("gérondif")
                  ? "En + participe présent : moyen, manière ou simultanéité"
                  : data.contextualWord
                    ? "Sens probable dans cette phrase"
                    : staticGloss
                      ? "Sens de l'expression"
                      : undefined,
                formLabel,
                canonical:
                  data.formAnalysis?.canonical ||
                  data.contextualWord?.french ||
                  data.word?.french,
                surfaceForm: data.formAnalysis?.form,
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
    }, 180);
  };

  const handleMouseEnterInfo = (
    e: React.MouseEvent,
    label: string,
    description: string,
  ) => {
    hoverVersion.current++;
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const position = tooltipPosition(rect);
    hoverTimeoutRef.current = setTimeout(() => {
      setHoverTooltip({ ...position, word: label, translation: description });
    }, 180);
  };

  const handleMouseLeaveWord = () => {
    hoverVersion.current++;
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    setHoverTooltip(null);
  };

  useEffect(() => {
    const close = (event: Event) => {
      if (isAddingWord) return;
      if ((event as CustomEvent<string>).detail !== instanceId) setMenu(null);
    };
    const outside = (event: PointerEvent) => {
      if (isAddingWord) return;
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
    return () => {
      window.removeEventListener("frenchprep:close-word-menus", close);
      document.removeEventListener("pointerdown", outside);
    };
  }, [instanceId, isAddingWord]);

  const openMenu = (
    event: React.MouseEvent | React.KeyboardEvent | HTMLElement,
    word: string,
    context = "",
  ) => {
    if (isAddingWord) return;
    window.dispatchEvent(
      new CustomEvent("frenchprep:close-word-menus", { detail: instanceId }),
    );
    const target =
      event instanceof HTMLElement
        ? event
        : (event.currentTarget as HTMLElement);
    setHoverTooltip(null);
    const rect = target.getBoundingClientRect();
    const width = 316;
    setMenu({
      word,
      context: context || contextText || text,
      x:
        rect.right + width + 10 < window.innerWidth
          ? rect.right + 8
          : Math.max(10, rect.left - width - 8),
      y: Math.min(window.innerHeight - 340, Math.max(10, rect.top - 12)),
    });
    setMeaning(null);
    setFormAnalysis(null);
    setMatches([]);
    setQuickTranslation("");
    setIsAddingWord(false);
    setAddWordError("");
    setChecking(true);
    const version = ++lookupVersion.current;
    lookupWord(word, context || contextText || text, true)
      .then((result) => {
        if (lookupVersion.current === version) {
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

  const askTutor = (word: string, examples = false) => {
    if (isAddingWord) return;
    window.dispatchEvent(
      new CustomEvent("frenchprep:ask-tutor", {
        detail: {
          prompt:
            language === "en"
              ? `Explique le mot anglais « ${word} », son équivalent français et ${examples ? "trois exemples" : "son sens"} dans ce contexte : ${contextText || text}`
              : examples
                ? `Donne-moi trois exemples naturels avec « ${word} » et explique les nuances entre eux.`
                : `Explique-moi « ${word} » dans ce contexte, avec sa grammaire et un exemple.`,
          task: examples ? "simple-examples" : "tutor",
        },
      }),
    );
    setMenu(null);
  };

  const translate = async (word: string) => {
    if (isAddingWord) return;
    if (provider === "manual") {
      window.dispatchEvent(
        new CustomEvent("frenchprep:ask-tutor", {
          detail: {
            prompt: `Traduis rapidement « ${word} » ${language === "en" ? "de l’anglais en français" : "en anglais"} et donne son sens principal.`,
            task: "translation",
          },
        }),
      );
      setMenu(null);
      return;
    }
    try {
      if (language === "en") {
        const gloss = await withSessionAI<{
          french: string;
          english: string;
          explanation: string;
          pronunciationSimple: string;
        }>(
          sessionAIKey(
            "english-word-gloss",
            provider,
            word,
            contextText || text,
          ),
          () =>
            post("/api/text-analysis/word", {
              word,
              language,
              context: contextText || text,
              provider,
            }),
        );
        setMeaning({
          french: gloss.french,
          english: gloss.english,
          definitionFrench: gloss.explanation,
          detailsJson: JSON.stringify({
            pronunciationSimple: gloss.pronunciationSimple,
          }),
        });
        setQuickTranslation(gloss.french);
        return;
      }
      const result = await withSessionAI<{ translation: string }>(
        sessionAIKey(
          "word-translation",
          provider,
          word.toLocaleLowerCase("fr"),
        ),
        () =>
          post<{ translation: string }>("/api/vocabulary/translate", {
            text: word,
            provider,
          }),
      );
      setQuickTranslation(result.translation);
    } catch {
      setQuickTranslation("Traduction indisponible.");
    }
  };

  const [savedExpressions, setSavedExpressions] = useState<string[]>([]);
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
    highlightConnectors,
    allConnectors,
    highlightKeyWords,
    keyWords,
    highlightNumbers,
  ]);

  // Helper to render plain text tokens with interactive dictionary lookup and karaoke tracking
  let wordCounter = 0;

  const displayToken = (token: string) => language === "fr" ? token.replace(/\s+(?=[?!;:])/gu, "\u00a0") : token;

  const renderKaraokeTokens = (chunk: string, keyPrefix: string) => {
    const regex =
      /([a-zA-ZÀ-ÿ0-9]+(?:[-'’][a-zA-ZÀ-ÿ0-9]+)*|[^a-zA-ZÀ-ÿ0-9'’-]+)/g;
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
        <React.Fragment key={`${keyPrefix}-${idx}`}>{displayToken(token)}</React.Fragment>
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

    return tokens.map((token, idx) => {
      const quantity = language === "fr" ? frenchQuantity(token) : null;
      const isWord =
        !!quantity ||
        /^[\p{L}\p{M}\p{N}]+(?:(?:[-'’]|\s+)[\p{L}\p{M}\p{N}]+)*$/u.test(token);
      if (!isWord) {
        return (
          <React.Fragment key={`${keyPrefix}-${idx}`}>{displayToken(token)}</React.Fragment>
        );
      }

      const currentWordIdx = wordCounter;
      const tokenWordCount = token.trim().split(/\s+/).length;
      wordCounter += tokenWordCount;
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

      const cleaned = quantity
        ? token.trim()
        : cleanLexicalText(token)
            .toLocaleLowerCase("fr")
            .replace(/^(?:l|d)['’]/, "")
            .replace(/['’]$/, "")
            .trim();

      const isInteractive =
        language === "en"
          ? !!cleaned
          : !!quantity || isFrenchLookupToken(cleaned);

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
              openMenu(e, cleaned, contextText || text);
            }}
            onMouseEnter={(e) =>
              handleMouseEnterWord(e, cleaned, contextText || text)
            }
            onMouseLeave={handleMouseLeaveWord}
            tabIndex={clickToOpen ? 0 : undefined}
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
                openMenu(e, cleaned, contextText || text);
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
        <React.Fragment key={`${keyPrefix}-${idx}`}>{displayToken(token)}</React.Fragment>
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
          tabIndex={clickToOpen ? 0 : undefined}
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
          {renderKaraokeTokens(matchedText, `target-${span.start}`)}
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
          {renderKaraokeTokens(matchedText, `keyword-${span.start}`)}
          {showKeywordLevelBadge && (
            <span className="keyword-mini-badge" aria-hidden="true">
              {level}
            </span>
          )}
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
    const wordRank = frequencyRank(meaning?.french || menu?.word || "");

    return createPortal(
      <>
        {hoverTooltip && !menu && !cardOpen && (
          <div
            className="interactive-word-hover-tooltip"
            popover="manual"
            ref={(element) => {
              if (element && !element.matches(":popover-open"))
                element.showPopover();
            }}
            style={{
              position: "fixed",
              margin: 0,
              border: 0,
              padding: 0,
              background: "transparent",
              inset: "auto",
              left: hoverTooltip.x,
              top: hoverTooltip.y,
              transform: `translate(-50%, ${hoverTooltip.placement === "below" ? "0" : "-100%"})`,
              zIndex: 9999,
              pointerEvents: "none",
            }}
          >
            <div className="interactive-word-hover-box">
              <div className="row align-center gap-xs">
                <BookOpen size={11} />
                <strong>{hoverTooltip.canonical || hoverTooltip.word}</strong>
              </div>
              {hoverTooltip.loading ? (
                <span style={{ color: "#94a3b8", fontSize: "0.7rem" }}>
                  Recherche…
                </span>
              ) : hoverTooltip.translation || hoverTooltip.formLabel ? (
                <>
                  {hoverTooltip.contextLabel && (
                    <span className="translation-form-label">
                      {hoverTooltip.contextLabel}
                    </span>
                  )}
                  {hoverTooltip.formLabel && (
                    <span className="translation-form-label">
                      <strong>
                        {hoverTooltip.surfaceForm || hoverTooltip.word}
                      </strong>{" "}
                      {hoverTooltip.formLabel.charAt(0).toUpperCase() +
                        hoverTooltip.formLabel.slice(1)}
                    </span>
                  )}
                  {hoverTooltip.translation && (
                    <span className="translation">
                      {hoverTooltip.translation}
                    </span>
                  )}
                </>
              ) : (
                <span style={{ color: "#94a3b8", fontSize: "0.7rem" }}>
                  Cliquer pour le dictionnaire
                </span>
              )}
            </div>
          </div>
        )}
        {menu && (
          <div
            ref={menuRef}
            popover="manual"
            className={`tutor-word-menu global-word-menu${containerRef.current?.closest(".easy-news-digest-dialog") ? " easy-news-digest-word-menu" : ""}`}
            role="dialog"
            aria-label={`Actions pour ${menu.word}`}
            style={{ inset: "auto", margin: 0, left: menu.x, top: menu.y }}
          >
            {menuQuantity ? (
              <>
                <div className="word-popover-header">
                  <div className="word-popover-top-bar">
                    <span className="word-popover-pos">
                      {menuQuantity.label}
                    </span>
                    <button
                      type="button"
                      className="word-popover-close"
                      aria-label="Fermer les actions du mot"
                      onClick={() => setMenu(null)}
                    >
                      <X size={15} />
                    </button>
                  </div>
                  <div className="word-popover-title-row">
                    <h3 className="word-popover-title">{menuQuantity.text}</h3>
                  </div>
                  <div className="word-popover-translation" lang="fr">
                    {menuQuantity.spoken}
                  </div>
                </div>
                <div className="tutor-word-actions">
                  <button
                    type="button"
                    className="word-menu-full-span"
                    onClick={() => void playFrenchAudio(menuQuantity.spoken)}
                  >
                    <Volume2 size={14} /> Écouter {menuQuantity.spoken}
                  </button>
                </div>
              </>
            ) : (
              <>
                {/\s/.test(menu.word) && (
                  <div className="word-expression-context">
                    <b>Expression complète</b>
                    <span>Consulter un mot séparément :</span>
                    {[
                      ...new Set(tokenizeExpressionTextForParts(menu.word)),
                    ].map((part) => (
                      <button
                        type="button"
                        key={part}
                        onClick={(event) => openMenu(event, part, menu.context)}
                      >
                        {part}
                      </button>
                    ))}
                  </div>
                )}
                <div className="word-popover-header">
                  <div className="word-popover-top-bar">
                    <div className="word-popover-badges">
                      {wordLevel && (
                        <span className="word-popover-badge-cefr">
                          {wordLevel}
                        </span>
                      )}
                      <WordFrequencyIndicator
                        rank={wordRank}
                        estimate={wordDetails?.usageFrequency}
                      />
                      {meaning?.partOfSpeech && (
                        <span className="word-popover-pos">
                          {meaning.partOfSpeech}
                        </span>
                      )}
                      {wordDetails?.register && (
                        <span className="word-popover-register">
                          {wordDetails.register}
                        </span>
                      )}
                      {!meaning && !checking && (
                        <span className="word-popover-status-tag">Nouveau</span>
                      )}
                    </div>
                    <button
                      type="button"
                      className="word-popover-close"
                      aria-label="Fermer les actions du mot"
                      disabled={isAddingWord}
                      onClick={() => setMenu(null)}
                    >
                      <X size={15} />
                    </button>
                  </div>

                  <div className="word-popover-body">
                    <h3 className="word-popover-title" lang="fr">
                      {meaning?.french || menu.word}
                    </h3>
                    {formAnalysis && (
                      <WordFormAnalysis analysis={formAnalysis} />
                    )}

                    {pronunciationText ? (
                      <div
                        className="word-popover-pronunciation"
                        aria-label="Prononciation"
                      >
                        {pronunciationText}
                      </div>
                    ) : null}

                    {checking ? (
                      <div className="word-popover-checking" role="status">
                        <Loader2 size={13} className="spin" />
                        <span>Recherche dans votre collection…</span>
                      </div>
                    ) : meaning?.english ? (
                      <div className="word-popover-translation" lang="en">
                        {meaning.english}
                      </div>
                    ) : !meaning && !checking ? (
                      <div className="word-popover-empty-card">
                        <p className="word-popover-empty-lead">
                          {matches.length
                            ? "Plusieurs sens dans votre collection"
                            : "Pas encore dans votre dictionnaire"}
                        </p>
                        <p className="word-popover-empty-sub">
                          {matches.length
                            ? "Sélectionnez le sens adéquat ci-dessous."
                            : "Cliquez sur Ajouter pour préparer la fiche complète."}
                        </p>
                      </div>
                    ) : null}

                    {meaning?.definitionFrench && (
                      <div className="word-popover-definition">
                        <p>{meaning.definitionFrench}</p>
                      </div>
                    )}

                    {quickTranslation && (
                      <div className="word-popover-quick-tr">
                        <span className="quick-tr-tag">Traduction rapide</span>
                        <strong lang="en">{quickTranslation}</strong>
                      </div>
                    )}
                  </div>
                </div>

                <div className="tutor-word-actions">
                  {language === "fr" && (
                    <WordContextHelp
                      key={`${menu.word}:${menu.context || contextText || text}`}
                      word={menu.word}
                      sentence={sentenceContext(
                        menu.context || contextText || text,
                        menu.word,
                      ).slice(0, 4000)}
                      provider={provider}
                    />
                  )}
                  {matches.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="word-menu-match-button"
                      onClick={() => {
                        setMeaning(item);
                        setMatches([]);
                      }}
                    >
                      <BookOpen size={13} />
                      <span>
                        {item.french} · {item.partOfSpeech} · {item.english}
                      </span>
                    </button>
                  ))}

                  <button
                    type="button"
                    disabled={language === "en" && !meaning?.french}
                    onClick={() =>
                      void playFrenchAudio(meaning?.french || menu.word)
                    }
                  >
                    <Volume2 size={14} />
                    Écouter
                  </button>
                  <button
                    type="button"
                    onClick={() => void translate(menu.word)}
                  >
                    <Languages size={14} />
                    Traduire
                  </button>
                  <button type="button" onClick={() => askTutor(menu.word)}>
                    <BotMessageSquare size={14} />
                    Expliquer
                  </button>
                  <button
                    type="button"
                    onClick={() => askTutor(menu.word, true)}
                  >
                    <Sparkles size={14} />
                    Exemples
                  </button>

                  {meaning?.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setCardOpen(true);
                          setMenu(null);
                        }}
                      >
                        <BookOpen size={14} />
                        Ouvrir la fiche
                      </button>
                      {showVocabularyLink ? (
                        <Link
                          href={`/vocabulary?mode=dictionary&view=collection&open=${encodeURIComponent(
                            meaning.id,
                          )}`}
                        >
                          <ExternalLink size={14} />
                          Consulter la fiche
                        </Link>
                      ) : (
                        <Link
                          href="/tutor"
                          onClick={() =>
                            localStorage.setItem(
                              "frenchprep:tutor-draft",
                              `Explique-moi « ${menu.word} » en détail.`,
                            )
                          }
                        >
                          <ExternalLink size={14} />
                          Tuteur complet
                        </Link>
                      )}
                      {showVocabularyLink && (
                        <Link
                          className="word-menu-full-span"
                          href="/tutor"
                          onClick={() =>
                            localStorage.setItem(
                              "frenchprep:tutor-draft",
                              `Explique-moi « ${menu.word} » en détail.`,
                            )
                          }
                        >
                          <ExternalLink size={14} />
                          Tuteur complet
                        </Link>
                      )}
                    </>
                  ) : (
                    <>
                      {matches.length === 0 &&
                        (language === "fr" || !!meaning?.french) && (
                          <WordCollectionAction
                            key={menu.word}
                            word={meaning?.french || menu.word}
                            context={sentenceContext(
                              menu.context || contextText || text,
                              menu.word,
                            )}
                            existing={false}
                            disabled={checking}
                            onAdd={onAddToVocabulary}
                            onBusyChange={setIsAddingWord}
                            onErrorChange={setAddWordError}
                            onQueued={() => setMenu(null)}
                            onSaved={(saved) => {
                              setMeaning(saved);
                              setCardOpen(true);
                              setMenu(null);
                            }}
                          />
                        )}
                      <Link
                        href="/tutor"
                        onClick={() =>
                          localStorage.setItem(
                            "frenchprep:tutor-draft",
                            `Explique-moi « ${menu.word} » en détail.`,
                          )
                        }
                      >
                        <ExternalLink size={14} />
                        Tuteur complet
                      </Link>
                    </>
                  )}
                </div>

                {isAddingWord && (
                  <div
                    className="word-collection-feedback-banner"
                    role="status"
                  >
                    <Loader2 size={13} className="spin" />
                    <span>
                      Préparation et enregistrement de la fiche… Le résultat
                      s’ouvrira ici.
                    </span>
                  </div>
                )}
                {addWordError && (
                  <div className="word-collection-error-banner" role="alert">
                    <ErrorMessage message={addWordError} />
                  </div>
                )}
              </>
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
