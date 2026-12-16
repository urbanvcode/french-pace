// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import { GoIcon, NewsIcon, RefreshIcon, WarningIcon, iconSize } from "@/components/ui/icons";
import { LoadingRow } from "@/components/ui/Progress";
import SectionHeading from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import type { DashboardDiscoveries } from "@/lib/dashboard-discoveries";
import s from "./Dashboard.module.css";
type News = NonNullable<DashboardDiscoveries["news"]>;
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
  const older =
    news && news.dateKey !== dateKey
      ? `Édition du ${new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" }).format(new Date(`${news.dateKey}T12:00:00`))}`
      : null;
  return (
    <Surface
      as="section"
      material="panel"
      padding="none"
      className={s.panel}
      aria-label="À la une"
    >
      <div className={s.newsHead}>
        <span className={s.headWithNote}>
          <SectionHeading as="span" icon={NewsIcon} tone="flag-3">
            À la une
          </SectionHeading>
          {older && !loading && <small className={s.headNote}>{older}</small>}
        </span>
        <ControlLink
          href="/easy-news"
          variant="quiet"
          size="row"
          icon={<GoIcon size={iconSize.md} />}
        >
          Tout voir
        </ControlLink>
      </div>
      {loading && !news && <LoadingRow>Recherche des titres du jour…</LoadingRow>}
      {loading && news && (
        <p className={s.note} role="status">
          Recherche des titres du jour…
        </p>
      )}
      {news ? (
        <ul className={s.headlines}>
          {news.stories.map((story, index) => (
            <li
              key={story.id}
              className={`${s.row} ${index === 0 ? s.leadStory : s.story} motion-lift`}
            >
              <NewsPicture src={story.imageUrl} alt={story.title} lead={index === 0} />
              <Link className={s.rowLink} href={`/easy-news/${encodeURIComponent(story.id)}`}>
                {story.title}
              </Link>
              <small>
                {[story.sourceName, story.category].filter(Boolean).join(" · ")}
              </small>
            </li>
          ))}
        </ul>
      ) : (
        !loading && (
          <div className={s.noNews}>
            {failed ? (
              <p className={s.problem} role="status">
                <WarningIcon size={iconSize.md} />
                Les titres du jour ne se chargent pas pour le moment.
              </p>
            ) : (
              <p className={s.note}>Les titres du jour ne sont pas encore arrivés.</p>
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
                <ControlButton variant="icon" size="row" tooltip="Réessayer" onClick={retry}>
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

/** The source's own picture in a frame of fixed shape, so nothing moves while it loads; a calm
 * neutral mark when there is none or it fails. */
function NewsPicture({ src, alt, lead }: { src: string | null; alt: string; lead: boolean }) {
  const [failed, setFailed] = useState(false);
  const image = useRef<HTMLImageElement>(null);
  // A picture that failed before the page took over never fires onError, so look once on arrival.
  useEffect(() => {
    const img = image.current;
    if (img?.complete && img.naturalWidth === 0) setFailed(true);
  }, [src]);
  return (
    <span className={`${s.picture} ${lead ? s.pictureLead : ""}`} data-news-picture>
      {src && !failed ? (
        <img ref={image} src={src} alt={alt} loading="lazy" decoding="async" onError={() => setFailed(true)} />
      ) : (
        <NewsIcon size={lead ? iconSize.xl : iconSize.md} aria-hidden="true" />
      )}
    </span>
  );
}
