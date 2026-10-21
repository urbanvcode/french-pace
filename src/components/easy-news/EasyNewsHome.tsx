"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Headphones,
  LoaderCircle,
  Newspaper,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Video,
  Volume2,
  X,
} from "lucide-react";
import { EASY_NEWS_CATEGORIES } from "@/lib/easy-news-shared";
import { post } from "@/components/ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import {
  AUDIO_STATE_EVENT,
  pauseFrenchAudio,
  playFrenchAudio,
  resumeFrenchAudio,
  stopFrenchAudio,
  subscribeKaraokeState,
  type KaraokeProgress,
} from "@/lib/audioSettings";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import {
  easyNewsDailyDigestSpeechSegments,
  type EasyNewsDailyDigest,
} from "@/lib/easy-news-digest";
import {
  EasyNewsCategory,
  EasyNewsCategoryIcon,
  easyNewsCategoryClass,
} from "@/components/easy-news/EasyNewsCategory";

type NewsCard = {
  id: string;
  sourceName: string;
  sourceUrl: string;
  title: string;
  publishedAt: string | null;
  category: string;
  excerpt: string;
  audioAvailable: boolean;
  imageUrl: string | null;
  videoAvailable: boolean;
  completedAt: string | null;
};

type NewsEditionView = {
  dateKey: string;
  isFallback: boolean;
  lastError: string | null;
  stories: NewsCard[];
};

type NewsArchiveDate = {
  dateKey: string;
  storyCount: number;
  hasDigest: boolean;
};
type NewsDigestSource = {
  title: string;
  source: string;
  category: string;
  sourceUrl: string;
  imageUrl: string | null;
};

function dateLabel(value: string | null) {
  if (!value) return "Date non précisée";
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(
    new Date(value),
  );
}

