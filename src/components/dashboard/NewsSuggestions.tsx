"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Newspaper, ImageIcon } from "lucide-react";
import type { DashboardDiscoveries } from "@/lib/dashboard-discoveries";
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
          <ImageIcon size={30} />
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
  useEffect(() => {
    setNews(initialNews);
    if (initialNews?.dateKey === dateKey) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    void fetch("/api/easy-news", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) return;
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
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [initialNews, dateKey]);
  return (
    <section className={`home-panel ${s.news}`} aria-label="À la une">
      <div className={s.featureHeading}>
        <h2>
          <Newspaper size={16} /> À la une
        </h2>
        <Link href="/easy-news">
          Tout voir <ArrowUpRight size={14} />
        </Link>
      </div>
      <p className={s.newsDate} role="status">
        {loading
          ? "Recherche des titres du jour…"
          : news
            ? news.dateKey === dateKey
              ? "Aujourd’hui dans l’actualité"
              : `Édition du ${new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" }).format(new Date(`${news.dateKey}T12:00:00`))}`
            : "Du français à lire, dans la vraie vie."}
      </p>
      {news ? (
        <div className={s.headlines}>
          {news.stories.map((story, index) => (
            <Link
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
              <ArrowUpRight size={16} />
            </Link>
          ))}
        </div>
      ) : (
        <Link href="/easy-news" className={s.noNews}>
          <Newspaper size={40} />
          <b>Et si on lisait un peu de français ?</b>
          <span>
            Découvrir les titres du jour <ArrowUpRight size={14} />
          </span>
        </Link>
      )}
    </section>
  );
}
