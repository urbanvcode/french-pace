// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import {
  AddIcon,
  CardsViewIcon,
  CloseIcon,
  AiIcon,
  ContinueIcon,
  CopyIcon,
  DateIcon,
  DeleteIcon,
  LessonIcon,
  ListIcon,
  ListenIcon,
  LoadingIcon,
  NewsIcon,
  NextIcon,
  PauseIcon,
  PlayIcon,
  PreviousIcon,
  RefreshIcon,
  SelectedIcon,
  SourceAudioIcon,
  SourceIcon,
  VideoIcon,
  WarningIcon,
  iconSize,
} from "@/components/ui/icons";
import { EASY_NEWS_CATEGORIES } from "@/lib/easy-news-shared";
import { post } from "@/components/ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import {
  AUDIO_STATE_EVENT,
  pauseFrenchAudio,
  playFrenchAudio,
  playFrenchSequence,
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
  easyNewsCategoryStyle,
} from "@/components/easy-news/EasyNewsCategory";
import ControlButton, { ControlGroup, ControlLink } from "@/components/ui/ControlButton";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import Dialog from "@/components/ui/Dialog";
import PageWash from "@/components/ui/PageWash";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import SearchField from "@/components/ui/SearchField";
import TextField from "@/components/ui/TextField";
import Tabs from "@/components/ui/Tabs";
import Chip, { ChipRow } from "@/components/ui/Chip";
import SoundBars from "@/components/ui/SoundBars";
import TextArea from "@/components/ui/TextArea";
import { ProgressBar } from "@/components/ui/Progress";
import NewsDialog from "./NewsDialog";
import NewsAudioStudio from "./NewsAudioStudio";
import { usePinnedCentre } from "./usePinnedCentre";
import legacy from "./EasyNews.module.css";
import n from "./EasyNewsHome.module.css";
import { ReportFailureButton } from "@/components/ui/ProblemReport";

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

