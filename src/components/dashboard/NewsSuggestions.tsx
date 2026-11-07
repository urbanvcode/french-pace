"use client";
import { useCallback, useEffect, useState } from "react";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import {
  GoIcon,
  NewsIcon,
  PictureIcon,
  RefreshIcon,
  WarningIcon,
  iconSize,
} from "@/components/ui/icons";
import { LoadingRow } from "@/components/ui/Progress";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import type { DashboardDiscoveries } from "@/lib/dashboard-discoveries";
import PanelHeading from "./PanelHeading";
import s from "./Dashboard.module.css";
type News = NonNullable<DashboardDiscoveries["news"]>;
function NewsImage({ story }: { story: News["stories"][number] }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className={s.newsImage}>
      {story.imageUrl && !broken ? (
        <img
          src={story.imageUrl}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
        />
      ) : (
        <span className={s.imageFallback}>
          <PictureIcon size={iconSize.xl} />
          <small>{story.category}</small>
        </span>
      )}
    </span>
  );
}
export default function NewsSuggestions({
  initialNews,
  dateKey,
}: {
  initialNews: DashboardDiscoveries["news"];
  dateKey: string;
}) {
  const [news, setNews] = useState(initialNews);
  const [loading, setLoading] = useState(initialNews?.dateKey !== dateKey);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  useEffect(() => {
    setNews(initialNews);
    setFailed(false);
    if (initialNews?.dateKey === dateKey) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    void fetch("/api/easy-news", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("headlines unavailable");
        const edition = (await response.json()) as News;
        if (
          edition.dateKey &&
          Array.isArray(edition.stories) &&
          edition.stories.length
        )
          setNews({
            dateKey: edition.dateKey,
            stories: edition.stories.slice(0, 3),
          });
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [initialNews, dateKey, attempt]);
  const waiting = loading && !news;
  return (
    <Surface
      as="section"
      className={`${s.panel} ${s.news}`}
      aria-label="À la une"
    >
      <PanelHeading
        title="À la une"
        mark={<NewsIcon size={iconSize.lg} />}
        end={
          <ControlLink
            href="/easy-news"
            variant="quiet"
            size="row"
            icon={<GoIcon size={iconSize.md} />}
          >
            Tout voir
          </ControlLink>
        }
      />
      {waiting ? (
        <LoadingRow>Recherche des titres du jour…</LoadingRow>
      ) : (
        <p className={s.newsDate} role="status">
          {loading
            ? "Recherche des titres du jour…"
            : news
              ? news.dateKey === dateKey
                ? "Aujourd’hui dans l’actualité"
                : `Édition du ${new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" }).format(new Date(`${news.dateKey}T12:00:00`))}`
              : "Du français à lire, dans la vraie vie."}
        </p>
      )}
      {news ? (
        <div className={s.headlines}>
          {news.stories.map((story, index) => (
            <SurfaceButton
              href={`/easy-news/${encodeURIComponent(story.id)}`}
              key={story.id}
              className={index === 0 ? s.leadStory : s.smallStory}
            >
              <NewsImage story={story} />
              <span className={s.storyCopy}>
                <small>
                  {story.sourceName} · {story.category}
                </small>
                <b>{story.title}</b>
              </span>
              <GoIcon size={iconSize.md} />
            </SurfaceButton>
          ))}
        </div>
      ) : (
        !waiting && (
          <div className={s.noNews}>
            <NewsIcon size={iconSize.xl} />
            <b>Et si on lisait un peu de français ?</b>
            {failed && (
              <p className={s.problem} role="status">
                <WarningIcon size={iconSize.md} />
                Les titres du jour ne se chargent pas pour le moment.
              </p>
            )}
            <div className={s.noNewsActions}>
              <ControlLink
                href="/easy-news"
                size="row"
                icon={<NewsIcon size={iconSize.md} />}
              >
                Découvrir les titres du jour
              </ControlLink>
              {failed && (
                <ControlButton
                  variant="icon"
                  size="row"
                  tooltip="Réessayer"
                  onClick={retry}
                >
                  <RefreshIcon size={iconSize.md} />
                </ControlButton>
              )}
            </div>
          </div>
        )
      )}
    </Surface>
  );
}