function dateKeyFor(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export default function EasyNewsHome({
  edition,
  archiveDates,
  todayDateKey,
  selectedDate,
}: {
  edition: NewsEditionView;
  archiveDates: NewsArchiveDate[];
  todayDateKey: string;
  selectedDate?: string;
}) {
  const router = useRouter();
  const { provider, ready: providerReady } = useAIProvider();
  const [category, setCategory] = useState("Toutes");
  const [query, setQuery] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [listeningStoryId, setListeningStoryId] = useState<string | null>(null);
  const [storyAudioPaused, setStoryAudioPaused] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [archiveMonth, setArchiveMonth] = useState(
    (selectedDate || todayDateKey).slice(0, 7),
  );
  const calendarRef = useRef<HTMLDivElement>(null);
  const [editionAction, setEditionAction] = useState<"add" | "delete" | null>(
    null,
  );
  const [editionUrl, setEditionUrl] = useState("");
  const [editionActionBusy, setEditionActionBusy] = useState(false);
  const [editionActionError, setEditionActionError] = useState("");
  const [error, setError] = useState("");
  const [digestOpen, setDigestOpen] = useState(false);
  const [digestStatus, setDigestStatus] = useState<
    "idle" | "loading" | "manual" | "ready" | "error"
  >("idle");
  const [digestPrompt, setDigestPrompt] = useState("");
  const [digestResponse, setDigestResponse] = useState("");
  const [digestData, setDigestData] = useState<EasyNewsDailyDigest | null>(
    null,
  );
  const [digestSources, setDigestSources] = useState<NewsDigestSource[]>([]);
  const [digestStoryCount, setDigestStoryCount] = useState(0);
  const [digestError, setDigestError] = useState("");
  const [digestAudioPlaying, setDigestAudioPlaying] = useState(false);
  const [digestAudioPaused, setDigestAudioPaused] = useState(false);
  const [digestActiveSpeechText, setDigestActiveSpeechText] = useState("");
  const [digestKaraoke, setDigestKaraoke] = useState<KaraokeProgress | null>(
    null,
  );
  const [digestCopied, setDigestCopied] = useState(false);
  const digestAudioRun = useRef(0);
  const digestOpenButton = useRef<HTMLButtonElement>(null);
  const digestCloseButton = useRef<HTMLButtonElement>(null);
  const categories = ["Toutes", ...EASY_NEWS_CATEGORIES];
  const karaokePropsForDigestText = (text: string) => {
    const isActive =
      digestAudioPlaying &&
      !!digestKaraoke?.playing &&
      digestKaraoke.text === digestActiveSpeechText &&
      text === digestActiveSpeechText;
    return {
      activeWordIndex: isActive ? digestKaraoke.wordIndex : null,
      isKaraokeActive: isActive,
    };
  };
  const isArchive = !!selectedDate && selectedDate !== todayDateKey;
  const archiveStoryCounts = useMemo(
    () => new Map(archiveDates.map((item) => [item.dateKey, item.storyCount])),
    [archiveDates],
  );
  const archiveDigestDates = useMemo(
    () =>
      new Set(
        archiveDates
          .filter((item) => item.hasDigest)
          .map((item) => item.dateKey),
      ),
    [archiveDates],
  );
  const calendarDates = useMemo(() => {
    const [year, month] = archiveMonth.split("-").map(Number);
    const monthStart = new Date(year, month - 1, 1, 12);
    const offset = (monthStart.getDay() + 6) % 7;
    const dayCount = new Date(year, month, 0).getDate();
    const cellCount = Math.ceil((offset + dayCount) / 7) * 7;
    return Array.from({ length: cellCount }, (_, index) => {
      const day = index - offset + 1;
      return day < 1 || day > dayCount
        ? null
        : dateKeyFor(new Date(year, month - 1, day, 12));
    });
  }, [archiveMonth]);

  useEffect(() => {
    setArchiveMonth((selectedDate || todayDateKey).slice(0, 7));
  }, [selectedDate, todayDateKey]);

  useEffect(() => {
    if (!calendarOpen) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !calendarRef.current?.contains(event.target)
      )
        setCalendarOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setCalendarOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [calendarOpen]);

  useEffect(() => {
    const syncDigestAudio = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          playing?: boolean;
          paused?: boolean;
          text?: string;
        }>
      ).detail;
      if (detail?.text && detail.text === digestActiveSpeechText) {
        setDigestAudioPaused(!!detail.paused);
      }
    };
    window.addEventListener(AUDIO_STATE_EVENT, syncDigestAudio);
    return () => window.removeEventListener(AUDIO_STATE_EVENT, syncDigestAudio);
  }, [digestActiveSpeechText]);

  useEffect(() => () => stopFrenchAudio(), []);

  useEffect(() => {
    const syncStoryAudio = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          playing?: boolean;
          paused?: boolean;
          text?: string;
        }>
      ).detail;
      if (detail?.paused && detail.text) {
        const matchingStory = edition.stories.find(
          (story) => detail.text === (story.excerpt || story.title),
        );
        setListeningStoryId(matchingStory?.id ?? null);
        setStoryAudioPaused(!!matchingStory);
      } else if (detail?.playing && detail.text) {
        const matchingStory = edition.stories.find(
          (story) => detail.text === (story.excerpt || story.title),
        );
        setListeningStoryId(matchingStory?.id ?? null);
        setStoryAudioPaused(false);
      } else if (!detail?.paused) {
        setListeningStoryId(null);
        setStoryAudioPaused(false);
      }
    };
    window.addEventListener(AUDIO_STATE_EVENT, syncStoryAudio);
    return () => window.removeEventListener(AUDIO_STATE_EVENT, syncStoryAudio);
  }, [edition.stories]);

  function toggleStoryAudio(story: NewsCard) {
    if (listeningStoryId === story.id) {
      if (storyAudioPaused) resumeFrenchAudio();
      else pauseFrenchAudio();
      return;
    }

    setListeningStoryId(story.id);
    setStoryAudioPaused(false);
    void playFrenchAudio(story.excerpt || story.title, {
      customSettings: { language: "fr" },
      onEnded: () => setListeningStoryId(null),
      onStop: () => {
        setListeningStoryId(null);
        setStoryAudioPaused(false);
      },
      onError: () => setListeningStoryId(null),
    }).catch(() => setListeningStoryId(null));
  }
  const visibleStories = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("fr");
    return edition.stories.filter((story) => {
      const matchesCategory =
        category === "Toutes" || story.category === category;
      const haystack =
        `${story.title} ${story.sourceName} ${story.category} ${story.excerpt}`.toLocaleLowerCase(
          "fr",
        );
      return matchesCategory && (!needle || haystack.includes(needle));
    });
  }, [category, edition.stories, query]);

  const loadDigest = useCallback(
    async (response?: string, regenerate = false) => {
      setDigestStatus("loading");
      setDigestError("");
      try {
        const result = await post<{
          digest?: EasyNewsDailyDigest;
          prompt?: string;
          dateKey: string;
          storyCount: number;
          sources: NewsDigestSource[];
          cached?: boolean;
        }>("/api/easy-news/daily-digest", {
          provider,
          dateKey: edition.dateKey,
          ...(regenerate ? { regenerate: true } : {}),
          ...(response ? { response } : {}),
        });
        setDigestStoryCount(result.storyCount);
        setDigestSources(result.sources || []);
        if (result.prompt) {
          setDigestPrompt(result.prompt);
          setDigestStatus("manual");
        } else if (result.digest) {
          setDigestData(result.digest);
          setDigestStatus("ready");
        } else {
          throw new Error("Le résumé n’a pas été renvoyé.");
        }
      } catch (cause) {
        setDigestError(
          cause instanceof Error
            ? cause.message
            : "Le résumé du jour n’a pas pu être préparé.",
        );
        setDigestStatus(response ? "manual" : "error");
      }
    },
    [edition.dateKey, provider],
  );

  useEffect(() => {
    if (digestOpen && providerReady && digestStatus === "idle")
      void loadDigest();
  }, [digestOpen, digestStatus, loadDigest, providerReady]);

  useEffect(() => {
    if (!digestOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.classList.add("easy-news-digest-open");
    digestCloseButton.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDigestOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.classList.remove("easy-news-digest-open");
      window.removeEventListener("keydown", closeOnEscape);
      digestOpenButton.current?.focus();
    };
  }, [digestOpen]);

  useEffect(() => {
    if (!digestOpen && digestAudioPlaying) {
      digestAudioRun.current += 1;
      stopFrenchAudio();
      setDigestAudioPlaying(false);
      setDigestAudioPaused(false);
      setDigestActiveSpeechText("");
    }
  }, [digestAudioPlaying, digestOpen]);

  useEffect(() => {
    if (!digestOpen) return;
    let frame = 0;
    const unsubscribe = subscribeKaraokeState((progress) => {
      setDigestKaraoke(progress);
      if (!progress?.playing) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const body = document.querySelector<HTMLElement>(
          ".easy-news-digest-body",
        );
        const activeWord = body?.querySelector<HTMLElement>(
          '[data-active-karaoke="true"]',
        );
        if (!body || !activeWord) return;
        const bodyRect = body.getBoundingClientRect();
        const wordRect = activeWord.getBoundingClientRect();
        const topLimit = bodyRect.top + 24;
        const bottomLimit = bodyRect.bottom - 24;
        if (wordRect.top < topLimit) {
          body.scrollBy({ top: wordRect.top - topLimit, behavior: "smooth" });
        } else if (wordRect.bottom > bottomLimit) {
          body.scrollBy({
            top: wordRect.bottom - bottomLimit,
            behavior: "smooth",
          });
        }
      });
    });
    return () => {
      unsubscribe();
      cancelAnimationFrame(frame);
    };
  }, [digestOpen]);

  function openDigest() {
    setDigestPrompt("");
    setDigestResponse("");
    setDigestData(null);
    setDigestSources([]);
    setDigestError("");
    setDigestStatus("idle");
    setDigestOpen(true);
  }

  function listenToDigest() {
    if (!digestData) return;
    if (digestAudioPlaying) {
      if (digestAudioPaused) resumeFrenchAudio();
      else pauseFrenchAudio();
      return;
    }
    const audioSegments = easyNewsDailyDigestSpeechSegments(digestData);
    const run = ++digestAudioRun.current;
    setDigestAudioPlaying(true);
    setDigestAudioPaused(false);
    const speakSegment = (index: number) => {
      if (digestAudioRun.current !== run) return;
      if (index >= audioSegments.length) {
        setDigestAudioPlaying(false);
        setDigestActiveSpeechText("");
        return;
      }
      setDigestActiveSpeechText(audioSegments[index]);
      void playFrenchAudio(audioSegments[index], {
        customSettings: { language: "fr" },
        onEnded: () => speakSegment(index + 1),
        onStop: () => {
          if (digestAudioRun.current !== run) return;
          digestAudioRun.current += 1;
          setDigestAudioPlaying(false);
          setDigestAudioPaused(false);
          setDigestActiveSpeechText("");
        },
        onError: (cause) => {
          if (digestAudioRun.current !== run) return;
          setDigestAudioPlaying(false);
          setDigestActiveSpeechText("");
          setDigestError(
            cause instanceof Error
              ? cause.message
              : "Lecture audio impossible.",
          );
        },
      }).catch((cause) => {
        if (digestAudioRun.current !== run) return;
        setDigestAudioPlaying(false);
        setDigestActiveSpeechText("");
        setDigestError(
          cause instanceof Error ? cause.message : "Lecture audio impossible.",
        );
      });
    };
    speakSegment(0);
  }

  async function refresh() {
    setRefreshing(true);
    setError("");
    try {
      await post("/api/easy-news", { force: true });
      if (isArchive) router.push("/easy-news");
      else router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible d’actualiser les actualités.",
      );
    } finally {
      setRefreshing(false);
    }
  }

  async function addStoryToEdition() {
    if (!editionUrl.trim()) return;
    setEditionActionBusy(true);
    setEditionActionError("");
    try {
      const response = await fetch("/api/easy-news/edition", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ dateKey: edition.dateKey, url: editionUrl }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Impossible d’ajouter cet article.");
      setEditionAction(null);
      setEditionUrl("");
      router.refresh();
    } catch (cause) {
      setEditionActionError(
        cause instanceof Error
          ? cause.message
          : "Impossible d’ajouter cet article.",
      );
    } finally {
      setEditionActionBusy(false);
    }
  }

  async function deleteEdition() {
    setEditionActionBusy(true);
    setEditionActionError("");
    try {
      const response = await fetch("/api/easy-news/edition", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ dateKey: edition.dateKey }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(
          result.error || "Impossible de supprimer cette édition.",
        );
      setEditionAction(null);
      router.push("/easy-news");
      router.refresh();
    } catch (cause) {
      setEditionActionError(
        cause instanceof Error
          ? cause.message
          : "Impossible de supprimer cette édition.",
      );
    } finally {
      setEditionActionBusy(false);
    }
  }

  function navigateToEdition(dateKey: string) {
    router.push(
      dateKey === todayDateKey ? "/easy-news" : `/easy-news?date=${dateKey}`,
    );
    setCalendarOpen(false);
  }

  return formatQuotedNodes((
    <div className="easy-news-page">
      <header className="easy-news-hero">
        <div className="easy-news-hero-copy">
          <span className="eyebrow">
            <Newspaper size={14} /> ACTUALITÉ · FRANÇAIS A1–C2
          </span>
          <h1>Les nouvelles, en français.</h1>
          <p>
            Des articles et bulletins récents, avec leur texte source, leur
            audio quand il est disponible et des outils pour apprendre à votre
            niveau.
          </p>
          <div className="easy-news-source-note">
            <Sparkles size={15} /> Les sources sont sélectionnées
            automatiquement. Aucune URL à fournir.
          </div>
        </div>
        <div className="easy-news-hero-mark" aria-hidden="true">
          <Newspaper size={35} strokeWidth={1.45} />
          <span>AUJOURD’HUI</span>
        </div>
      </header>

      <section
        className="easy-news-catalog panel"
        aria-labelledby="easy-news-catalog-title"
      >
        <div className="easy-news-heading-row">
          <div>
            <span className="eyebrow">VOTRE FIL D’ACTUALITÉ</span>
            <h2 id="easy-news-catalog-title">À lire et à écouter</h2>
            <p className="muted small">
              {edition.isFallback
                ? `Dernière édition disponible · ${edition.dateKey}`
                : `Édition du ${dateLabel(`${edition.dateKey}T12:00:00`)}`}{" "}
              · {edition.stories.length} sujets
            </p>
          </div>
          <div className="easy-news-heading-actions">
            {edition.stories.length > 0 && (
              <button
                ref={digestOpenButton}
                className="button small easy-news-digest-open"
                type="button"
                onClick={openDigest}
              >
                <Sparkles size={15} />
                {isArchive ? "Résumé de l’édition" : "Résumé du jour"}
              </button>
            )}
            {isArchive ? (
              <>
                <button
                  className="button small"
                  type="button"
                  onClick={() => {
                    setEditionActionError("");
                    setEditionAction("add");
                  }}
                >
                  <Plus size={15} /> Ajouter un article
                </button>
                {edition.stories.length > 0 && (
                  <button
                    className="button small danger"
                    type="button"
                    onClick={() => {
                      setEditionActionError("");
                      setEditionAction("delete");
                    }}
                    title="Supprimer cette édition"
                  >
                    <Trash2 size={15} /> Supprimer la journée
                  </button>
                )}
              </>
            ) : (
              <button
                className="button small easy-news-refresh"
                type="button"
                onClick={() => void refresh()}
                disabled={refreshing}
              >
                {refreshing ? (
                  <LoaderCircle size={15} className="spin" />
                ) : (
                  <RefreshCw size={15} />
                )}
                {refreshing ? "Actualisation…" : "Actualiser"}
              </button>
            )}
          </div>
        </div>

        {(error || edition.lastError) && (
          <div className="easy-news-notice" role="status">
            <span>
              {error ||
                `Certaines sources sont momentanément indisponibles : ${edition.lastError}`}
            </span>
            {!error && edition.stories.length > 0 && (
              <small>Les sujets déjà chargés restent disponibles.</small>
            )}
          </div>
        )}
        {edition.isFallback && (
          <div className="easy-news-fallback">
            <CalendarDays size={16} /> Aucune nouvelle édition n’est encore
            disponible. Voici les sujets les plus récents, avec leur date de
            publication.
          </div>
        )}

        <div className="easy-news-tools">
          <label className="easy-news-search">
            <Search size={17} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Rechercher un sujet, un média…"
              aria-label="Rechercher dans les actualités"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Effacer la recherche"
              >
                ×
              </button>
            )}
          </label>
          <div
            className="easy-news-categories"
            role="group"
            aria-label="Filtrer par rubrique"
          >
            {categories.map((value) => (
              <button
                type="button"
                key={value}
                className={`${category === value ? "active" : ""} ${value === "Toutes" ? "easy-news-filter-all" : easyNewsCategoryClass(value)}`}
                aria-pressed={category === value}
                onClick={() => setCategory(value)}
              >
                {value === "Toutes" ? (
                  <Newspaper size={13} aria-hidden="true" />
                ) : (
                  <EasyNewsCategoryIcon category={value} size={13} />
                )}
                {value}
              </button>
            ))}
          </div>
        </div>

        <div className="easy-news-edition-picker" ref={calendarRef}>
          <button
            className={`easy-news-calendar-trigger${calendarOpen ? " active" : ""}`}
            type="button"
            aria-expanded={calendarOpen}
            onClick={() => setCalendarOpen((open) => !open)}
          >
            <CalendarDays size={16} />
            <span>Archives</span>
            <b>{archiveDates.length}</b>
          </button>
          {calendarOpen && (
            <div className="easy-news-calendar-panel">
              <div className="easy-news-calendar-heading">
                <div>
                  <b>Calendrier des éditions</b>
                  <span>{archiveDates.length} journées enregistrées</span>
                </div>
                <div className="easy-news-calendar-month-nav">
                  {(isArchive || archiveMonth !== todayDateKey.slice(0, 7)) && (
                    <button
                      className="easy-news-calendar-today"
                      type="button"
                      onClick={() => navigateToEdition(todayDateKey)}
                    >
                      Aujourd’hui
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="Mois précédent"
                    onClick={() => {
                      const [year, month] = archiveMonth.split("-").map(Number);
                      const previous = new Date(year, month - 2, 1, 12);
                      setArchiveMonth(dateKeyFor(previous).slice(0, 7));
                    }}
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <strong>
                    {new Intl.DateTimeFormat("fr-FR", {
                      month: "long",
                      year: "numeric",
                    }).format(new Date(`${archiveMonth}-01T12:00:00`))}
                  </strong>
                  <button
                    type="button"
                    aria-label="Mois suivant"
                    disabled={archiveMonth >= todayDateKey.slice(0, 7)}
                    onClick={() => {
                      const [year, month] = archiveMonth.split("-").map(Number);
                      const next = new Date(year, month, 1, 12);
                      setArchiveMonth(dateKeyFor(next).slice(0, 7));
                    }}
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
              <div className="easy-news-calendar-grid" role="grid">
                {["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map(
                  (day) => (
                    <span className="weekday" key={day} role="columnheader">
                      {day}
                    </span>
                  ),
                )}
                {calendarDates.map((dateKey, index) => {
                  const count = dateKey
                    ? archiveStoryCounts.get(dateKey) || 0
                    : 0;
                  const hasDigest =
                    !!dateKey && archiveDigestDates.has(dateKey);
                  const isFuture = !!dateKey && dateKey > todayDateKey;
                  return dateKey ? (
                    <button
                      key={dateKey}
                      type="button"
                      role="gridcell"
                      className={`${dateKey === (selectedDate || edition.dateKey) ? "selected" : ""}${count ? " has-edition" : ""}${hasDigest ? " has-digest" : ""}`}
                      disabled={isFuture}
                      aria-label={`${dateLabel(`${dateKey}T12:00:00`)}${count ? `, ${count} articles` : ", aucune édition enregistrée"}${hasDigest ? ", résumé enregistré" : ""}`}
                      onClick={() => navigateToEdition(dateKey)}
                    >
                      <span>{Number(dateKey.slice(-2))}</span>
                      {hasDigest && <i aria-hidden="true" />}
                    </button>
                  ) : (
                    <span className="empty-day" key={`empty-${index}`} />
                  );
                })}
              </div>
              <p className="easy-news-calendar-hint">
                <span>
                  <i className="edition-legend" aria-hidden="true" />
                  Actualités enregistrées
                </span>
                <span>
                  <i className="digest-legend" aria-hidden="true" />
                  Résumé sauvegardé
                </span>
              </p>
            </div>
          )}
        </div>

        {visibleStories.length ? (
          <div className="easy-news-stories-grid">
            {visibleStories.map((story, index) => (
              <article
                className={`easy-news-story-card ${easyNewsCategoryClass(story.category)}`}
                key={story.id}
              >
                <Link
                  href={`/easy-news/${story.id}`}
                  className="easy-news-story-art"
                  tabIndex={-1}
                  aria-hidden="true"
                >
                  {story.imageUrl ? (
                    <img
                      src={story.imageUrl}
                      alt=""
                      loading={index < 3 ? "eager" : "lazy"}
                      decoding="async"
                    />
                  ) : (
                    <span className="easy-news-story-art-placeholder">
                      <EasyNewsCategoryIcon
                        category={story.category}
                        size={30}
                      />
                      <span>Le fil du jour</span>
                    </span>
                  )}
                  {story.videoAvailable && (
                    <span className="easy-news-media-badge">
                      <Video size={13} /> Vidéo
                    </span>
                  )}
                </Link>
                <div className="easy-news-story-content">
                  <div className="easy-news-story-kicker">
                    <EasyNewsCategory category={story.category} />
                    <span className="easy-news-story-source">
                      {story.sourceName}
                    </span>
                  </div>
                  <Link
                    href={`/easy-news/${story.id}`}
                    className="easy-news-story-title"
                  >
                    {story.title}
                  </Link>
                  {story.excerpt && (
                    <p className="easy-news-story-excerpt">{story.excerpt}</p>
                  )}
                  <div className="easy-news-story-details">
                    <span>
                      <CalendarDays size={14} /> {dateLabel(story.publishedAt)}
                    </span>
                    {story.audioAvailable && (
                      <span>
                        <Headphones size={14} /> Audio natif
                      </span>
                    )}
                    {story.completedAt && (
                      <span className="is-read">
                        <CheckCircle2 size={14} /> Déjà étudié
                      </span>
                    )}
                  </div>
                  <div className="easy-news-story-actions">
                    <button
                      type="button"
                      className="easy-news-listen-button app-tooltip-trigger"
                      onClick={() => toggleStoryAudio(story)}
                      aria-pressed={listeningStoryId === story.id}
                      aria-label={
                        listeningStoryId === story.id
                          ? storyAudioPaused
                            ? "Reprendre l’extrait audio"
                            : "Mettre l’extrait audio en pause"
                          : "Écouter l’extrait audio"
                      }
                      data-tooltip={
                        listeningStoryId === story.id
                          ? storyAudioPaused
                            ? "Reprendre l’extrait audio"
                            : "Mettre en pause"
                          : "Écouter l’extrait audio"
                      }
                    >
                      {listeningStoryId === story.id && !storyAudioPaused ? (
                        <Pause size={15} fill="currentColor" />
                      ) : listeningStoryId === story.id && storyAudioPaused ? (
                        <Play size={15} fill="currentColor" />
                      ) : (
                        <Volume2 size={15} />
                      )}
                    </button>
                    <a
                      className="easy-news-source-link app-tooltip-trigger"
                      href={story.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Lire chez ${story.sourceName}`}
                      data-tooltip={`Lire chez ${story.sourceName}`}
                    >
                      <ExternalLink size={15} />
                    </a>
                    <Link
                      href={`/easy-news/${story.id}`}
                      className="easy-news-study-link app-tooltip-trigger"
                      aria-label={`Étudier : ${story.title}`}
                      data-tooltip="Étudier cet article"
                    >
                      <BookOpen size={15} aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="easy-news-empty">
            <Newspaper size={24} />
            <h3>
              {edition.stories.length
                ? "Aucun sujet ne correspond"
                : isArchive
                  ? "Aucune actualité pour cette date"
                  : "Le fil n’a pas encore d’articles"}
            </h3>
            <p>
              {edition.stories.length
                ? "Essayez une autre rubrique ou un autre terme."
                : isArchive
                  ? "Ajoutez un article de RFI ou de franceinfo pour créer cette édition."
                  : "Réessayez dans quelques instants. Les sources sont interrogées à l’ouverture de cette page."}
            </p>
            {!edition.stories.length && (
              <button
                className="button primary small"
                type="button"
                onClick={() =>
                  isArchive ? setEditionAction("add") : void refresh()
                }
                disabled={refreshing}
              >
                {isArchive ? (
                  <>
                    <Plus size={14} /> Ajouter un article
                  </>
                ) : refreshing ? (
                  "Actualisation…"
                ) : (
                  "Réessayer"
                )}
              </button>
            )}
          </div>
        )}
      </section>

      {digestOpen && (
        <div
          className="easy-news-digest-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDigestOpen(false);
          }}
        >
          <section
            className="easy-news-digest-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="easy-news-digest-title"
            aria-describedby="easy-news-digest-description"
          >
            <header className="easy-news-digest-header">
              <div>
                <span className="eyebrow">L’ACTUALITÉ EN FRANÇAIS FACILE</span>
                <h2 id="easy-news-digest-title">
                  {(() => {
                    const text =
                      digestData?.headline ||
                      (isArchive ? "Résumé de l’édition" : "Résumé du jour");
                    return (
                      <InteractiveText
                        text={text}
                        {...karaokePropsForDigestText(text)}
                      />
                    );
                  })()}
                </h2>
                <p id="easy-news-digest-description">
                  {(() => {
                    const text =
                      digestData?.subtitle ||
                      (digestStatus === "loading"
                        ? "Préparation de la synthèse…"
                        : "Les événements essentiels, expliqués en français facile.");
                    return (
                      <InteractiveText
                        text={text}
                        {...karaokePropsForDigestText(text)}
                      />
                    );
                  })()}
                </p>
              </div>
              <div className="easy-news-digest-header-actions">
                <button
                  className={`easy-news-digest-audio app-tooltip-trigger${digestAudioPlaying ? " active" : ""}`}
                  type="button"
                  data-tooltip={
                    digestAudioPlaying
                      ? digestAudioPaused
                        ? "Reprendre la lecture"
                        : "Mettre en pause"
                      : "Écouter en français"
                  }
                  aria-label={
                    digestAudioPlaying
                      ? digestAudioPaused
                        ? "Reprendre la lecture du résumé"
                        : "Mettre en pause le résumé"
                      : "Écouter le résumé en français"
                  }
                  onClick={listenToDigest}
                  disabled={!digestData || digestStatus !== "ready"}
                >
                  {digestAudioPlaying && !digestAudioPaused ? (
                    <Pause size={17} fill="currentColor" />
                  ) : digestAudioPaused ? (
                    <Play size={17} />
                  ) : (
                    <Volume2 size={17} />
                  )}
                </button>
                <button
                  className="easy-news-digest-regenerate"
                  type="button"
                  title={`Régénérer le résumé ${isArchive ? "de cette édition" : "du jour"}`}
                  aria-label={`Régénérer le résumé ${isArchive ? "de cette édition" : "du jour"}`}
                  onClick={() => void loadDigest(undefined, true)}
                  disabled={digestStatus === "loading" || !providerReady}
                >
                  <RefreshCw
                    size={17}
                    className={digestStatus === "loading" ? "spin" : ""}
                  />
                </button>
                <button
                  ref={digestCloseButton}
                  className="easy-news-digest-close"
                  type="button"
                  onClick={() => setDigestOpen(false)}
                  aria-label="Fermer le résumé du jour"
                >
                  <X size={19} />
                </button>
              </div>
            </header>

            <div className="easy-news-digest-body">
              <div className="easy-news-digest-meta">
                <span>
                  <CalendarDays size={14} />{" "}
                  {dateLabel(edition.dateKey + "T12:00:00")}
                </span>
                <span>
                  <Newspaper size={14} />{" "}
                  {digestData?.sections.length ||
                    digestStoryCount ||
                    edition.stories.length}{" "}
                  actualités retenues
                </span>
                <span className="easy-news-digest-level">
                  Français facile · A2–B1
                </span>
              </div>

              {digestStatus === "loading" && (
                <div className="easy-news-digest-loading" role="status">
                  <LoaderCircle size={22} className="spin" />
                  <div>
                    <b>Les nouvelles prennent forme…</b>
                    <p>Nous rassemblons les principaux événements du jour.</p>
                  </div>
                </div>
              )}

              {digestStatus === "ready" && (
                <>
                  {digestData && (
                    <div className="easy-news-digest-reading">
                      <p className="easy-news-digest-introduction" lang="fr">
                        <InteractiveText
                          text={digestData.introduction}
                          {...karaokePropsForDigestText(
                            digestData.introduction,
                          )}
                        />
                      </p>
                      <div className="easy-news-digest-sections">
                        {digestData.sections.map((section, index) => {
                          const source = digestSources[section.sourceIndex - 1];
                          if (!source) return null;
                          const localStory = edition.stories.find(
                            (story) => story.sourceUrl === source.sourceUrl,
                          );
                          return (
                            <article
                              className="easy-news-digest-section"
                              key={`${source.sourceUrl}-${index}`}
                            >
                              <a
                                className="easy-news-digest-image"
                                href={source.sourceUrl}
                                target="_blank"
                                rel="noreferrer"
                                aria-label={`Voir l’image et la source ${source.source}`}
                              >
                                {source.imageUrl ? (
                                  <img src={source.imageUrl} alt="" />
                                ) : (
                                  <EasyNewsCategoryIcon
                                    category={source.category}
                                    size={28}
                                  />
                                )}
                              </a>
                              <div className="easy-news-digest-section-copy">
                                <div className="easy-news-digest-section-head">
                                  <EasyNewsCategory
                                    category={source.category}
                                  />
                                  <a
                                    className="easy-news-digest-source"
                                    href={source.sourceUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                  >
                                    {source.source}
                                    <ExternalLink size={12} />
                                  </a>
                                  {localStory && (
                                    <Link
                                      className="easy-news-digest-study-link"
                                      href={`/easy-news/${encodeURIComponent(localStory.id)}`}
                                      title="Étudier cet article dans Easy News"
                                      aria-label={`Étudier dans Easy News : ${source.title}`}
                                    >
                                      <BookOpen size={14} />
                                    </Link>
                                  )}
                                </div>
                                <p lang="fr">
                                  <InteractiveText
                                    text={section.summary}
                                    {...karaokePropsForDigestText(
                                      section.summary,
                                    )}
                                  />
                                </p>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                      <p className="easy-news-digest-closing" lang="fr">
                        <InteractiveText
                          text={digestData.closing}
                          {...karaokePropsForDigestText(digestData.closing)}
                        />
                      </p>
                    </div>
                  )}
                </>
              )}

              {digestStatus === "manual" && (
                <div className="easy-news-digest-manual">
                  <div>
                    <b>Votre compte IA est en mode manuel</b>
                    <p>
                      Copiez la demande, générez le JSON des actualités
                      retenues, puis collez la réponse complète ci-dessous.
                    </p>
                    <button
                      className="button small"
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(digestPrompt);
                          setDigestCopied(true);
                        } catch {
                          setDigestError("Impossible de copier la demande.");
                        }
                      }}
                    >
                      <Copy size={14} />
                      {digestCopied ? "Demande copiée" : "Copier la demande"}
                    </button>
                    <details>
                      <summary>Afficher la demande complète</summary>
                      <textarea value={digestPrompt} readOnly rows={8} />
                    </details>
                  </div>
                  <label>
                    Réponse du résumé
                    <textarea
                      value={digestResponse}
                      onChange={(event) =>
                        setDigestResponse(event.target.value)
                      }
                      placeholder="Collez ici le JSON avec « introduction » et « sections »…"
                      rows={7}
                    />
                  </label>
                  <button
                    className="button primary"
                    type="button"
                    onClick={() => void loadDigest(digestResponse)}
                    disabled={!digestResponse.trim()}
                  >
                    <CheckCircle2 size={16} /> Enregistrer le résumé
                  </button>
                </div>
              )}

              {digestError && (
                <div className="easy-news-digest-error" role="alert">
                  <span>{digestError}</span>
                  {digestStatus === "error" && (
                    <button
                      type="button"
                      onClick={() => {
                        setDigestStatus("idle");
                        setDigestError("");
                      }}
                    >
                      Réessayer
                    </button>
                  )}
                </div>
              )}

              {digestStatus === "idle" && !providerReady && (
                <div className="easy-news-digest-loading" role="status">
                  <LoaderCircle size={22} className="spin" />
                  <div>
                    <b>Préparation…</b>
                    <p>Connexion au mode de génération habituel.</p>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {editionAction && (
        <div
          className="easy-news-digest-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !editionActionBusy)
              setEditionAction(null);
          }}
        >
          <section
            className="easy-news-edition-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="easy-news-edition-dialog-title"
          >
            <span className="easy-news-digest-mark" aria-hidden="true">
              {editionAction === "add" ? (
                <Plus size={20} />
              ) : (
                <Trash2 size={20} />
              )}
            </span>
            <div className="easy-news-edition-dialog-heading">
              <span className="eyebrow">
                {dateLabel(`${edition.dateKey}T12:00:00`)}
              </span>
              <h2 id="easy-news-edition-dialog-title">
                {editionAction === "add"
                  ? "Ajouter un article à cette journée"
                  : "Supprimer cette journée ?"}
              </h2>
            </div>
            {editionAction === "add" ? (
              <>
                <label className="easy-news-edition-url-field">
                  Lien d’un article RFI ou franceinfo
                  <input
                    autoFocus
                    type="url"
                    value={editionUrl}
                    onChange={(event) => setEditionUrl(event.target.value)}
                    placeholder="https://www.franceinfo.fr/..."
                  />
                </label>
                <p className="muted small">
                  Le titre, le texte et l’image seront récupérés depuis la
                  source.
                </p>
              </>
            ) : (
              <p className="muted">
                L’édition du {dateLabel(`${edition.dateKey}T12:00:00`)}, son
                résumé et les articles utilisés uniquement ce jour seront
                supprimés. Les articles partagés avec une autre journée seront
                conservés.
              </p>
            )}
            {editionActionError && (
              <div className="easy-news-digest-error" role="alert">
                {editionActionError}
              </div>
            )}
            <div className="easy-news-edition-dialog-actions">
              <button
                className="button"
                type="button"
                disabled={editionActionBusy}
                onClick={() => setEditionAction(null)}
              >
                Annuler
              </button>
              <button
                className={`button ${editionAction === "delete" ? "danger" : "primary"}`}
                type="button"
                disabled={
                  editionActionBusy ||
                  (editionAction === "add" && !editionUrl.trim())
                }
                onClick={() =>
                  editionAction === "add"
                    ? void addStoryToEdition()
                    : void deleteEdition()
                }
              >
                {editionActionBusy ? (
                  <LoaderCircle size={15} className="spin" />
                ) : editionAction === "add" ? (
                  <Plus size={15} />
                ) : (
                  <Trash2 size={15} />
                )}
                {editionActionBusy
                  ? "Patientez…"
                  : editionAction === "add"
                    ? "Ajouter l’article"
                    : "Supprimer l’édition"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  ));
}