const order = (value: number) => ({ "--motion-order": value }) as CSSProperties;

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
  const [layout, setLayout] = useState<"grid" | "list">("list");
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
  // The subject on stage while the résumé is not playing (0 is « En bref »).
  const [digestChapter, setDigestChapter] = useState(0);
  const digestAudioRun = useRef(0);
  // Opens centred; once the résumé is there it stays put as it grows (12.17, the user and the manager).
  usePinnedCentre(
    "dialog.easy-news-digest-dialog[open]",
    digestOpen && digestStatus === "ready" && !broadcastOpen,
  );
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
      source: { title: story.title },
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
    const finish = () => {
      if (digestAudioRun.current !== run) return;
      setDigestAudioPlaying(false);
      setDigestAudioPaused(false);
      setDigestActiveSpeechText("");
    };
    const fail = (cause: unknown) => {
      if (digestAudioRun.current !== run) return;
      setDigestAudioPlaying(false);
      setDigestActiveSpeechText("");
      setDigestError(
        cause instanceof Error ? cause.message : "Lecture audio impossible.",
      );
    };
    void playFrenchSequence(audioSegments, {
      source: { title: "Journal du jour" },
      startAt,
      customSettings: { language: "fr", karaokeEnabled: true },
      onClip: (_, text) => {
        if (digestAudioRun.current === run) setDigestActiveSpeechText(text);
      },
      onEnded: finish,
      onStop: () => {
        if (digestAudioRun.current !== run) return;
        digestAudioRun.current += 1;
        setDigestAudioPlaying(false);
        setDigestAudioPaused(false);
        setDigestActiveSpeechText("");
      },
      onError: fail,
    }).catch(fail);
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

  const readCount = edition.stories.filter((story) => story.completedAt).length;

  function storyTools(story: NewsCard) {
    const mine = listeningStoryId === story.id;
    const playing = mine && !storyAudioPaused;
    return (
      <ControlGroup aria-label={`Outils : ${story.title}`} className={n.tools}>
        <ControlButton
          variant="icon"
          tooltip={
            mine
              ? storyAudioPaused
                ? "Reprendre l’extrait audio"
                : "Mettre l’extrait audio en pause"
              : "Écouter l’extrait audio"
          }
          aria-pressed={mine}
          onClick={() => toggleStoryAudio(story)}
        >
          {playing ? (
            <PauseIcon size={iconSize.md} />
          ) : mine ? (
            <PlayIcon size={iconSize.md} />
          ) : (
            <ListenIcon size={iconSize.md} />
          )}
        </ControlButton>
        <ControlButton
          variant="icon"
          tooltip={`Lire chez ${story.sourceName}`}
          onClick={() => window.open(story.sourceUrl, "_blank", "noopener,noreferrer")}
        >
          <SourceIcon size={iconSize.md} />
        </ControlButton>
      </ControlGroup>
    );
  }

  /** The round way into a story, in its rubric's colour; a studied story's is the quiet one. */
  function goLink(story: NewsCard) {
    return (
      <ControlLink
        href={`/easy-news/${story.id}`}
        size="row"
        tinted={!story.completedAt}
        className={story.completedAt ? n.goQuiet : n.go}
        icon={<ContinueIcon size={iconSize.md} />}
        aria-label={`Étudier : ${story.title}`}
      >
        {story.completedAt ? "Relire" : "Lire"}
      </ControlLink>
    );
  }

  function photo(story: NewsCard, className: string, eager = false) {
    return (
      <Link href={`/easy-news/${story.id}`} className={className} tabIndex={-1} aria-hidden="true">
        {story.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={story.imageUrl} alt="" loading={eager ? "eager" : "lazy"} decoding="async" />
        ) : (
          <span className={n.noPhoto}>
            <EasyNewsCategoryIcon category={story.category} size={iconSize.xl} />
          </span>
        )}
        {story.videoAvailable && (
          <span className={n.videoMark}>
            <VideoIcon size={iconSize.xs} aria-hidden="true" /> Vidéo
          </span>
        )}
      </Link>
    );
  }

  function rubric(category: string) {
    return (
      <span className={n.rubric}>
        <EasyNewsCategoryIcon category={category} size={iconSize.sm} />
        {category}
      </span>
    );
  }

  function facts(story: NewsCard) {
    return (
      <span className={n.facts}>
        <span>{story.sourceName}</span>
        <span>{dateLabel(story.publishedAt)}</span>
        {story.audioAvailable && (
          <span>
            <SourceAudioIcon size={iconSize.xs} aria-hidden="true" /> Audio source
          </span>
        )}
        {story.completedAt && (
          <span className={n.studied}>
            <SelectedIcon size={iconSize.sm} aria-hidden="true" /> Étudié
          </span>
        )}
      </span>
    );
  }

  const filtered = !!query.trim() || category !== "Toutes" || status !== "all";
  const lead = filtered ? null : visibleStories[0];
  const others = lead ? visibleStories.slice(1) : visibleStories;
  const presentRubrics = EASY_NEWS_CATEGORIES.filter(
    (value) => value === category || edition.stories.some((story) => story.category === value),
  );
  const headlines = edition.stories.slice(0, 3);
  const editionDay = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(`${edition.dateKey}T12:00:00`));

  return formatQuotedNodes(
    <div className={n.page} data-screen="easy-news">
      <PageWash />
      <header className={n.head}>
        <div className={n.headCopy}>
          <span className={n.headLabel}>
            <NewsIcon size={iconSize.md} aria-hidden="true" />
            {isArchive ? "Actualités faciles · dans les archives" : "Actualités faciles · votre édition"}
          </span>
          <h1>{editionDay}</h1>
          <p>
            {edition.stories.length} article{edition.stories.length === 1 ? "" : "s"} · {readCount} étudié
            {readCount === 1 ? "" : "s"} · RFI et franceinfo
          </p>
        </div>
        <div className={n.headTools}>
          {isArchive && (
            <ControlButton
              size="row"
              icon={<NewsIcon size={iconSize.md} />}
              onClick={() => navigateToEdition(todayDateKey)}
            >
              Aujourd’hui
            </ControlButton>
          )}
          <ControlGroup aria-label="Gérer l’édition">
            <ControlButton
              variant="icon"
              tooltip={`Les éditions précédentes (${archiveDates.length})`}
              aria-haspopup="dialog"
              aria-expanded={calendarOpen}
              onClick={() => setCalendarOpen(true)}
            >
              <DateIcon size={iconSize.md} />
            </ControlButton>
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
                  <AddIcon size={iconSize.md} />
                </ControlButton>
                <ControlButton
                  variant="icon"
                  danger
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
                  <DeleteIcon size={iconSize.md} />
                </ControlButton>
              </>
            ) : (
              <ControlButton
                variant="icon"
                tooltip={refreshing ? "Actualisation…" : "Actualiser les actualités"}
                disabled={refreshing}
                onClick={() => void refresh()}
              >
                <RefreshIcon size={iconSize.md} className={refreshing ? "spin" : undefined} />
              </ControlButton>
            )}
          </ControlGroup>
        </div>
      </header>
      {(error || edition.lastError || editionActionError) && (
        <p className={n.notice} role="status">
          <WarningIcon size={iconSize.sm} aria-hidden="true" />
          {error || editionActionError || `Certaines sources sont indisponibles : ${edition.lastError}`}
        </p>
      )}
      {edition.isFallback && (
        <p className={n.notice}>
          <DateIcon size={iconSize.sm} aria-hidden="true" /> Voici la dernière édition disponible, datée du{" "}
          {dateLabel(`${edition.dateKey}T12:00:00`)}.
        </p>
      )}
      {edition.stories.length > 0 && (
        <Surface
          as="section"
          material="panel"
          padding="none"
          className={`${n.broadcast} motion-enter`}
          aria-labelledby="news-digest-strip-title"
        >
          <div className={n.broadcastHead}>
            <ControlButton
              variant="icon"
              size="comfortable"
              tinted
              className={n.play}
              tooltip={isArchive ? "Ouvrir le résumé de l’édition" : "Ouvrir le résumé du jour"}
              onClick={openDigest}
            >
              {digestOpen && digestAudioPlaying && !digestAudioPaused ? (
                <SoundBars />
              ) : (
                <PlayIcon size={iconSize.lg} />
              )}
            </ControlButton>
            <div className={n.broadcastTitles}>
              <h2 id="news-digest-strip-title">
                {isArchive ? "Le résumé de l’édition" : "Le résumé du jour"}
              </h2>
              <span>L’essentiel en français facile, à lire ou à écouter · A2–B1</span>
            </div>
          </div>
          <ol className={n.chapters} aria-label="Les grands titres">
            {headlines.map((story) => (
              <li key={story.id} style={easyNewsCategoryStyle(story.category)}>
                <span className={n.chapterMark}>
                  <EasyNewsCategoryIcon category={story.category} size={iconSize.sm} />
                </span>
                <span className={n.chapterTitle}>{story.title}</span>
              </li>
            ))}
          </ol>
        </Surface>
      )}
      <div className={n.filters}>
        <div className={n.filterLine}>
          <SearchField
            label="Rechercher dans les actualités"
            className={n.search}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Un sujet, un média, une curiosité…"
          >
            {query && (
              <ControlButton variant="icon" tooltip="Effacer la recherche" onClick={() => setQuery("")}>
                <CloseIcon size={iconSize.sm} />
              </ControlButton>
            )}
          </SearchField>
          <Tabs
            label="Filtrer par progression"
            size="row"
            value={status}
            onChange={setStatus}
            items={[
              { id: "all", label: "Tous", count: edition.stories.length, ariaLabel: "Tous les articles" },
              {
                id: "unread",
                label: (
                  <>
                    <span className={n.wide}>À découvrir</span>
                    <span className={n.narrow}>À lire</span>
                  </>
                ),
                ariaLabel: "À découvrir",
                count: edition.stories.length - readCount,
              },
              {
                id: "read",
                label: (
                  <>
                    <span className={n.wide}>Déjà étudiés</span>
                    <span className={n.narrow}>Étudiés</span>
                  </>
                ),
                ariaLabel: "Déjà étudiés",
                count: readCount,
              },
            ]}
          />
          <ControlGroup aria-label="Affichage des actualités">
            <ControlButton
              variant="icon"
              tooltip="Afficher en liste"
              aria-pressed={layout === "list"}
              onClick={() => setLayout("list")}
            >
              <ListIcon size={iconSize.md} />
            </ControlButton>
            <ControlButton
              variant="icon"
              tooltip="Afficher en grille"
              aria-pressed={layout === "grid"}
              onClick={() => setLayout("grid")}
            >
              <CardsViewIcon size={iconSize.md} />
            </ControlButton>
          </ControlGroup>
        </div>
        <ChipRow label="Filtrer par rubrique" className={n.rubrics}>
          <Chip
            selected={category === "Toutes"}
            icon={<NewsIcon size={iconSize.sm} aria-hidden="true" />}
            count={edition.stories.length}
            onClick={() => setCategory("Toutes")}
          >
            Toutes
          </Chip>
          {presentRubrics.map((value) => (
            <Chip
              key={value}
              selected={category === value}
              className={n.rubricChip}
              style={easyNewsCategoryStyle(value)}
              icon={<EasyNewsCategoryIcon category={value} size={iconSize.sm} />}
              count={edition.stories.filter((story) => story.category === value).length}
              onClick={() => setCategory(value)}
            >
              {value}
            </Chip>
          ))}
        </ChipRow>
      </div>
      {lead && (
        <Surface
          as="article"
          material="panel"
          padding="none"
          className={`${n.lead} motion-enter`}
          data-lead
          style={easyNewsCategoryStyle(lead.category)}
          aria-label={lead.title}
          data-done={lead.completedAt ? "" : undefined}
        >
          {photo(lead, n.leadPhoto, true)}
          <div className={n.leadCopy}>
            <span className={n.leadLabel}>
              {rubric(lead.category)}
              <span>À la une</span>
            </span>
            <h2>
              <Link href={`/easy-news/${lead.id}`}>{lead.title}</Link>
            </h2>
            {lead.excerpt && <p>{lead.excerpt}</p>}
            {facts(lead)}
            <div className={n.leadFoot}>
              {storyTools(lead)}
              {goLink(lead)}
            </div>
          </div>
        </Surface>
      )}
      <section className={n.library} aria-labelledby="news-library-title">
        <h2 id="news-library-title" className={n.libraryTitle}>
          {query
            ? `Résultats pour « ${query} »`
            : category !== "Toutes"
              ? category
              : status === "read"
                ? "Vos lectures étudiées"
                : status === "unread"
                  ? "À découvrir"
                  : "Les autres articles"}
          <span>{others.length}</span>
        </h2>
        {others.length ? (
          <>
            {layout === "list" ? (
              <Surface as="div" material="panel" padding="none" className={n.rows}>
                {others.slice(0, limit).map((story, index) => (
                  <article
                    key={story.id}
                    className={`${n.row} motion-enter`}
                    data-done={story.completedAt ? "" : undefined}
                    style={{ ...order(Math.min(index, 8)), ...easyNewsCategoryStyle(story.category) }}
                    aria-label={story.title}
                  >
                    {photo(story, n.thumb, index < 3)}
                    <div className={n.rowCopy}>
                      {rubric(story.category)}
                      <h3>
                        <Link href={`/easy-news/${story.id}`}>{story.title}</Link>
                      </h3>
                      {story.excerpt && <p>{story.excerpt}</p>}
                      {facts(story)}
                    </div>
                    <div className={n.rowActions}>
                      {storyTools(story)}
                      {goLink(story)}
                    </div>
                  </article>
                ))}
              </Surface>
            ) : (
              <div className={n.grid}>
                {others.slice(0, limit).map((story, index) => (
                  <Surface
                    key={story.id}
                    as="article"
                    material="panel"
                    padding="none"
                    tint="own"
                    className={`${n.card} motion-enter`}
                    data-done={story.completedAt ? "" : undefined}
                    style={{ ...order(Math.min(index, 8)), ...easyNewsCategoryStyle(story.category) }}
                    aria-label={story.title}
                  >
                    {photo(story, n.cardPhoto, index < 3)}
                    <div className={n.cardCopy}>
                      {rubric(story.category)}
                      <h3>
                        <Link href={`/easy-news/${story.id}`}>{story.title}</Link>
                      </h3>
                      {facts(story)}
                      <div className={n.cardFoot}>
                        {storyTools(story)}
                        {goLink(story)}
                      </div>
                    </div>
                  </Surface>
                ))}
              </div>
            )}
            {others.length > limit && (
              <div className={n.more}>
                <span>
                  {limit} sur {others.length}
                </span>
                <ControlButton size="row" icon={<AddIcon size={iconSize.md} />} onClick={() => setLimit(limit + 9)}>
                  Voir plus d’articles
                </ControlButton>
              </div>
            )}
          </>
        ) : lead ? (
          <p className={n.quiet}>Vous avez fait le tour des titres de cette édition.</p>
        ) : (
          <Surface material="panel" padding="none" className={`${n.empty} motion-enter`}>
            <span className={n.emptyMark}>
              <NewsIcon size={iconSize.xl} aria-hidden="true" />
            </span>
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
              size="row"
              icon={
                edition.stories.length ? (
                  <NewsIcon size={iconSize.md} />
                ) : isArchive ? (
                  <AddIcon size={iconSize.md} />
                ) : (
                  <RefreshIcon size={iconSize.md} />
                )
              }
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
              {edition.stories.length ? "Voir tous les articles" : isArchive ? "Ajouter un article" : "Réessayer"}
            </ControlButton>
          </Surface>
        )}
      </section>
      <footer className={n.foot}>
        <NewsIcon size={iconSize.sm} aria-hidden="true" />
        <span>Des sources reconnues. Un français plus accessible.</span>
      </footer>
      <Dialog
        open={calendarOpen}
        onClose={() => setCalendarOpen(false)}
        title="Les éditions précédentes"
        description={`${archiveDates.length} journée${archiveDates.length === 1 ? "" : "s"} enregistrée${archiveDates.length === 1 ? "" : "s"}`}
        icon={<DateIcon size={iconSize.lg} />}
        size="wide"
        closeButton
      >
        <div className={n.archiveBody} ref={calendarRef}>
          <section className={n.calendar} aria-label="Calendrier des éditions">
            <header>
              <ControlButton
                variant="icon"
                tooltip="Mois précédent"
                onClick={() => {
                  const [year, month] = archiveMonth.split("-").map(Number);
                  setArchiveMonth(dateKeyFor(new Date(year, month - 2, 1, 12)).slice(0, 7));
                }}
              >
                <PreviousIcon size={iconSize.md} />
              </ControlButton>
              <h3>
                {new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(
                  new Date(`${archiveMonth}-01T12:00:00`),
                )}
              </h3>
              <ControlButton
                variant="icon"
                tooltip="Mois suivant"
                disabled={archiveMonth >= todayDateKey.slice(0, 7)}
                onClick={() => {
                  const [year, month] = archiveMonth.split("-").map(Number);
                  setArchiveMonth(dateKeyFor(new Date(year, month, 1, 12)).slice(0, 7));
                }}
              >
                <NextIcon size={iconSize.md} />
              </ControlButton>
            </header>
            <div className={n.calendarGrid}>
              {["L", "M", "M", "J", "V", "S", "D"].map((day, i) => (
                <span key={i} className={n.weekday} aria-hidden="true">
                  {day}
                </span>
              ))}
              {calendarDates.map((dateKey, i) =>
                dateKey ? (
                  <SurfaceButton
                    key={dateKey}
                    className={n.day}
                    aria-pressed={dateKey === (selectedDate || edition.dateKey)}
                    data-edition={archiveStoryCounts.has(dateKey) ? "" : undefined}
                    aria-label={`${dateLabel(`${dateKey}T12:00:00`)}, ${archiveStoryCounts.get(dateKey) || 0} articles${archiveDigestDates.has(dateKey) ? ", résumé enregistré" : ""}`}
                    disabled={dateKey > todayDateKey}
                    onClick={() => navigateToEdition(dateKey)}
                  >
                    {Number(dateKey.slice(-2))}
                  </SurfaceButton>
                ) : (
                  <span key={`empty-${i}`} />
                ),
              )}
            </div>
            <footer>
              <span className={n.legend}>
                <i /> Édition enregistrée
              </span>
              <ControlButton
                variant="quiet"
                size="row"
                icon={<NewsIcon size={iconSize.md} />}
                onClick={() => navigateToEdition(todayDateKey)}
              >
                Aujourd’hui
              </ControlButton>
            </footer>
          </section>
          <section className={n.recent} aria-label="Éditions récentes">
            {archiveDates.slice(0, 6).map((item) => (
              <SurfaceButton key={item.dateKey} className={n.recentRow} onClick={() => navigateToEdition(item.dateKey)}>
                <span className={n.recentMark}>
                  <DateIcon size={iconSize.md} aria-hidden="true" />
                </span>
                <span className={n.recentCopy}>
                  <strong>{dateLabel(`${item.dateKey}T12:00:00`)}</strong>
                  <span>
                    {item.storyCount} articles{item.hasDigest ? " · résumé disponible" : ""}
                  </span>
                </span>
                <ContinueIcon size={iconSize.md} aria-hidden="true" />
              </SurfaceButton>
            ))}
            {!archiveDates.length && <p className={n.quiet}>Vos éditions apparaîtront ici au fil des jours.</p>}
          </section>
        </div>
      </Dialog>
      <NewsDialog
        open={digestOpen}
        onClose={() => setDigestOpen(false)}
        labelledBy={broadcastOpen ? "news-broadcast-title" : "easy-news-digest-title"}
        describedBy={broadcastOpen ? undefined : "easy-news-digest-description"}
        className={`easy-news-digest-dialog ${legacy.digest} ${n.journal} ${broadcastOpen ? "" : n.fit} ${audioPanelOpen ? legacy.withAudioPanel : ""} ${broadcastOpen ? legacy.withBroadcast : ""}`}
      >
        {(closeDigest) => {
          const sections = digestData?.sections || [];
          // Chapters: the introduction, each subject, the closing. Their places in the spoken sequence.
          const chapters = digestData
            ? [
                { key: "intro", label: "En bref", text: digestData.introduction, segment: 2 },
                ...sections.map((section, index) => ({
                  key: `s${index}`,
                  label: digestSources[section.sourceIndex - 1]?.title || `Sujet ${index + 1}`,
                  text: section.summary,
                  segment: 3 + index,
                  section,
                })),
                { key: "closing", label: "Pour conclure", text: digestData.closing, segment: 3 + sections.length },
              ]
            : [];
          const speaking = chapters.findIndex((chapter) => chapter.text === digestActiveSpeechText);
          const current = digestAudioPlaying && speaking >= 0 ? speaking : Math.min(digestChapter, Math.max(0, chapters.length - 1));
          const chapter = chapters[current];
          const source = chapter && "section" in chapter && chapter.section ? digestSources[chapter.section.sourceIndex - 1] : undefined;
          const localStory = source ? edition.stories.find((story) => story.sourceUrl === source.sourceUrl) : undefined;
          const goTo = (index: number) => {
            setDigestChapter(index);
            if (digestAudioPlaying) listenToDigest(chapters[index].segment);
          };
          return (
            <>
              <div className={`${legacy.digestReadingPane} ${n.journalPane}`}>
                <header className={n.journalHead}>
                  <div className={n.journalTitles}>
                    <span className={n.digestLabel}>
                      {isArchive ? "Le résumé de l’édition" : "Le résumé du jour"} · {dateLabel(`${edition.dateKey}T12:00:00`)} · français facile, A2–B1
                    </span>
                    <h2 id="easy-news-digest-title">
                      {(() => {
                        const text = digestData?.headline || (isArchive ? "Résumé de l’édition" : "Résumé du jour");
                        return <InteractiveText text={text} {...karaokePropsForDigestText(text)} />;
                      })()}
                    </h2>
                    <p id="easy-news-digest-description">
                      {(() => {
                        const text =
                          digestData?.subtitle ||
                          (digestStatus === "loading"
                            ? "Préparation de la synthèse…"
                            : "Les événements essentiels, expliqués en français facile.");
                        return <InteractiveText text={text} {...karaokePropsForDigestText(text)} />;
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
                          const story = edition.stories.find((item) => item.sourceUrl === url);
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
                      onClick={() => void loadDigest(undefined, true)}
                      disabled={digestStatus === "loading" || !providerReady}
                    >
                      <AiIcon size={iconSize.md} className={digestStatus === "loading" ? "spin" : ""} />
                    </ControlButton>
                    <ControlButton variant="icon" tooltip="Fermer le résumé du jour" data-autofocus onClick={closeDigest}>
                      <CloseIcon size={iconSize.md} />
                    </ControlButton>
                  </ControlGroup>
                </header>

                <div className={`easy-news-digest-body ${n.journalBody}`}>
                  {digestStatus === "ready" && digestData && chapter && (
                    <div className={n.journalGrid}>
                      <article
                        className={`${n.stage} motion-fade-in`}
                        key={chapter.key}
                        style={easyNewsCategoryStyle(source?.category || "")}
                        aria-live="polite"
                      >
                        {source ? (
                          source.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={source.imageUrl} alt="" className={n.stagePhoto} />
                          ) : (
                            <span className={`${n.stagePhoto} ${n.noPhoto}`}>
                              <EasyNewsCategoryIcon category={source.category} size={iconSize.xl} />
                            </span>
                          )
                        ) : null}
                        <div className={n.stageCopy}>
                          <span className={n.stageLabel}>
                            {source ? (
                              <>
                                {rubric(source.category)}
                                <span>{source.source}</span>
                              </>
                            ) : (
                              <span>{chapter.label}</span>
                            )}
                          </span>
                          <p
                            className={`${n.stageText} ${chapter.key === "intro" ? "easy-news-digest-introduction" : ""}`}
                            lang="fr"
                          >
                            <InteractiveText text={chapter.text} {...karaokePropsForDigestText(chapter.text)} />
                          </p>
                          {source && (
                            <div className={n.stageActions}>
                              {localStory && (
                                <ControlLink
                                  href={`/easy-news/${encodeURIComponent(localStory.id)}`}
                                  tinted
                                  className={n.go}
                                  icon={<ContinueIcon size={iconSize.md} />}
                                >
                                  Lire l’article
                                </ControlLink>
                              )}
                              <ControlLink
                                href={source.sourceUrl}
                                target="_blank"
                                rel="noreferrer"
                                variant="quiet"
                                icon={<SourceIcon size={iconSize.sm} />}
                              >
                                {source.source}
                              </ControlLink>
                            </div>
                          )}
                        </div>
                      </article>
                      <nav className={n.chapterList} aria-label="Les sujets du résumé">
                        {chapters.map((item, index) => {
                          const itemSource =
                            "section" in item && item.section ? digestSources[item.section.sourceIndex - 1] : undefined;
                          const live = index === current && digestAudioPlaying && !digestAudioPaused;
                          return (
                            <SurfaceButton
                              key={item.key}
                              className={n.chapter}
                              aria-current={index === current ? "true" : undefined}
                              style={easyNewsCategoryStyle(itemSource?.category || "")}
                              onClick={() => goTo(index)}
                            >
                              <span className={n.chapterNumber}>
                                {live ? <SoundBars /> : itemSource ? index : <NewsIcon size={iconSize.sm} aria-hidden="true" />}
                              </span>
                              <span className={n.chapterCopy}>
                                {itemSource && rubric(itemSource.category)}
                                <span className={n.chapterLabel}>{item.label}</span>
                              </span>
                            </SurfaceButton>
                          );
                        })}
                      </nav>
                    </div>
                  )}

                  {digestStatus === "loading" && (
                    <div className={n.journalWaiting} role="status">
                      <LoadingIcon size={iconSize.lg} className="spin" aria-hidden="true" />
                      <strong>Les nouvelles prennent forme…</strong>
                      <span>Nous rassemblons les principaux événements du jour.</span>
                    </div>
                  )}

                  {digestStatus === "manual" && (
                    <div className={n.journalManual}>
                      <strong>Votre compte IA est en mode manuel</strong>
                      <p>
                        Copiez la demande, faites générer les actualités retenues par votre assistant, puis collez sa
                        réponse complète ci-dessous.
                      </p>
                      <ControlButton
                        size="row"
                        icon={<CopyIcon size={iconSize.md} />}
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(digestPrompt);
                            setDigestCopied(true);
                          } catch {
                            setDigestError("Impossible de copier la demande.");
                          }
                        }}
                      >
                        {digestCopied ? "Demande copiée" : "Copier la demande"}
                      </ControlButton>
                      <TextArea
                        label="Réponse du résumé"
                        value={digestResponse}
                        onChange={(event) => setDigestResponse(event.target.value)}
                        placeholder="Collez ici la réponse complète de l’assistant…"
                        rows={7}
                      />
                      <ControlButton
                        variant="primary"
                        size="row"
                        icon={<SelectedIcon size={iconSize.md} />}
                        onClick={() => void loadDigest(digestResponse)}
                        disabled={!digestResponse.trim()}
                      >
                        Enregistrer le résumé
                      </ControlButton>
                    </div>
                  )}

                  {digestError && (
                    <p className={n.notice} role="alert">
                      <WarningIcon size={iconSize.sm} aria-hidden="true" />
                      <span>{digestError}</span>
                      <ReportFailureButton size="row" where="News: daily summary" error={digestError} />
                      {digestStatus === "error" && (
                        <ControlButton
                          size="row"
                          variant="quiet"
                          icon={<RefreshIcon size={iconSize.md} />}
                          onClick={() => {
                            setDigestStatus("idle");
                            setDigestError("");
                          }}
                        >
                          Réessayer
                        </ControlButton>
                      )}
                    </p>
                  )}

                  {digestStatus === "idle" && !providerReady && (
                    <div className={n.journalWaiting} role="status">
                      <LoadingIcon size={iconSize.lg} className="spin" aria-hidden="true" />
                      <strong>Préparation…</strong>
                      <span>Connexion au mode de génération habituel.</span>
                    </div>
                  )}
                </div>

                {digestStatus === "ready" && digestData && chapters.length > 0 && (
                  <div className={n.playerBar}>
                    <ControlGroup aria-label="Changer de sujet">
                      <ControlButton variant="icon" tooltip="Sujet précédent" disabled={current === 0} onClick={() => goTo(current - 1)}>
                        <PreviousIcon size={iconSize.md} />
                      </ControlButton>
                      <ControlButton
                        variant="icon"
                        tooltip="Sujet suivant"
                        disabled={current >= chapters.length - 1}
                        onClick={() => goTo(current + 1)}
                      >
                        <NextIcon size={iconSize.md} />
                      </ControlButton>
                    </ControlGroup>
                    <ControlButton
                      variant="icon"
                      size="comfortable"
                      tinted
                      className={n.play}
                      tooltip={
                        digestAudioPlaying
                          ? digestAudioPaused
                            ? "Reprendre le résumé"
                            : "Mettre le résumé en pause"
                          : "Écouter le résumé à partir de ce sujet"
                      }
                      aria-pressed={digestAudioPlaying && !digestAudioPaused}
                      onClick={() => (digestAudioPlaying ? listenToDigest() : listenToDigest(chapters[current].segment))}
                    >
                      {digestAudioPlaying && !digestAudioPaused ? <PauseIcon size={iconSize.lg} /> : <PlayIcon size={iconSize.lg} />}
                    </ControlButton>
                    <div className={n.playerProgress}>
                      <span>
                        {chapter?.label === "En bref" || chapter?.label === "Pour conclure"
                          ? chapter.label
                          : `Sujet ${current} sur ${sections.length}`}
                      </span>
                      <ProgressBar
                        label="Avancement du résumé"
                        value={current + 1}
                        max={chapters.length}
                        colour="var(--aura-indigo)"
                      />
                    </div>
                    <span className={n.playerMeta}>
                      {sections.length} actualités · voix gratuite
                    </span>
                  </div>
                )}
              </div>
              <div ref={setAudioPanelHost} className={`${legacy.audioPanelHost} ${n.panelRoom}`} />
              <div ref={setBroadcastHost} className={legacy.broadcastHost} />
            </>
          );
        }}
      </NewsDialog>
      <Dialog
        open={editionAction === "add"}
        onClose={() => setEditionAction(null)}
        title="Une nouvelle lecture"
        description={dateLabel(`${edition.dateKey}T12:00:00`)}
        icon={<AddIcon size={iconSize.lg} />}
        closeButton
      >
        <form
          className={n.addForm}
          onSubmit={(event) => {
            event.preventDefault();
            void addStoryToEdition();
          }}
        >
          <TextField
            label="Lien d’un article RFI ou franceinfo"
            hint="Le titre, le texte et l’image seront récupérés depuis la source."
            data-autofocus
            type="url"
            required
            value={editionUrl}
            onChange={(event) => setEditionUrl(event.target.value)}
            placeholder="https://www.franceinfo.fr/..."
          />
          {editionActionError && (
            <p className={n.notice} role="alert">
              {editionActionError}
            </p>
          )}
          <ControlButton
            type="submit"
            variant="primary"
            size="row"
            disabled={editionActionBusy || !editionUrl.trim()}
            icon={
              editionActionBusy ? (
                <LoadingIcon size={iconSize.md} className="spin" />
              ) : (
                <AddIcon size={iconSize.md} />
              )
            }
          >
            {editionActionBusy ? "Ajout en cours…" : "Ajouter l’article"}
          </ControlButton>
        </form>
      </Dialog>
      {confirmDialog}
    </div>,
  );
}
