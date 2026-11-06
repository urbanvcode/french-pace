"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  LayoutGrid,
  List,
  Radio,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Headphones,
  Newspaper,
  Search,
  Video,
} from "lucide-react";
import { AddIcon, AiIcon, CloseIcon, ContinueIcon, CopyIcon, DeleteIcon, ListenIcon, LoadingIcon, PauseIcon, PlayIcon, RefreshIcon } from "@/components/ui/icons";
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
  easyNewsDailyDigestSpeechText,
  type EasyNewsDailyDigest,
} from "@/lib/easy-news-digest";
import {
  EasyNewsCategory,
  EasyNewsCategoryIcon,
} from "@/components/easy-news/EasyNewsCategory";

import ControlButton, {
  ControlGroup,
  ControlLink,
} from "@/components/ui/ControlButton";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import NewsDialog from "./NewsDialog";
import NewsAudioStudio from "./NewsAudioStudio";
import s from "./EasyNews.module.css";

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
  const [status, setStatus] = useState("all");
  const [layout, setLayout] = useState<"grid" | "list">("grid");
  const [limit, setLimit] = useState(9);
  const { confirm, confirmDialog } = useConfirmDialog();
  const [refreshing, setRefreshing] = useState(false);
  const [listeningStoryId, setListeningStoryId] = useState<string | null>(null);
  const [storyAudioPaused, setStoryAudioPaused] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [archiveMonth, setArchiveMonth] = useState(
    (selectedDate || todayDateKey).slice(0, 7),
  );
  const calendarRef = useRef<HTMLDivElement>(null);
  const [editionAction, setEditionAction] = useState<"add" | null>(null);
  const [editionUrl, setEditionUrl] = useState("");
  const [editionActionBusy, setEditionActionBusy] = useState(false);
  const [editionActionError, setEditionActionError] = useState("");
  const [error, setError] = useState("");
  const [digestOpen, setDigestOpen] = useState(false);
  const [audioPanelOpen, setAudioPanelOpen] = useState(false);
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [broadcastHost, setBroadcastHost] = useState<HTMLDivElement | null>(
    null,
  );
  const [audioPanelHost, setAudioPanelHost] = useState<HTMLDivElement | null>(
    null,
  );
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
      return (
        matchesCategory &&
        (!needle || haystack.includes(needle)) &&
        (status === "all" ||
          (status === "read" ? !!story.completedAt : !story.completedAt))
      );
    });
  }, [category, edition.stories, query, status]);

  useEffect(() => setLimit(9), [category, query, status, edition.dateKey]);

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
    document.body.classList.add("easy-news-digest-open");
    return () => document.body.classList.remove("easy-news-digest-open");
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

  function listenToDigest(startAt?: number) {
    if (!digestData) return;
    setDigestError("");
    if (digestAudioPlaying && startAt === undefined) {
      if (digestAudioPaused) resumeFrenchAudio();
      else pauseFrenchAudio();
      return;
    }
    const audioSegments = easyNewsDailyDigestSpeechSegments(digestData);
    const run = ++digestAudioRun.current;
    stopFrenchAudio();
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
        customSettings: { language: "fr", karaokeEnabled: true },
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
    speakSegment(startAt ?? 0);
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

  const feature =
    !query.trim() &&
    category === "Toutes" &&
    status === "all" &&
    layout === "grid"
      ? visibleStories[0]
      : null;
  const libraryStories = feature ? visibleStories.slice(1) : visibleStories;
  const readCount = edition.stories.filter((story) => story.completedAt).length;

  function storyCard(story: NewsCard, index: number, lead = false) {
    const Heading = lead ? "h2" : "h3";
    const playing = listeningStoryId === story.id && !storyAudioPaused;
    return (
      <article
        className={`${s.story} ${lead ? s.lead : ""}`}
        key={story.id}
        style={{ "--story-order": Math.min(index, 6) } as React.CSSProperties}
        aria-label={story.title}
      >
        <Link
          href={`/easy-news/${story.id}`}
          className={s.art}
          tabIndex={-1}
          aria-hidden="true"
        >
          {story.imageUrl ? (
            <img
              src={story.imageUrl}
              alt=""
              loading={lead || index < 3 ? "eager" : "lazy"}
              decoding="async"
            />
          ) : (
            <span className={s.artFallback}>
              <EasyNewsCategoryIcon
                category={story.category}
                size={lead ? 64 : 42}
              />
              <span>Un regard sur le monde</span>
            </span>
          )}
          {lead && (
            <span className={s.featureBadge}>
              <Newspaper size={12} /> À la une
            </span>
          )}
          {story.videoAvailable && (
            <span className={s.videoBadge}>
              <Video size={12} /> Vidéo
            </span>
          )}
        </Link>
        <div className={s.storyCopy}>
          <div className={s.storyMeta}>
            <EasyNewsCategory category={story.category} />
            <span>{story.sourceName}</span>
          </div>
          <Heading>
            <Link href={`/easy-news/${story.id}`}>{story.title}</Link>
          </Heading>
          {story.excerpt && <p className={s.excerpt}>{story.excerpt}</p>}
          <div className={s.storyFacts}>
            <span>{dateLabel(story.publishedAt)}</span>
            {story.audioAvailable && (
              <span>
                <Headphones size={12} /> Audio source
              </span>
            )}
            {story.completedAt && (
              <span>
                <CheckCircle2 size={12} /> Étudié
              </span>
            )}
          </div>
          <footer className={s.storyActions}>
            <ControlGroup aria-label={`Outils : ${story.title}`}>
              <ControlButton
                variant="icon"
                tooltip={
                  listeningStoryId === story.id
                    ? storyAudioPaused
                      ? "Reprendre l’extrait audio"
                      : "Mettre l’extrait audio en pause"
                    : "Écouter l’extrait audio"
                }
                aria-pressed={listeningStoryId === story.id}
                onClick={() => toggleStoryAudio(story)}
              >
                {playing ? (
                  <PauseIcon size={15} />
                ) : listeningStoryId === story.id ? (
                  <PlayIcon size={15} />
                ) : (
                  <ListenIcon size={15} />
                )}
              </ControlButton>
              <ControlButton
                variant="icon"
                tooltip={`Lire chez ${story.sourceName}`}
                onClick={() =>
                  window.open(story.sourceUrl, "_blank", "noopener,noreferrer")
                }
              >
                <ExternalLink size={15} />
              </ControlButton>
            </ControlGroup>
            <ControlLink
              href={`/easy-news/${story.id}`}
              variant="primary"
              size="row"
              icon={<ContinueIcon size={14} />}
              aria-label={`Étudier : ${story.title}`}
            >
              Lire et comprendre
            </ControlLink>
          </footer>
        </div>
      </article>
    );
  }

  return formatQuotedNodes(
    <div className={`${s.studio} ${s.home}`}>
      <header className={s.masthead}>
        <div>
          <span className={s.kicker}>
            <Newspaper size={14} /> Actualités faciles
          </span>
          <h1>
            Le monde, à votre rythme<span>.</span>
          </h1>
          <p>
            Des nouvelles à lire, à écouter et à comprendre. Un peu de français,
            chaque jour.
          </p>
        </div>
        <div className={s.editionStamp}>
          <span>{isArchive ? "Dans les archives" : "Votre édition"}</span>
          <strong>
            {new Intl.DateTimeFormat("fr-FR", {
              day: "numeric",
              month: "long",
            }).format(new Date(`${edition.dateKey}T12:00:00`))}
          </strong>
          <span>{edition.stories.length} sujets · RFI & franceinfo</span>
        </div>
      </header>
      <div className={s.navigation}>
        <div className={s.editionNav}>
          <ControlButton
            variant={isArchive ? "secondary" : "primary"}
            size="row"
            icon={<Newspaper size={15} />}
            onClick={() => navigateToEdition(todayDateKey)}
          >
            Aujourd’hui
          </ControlButton>
          <ControlButton
            size="row"
            icon={<Archive size={15} />}
            onClick={() => setCalendarOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={calendarOpen}
          >
            Archives <span className={s.count}>{archiveDates.length}</span>
          </ControlButton>
          {isArchive && (
            <span className={s.archiveLabel}>
              Édition du {dateLabel(`${edition.dateKey}T12:00:00`)}
            </span>
          )}
        </div>
        <ControlGroup aria-label="Gérer l’édition">
          {isArchive ? (
            <>
              <ControlButton
                variant="icon"
                tooltip="Ajouter un article"
                onClick={() => {
                  setEditionActionError("");
                  setEditionAction("add");
                }}
              >
                <AddIcon size={17} />
              </ControlButton>
              <ControlButton
                variant="icon"
                tooltip="Supprimer cette édition"
                disabled={editionActionBusy || !edition.stories.length}
                onClick={async () => {
                  setEditionActionError("");
                  if (
                    await confirm({
                      title: "Supprimer cette journée ?",
                      message: `L’édition du ${dateLabel(`${edition.dateKey}T12:00:00`)} et son résumé seront supprimés. Les articles partagés avec d’autres éditions seront conservés.`,
                      confirmLabel: "Supprimer l’édition",
                      destructive: true,
                    })
                  )
                    await deleteEdition();
                }}
              >
                <DeleteIcon size={17} />
              </ControlButton>
            </>
          ) : (
            <ControlButton
              variant="icon"
              tooltip={
                refreshing ? "Actualisation…" : "Actualiser les actualités"
              }
              disabled={refreshing}
              onClick={() => void refresh()}
            >
              <RefreshIcon
                size={17}
                className={refreshing ? "spin" : undefined}
              />
            </ControlButton>
          )}
        </ControlGroup>
      </div>
      {(error || edition.lastError || editionActionError) && (
        <div className={s.notice} role="status">
          {error ||
            editionActionError ||
            `Certaines sources sont indisponibles : ${edition.lastError}`}
        </div>
      )}
      {edition.isFallback && (
        <div className={s.notice}>
          <CalendarDays size={16} /> Voici la dernière édition disponible, datée
          du {dateLabel(`${edition.dateKey}T12:00:00`)}.
        </div>
      )}
      <div className={s.browseTools}>
        <label className={s.search}>
          <Search size={17} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Un sujet, un média, une curiosité…"
            aria-label="Rechercher dans les actualités"
          />
          {query && (
            <ControlButton
              variant="icon"
              tooltip="Effacer la recherche"
              onClick={() => setQuery("")}
            >
              <CloseIcon size={14} />
            </ControlButton>
          )}
        </label>
        <div
          className={s.statusFilters}
          role="group"
          aria-label="Filtrer par progression"
        >
          {[
            ["all", "Tous les articles", edition.stories.length],
            ["unread", "À découvrir", edition.stories.length - readCount],
            ["read", "Déjà étudiés", readCount],
          ].map(([id, label, count]) => (
            <ControlButton
              key={id}
              aria-pressed={status === id}
              onClick={() => setStatus(String(id))}
            >
              {label}
              <span className={s.count}>{count}</span>
            </ControlButton>
          ))}
        </div>
      </div>
      <div
        className={s.categoryRail}
        role="group"
        aria-label="Filtrer par rubrique"
      >
        {categories.map((value) => (
          <ControlButton
            key={value}
            aria-pressed={category === value}
            onClick={() => setCategory(value)}
          >
            {value === "Toutes" ? (
              <Newspaper size={13} />
            ) : (
              <EasyNewsCategoryIcon category={value} size={13} />
            )}
            {value}
          </ControlButton>
        ))}
      </div>
      {feature && (
        <section className={s.spotlight} aria-label="À la une">
          {storyCard(feature, 0, true)}
          <aside className={s.briefing}>
            <div className={s.briefingGraphic} aria-hidden="true">
              <span className={s.orbit} />
              <Radio size={40} strokeWidth={1.2} />
              <div className={s.wave}>
                {[9, 19, 31, 17, 39, 25, 14, 33, 22, 12, 27, 16].map(
                  (height, i) => (
                    <i
                      key={i}
                      style={
                        {
                          "--wave-height": `${height}px`,
                          "--wave-delay": `${i * -90}ms`,
                        } as React.CSSProperties
                      }
                    />
                  ),
                )}
              </div>
            </div>
            <span className={s.kicker}>Le rendez-vous du jour</span>
            <h2>
              L’essentiel.
              <br />
              Et les mots pour le dire.
            </h2>
            <p>
              Retrouvez les grands titres dans un résumé en français facile. À
              lire ou à écouter, à votre rythme.
            </p>
            <ControlButton variant="primary" onClick={openDigest}>
              <AiIcon size={15} />{" "}
              {isArchive ? "Résumé de l’édition" : "Résumé du jour"}
            </ControlButton>
            <span className={s.briefingFoot}>Français facile · A2–B1</span>
          </aside>
        </section>
      )}
      <section className={s.library} aria-labelledby="news-library-title">
        <header className={s.libraryHeader}>
          <div>
            <span className={s.kicker}>
              {query || category !== "Toutes" || status !== "all"
                ? "Votre sélection"
                : "Continuez votre découverte"}
            </span>
            <h2 id="news-library-title">
              {query
                ? `Résultats pour « ${query} »`
                : category !== "Toutes"
                  ? category
                  : status === "read"
                    ? "Vos lectures étudiées"
                    : feature
                      ? "À explorer aussi"
                      : "À lire et à écouter"}{" "}
              <span>{libraryStories.length}</span>
            </h2>
          </div>
          <div className={s.libraryActions}>
            {!feature && edition.stories.length > 0 && (
              <ControlButton
                size="row"
                icon={<AiIcon size={14} />}
                onClick={openDigest}
              >
                Résumé de l’édition
              </ControlButton>
            )}
            <ControlGroup aria-label="Affichage des actualités">
              <ControlButton
                variant="icon"
                tooltip="Afficher en grille"
                aria-pressed={layout === "grid"}
                onClick={() => setLayout("grid")}
              >
                <LayoutGrid size={16} />
              </ControlButton>
              <ControlButton
                variant="icon"
                tooltip="Afficher en liste"
                aria-pressed={layout === "list"}
                onClick={() => setLayout("list")}
              >
                <List size={17} />
              </ControlButton>
            </ControlGroup>
          </div>
        </header>
        {visibleStories.length ? (
          <>
            <div
              className={`${s.stories} ${layout === "list" ? s.list : ""}`}
              key={`${category}-${status}-${query}-${layout}`}
            >
              {libraryStories
                .slice(0, limit)
                .map((story, index) => storyCard(story, index))}
            </div>
            {libraryStories.length > limit && (
              <div className={s.loadMore}>
                <ControlButton onClick={() => setLimit(limit + 9)}>
                  Voir plus d’articles <AddIcon size={15} />
                  <span className={s.count}>
                    {libraryStories.length - limit}
                  </span>
                </ControlButton>
              </div>
            )}
            {!libraryStories.length && feature && (
              <p className={s.quiet}>
                Vous avez fait le tour des titres de cette édition.
              </p>
            )}
          </>
        ) : (
          <div className={s.empty}>
            <Newspaper size={35} strokeWidth={1.2} />
            <h3>
              {edition.stories.length
                ? "Une autre curiosité ?"
                : isArchive
                  ? "Une page à écrire."
                  : "Les nouvelles arrivent bientôt."}
            </h3>
            <p>
              {edition.stories.length
                ? "Aucun sujet ne correspond à cette sélection. Essayez une autre rubrique ou un autre mot."
                : isArchive
                  ? "Ajoutez un article de RFI ou de franceinfo à cette édition."
                  : "Les sources ne sont pas encore disponibles. Vous pouvez réessayer ou parcourir les archives."}
            </p>
            <ControlButton
              onClick={() => {
                if (edition.stories.length) {
                  setQuery("");
                  setCategory("Toutes");
                  setStatus("all");
                } else if (isArchive) setEditionAction("add");
                else void refresh();
              }}
              disabled={refreshing}
            >
              {edition.stories.length
                ? "Voir tous les articles"
                : isArchive
                  ? "Ajouter un article"
                  : "Réessayer"}
              <ContinueIcon size={14} />
            </ControlButton>
          </div>
        )}
      </section>
      <footer className={s.newsFoot}>
        <Newspaper size={14} />
        <span>Des sources reconnues. Un français plus accessible.</span>
        <span>RFI & franceinfo</span>
      </footer>
      <NewsDialog
        open={calendarOpen}
        onClose={() => setCalendarOpen(false)}
        labelledBy="news-archive-title"
        className={s.archiveDialog}
      >
        {(closeArchive) => (
          <div ref={calendarRef}>
            <header className={s.dialogHeading}>
              <div>
                <span className={s.kicker}>Votre bibliothèque d’actualité</span>
                <h2 id="news-archive-title">Les éditions précédentes</h2>
              </div>
              <ControlButton
                variant="icon"
                tooltip="Fermer les archives"
                data-autofocus
                onClick={closeArchive}
              >
                <CloseIcon size={18} />
              </ControlButton>
            </header>
            <div className={s.archiveBody}>
              <section
                className={s.calendar}
                aria-label="Calendrier des éditions"
              >
                <header>
                  <ControlButton
                    variant="icon"
                    tooltip="Mois précédent"
                    onClick={() => {
                      const [year, month] = archiveMonth.split("-").map(Number);
                      setArchiveMonth(
                        dateKeyFor(new Date(year, month - 2, 1, 12)).slice(
                          0,
                          7,
                        ),
                      );
                    }}
                  >
                    <ChevronLeft size={17} />
                  </ControlButton>
                  <h3>
                    {new Intl.DateTimeFormat("fr-FR", {
                      month: "long",
                      year: "numeric",
                    }).format(new Date(`${archiveMonth}-01T12:00:00`))}
                  </h3>
                  <ControlButton
                    variant="icon"
                    tooltip="Mois suivant"
                    disabled={archiveMonth >= todayDateKey.slice(0, 7)}
                    onClick={() => {
                      const [year, month] = archiveMonth.split("-").map(Number);
                      setArchiveMonth(
                        dateKeyFor(new Date(year, month, 1, 12)).slice(0, 7),
                      );
                    }}
                  >
                    <ChevronRight size={17} />
                  </ControlButton>
                </header>
                <div className={s.calendarGrid}>
                  {["L", "M", "M", "J", "V", "S", "D"].map((day, i) => (
                    <span key={i} className={s.weekday}>
                      {day}
                    </span>
                  ))}
                  {calendarDates.map((dateKey, i) =>
                    dateKey ? (
                      <ControlButton
                        key={dateKey}
                        className={s.day}
                        aria-pressed={
                          dateKey === (selectedDate || edition.dateKey)
                        }
                        aria-label={`${dateLabel(`${dateKey}T12:00:00`)}, ${archiveStoryCounts.get(dateKey) || 0} articles${archiveDigestDates.has(dateKey) ? ", résumé enregistré" : ""}`}
                        disabled={dateKey > todayDateKey}
                        onClick={() => navigateToEdition(dateKey)}
                      >
                        <span>{Number(dateKey.slice(-2))}</span>
                        {archiveStoryCounts.has(dateKey) && <i />}
                      </ControlButton>
                    ) : (
                      <span key={`empty-${i}`} />
                    ),
                  )}
                </div>
                <footer>
                  <span>
                    <i /> Édition enregistrée
                  </span>
                  <ControlButton
                    variant="quiet"
                    onClick={() => navigateToEdition(todayDateKey)}
                  >
                    <CalendarDays size={14} />
                    Aujourd’hui
                  </ControlButton>
                </footer>
              </section>
              <section
                className={s.recentEditions}
                aria-label="Éditions récentes"
              >
                <span className={s.kicker}>
                  {archiveDates.length} journées enregistrées
                </span>
                {archiveDates.slice(0, 6).map((item) => (
                  <ControlButton
                    key={item.dateKey}
                    onClick={() => navigateToEdition(item.dateKey)}
                  >
                    <CalendarDays size={17} />
                    <span>
                      <b>{dateLabel(`${item.dateKey}T12:00:00`)}</b>
                      <small>
                        {item.storyCount} articles{" "}
                        {item.hasDigest ? "· Résumé disponible" : ""}
                      </small>
                    </span>
                    <ContinueIcon size={14} />
                  </ControlButton>
                ))}
                {!archiveDates.length && (
                  <p>Vos éditions apparaîtront ici au fil des jours.</p>
                )}
              </section>
            </div>
          </div>
        )}
      </NewsDialog>
      <NewsDialog
        open={digestOpen}
        onClose={() => setDigestOpen(false)}
        labelledBy={
          broadcastOpen ? "news-broadcast-title" : "easy-news-digest-title"
        }
        describedBy={broadcastOpen ? undefined : "easy-news-digest-description"}
        className={`easy-news-digest-dialog ${s.digest} ${audioPanelOpen ? s.withAudioPanel : ""} ${broadcastOpen ? s.withBroadcast : ""}`}
      >
        {(closeDigest) => (
          <>
            <div className={s.digestReadingPane}>
              <header className="easy-news-digest-header">
                <div>
                  <span className="eyebrow">
                    L’ACTUALITÉ EN FRANÇAIS FACILE
                  </span>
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
                <ControlGroup aria-label="Outils du résumé">
                  {digestStatus === "ready" && digestData && (
                    <NewsAudioStudio
                      key={easyNewsDailyDigestSpeechText(digestData)}
                      dateKey={edition.dateKey}
                      sourceScript={easyNewsDailyDigestSpeechText(digestData)}
                      provider={provider}
                      panelTarget={audioPanelHost}
                      onPanelChange={setAudioPanelOpen}
                      broadcastTarget={broadcastHost}
                      onBroadcastChange={setBroadcastOpen}
                      digest={digestData}
                      sources={digestSources}
                      activeText={digestActiveSpeechText}
                      progress={digestKaraoke}
                      defaultError={digestError}
                      onDefaultChapter={(index) => listenToDigest(index)}
                      onReadSource={(url) => {
                        const story = edition.stories.find(
                          (item) => item.sourceUrl === url,
                        );
                        if (story) {
                          setDigestOpen(false);
                          router.push(`/easy-news/${story.id}`);
                        }
                      }}
                      onReviewWords={() => {
                        setDigestOpen(false);
                        router.push("/vocabulary");
                      }}
                      playing={digestAudioPlaying}
                      paused={digestAudioPaused}
                      onDefaultPlay={() => listenToDigest()}
                      onStopDefault={() => {
                        digestAudioRun.current++;
                        stopFrenchAudio();
                        setDigestAudioPlaying(false);
                        setDigestAudioPaused(false);
                        setDigestActiveSpeechText("");
                      }}
                    />
                  )}

                  <ControlButton
                    variant="icon"
                    tooltip={`Régénérer le résumé ${isArchive ? "de cette édition" : "du jour"}`}
                    type="button"
                    title={`Régénérer le résumé ${isArchive ? "de cette édition" : "du jour"}`}
                    aria-label={`Régénérer le résumé ${isArchive ? "de cette édition" : "du jour"}`}
                    onClick={() => void loadDigest(undefined, true)}
                    disabled={digestStatus === "loading" || !providerReady}
                  >
                    <RefreshIcon
                      size={17}
                      className={digestStatus === "loading" ? "spin" : ""}
                    />
                  </ControlButton>
                  <ControlButton
                    variant="icon"
                    tooltip="Fermer le résumé du jour"
                    data-autofocus
                    type="button"
                    onClick={closeDigest}
                    aria-label="Fermer le résumé du jour"
                  >
                    <CloseIcon size={19} />
                  </ControlButton>
                </ControlGroup>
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
                    <LoadingIcon size={22} className="spin" />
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
                            const source =
                              digestSources[section.sourceIndex - 1];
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
                        Copiez la demande, faites générer les actualités
                        retenues par votre assistant, puis collez sa réponse complète ci-dessous.
                      </p>
                      <ControlButton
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
                        <CopyIcon size={14} />
                        {digestCopied ? "Demande copiée" : "Copier la demande"}
                      </ControlButton>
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
                        placeholder="Collez ici la réponse complète de l’assistant…"
                        rows={7}
                      />
                    </label>
                    <ControlButton
                      variant="primary"
                      type="button"
                      onClick={() => void loadDigest(digestResponse)}
                      disabled={!digestResponse.trim()}
                    >
                      <CheckCircle2 size={16} /> Enregistrer le résumé
                    </ControlButton>
                  </div>
                )}

                {digestError && (
                  <div className="easy-news-digest-error" role="alert">
                    <span>{digestError}</span>
                    {digestStatus === "error" && (
                      <ControlButton
                        type="button"
                        onClick={() => {
                          setDigestStatus("idle");
                          setDigestError("");
                        }}
                      >
                        <RefreshIcon size={15} />
                        Réessayer
                      </ControlButton>
                    )}
                  </div>
                )}

                {digestStatus === "idle" && !providerReady && (
                  <div className="easy-news-digest-loading" role="status">
                    <LoadingIcon size={22} className="spin" />
                    <div>
                      <b>Préparation…</b>
                      <p>Connexion au mode de génération habituel.</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
            <div ref={setAudioPanelHost} className={s.audioPanelHost} />
            <div ref={setBroadcastHost} className={s.broadcastHost} />
          </>
        )}
      </NewsDialog>

      <NewsDialog
        open={editionAction === "add"}
        onClose={() => setEditionAction(null)}
        labelledBy="news-add-title"
        className={s.addDialog}
      >
        {(closeAdd) => (
          <>
            <header className={s.dialogHeading}>
              <div>
                <span className={s.kicker}>
                  {dateLabel(`${edition.dateKey}T12:00:00`)}
                </span>
                <h2 id="news-add-title">Une nouvelle lecture</h2>
              </div>
              <ControlButton
                variant="icon"
                tooltip="Fermer l’ajout d’article"
                onClick={closeAdd}
              >
                <CloseIcon size={17} />
              </ControlButton>
            </header>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void addStoryToEdition();
              }}
            >
              <label>
                Lien d’un article RFI ou franceinfo
                <input
                  data-autofocus
                  type="url"
                  required
                  value={editionUrl}
                  onChange={(event) => setEditionUrl(event.target.value)}
                  placeholder="https://www.franceinfo.fr/..."
                />
              </label>
              <p>
                Le titre, le texte et l’image seront récupérés depuis la source.
              </p>
              {editionActionError && <p role="alert">{editionActionError}</p>}
              <ControlButton
                type="submit"
                variant="primary"
                disabled={editionActionBusy || !editionUrl.trim()}
              >
                {editionActionBusy ? (
                  <LoadingIcon size={15} className="spin" />
                ) : (
                  <AddIcon size={15} />
                )}
                {editionActionBusy ? "Ajout en cours…" : "Ajouter l’article"}
              </ControlButton>
            </form>
          </>
        )}
      </NewsDialog>
      {confirmDialog}
    </div>,
  );
}
