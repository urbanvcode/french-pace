// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import ControlButton, {
  ControlGroup,
  ControlLink,
} from "@/components/ui/ControlButton";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  AiIcon,
  BackIcon,
  CloseIcon,
  ComprehensionIcon,
  ConnectorIcon,
  ConstructionIcon,
  DisclosureIcon,
  ExpressionIcon,
  ListenIcon,
  LoadingIcon,
  NewsIcon,
  PauseIcon,
  PlayIcon,
  RefreshIcon,
  SaveIcon,
  SaveWordIcon,
  SavedWordIcon,
  SelectedIcon,
  SourceAudioIcon,
  SourceIcon,
  VerbIcon,
  VideoIcon,
  WarningIcon,
  WordIcon,
  iconSize,
} from "@/components/ui/icons";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import {
  EasyNewsCategoryIcon,
  easyNewsCategoryStyle,
} from "@/components/easy-news/EasyNewsCategory";
import Badge from "@/components/ui/Badge";
import Dialog from "@/components/ui/Dialog";
import PageWash from "@/components/ui/PageWash";
import SoundBars from "@/components/ui/SoundBars";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import TooltipButton from "@/components/ui/TooltipButton";
import { useSideGlide } from "@/lib/use-glide";
import NewsQuiz from "./NewsQuiz";
import { readNewsAnswers } from "./news-quiz";
import { ErrorMessage, ManualExchange, post } from "@/components/ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import n from "./EasyNewsStudy.module.css";
import {
  getKaraokeProgress,
  KaraokeProgress,
  pauseFrenchAudio,
  playFrenchSequence,
  resumeFrenchAudio,
  splitTextForTts,
  stopFrenchAudio,
  subscribeKaraokeState,
} from "@/lib/audioSettings";
import { useTrackedAudio } from "@/lib/now-playing";
import { cleanEasyNewsArticleText } from "@/lib/easy-news-shared";
import type { EasyNewsStudyPack } from "@/lib/easy-news";
import { ReportFailureButton } from "@/components/ui/ProblemReport";

type AnalysisTab =
  "words" | "verbs" | "grammar" | "connectors" | "phrases" | "questions";
type NewsStoryView = {
  id: string;
  sourceName: string;
  sourceUrl: string;
  title: string;
  imageUrl: string | null;
  videoUrl: string | null;
  publishedAt: string | null;
  category: string;
  excerpt: string;
  rawText: string;
  audioUrl: string | null;
  completedAt: string | null;
  quizScore: number | null;
  quizTotal: number | null;
  answersJson: string;
  packs: { cefrLevel: string; contentJson: string }[];
};

function dateLabel(value: string | null) {
  return value
    ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(
        new Date(value),
      )
    : "Date non précisée";
}

function sourceVersionLabel(version: "original" | "easy" | "both") {
  if (version === "both") return "Les deux versions";
  return version === "easy" ? "Français facile" : "Original";
}

