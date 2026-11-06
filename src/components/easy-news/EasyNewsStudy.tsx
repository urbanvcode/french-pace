"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";

import Link from "next/link";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import s from "./EasyNews.module.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  CircleHelp,
  ExternalLink,
  FileText,
  Headphones,
  Languages,
  MessageCircle,
  Newspaper,
  Tag,
  Workflow,
} from "lucide-react";
import { AddIcon, AiIcon, BackIcon, ListenIcon, LoadingIcon, PauseIcon, PlayIcon, RefreshIcon, SaveIcon } from "@/components/ui/icons";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { EasyNewsCategory } from "@/components/easy-news/EasyNewsCategory";
import { ErrorMessage, ManualExchange, patch, post } from "@/components/ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import {
  getKaraokeProgress,
  KaraokeProgress,
  pauseFrenchAudio,
  playFrenchAudio,
  resumeFrenchAudio,
  splitTextForTts,
  stopFrenchAudio,
  subscribeKaraokeState,
} from "@/lib/audioSettings";
import { cleanEasyNewsArticleText } from "@/lib/easy-news-shared";
import type { EasyNewsStudyPack } from "@/lib/easy-news";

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

function readAnswers(raw: string) {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      return {};
    return Object.fromEntries(
      Object.entries(parsed).filter(
        ([key, value]) =>
          /^\d+$/.test(key) &&
          Number.isInteger(value) &&
          Number(value) >= 0 &&
          Number(value) <= 3,
      ),
    ) as Record<string, number>;
  } catch {
    return {};
  }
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
  const [answers, setAnswers] = useState<Record<string, number>>(() =>
    readAnswers(story.answersJson),
  );
  const [error, setError] = useState("");
  const [analysisError, setAnalysisError] = useState("");
  const [explanationError, setExplanationError] = useState("");
  const [notice, setNotice] = useState("");
  const [completed, setCompleted] = useState(!!story.completedAt);
  const [score, setScore] = useState(story.quizScore);
  const [total, setTotal] = useState(story.quizTotal);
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

  async function saveAnswers(
    nextAnswers: Record<string, number>,
    complete = false,
  ) {
    try {
      const result = await patch<{ quizScore?: number; quizTotal?: number }>(
        `/api/easy-news/${encodeURIComponent(story.id)}/progress`,
        {
          completed: complete,
          answers: nextAnswers,
          ...(complete && pack
            ? {
                quizScore: pack.questions.reduce(
                  (sum, question, index) =>
                    sum +
                    (nextAnswers[String(index)] === question.correctIndex
                      ? 1
                      : 0),
                  0,
                ),
                quizTotal: pack.questions.length,
              }
            : {}),
        },
      );
      if (complete && pack) {
        setCompleted(true);
        setScore(result.quizScore ?? null);
        setTotal(result.quizTotal ?? pack.questions.length);
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "La progression n’a pas pu être enregistrée.",
      );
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
      let startWord = 0;
      for (const chunk of splitTextForTts(text, 2500)) {
        if (run !== readerAudioRun.current) return;
        setReaderSpeechChunk({ mode, text: chunk, startWord });
        await playFrenchAudio(chunk, {
          customSettings: { language: "fr" },
          onStart: () => setReaderAudioPaused(false),
          onPause: () => setReaderAudioPaused(true),
          onStop: () => {
            if (run !== readerAudioRun.current) return;
            readerAudioRun.current += 1;
            clearReaderAudio();
          },
        });
        if (run !== readerAudioRun.current) return;
        startWord += spokenWordCount(chunk);
      }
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
  const tabs: {
    id: AnalysisTab;
    label: string;
    icon: typeof BookOpen;
    count: number;
  }[] = [
    { id: "words", label: "Mots", icon: Languages, count: wordEntries.length },
    { id: "verbs", label: "Verbes", icon: Workflow, count: verbs.length },
    {
      id: "grammar",
      label: "Grammaire",
      icon: BookOpen,
      count: grammarPoints.length,
    },
    {
      id: "connectors",
      label: "Connecteurs",
      icon: MessageCircle,
      count: pack?.connectors.length || 0,
    },
    {
      id: "phrases",
      label: "Locutions",
      icon: Tag,
      count: pack?.keyPhrases.length || 0,
    },
    {
      id: "questions",
      label: "Questions",
      icon: CircleHelp,
      count: pack?.questions.length || 0,
    },
  ];

  return formatQuotedNodes(
    <div className={`${s.studio} ${s.reader} easy-news-study-page`}>
      <Link href="/easy-news" className="easy-news-back">
        <BackIcon size={15} /> Toutes les actualités
      </Link>
      <div className={s.readerIntro}>
        <header className="easy-news-story-heading">
          <div className="easy-news-story-meta">
            <EasyNewsCategory category={story.category} />
            <span>{story.sourceName}</span>
            <span>{dateLabel(story.publishedAt)}</span>
          </div>
          <h1>
            <InteractiveFrench text={story.title} />
          </h1>
          <a
            className="source-link"
            href={story.sourceUrl}
            target="_blank"
            rel="noreferrer"
          >
            Lire la source originale <ExternalLink size={14} />
          </a>
        </header>

        {(imageUrl || videoUrl) && (
          <section
            className="easy-news-media panel"
            aria-label="Médias de la source"
          >
            {imageUrl && (
              <figure>
                <img
                  src={imageUrl}
                  alt={`Image de l’article : ${story.title}`}
                  loading="lazy"
                  decoding="async"
                />
                <figcaption>Image publiée par {story.sourceName}</figcaption>
              </figure>
            )}
            {videoUrl && (
              <figure>
                <video
                  controls
                  playsInline
                  preload="metadata"
                  poster={imageUrl || undefined}
                >
                  <source src={videoUrl} />
                  Votre navigateur ne prend pas en charge la vidéo.
                </video>
                <figcaption>Vidéo publiée par {story.sourceName}</figcaption>
              </figure>
            )}
          </section>
        )}
      </div>
      {sourceWarning && (
        <div className="easy-news-notice" role="status">
          <span>{sourceWarning}</span>
          <ControlButton
            type="button"
            onClick={() => void loadSource()}
            disabled={loadingSource}
          >
            {loadingSource ? (
              <LoadingIcon size={15} className="spin" />
            ) : (
              <RefreshIcon size={15} />
            )}
            {loadingSource ? "Chargement…" : "Réessayer"}
          </ControlButton>
        </div>
      )}

      <div className="easy-news-study-grid">
        <main className="easy-news-transcript panel">
          <div className="easy-news-section-head">
            <div>
              <span className="eyebrow">
                {readerMode === "easy"
                  ? "L’ARTICLE EXPLIQUÉ"
                  : "TEXTE ORIGINAL"}
              </span>
              <h2>
                {readerMode === "easy"
                  ? "Comprendre l’article"
                  : "Lire l’article original"}
                <span className="easy-news-language-badge">
                  {readerMode === "easy" ? "Français facile" : "Source"}
                </span>
              </h2>
              <p className="muted">
                {readerMode === "easy"
                  ? "L’article entier, réécrit en plusieurs paragraphes avec un français plus simple."
                  : "Le texte de la source, nettoyé des recommandations et éléments de navigation. Sélectionnez un passage pour l’explorer."}
              </p>
            </div>
            <div className="easy-news-reader-actions">
              <ControlGroup aria-label="Audio de l’article">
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
                      type="button"
                      className="easy-news-tts-button"
                      aria-label={
                        playingPublisherAudio
                          ? "Arrêter l’audio original"
                          : "Écouter l’audio original"
                      }
                      aria-pressed={playingPublisherAudio}
                      onClick={togglePublisherAudio}
                    >
                      <Headphones size={17} />
                    </ControlButton>
                  </>
                )}
                <ControlButton
                  variant="icon"
                  tooltip={
                    readerAudioMode === readerMode
                      ? readerAudioPaused
                        ? "Reprendre la lecture de cette version"
                        : "Mettre en pause la lecture de cette version"
                      : readerMode === "easy"
                        ? "Écouter l’article en français facile"
                        : "Écouter le texte original"
                  }
                  type="button"
                  className={`easy-news-tts-button${readerAudioMode === readerMode ? " active" : ""}`}
                  aria-label={
                    readerAudioMode === readerMode
                      ? readerAudioPaused
                        ? "Reprendre la lecture de cette version"
                        : "Mettre en pause la lecture de cette version"
                      : readerMode === "easy"
                        ? "Écouter l’article en français facile"
                        : "Écouter le texte original"
                  }
                  aria-pressed={readerAudioMode === readerMode}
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
                  {readerAudioMode === readerMode && !readerAudioPaused ? (
                    <PauseIcon size={17} fill="currentColor" />
                  ) : readerAudioMode === readerMode && readerAudioPaused ? (
                    <PlayIcon size={17} fill="currentColor" />
                  ) : (
                    <ListenIcon size={17} />
                  )}
                </ControlButton>
              </ControlGroup>
              <div
                className="easy-news-reader-tabs"
                role="group"
                aria-label="Version de l’article"
              >
                <ControlButton
                  type="button"
                  size="row"
                  icon={<AiIcon size={14} />}
                  aria-pressed={readerMode === "easy"}
                  className={readerMode === "easy" ? "active" : ""}
                  onClick={() => selectReaderMode("easy")}
                >
                  Français facile
                </ControlButton>
                <ControlButton
                  type="button"
                  size="row"
                  icon={<FileText size={14} />}
                  aria-pressed={readerMode === "source"}
                  disabled={loadingSource && !sourceReady}
                  className={readerMode === "source" ? "active" : ""}
                  onClick={() => selectReaderMode("source")}
                >
                  Original
                </ControlButton>
              </div>
            </div>
          </div>
          {readerMode === "easy" ? (
            explanationParagraphs.length ? (
              <div className="easy-news-explanation" lang="fr">
                {explanationParagraphs.map((paragraph, index) => (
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
                ))}
              </div>
            ) : explanationPrompt ? (
              <div className="easy-news-manual easy-news-explanation-manual">
                <p className="easy-news-manual-intro">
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

                  type="button"
                  disabled={loadingExplanation || !manualExplanation.trim()}
                  onClick={() => void requestExplanation(manualExplanation)}
                >
                  {loadingExplanation ? (
                    <LoadingIcon size={15} className="spin" />
                  ) : (
                    <SaveIcon size={15} />
                  )}
                  {loadingExplanation
                    ? "Validation…"
                    : "Enregistrer l’explication"}
                </ControlButton>
              </div>
            ) : (
              <div className="easy-news-loading">
                {loadingExplanation || loadingSource ? (
                  <>
                    <LoadingIcon size={17} className="spin" /> L’article
                    complet est expliqué en français facile…
                  </>
                ) : (
                  <>
                    <Newspaper size={20} />
                    <span>L’explication complète sera affichée ici.</span>
                    <ControlButton
                      type="button"
                      disabled={!ready || !sourceReady}
                      onClick={() => {
                        explanationStarted.current = true;
                        void requestExplanation();
                      }}
                    >
                      <AiIcon size={14} /> Réessayer
                    </ControlButton>
                  </>
                )}
              </div>
            )
          ) : loadingSource && !sourceReady ? (
            <div className="easy-news-loading">
              <LoadingIcon size={17} className="spin" /> Chargement du texte de
              la source…
            </div>
          ) : paragraphs.length ? (
            <div className="easy-news-paragraphs" lang="fr">
              {paragraphs.map((paragraph, index) => (
                <section
                  className="easy-news-paragraph"
                  key={`${index}-${paragraph.slice(0, 24)}`}
                >
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <div>
                    <InteractiveText
                      text={paragraph}
                      connectors={activeConnectorItems}
                      highlightConnectors
                      keyWords={activeKeywordItems}
                      highlightKeyWords
                      {...karaokePropsForParagraph(paragraphs, index, "source")}
                    />
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div className="easy-news-empty">
              <Newspaper size={20} />
              <p>Le texte de cet article n’est pas encore disponible.</p>
              <a href={story.sourceUrl} target="_blank" rel="noreferrer">
                Ouvrir la source originale <ExternalLink size={13} />
              </a>
            </div>
          )}
          {readerMode === "easy" && explanationError && (
            <div className="easy-news-explanation-error">
              <ErrorMessage message={explanationError} />
              <ControlButton
                type="button"
                disabled={loadingExplanation || !ready}
                onClick={() => {
                  explanationStarted.current = true;
                  void requestExplanation();
                }}
              >
                {loadingExplanation ? (
                  <LoadingIcon size={15} className="spin" />
                ) : (
                  <RefreshIcon size={15} />
                )}
                {loadingExplanation
                  ? "Nouvel essai…"
                  : "Réessayer l’explication"}
              </ControlButton>
            </div>
          )}
          <div className="easy-news-source-credit">
            Source :{" "}
            <a href={story.sourceUrl} target="_blank" rel="noreferrer">
              {story.sourceName} <ExternalLink size={12} />
            </a>
          </div>
        </main>

        <aside className="easy-news-coach easy-news-analysis panel">
          <div className="easy-news-coach-title">
            <span>
              <AiIcon size={17} />
            </span>
            <div>
              <span className="eyebrow">VOTRE ANALYSE</span>
              <h2>Mots et structures</h2>
            </div>
          </div>
          <p className="easy-news-analysis-scope">
            Analyse croisée du texte original et du français facile. Chaque
            élément reçoit son propre niveau CECR.
          </p>
          {!pack && !analysisPrompt && (
            <div className="easy-news-analysis-intro">
              <p>
                Explorez le vocabulaire, les verbes, la grammaire, les
                connecteurs et les expressions du texte. La fiche est créée au
                premier passage, puis réutilisée depuis le cache.
              </p>
              <div className="easy-news-analysis-status" aria-live="polite">
                {loadingAnalysis || loadingSource ? (
                  <LoadingIcon size={15} className="spin" />
                ) : (
                  <AiIcon size={15} />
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
              </div>
              {analysisError && (
                <div className="easy-news-analysis-error" role="alert">
                  <p>{analysisError}</p>
                  <ControlButton
                    type="button"
                    disabled={!ready || loadingAnalysis}
                    onClick={() => void prepareAnalysis()}
                  >
                    <RefreshIcon size={15} />
                    Réessayer
                  </ControlButton>
                </div>
              )}
            </div>
          )}
          {analysisPrompt && (
            <div className="easy-news-manual">
              <ManualExchange
                prompt={analysisPrompt}
                response={manualAnalysis}
                setResponse={setManualAnalysis}
                placeholder="Collez la réponse complète avec les mots, verbes, grammaire, connecteurs, locutions et questions…"
              />
              <ControlButton
                variant="primary"

                type="button"
                disabled={loadingAnalysis || !manualAnalysis.trim()}
                onClick={() => void prepareAnalysis(manualAnalysis)}
              >
                {loadingAnalysis ? (
                  <LoadingIcon size={15} className="spin" />
                ) : (
                  <SaveIcon size={15} />
                )}
                {loadingAnalysis ? "Validation…" : "Enregistrer l’analyse"}
              </ControlButton>
            </div>
          )}
          {pack && (
            <>
              <nav
                className="easy-news-analysis-tabs"
                aria-label="Rubriques de l’analyse"
              >
                {tabs.map(({ id, label, icon: Icon, count }) => (
                  <ControlButton
                    key={id}
                    type="button"
                    aria-pressed={analysisTab === id}
                    className={analysisTab === id ? "active" : ""}
                    onClick={() => setAnalysisTab(id)}
                  >
                    <Icon size={13} />
                    <span>{label}</span>
                    <small>{count}</small>
                  </ControlButton>
                ))}
              </nav>
              <div className="easy-news-analysis-content">
                {analysisTab === "words" && (
                  <section className="easy-news-vocab">
                    <div className="easy-news-subheading">
                      <h3>Mots utiles</h3>
                      <small>{wordEntries.length}</small>
                    </div>
                    {wordEntries.length ? (
                      wordEntries.map((item) => (
                        <article key={item.french}>
                          <div>
                            <b>
                              <InteractiveFrench text={item.french} />
                            </b>
                            <div className="easy-news-analysis-item-meta">
                              <small>
                                <InteractiveFrench text={item.partOfSpeech} /> ·{" "}
                                {item.english}
                              </small>
                              <span className="easy-news-item-level">
                                {item.cefrLevel}
                              </span>
                              <span className="easy-news-item-source">
                                {sourceVersionLabel(item.sourceVersion)}
                              </span>
                            </div>
                            <p>
                              <InteractiveFrench text={item.definitionFrench} />
                            </p>
                            <q>
                              <InteractiveFrench text={item.context} />
                            </q>
                          </div>
                          <ControlButton
                            variant="icon"
                            tooltip={
                              savedNewsWords[item.french]
                                ? `Fiche complète créée pour ${item.french}`
                                : `Créer une fiche complète pour ${item.french}`
                            }
                            type="button"
                            className="easy-news-add-word"
                            title={
                              savedNewsWords[item.french]
                                ? `Fiche complète créée pour ${item.french}`
                                : `Créer une fiche complète pour ${item.french}`
                            }
                            aria-label={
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
                              <LoadingIcon size={14} className="spin" />
                            ) : savedNewsWords[item.french] ? (
                              <CheckCircle2 size={15} />
                            ) : (
                              <AddIcon size={15} />
                            )}
                          </ControlButton>
                        </article>
                      ))
                    ) : (
                      <p className="easy-news-analysis-empty">
                        Aucun mot repéré dans cet article.
                      </p>
                    )}
                  </section>
                )}
                {analysisTab === "words" && wordCardPrompt && (
                  <section className="easy-news-word-card-manual">
                    <h3>Créer une fiche complète</h3>
                    {pendingWordCard && (
                      <p>
                        Mot :{" "}
                        <InteractiveFrench text={pendingWordCard.french} />
                      </p>
                    )}
                    <ManualExchange
                      prompt={wordCardPrompt}
                      response={wordCardResponse}
                      setResponse={setWordCardResponse}
                      placeholder="Collez la réponse complète de la fiche lexicale…"
                    />
                    <ControlButton
                      variant="primary"

                      type="button"
                      disabled={
                        !pendingWordCard ||
                        !wordCardResponse.trim() ||
                        savingWord === pendingWordCard?.french
                      }
                      onClick={() =>
                        pendingWordCard &&
                        void addVocabulary(pendingWordCard, wordCardResponse)
                      }
                    >
                      {savingWord && pendingWordCard?.french === savingWord ? (
                        <LoadingIcon size={15} className="spin" />
                      ) : (
                        <SaveIcon size={15} />
                      )}
                      {savingWord && pendingWordCard?.french === savingWord
                        ? "Création de la fiche…"
                        : "Enregistrer la fiche complète"}
                    </ControlButton>
                  </section>
                )}
                {analysisTab === "verbs" && (
                  <section className="easy-news-vocab">
                    <div className="easy-news-subheading">
                      <h3>Verbes en contexte</h3>
                      <small>{verbs.length}</small>
                    </div>
                    {verbs.length ? (
                      verbs.map((item, index) => (
                        <article key={`${item.verb}-${index}`}>
                          <div>
                            <b>
                              <InteractiveFrench text={item.verb} />
                            </b>
                            <div className="easy-news-analysis-item-meta">
                              <small>
                                <InteractiveFrench text={item.tense} />
                              </small>
                              <span className="easy-news-item-level">
                                {item.cefrLevel}
                              </span>
                              <span className="easy-news-item-source">
                                {sourceVersionLabel(item.sourceVersion)}
                              </span>
                            </div>
                            <p>
                              <InteractiveFrench text={item.explanation} />
                            </p>
                            <q>
                              <InteractiveFrench text={item.quote} />
                            </q>
                          </div>
                        </article>
                      ))
                    ) : (
                      <p className="easy-news-analysis-empty">
                        Aucun verbe repéré dans cet article.
                      </p>
                    )}
                  </section>
                )}
                {analysisTab === "grammar" && (
                  <section className="easy-news-phrases">
                    <div className="easy-news-subheading">
                      <h3>Grammaire en contexte</h3>
                      <small>{grammarPoints.length}</small>
                    </div>
                    {grammarPoints.length ? (
                      grammarPoints.map((item, index) => (
                        <article key={`${item.point}-${index}`}>
                          <div className="easy-news-analysis-item-heading">
                            <b>
                              <InteractiveFrench text={item.point} />
                            </b>
                            <span className="easy-news-item-level">
                              {item.cefrLevel}
                            </span>
                          </div>
                          <span className="easy-news-item-source">
                            {sourceVersionLabel(item.sourceVersion)}
                          </span>
                          <p>
                            <InteractiveFrench text={item.explanation} />
                          </p>
                          <q>
                            <InteractiveFrench text={item.quote} />
                          </q>
                        </article>
                      ))
                    ) : (
                      <p className="easy-news-analysis-empty">
                        Aucun point de grammaire repéré dans cet article.
                      </p>
                    )}
                  </section>
                )}
                {analysisTab === "connectors" && (
                  <section className="easy-news-connectors">
                    <div className="easy-news-subheading">
                      <h3>Connecteurs logiques</h3>
                      <small>{pack.connectors.length}</small>
                    </div>
                    {pack.connectors.length ? (
                      pack.connectors.map((item, index) => (
                        <article key={`${item.connector}-${index}`}>
                          <div className="easy-news-analysis-item-heading">
                            <b>
                              <InteractiveFrench text={item.connector} />
                            </b>
                            <span className="easy-news-item-level">
                              {item.cefrLevel}
                            </span>
                          </div>
                          <span>
                            <InteractiveFrench text={item.category} />
                          </span>
                          <small className="easy-news-item-source">
                            {sourceVersionLabel(item.sourceVersion)}
                          </small>
                          <p>
                            <InteractiveFrench text={item.explanation} />
                          </p>
                          <small>
                            <strong>
                              <InteractiveFrench text={item.quote} />
                            </strong>
                          </small>
                        </article>
                      ))
                    ) : (
                      <p className="easy-news-analysis-empty">
                        Aucun connecteur repéré dans cet article.
                      </p>
                    )}
                  </section>
                )}
                {analysisTab === "phrases" && (
                  <section className="easy-news-phrases">
                    <div className="easy-news-subheading">
                      <h3>Locutions et expressions</h3>
                      <small>{pack.keyPhrases.length}</small>
                    </div>
                    {pack.keyPhrases.length ? (
                      pack.keyPhrases.map((item) => (
                        <article key={item.phrase}>
                          <div className="easy-news-analysis-item-heading">
                            <b>
                              <strong>
                                <InteractiveFrench text={item.phrase} />
                              </strong>
                            </b>
                            <span className="easy-news-item-level">
                              {item.cefrLevel}
                            </span>
                          </div>
                          <span className="easy-news-item-source">
                            {sourceVersionLabel(item.sourceVersion)}
                          </span>
                          <p>
                            <InteractiveFrench text={item.explanation} />
                          </p>
                        </article>
                      ))
                    ) : (
                      <p className="easy-news-analysis-empty">
                        Aucune locution repérée dans cet article.
                      </p>
                    )}
                  </section>
                )}
                {analysisTab === "questions" && (
                  <section className="easy-news-quiz">
                    <div className="easy-news-subheading">
                      <h3>
                        <CircleHelp size={15} /> Vérifiez votre compréhension
                      </h3>
                      <small>
                        {Object.keys(answers).length}/{pack.questions.length}
                      </small>
                    </div>
                    {pack.questions.map((question, questionIndex) => (
                      <article
                        key={`${questionIndex}-${question.questionFrench}`}
                        className="easy-news-question"
                      >
                        <span className="easy-news-item-source">
                          {sourceVersionLabel(question.sourceVersion)}
                        </span>
                        <b>
                          {questionIndex + 1}.{" "}
                          <InteractiveFrench text={question.questionFrench} />
                        </b>
                        <div>
                          {question.options.map((option, optionIndex) => {
                            const answered =
                              answers[String(questionIndex)] !== undefined;
                            const isCorrect =
                              optionIndex === question.correctIndex;
                            const selected =
                              answers[String(questionIndex)] === optionIndex;
                            return (
                              <ControlButton
                                type="button"
                                key={`${optionIndex}-${option}`}
                                className={`${selected ? "selected" : ""} ${answered && isCorrect ? "correct" : ""} ${selected && !isCorrect ? "incorrect" : ""}`}
                                disabled={answered}
                                onClick={() => {
                                  const next = {
                                    ...answers,
                                    [String(questionIndex)]: optionIndex,
                                  };
                                  setAnswers(next);
                                  void saveAnswers(next);
                                }}
                              >
                                <span>
                                  {String.fromCharCode(65 + optionIndex)}
                                </span>
                                {option}
                              </ControlButton>
                            );
                          })}
                        </div>
                        {answers[String(questionIndex)] !== undefined && (
                          <p className="easy-news-answer-feedback">
                            <b>
                              {answers[String(questionIndex)] ===
                              question.correctIndex
                                ? "Bonne réponse."
                                : "À revoir."}
                            </b>{" "}
                            <InteractiveFrench text={question.explanation} />
                            <small>
                              Preuve :{" "}
                              <strong>
                                <InteractiveFrench
                                  text={question.evidenceQuote}
                                />
                              </strong>
                            </small>
                          </p>
                        )}
                      </article>
                    ))}
                    <ControlButton
                      variant="primary"

                      type="button"
                      onClick={() => {
                        if (
                          Object.keys(answers).length < pack.questions.length
                        ) {
                          setError(
                            "Répondez à chaque question avant de terminer l’analyse.",
                          );
                          return;
                        }
                        setError("");
                        void saveAnswers(answers, true);
                      }}
                      disabled={completed}
                    >
                      {completed ? (
                        <>
                          <CheckCircle2 size={15} /> Analyse terminée
                          {score !== null && total !== null
                            ? ` · ${score}/${total}`
                            : ""}
                        </>
                      ) : (
                        "Terminer"
                      )}
                    </ControlButton>
                  </section>
                )}
              </div>
            </>
          )}
          {error && <ErrorMessage message={error} />}
          {notice && (
            <p className="easy-news-success" role="status">
              <CheckCircle2 size={14} /> {notice}
            </p>
          )}
        </aside>
      </div>
    </div>,
  );
}