function spokenWordCount(text: string) {
  return text.match(/[a-zA-ZÀ-ÿ0-9]+(?:[-'’][a-zA-ZÀ-ÿ0-9]+)*/g)?.length || 0;
}

type ReaderVersion = "easy" | "source";
type ReaderSpeechChunk = {
  mode: ReaderVersion;
  text: string;
  startWord: number;
};

function InteractiveFrench({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  return (
    <InteractiveText
      text={text}
      className={className}
      showKeywordLevelBadge={false}
      showNumberBadge={false}
    />
  );
}

export default function EasyNewsStudy({ story }: { story: NewsStoryView }) {
  const { provider, ready } = useAIProvider();
  const [analysisTab, setAnalysisTab] = useState<AnalysisTab>("words");
  // The tools wait on the rail until one is chosen: the text leads alone (12.17, « Le bureau »).
  const [panelOpen, setPanelOpen] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);
  const readerCard = useRef<HTMLElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  useSideGlide([readerCard, railRef], panelOpen ? analysisTab : null);
  const [readerMode, setReaderMode] = useState<"easy" | "source">("easy");
  const [readerAudioMode, setReaderAudioMode] = useState<ReaderVersion | null>(
    null,
  );
  const [readerAudioPaused, setReaderAudioPaused] = useState(false);
  const [readerSpeechChunk, setReaderSpeechChunk] =
    useState<ReaderSpeechChunk | null>(null);
  const [karaokeProgress, setKaraokeProgress] =
    useState<KaraokeProgress | null>(() => getKaraokeProgress());
  const readerAudioRun = useRef(0);
  const [pack, setPack] = useState<EasyNewsStudyPack | null>(null);
  const [explanation, setExplanation] = useState("");
  const [explanationPrompt, setExplanationPrompt] = useState("");
  const [manualExplanation, setManualExplanation] = useState("");
  const [sourceText, setSourceText] = useState(
    cleanEasyNewsArticleText(story.rawText || story.excerpt),
  );
  const [audioUrl, setAudioUrl] = useState(story.audioUrl);
  const publisherAudioRef = useRef<HTMLAudioElement>(null);
  const [playingPublisherAudio, setPlayingPublisherAudio] = useState(false);
  const [imageUrl, setImageUrl] = useState(story.imageUrl);
  const [videoUrl, setVideoUrl] = useState(story.videoUrl);
  const [sourceReady, setSourceReady] = useState(
    story.rawText.trim().length >= 180,
  );
  const [sourceWarning, setSourceWarning] = useState("");
  const [loadingSource, setLoadingSource] = useState(
    story.rawText.trim().length < 180,
  );
  const [loadingExplanation, setLoadingExplanation] = useState(false);
  const [loadingAnalysis, setLoadingAnalysis] = useState(false);
  const [analysisPrompt, setAnalysisPrompt] = useState("");
  const [manualAnalysis, setManualAnalysis] = useState("");
  const [savingWord, setSavingWord] = useState("");
  const [savedNewsWords, setSavedNewsWords] = useState<Record<string, boolean>>(
    {},
  );
  const [wordCardPrompt, setWordCardPrompt] = useState("");
  const [wordCardResponse, setWordCardResponse] = useState("");
  const [pendingWordCard, setPendingWordCard] = useState<
    EasyNewsStudyPack["keyVocabulary"][number] | null
  >(null);
  const [answers] = useState(() => readNewsAnswers(story.answersJson));
  const [error, setError] = useState("");
  const [analysisError, setAnalysisError] = useState("");
  const [explanationError, setExplanationError] = useState("");
  const [notice, setNotice] = useState("");
  const explanationStarted = useRef(false);
  const analysisStarted = useRef("");

  useEffect(() => subscribeKaraokeState(setKaraokeProgress), []);

  useEffect(() => {
    if (
      readerAudioMode !== readerMode ||
      !karaokeProgress?.playing ||
      typeof window === "undefined"
    )
      return;
    const frame = window.requestAnimationFrame(() => {
      const activeWord = document.querySelector<HTMLElement>(
        ".easy-news-transcript [data-active-karaoke='true']",
      );
      if (!activeWord) return;
      const rect = activeWord.getBoundingClientRect();
      if (rect.top < 110 || rect.bottom > window.innerHeight - 90) {
        activeWord.scrollIntoView({ block: "center", behavior: "smooth" });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [karaokeProgress, readerAudioMode, readerMode]);

  const requestExplanation = useCallback(
    async (responseOverride?: string) => {
      if (!sourceReady || sourceText.trim().length < 180) return;
      setLoadingExplanation(true);
      setExplanationError("");
      setNotice("");
      try {
        const result = await post<{
          prompt?: string;
          text?: string;
          cached?: boolean;
        }>(`/api/easy-news/${encodeURIComponent(story.id)}/simplification`, {
          provider,
          response: responseOverride || undefined,
        });
        if (result.prompt) {
          setExplanationPrompt(result.prompt);
          return;
        }
        if (result.text) {
          setExplanation(result.text);
          setExplanationPrompt("");
          setManualExplanation("");
          setNotice(
            result.cached
              ? "Votre texte expliqué est enregistré."
              : "L’article complet est expliqué en français facile.",
          );
        }
      } catch (cause) {
        setExplanationError(
          cause instanceof Error
            ? cause.message
            : "L’article n’a pas pu être expliqué.",
        );
      } finally {
        setLoadingExplanation(false);
      }
    },
    [provider, sourceReady, sourceText, story.id],
  );

  useEffect(() => {
    if (
      !ready ||
      loadingSource ||
      !sourceReady ||
      explanation ||
      explanationPrompt ||
      explanationStarted.current
    )
      return;
    explanationStarted.current = true;
    void requestExplanation();
  }, [
    ready,
    loadingSource,
    sourceReady,
    explanation,
    explanationPrompt,
    requestExplanation,
  ]);

  const loadSource = useCallback(async () => {
    if (cleanEasyNewsArticleText(story.rawText).trim().length >= 180) return;
    setLoadingSource(true);
    setSourceWarning("");
    try {
      const response = await fetch(
        `/api/easy-news/${encodeURIComponent(story.id)}`,
      );
      const result = await response.json();
      if (!response.ok)
        throw new Error(
          result.error || "Le texte source n’a pas pu être chargé.",
        );
      const cleaned = cleanEasyNewsArticleText(result.story?.rawText || "");
      if (cleaned) setSourceText(cleaned);
      if (result.story?.audioUrl) setAudioUrl(result.story.audioUrl);
      if (result.story?.imageUrl) setImageUrl(result.story.imageUrl);
      if (result.story?.videoUrl) setVideoUrl(result.story.videoUrl);
      const available = !!result.textAvailable && cleaned.length >= 180;
      setSourceReady(available);
      if (!available)
        setSourceWarning(
          result.warning || "Le texte complet n’est pas disponible.",
        );
    } catch (cause) {
      setSourceWarning(
        cause instanceof Error
          ? cause.message
          : "Le texte complet n’a pas pu être chargé.",
      );
    } finally {
      setLoadingSource(false);
    }
  }, [story.id, story.rawText]);

  useEffect(() => {
    if (story.rawText.trim().length < 180) void loadSource();
  }, [loadSource, story.rawText]);

  const paragraphs = useMemo(
    () =>
      sourceText
        .split(/\n\s*\n+/)
        .map((text) => text.trim())
        .filter(Boolean),
    [sourceText],
  );
  const explanationParagraphs = useMemo(
    () =>
      explanation
        .split(/\n\s*\n+/)
        .map((text) => text.trim())
        .filter(Boolean),
    [explanation],
  );
  const connectorItems = useMemo(
    () =>
      (pack?.connectors || []).map((item, index) => ({
        id: `connector-${index}`,
        connector: item.connector,
        category: item.category,
        explanation: item.explanation,
        cefrLevel: item.cefrLevel,
        sourceVersion: item.sourceVersion,
      })),
    [pack],
  );
  const keywordItems = useMemo(() => {
    if (!pack) return [];
    const words = pack.keyVocabulary.map((item, index) => ({
      id: `word-${index}`,
      french: item.french,
      english: item.english,
      definitionFrench: item.definitionFrench,
      partOfSpeech: item.partOfSpeech,
      cefrLevel: item.cefrLevel,
      sourceVersion: item.sourceVersion,
    }));
    const verbs = (pack.verbs || []).map((item, index) => ({
      id: `verb-${index}`,
      french: item.verb,
      definitionFrench: item.explanation,
      partOfSpeech: `verbe · ${item.tense}`,
      cefrLevel: item.cefrLevel,
      sourceVersion: item.sourceVersion,
    }));
    const phrases = pack.keyPhrases.map((item, index) => ({
      id: `phrase-${index}`,
      french: item.phrase,
      definitionFrench: item.explanation,
      partOfSpeech: "locution",
      cefrLevel: item.cefrLevel,
      sourceVersion: item.sourceVersion,
    }));
    const grammarExamples = pack.grammarPoints.map((item, index) => ({
      id: `grammar-${index}`,
      french: item.highlight,
      definitionFrench: `${item.point} : ${item.explanation}`,
      partOfSpeech: "grammaire",
      cefrLevel: item.cefrLevel,
      sourceVersion: item.sourceVersion,
    }));
    return [...words, ...verbs, ...phrases, ...grammarExamples];
  }, [pack]);
  const activeConnectorItems = useMemo(
    () =>
      connectorItems.filter(
        (item) =>
          item.sourceVersion === "both" ||
          item.sourceVersion === (readerMode === "easy" ? "easy" : "original"),
      ),
    [connectorItems, readerMode],
  );
  const activeKeywordItems = useMemo(
    () =>
      keywordItems.filter(
        (item) =>
          item.sourceVersion === "both" ||
          item.sourceVersion === (readerMode === "easy" ? "easy" : "original"),
      ),
    [keywordItems, readerMode],
  );

  const prepareAnalysis = useCallback(
    async (responseOverride?: string) => {
      setLoadingAnalysis(true);
      setAnalysisError("");
      setNotice("");
      try {
        const result = await post<{
          prompt?: string;
          pack?: EasyNewsStudyPack;
          cached?: boolean;
        }>(`/api/easy-news/${encodeURIComponent(story.id)}/study-pack`, {
          provider,
          response: responseOverride || undefined,
        });
        if (result.prompt) {
          setAnalysisPrompt(result.prompt);
          return;
        }
        if (result.pack) {
          setPack(result.pack);
          setAnalysisPrompt("");
          setManualAnalysis("");
          setNotice(
            result.cached
              ? "Analyse chargée depuis vos actualités enregistrées."
              : "Analyse complète enregistrée pour cet article.",
          );
        }
      } catch (cause) {
        setAnalysisError(
          cause instanceof Error
            ? cause.message
            : "L’analyse n’a pas pu être créée.",
        );
      } finally {
        setLoadingAnalysis(false);
      }
    },
    [provider, story.id],
  );

  useEffect(() => {
    if (
      !ready ||
      loadingSource ||
      !sourceReady ||
      sourceText.trim().length < 180 ||
      !explanation.trim() ||
      pack ||
      analysisPrompt ||
      loadingAnalysis
    )
      return;
    const requestKey = story.id;
    if (analysisStarted.current === requestKey) return;
    analysisStarted.current = requestKey;
    void prepareAnalysis();
  }, [
    analysisPrompt,
    explanation,
    loadingAnalysis,
    loadingSource,
    pack,
    prepareAnalysis,
    ready,
    sourceReady,
    sourceText,
    story.id,
  ]);

  async function addVocabulary(
    item: EasyNewsStudyPack["keyVocabulary"][number],
    responseOverride?: string,
  ) {
    setSavingWord(item.french);
    setError("");
    setNotice("");
    try {
      const result = await post<{
        prompt?: string;
        word?: { id: string; french: string };
      }>("/api/vocabulary/search", {
        query: item.french,
        provider,
        partOfSpeech: item.partOfSpeech,
        requireFullDetails: true,
        contextSentence: item.context,
        tags: ["easy-news", story.category],
        response: responseOverride || undefined,
      });
      if (result.prompt) {
        setPendingWordCard(item);
        setWordCardPrompt(result.prompt);
        setWordCardResponse("");
        setNotice(
          `Une fiche complète pour « ${item.french} » attend la réponse de votre assistant IA.`,
        );
        return;
      }
      if (!result.word?.id)
        throw new Error("La fiche complète n’a pas été enregistrée.");
      setPendingWordCard(null);
      setWordCardPrompt("");
      setWordCardResponse("");
      setSavedNewsWords((current) => ({ ...current, [item.french]: true }));
      setNotice(`Fiche complète créée pour « ${item.french} ».`);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Impossible d’ajouter ce mot.",
      );
    } finally {
      setSavingWord("");
    }
  }

  function clearReaderAudio() {
    setReaderAudioMode(null);
    setReaderAudioPaused(false);
    setReaderSpeechChunk(null);
  }

  async function listen(text: string, mode: ReaderVersion) {
    if (readerAudioMode === mode) {
      if (readerAudioPaused) resumeFrenchAudio();
      else pauseFrenchAudio();
      return;
    }

    setError("");
    if (readerAudioMode) stopFrenchAudio();
    const run = ++readerAudioRun.current;
    setReaderAudioMode(mode);
    setReaderAudioPaused(false);
    try {
      const chunks = splitTextForTts(text, 2500);
      await playFrenchSequence(chunks, {
        source: { title: story.title },
        customSettings: { language: "fr" },
        onClip: (index, chunk) => {
          if (run !== readerAudioRun.current) return;
          const startWord = chunks
            .slice(0, index)
            .reduce((count, part) => count + spokenWordCount(part), 0);
          setReaderSpeechChunk({ mode, text: chunk, startWord });
        },
        onStart: () => setReaderAudioPaused(false),
        onPause: () => setReaderAudioPaused(true),
        onStop: () => {
          if (run !== readerAudioRun.current) return;
          readerAudioRun.current += 1;
          clearReaderAudio();
        },
      });
      if (run === readerAudioRun.current) clearReaderAudio();
    } catch (cause) {
      if (run !== readerAudioRun.current) return;
      clearReaderAudio();
      setError(
        cause instanceof Error ? cause.message : "Lecture audio impossible.",
      );
    }
  }

  function karaokePropsForParagraph(
    paragraphsToRead: string[],
    paragraphIndex: number,
    mode: ReaderVersion,
  ) {
    if (
      !readerSpeechChunk ||
      !karaokeProgress ||
      readerSpeechChunk.mode !== mode ||
      readerMode !== mode ||
      karaokeProgress.text !== readerSpeechChunk.text
    ) {
      return { activeWordIndex: null, isKaraokeActive: false };
    }
    const paragraphStart = paragraphsToRead
      .slice(0, paragraphIndex)
      .reduce((count, paragraph) => count + spokenWordCount(paragraph), 0);
    const activeWordIndex =
      readerSpeechChunk.startWord + karaokeProgress.wordIndex;
    const paragraphEnd =
      paragraphStart + spokenWordCount(paragraphsToRead[paragraphIndex] || "");
    const isKaraokeActive =
      activeWordIndex >= paragraphStart && activeWordIndex < paragraphEnd;
    return {
      activeWordIndex: isKaraokeActive
        ? activeWordIndex - paragraphStart
        : null,
      isKaraokeActive,
    };
  }

  useTrackedAudio(publisherAudioRef, audioUrl, {
    title: story.title,
    hideText: true,
    play: () => {
      void publisherAudioRef.current?.play().then(
        () => setPlayingPublisherAudio(true),
        () => {},
      );
    },
    pause: () => {
      publisherAudioRef.current?.pause();
      setPlayingPublisherAudio(false);
    },
  });

  function togglePublisherAudio() {
    const audio = publisherAudioRef.current;
    if (!audio) return;
    if (audio.paused) {
      void audio.play().then(
        () => setPlayingPublisherAudio(true),
        (cause: unknown) =>
          setError(
            cause instanceof Error
              ? cause.message
              : "Lecture audio impossible.",
          ),
      );
      return;
    }
    audio.pause();
    audio.currentTime = 0;
    setPlayingPublisherAudio(false);
  }

  function selectReaderMode(mode: ReaderVersion) {
    if (readerAudioMode) stopFrenchAudio();
    setReaderMode(mode);
  }

  const verbs = pack?.verbs || [];
  const grammarPoints = pack?.grammarPoints || [];
  const wordEntries = (pack?.keyVocabulary || []).filter(
    (item) => !/verbe/i.test(item.partOfSpeech),
  );
  const tools: {
    id: AnalysisTab;
    label: string;
    note: string;
    icon: ReactNode;
    count: number;
  }[] = [
    {
      id: "words",
      label: "Mots",
      note: "Les mots utiles du texte",
      icon: <WordIcon size={iconSize.md} />,
      count: wordEntries.length,
    },
    {
      id: "verbs",
      label: "Verbes",
      note: "Les verbes et leurs temps",
      icon: <VerbIcon size={iconSize.md} />,
      count: verbs.length,
    },
    {
      id: "grammar",
      label: "Grammaire",
      note: "Les structures à remarquer",
      icon: <ConstructionIcon size={iconSize.md} />,
      count: grammarPoints.length,
    },
    {
      id: "connectors",
      label: "Connecteurs",
      note: "Comment le texte s’enchaîne",
      icon: <ConnectorIcon size={iconSize.md} />,
      count: pack?.connectors.length || 0,
    },
    {
      id: "phrases",
      label: "Locutions",
      note: "Les expressions toutes faites",
      icon: <ExpressionIcon size={iconSize.md} />,
      count: pack?.keyPhrases.length || 0,
    },
    {
      id: "questions",
      label: "Questions",
      note: "Vérifier votre compréhension",
      icon: <ComprehensionIcon size={iconSize.md} />,
      count: pack?.questions.length || 0,
    },
  ];
  const activeTool = panelOpen
    ? tools.find((tool) => tool.id === analysisTab)
    : undefined;
  const readerListening = readerAudioMode === readerMode;

  function chooseTool(id: AnalysisTab) {
    if (panelOpen && analysisTab === id) setPanelOpen(false);
    else {
      setAnalysisTab(id);
      setPanelOpen(true);
    }
  }

  function rows(): ToolRowData[] {
    if (!pack) return [];
    if (analysisTab === "words")
      return wordEntries.map((item) => ({
        id: item.french,
        term: item.french,
        level: item.cefrLevel,
        kind: `${item.partOfSpeech} · ${item.english}`,
        version: sourceVersionLabel(item.sourceVersion),
        line: item.definitionFrench,
        quote: item.context,
        action: (
          <ControlButton
            variant="icon"
            tinted={!savedNewsWords[item.french]}
            className={n.saveWord}
            tooltip={
              savedNewsWords[item.french]
                ? `Fiche complète créée pour ${item.french}`
                : `Créer une fiche complète pour ${item.french}`
            }
            disabled={
              savingWord === item.french ||
              !!savedNewsWords[item.french] ||
              !ready
            }
            onClick={() => void addVocabulary(item)}
          >
            {savingWord === item.french ? (
              <LoadingIcon size={iconSize.sm} className="spin" />
            ) : savedNewsWords[item.french] ? (
              <SavedWordIcon size={iconSize.md} />
            ) : (
              <SaveWordIcon size={iconSize.md} />
            )}
          </ControlButton>
        ),
      }));
    if (analysisTab === "verbs")
      return verbs.map((item, index) => ({
        id: `${item.verb}-${index}`,
        term: item.verb,
        level: item.cefrLevel,
        kind: item.tense,
        version: sourceVersionLabel(item.sourceVersion),
        line: item.explanation,
        quote: item.quote,
      }));
    if (analysisTab === "grammar")
      return grammarPoints.map((item, index) => ({
        id: `${item.point}-${index}`,
        term: item.point,
        level: item.cefrLevel,
        kind: "Grammaire",
        version: sourceVersionLabel(item.sourceVersion),
        line: item.explanation,
        quote: item.quote,
      }));
    if (analysisTab === "connectors")
      return pack.connectors.map((item, index) => ({
        id: `${item.connector}-${index}`,
        term: item.connector,
        level: item.cefrLevel,
        kind: item.category,
        version: sourceVersionLabel(item.sourceVersion),
        line: item.explanation,
        quote: item.quote,
      }));
    if (analysisTab === "phrases")
      return pack.keyPhrases.map((item) => ({
        id: item.phrase,
        term: item.phrase,
        level: item.cefrLevel,
        kind: "Locution",
        version: sourceVersionLabel(item.sourceVersion),
        line: item.explanation,
      }));
    return [];
  }

  const emptyLine: Record<AnalysisTab, string> = {
    words: "Aucun mot repéré dans cet article.",
    verbs: "Aucun verbe repéré dans cet article.",
    grammar: "Aucun point de grammaire repéré dans cet article.",
    connectors: "Aucun connecteur repéré dans cet article.",
    phrases: "Aucune locution repérée dans cet article.",
    questions: "Aucune question pour cet article.",
  };

  return formatQuotedNodes(
    <div
      className={n.page}
      style={easyNewsCategoryStyle(story.category)}
      data-screen="easy-news"
    >
      <PageWash />
      <header className={`${n.head} ${imageUrl ? "" : n.headPlain}`}>
        {imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imageUrl}
            alt={`Image de l’article : ${story.title}`}
            className={n.banner}
            decoding="async"
          />
        )}
        <div className={n.headTop}>
          <ControlLink href="/easy-news" icon={<BackIcon size={iconSize.sm} />}>
            Toutes les actualités
          </ControlLink>
        </div>
        <Surface
          material="panel"
          padding="none"
          className={`${n.headPanel} motion-enter`}
        >
          <span className={n.rubric}>
            <EasyNewsCategoryIcon
              category={story.category}
              size={iconSize.sm}
            />
            {story.category}
            <span className={n.headMeta}>
              {story.sourceName} · {dateLabel(story.publishedAt)}
            </span>
          </span>
          <h1>
            <InteractiveFrench text={story.title} />
          </h1>
          <div className={n.headActions}>
            <ControlLink
              href={story.sourceUrl}
              target="_blank"
              rel="noreferrer"
              icon={<SourceIcon size={iconSize.sm} />}
            >
              Lire la source originale
            </ControlLink>
            {videoUrl && (
              <ControlButton
                size="row"
                icon={<VideoIcon size={iconSize.md} />}
                onClick={() => setVideoOpen(true)}
              >
                Regarder la vidéo
              </ControlButton>
            )}
            {story.completedAt && (
              <span className={n.studied}>
                <SelectedIcon size={iconSize.sm} aria-hidden="true" /> Étudié
              </span>
            )}
          </div>
        </Surface>
      </header>
      {sourceWarning && (
        <p className={n.notice} role="status">
          <WarningIcon size={iconSize.sm} aria-hidden="true" />
          <span>{sourceWarning}</span>
          <ControlButton
            size="row"
            variant="quiet"
            icon={
              loadingSource ? (
                <LoadingIcon size={iconSize.md} className="spin" />
              ) : (
                <RefreshIcon size={iconSize.md} />
              )
            }
            onClick={() => void loadSource()}
            disabled={loadingSource}
          >
            {loadingSource ? "Chargement…" : "Réessayer"}
          </ControlButton>
        </p>
      )}
      <div className={`${n.desk} ${activeTool ? n.deskOpen : ""}`}>
        <Surface
          as="main"
          material="panel"
          padding="none"
          className={n.reader}
          ref={readerCard}
        >
          <div className={n.readingBar}>
            <ControlGroup aria-label="Audio de l’article">
              <ControlButton
                variant="icon"
                tinted={readerListening}
                className={`${n.toned} easy-news-tts-button ${readerListening ? "active" : ""}`}
                tooltip={
                  readerListening
                    ? readerAudioPaused
                      ? "Reprendre la lecture de cette version"
                      : "Mettre en pause la lecture de cette version"
                    : readerMode === "easy"
                      ? "Écouter l’article en français facile"
                      : "Écouter le texte original"
                }
                aria-pressed={readerListening}
                disabled={
                  readerMode === "easy"
                    ? !explanation.trim()
                    : !sourceReady || !sourceText.trim()
                }
                onClick={() =>
                  void listen(
                    readerMode === "easy" ? explanation : sourceText,
                    readerMode,
                  )
                }
              >
                {readerListening && !readerAudioPaused ? (
                  <PauseIcon size={iconSize.md} />
                ) : readerListening ? (
                  <PlayIcon size={iconSize.md} />
                ) : (
                  <ListenIcon size={iconSize.md} />
                )}
              </ControlButton>
              {audioUrl && (
                <>
                  <audio
                    ref={publisherAudioRef}
                    src={audioUrl}
                    preload="none"
                    onEnded={() => setPlayingPublisherAudio(false)}
                  />
                  <ControlButton
                    variant="icon"
                    tooltip={
                      playingPublisherAudio
                        ? "Arrêter l’audio original"
                        : "Écouter l’audio original"
                    }
                    aria-pressed={playingPublisherAudio}
                    onClick={togglePublisherAudio}
                  >
                    <SourceAudioIcon size={iconSize.md} />
                  </ControlButton>
                </>
              )}
            </ControlGroup>
            {readerListening && !readerAudioPaused && (
              <span className={n.listening}>
                <SoundBars />
              </span>
            )}
            <Tabs
              label="Version de l’article"
              size="row"
              value={readerMode}
              onChange={selectReaderMode}
              items={[
                { id: "easy", label: "Français facile" },
                {
                  id: "source",
                  label: "Original",
                  disabled: loadingSource && !sourceReady,
                },
              ]}
            />
          </div>
          <div className={n.reading} lang="fr">
            {readerMode === "easy" ? (
              explanationParagraphs.length ? (
                explanationParagraphs.map((paragraph, index) => (
                  <p key={`${index}-${paragraph.slice(0, 28)}`}>
                    <InteractiveText
                      text={paragraph}
                      connectors={activeConnectorItems}
                      highlightConnectors
                      keyWords={activeKeywordItems}
                      highlightKeyWords
                      {...karaokePropsForParagraph(
                        explanationParagraphs,
                        index,
                        "easy",
                      )}
                    />
                  </p>
                ))
              ) : explanationPrompt ? (
                <div className={n.manual}>
                  <p className={n.quiet}>
                    Copiez cette demande dans votre assistant IA, puis collez sa
                    réponse. Demandez bien une explication complète en plusieurs
                    paragraphes.
                  </p>
                  <ManualExchange
                    prompt={explanationPrompt}
                    response={manualExplanation}
                    setResponse={setManualExplanation}
                    placeholder="Collez ici l’article expliqué en plusieurs paragraphes…"
                  />
                  <ControlButton
                    variant="primary"
                    size="row"
                    disabled={loadingExplanation || !manualExplanation.trim()}
                    icon={
                      loadingExplanation ? (
                        <LoadingIcon size={iconSize.md} className="spin" />
                      ) : (
                        <SaveIcon size={iconSize.md} />
                      )
                    }
                    onClick={() => void requestExplanation(manualExplanation)}
                  >
                    {loadingExplanation
                      ? "Validation…"
                      : "Enregistrer l’explication"}
                  </ControlButton>
                </div>
              ) : (
                <div className={n.waiting} role="status">
                  {loadingExplanation || loadingSource ? (
                    <>
                      <LoadingIcon
                        size={iconSize.lg}
                        className="spin"
                        aria-hidden="true"
                      />
                      <span>
                        L’article complet est expliqué en français facile…
                      </span>
                    </>
                  ) : (
                    <>
                      <NewsIcon size={iconSize.lg} aria-hidden="true" />
                      <span>L’explication complète sera affichée ici.</span>
                      <ControlButton
                        size="row"
                        disabled={!ready || !sourceReady}
                        icon={<AiIcon size={iconSize.md} />}
                        onClick={() => {
                          explanationStarted.current = true;
                          void requestExplanation();
                        }}
                      >
                        Réessayer
                      </ControlButton>
                    </>
                  )}
                </div>
              )
            ) : loadingSource && !sourceReady ? (
              <div className={n.waiting} role="status">
                <LoadingIcon
                  size={iconSize.lg}
                  className="spin"
                  aria-hidden="true"
                />
                <span>Chargement du texte de la source…</span>
              </div>
            ) : paragraphs.length ? (
              paragraphs.map((paragraph, index) => (
                <p
                  key={`${index}-${paragraph.slice(0, 24)}`}
                  className={n.numbered}
                >
                  <span className={n.number} aria-hidden="true">
                    {index + 1}
                  </span>
                  <InteractiveText
                    text={paragraph}
                    connectors={activeConnectorItems}
                    highlightConnectors
                    keyWords={activeKeywordItems}
                    highlightKeyWords
                    {...karaokePropsForParagraph(paragraphs, index, "source")}
                  />
                </p>
              ))
            ) : (
              <div className={n.waiting}>
                <NewsIcon size={iconSize.lg} aria-hidden="true" />
                <span>
                  Le texte de cet article n’est pas encore disponible.
                </span>
                <ControlLink
                  href={story.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  icon={<SourceIcon size={iconSize.sm} />}
                >
                  Ouvrir la source originale
                </ControlLink>
              </div>
            )}
            {readerMode === "easy" && explanationError && (
              <div className={n.inlineError}>
                <ErrorMessage message={explanationError} report="News: explanation" />
                <ControlButton
                  size="row"
                  disabled={loadingExplanation || !ready}
                  icon={
                    loadingExplanation ? (
                      <LoadingIcon size={iconSize.md} className="spin" />
                    ) : (
                      <RefreshIcon size={iconSize.md} />
                    )
                  }
                  onClick={() => {
                    explanationStarted.current = true;
                    void requestExplanation();
                  }}
                >
                  {loadingExplanation
                    ? "Nouvel essai…"
                    : "Réessayer l’explication"}
                </ControlButton>
              </div>
            )}
          </div>
          <footer className={n.readerFoot}>
            <span>
              Source :{" "}
              <a href={story.sourceUrl} target="_blank" rel="noreferrer">
                {story.sourceName}
              </a>
            </span>
            {pack && (
              <ControlButton
                size="row"
                tinted
                className={n.toned}
                icon={<ComprehensionIcon size={iconSize.md} />}
                onClick={() => chooseTool("questions")}
              >
                Vérifier ma compréhension
              </ControlButton>
            )}
          </footer>
        </Surface>
        <ControlGroup className={n.rail} ref={railRef} role="toolbar" aria-label="Outils de l’article" aria-orientation="vertical">
          {tools.map((tool) => (
            <ControlButton
              variant="icon"
              key={tool.id}
              tooltip={pack ? `${tool.label} · ${tool.count}` : tool.label}
              aria-label={`${tool.label}${pack ? `, ${tool.count}` : ""}`}
              aria-pressed={!!activeTool && analysisTab === tool.id}
              tinted={!!activeTool && analysisTab === tool.id}
              className={n.railButton}
              onClick={() => chooseTool(tool.id)}
            >
              {!pack && loadingAnalysis && tool.id === "words" ? (
                <LoadingIcon size={iconSize.md} className="spin" />
              ) : (
                tool.icon
              )}
            </ControlButton>
          ))}
        </ControlGroup>
        {activeTool && (
          <Surface
            as="aside"
            material="panel"
            padding="none"
            className={`${n.panel} motion-fade-in`}
            aria-label={activeTool.label}
          >
            <header className={n.panelHead}>
              <span className={n.panelMark}>{activeTool.icon}</span>
              <span className={n.panelTitles}>
                <strong>
                  {activeTool.label}{" "}
                  {pack && <span className={n.count}>{activeTool.count}</span>}
                </strong>
                <span>{activeTool.note}</span>
              </span>
              <ControlButton
                variant="icon"
                tooltip="Fermer le panneau"
                onClick={() => setPanelOpen(false)}
              >
                <CloseIcon size={iconSize.md} />
              </ControlButton>
            </header>
            {!pack && !analysisPrompt && (
              <div className={n.panelWaiting} aria-live="polite">
                <p>
                  Le vocabulaire, les verbes, la grammaire, les connecteurs et
                  les expressions du texte, chacun avec son niveau. La fiche est
                  créée au premier passage, puis gardée.
                </p>
                <span className={n.panelStatus}>
                  {loadingAnalysis || loadingSource ? (
                    <LoadingIcon
                      size={iconSize.sm}
                      className="spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <AiIcon size={iconSize.sm} aria-hidden="true" />
                  )}
                  {loadingSource
                    ? "Chargement du texte…"
                    : loadingAnalysis
                      ? "Création de votre analyse…"
                      : analysisError
                        ? "L’analyse automatique a échoué."
                        : loadingExplanation || !explanation.trim()
                          ? "Création de la version facile avant l’analyse…"
                          : "Préparation automatique de votre analyse…"}
                </span>
                {analysisError && (
                  <div className={n.inlineError} role="alert">
                    <span>{analysisError}</span>
                    <ReportFailureButton size="row" where="News: analysis" error={analysisError} />
                    <ControlButton
                      size="row"
                      disabled={!ready || loadingAnalysis}
                      icon={<RefreshIcon size={iconSize.md} />}
                      onClick={() => void prepareAnalysis()}
                    >
                      Réessayer
                    </ControlButton>
                  </div>
                )}
              </div>
            )}
            {analysisPrompt && (
              <div className={n.manual}>
                <ManualExchange
                  prompt={analysisPrompt}
                  response={manualAnalysis}
                  setResponse={setManualAnalysis}
                  placeholder="Collez la réponse complète avec les mots, verbes, grammaire, connecteurs, locutions et questions…"
                />
                <ControlButton
                  variant="primary"
                  size="row"
                  disabled={loadingAnalysis || !manualAnalysis.trim()}
                  icon={
                    loadingAnalysis ? (
                      <LoadingIcon size={iconSize.md} className="spin" />
                    ) : (
                      <SaveIcon size={iconSize.md} />
                    )
                  }
                  onClick={() => void prepareAnalysis(manualAnalysis)}
                >
                  {loadingAnalysis ? "Validation…" : "Enregistrer l’analyse"}
                </ControlButton>
              </div>
            )}
            {pack && analysisTab === "questions" ? (
              pack.questions.length ? (
                <div className={n.quiz}>
                  <NewsQuiz
                    storyId={story.id}
                    questions={pack.questions}
                    answers={answers}
                    completed={!!story.completedAt}
                    onError={setError}
                  />
                </div>
              ) : (
                <p className={n.quiet}>{emptyLine.questions}</p>
              )
            ) : pack ? (
              rows().length ? (
                <ToolRows rows={rows()} key={analysisTab} />
              ) : (
                <p className={n.quiet}>{emptyLine[analysisTab]}</p>
              )
            ) : null}
            {analysisTab === "words" && wordCardPrompt && (
              <div className={n.manual}>
                <strong>
                  Créer une fiche complète
                  {pendingWordCard ? ` : ${pendingWordCard.french}` : ""}
                </strong>
                <ManualExchange
                  prompt={wordCardPrompt}
                  response={wordCardResponse}
                  setResponse={setWordCardResponse}
                  placeholder="Collez la réponse complète de la fiche lexicale…"
                />
                <ControlButton
                  variant="primary"
                  size="row"
                  disabled={
                    !pendingWordCard ||
                    !wordCardResponse.trim() ||
                    savingWord === pendingWordCard?.french
                  }
                  icon={
                    savingWord && pendingWordCard?.french === savingWord ? (
                      <LoadingIcon size={iconSize.md} className="spin" />
                    ) : (
                      <SaveIcon size={iconSize.md} />
                    )
                  }
                  onClick={() =>
                    pendingWordCard &&
                    void addVocabulary(pendingWordCard, wordCardResponse)
                  }
                >
                  {savingWord && pendingWordCard?.french === savingWord
                    ? "Création de la fiche…"
                    : "Enregistrer la fiche complète"}
                </ControlButton>
              </div>
            )}
          </Surface>
        )}
      </div>
      {(error || notice) && (
        <div className={n.messages}>
          {error && <ErrorMessage message={error} report="News: study" />}
          {notice && (
            <p className={n.noticeOk} role="status">
              <SelectedIcon size={iconSize.sm} aria-hidden="true" /> {notice}
            </p>
          )}
        </div>
      )}
      <Dialog
        open={videoOpen}
        onClose={() => setVideoOpen(false)}
        title="La vidéo de l’article"
        description={`Publiée par ${story.sourceName}`}
        icon={<VideoIcon size={iconSize.lg} />}
        size="wide"
        closeButton
      >
        {videoUrl && (
          <video
            className={n.video}
            controls
            playsInline
            preload="metadata"
            poster={imageUrl || undefined}
          >
            <source src={videoUrl} />
            Votre navigateur ne prend pas en charge la vidéo.
          </video>
        )}
      </Dialog>
    </div>,
  );
}

type ToolRowData = {
  id: string;
  term: string;
  level: string;
  kind: string;
  version: string;
  line: string;
  quote?: string;
  action?: ReactNode;
};

/** The panel's rows (12.17, as in the lesson desk): a quiet line each, opening in place for its quote. */
function ToolRows({ rows }: { rows: ToolRowData[] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className={n.rows}>
      {rows.map((row) => {
        const isOpen = open === row.id;
        return (
          <div key={row.id} className={n.row} data-open={isOpen || undefined}>
            <div className={n.rowHead}>
              <SurfaceButton
                className={n.rowButton}
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : row.id)}
              >
                <span className={n.term}>
                  <InteractiveFrench text={row.term} />{" "}
                  <Badge>{row.level}</Badge>
                </span>
                <span className={n.kind}>
                  {row.kind} · {row.version}
                </span>
                <span className={n.line}>
                  <InteractiveFrench text={row.line} />
                </span>
                {row.quote && (
                  <DisclosureIcon
                    size={iconSize.sm}
                    className={n.disclosure}
                    aria-hidden="true"
                  />
                )}
              </SurfaceButton>
              {row.action}
            </div>
            {isOpen && row.quote && (
              <q className={`${n.quote} motion-unfold`}>
                <InteractiveFrench text={row.quote} />
              </q>
            )}
          </div>
        );
      })}
    </div>
  );
}
