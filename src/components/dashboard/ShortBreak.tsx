// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { NewsIcon, RestartIcon, RevisionIcon, TrainTaskIcon, iconSize } from "@/components/ui/icons";
import type { DashboardDiscoveries } from "@/lib/dashboard-discoveries";
import type { HomeResumeItem } from "@/lib/dashboard-summary";
import s from "./Dashboard.module.css";

type News = NonNullable<DashboardDiscoveries["news"]>;

function Small({ href, mark, title, note }: { href: string; mark: ReactNode; title: string; note: string }) {
  return (
    <li>
      <SurfaceButton href={href} className={s.small}>
        {mark}
        <span>
          <b>{title}</b>
          <small>{note}</small>
        </span>
      </SurfaceButton>
    </li>
  );
}

function Mark({ tone, children }: { tone?: "red"; children: ReactNode }) {
  return (
    <span className={s.smallMark} data-tone={tone}>
      {children}
    </span>
  );
}

function StoryPicture({ url }: { url: string | null }) {
  const [broken, setBroken] = useState(false);
  const image = useRef<HTMLImageElement>(null);
  // A picture that failed before the page woke up has no error event left to hear.
  useEffect(() => {
    if (image.current?.complete && !image.current.naturalWidth) setBroken(true);
  }, []);
  if (!url || broken)
    return (
      <Mark tone="red">
        <NewsIcon size={iconSize.lg} aria-hidden="true" />
      </Mark>
    );
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={image} className={s.picture} src={url} alt="" onError={() => setBroken(true)} />;
}

/** Today's lead story. Until today's edition is in, the last one stands; if it can't be had, so be it. */
function useStory(news: DashboardDiscoveries["news"], dateKey: string) {
  const [story, setStory] = useState(news?.stories[0]);
  useEffect(() => {
    setStory(news?.stories[0]);
    if (news?.dateKey === dateKey) return;
    const controller = new AbortController();
    void fetch("/api/easy-news", { signal: controller.signal })
      .then(async (response) => {
        const edition = response.ok ? ((await response.json()) as News) : null;
        if (edition?.stories?.length) setStory(edition.stories[0]);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [news, dateKey]);
  return story;
}

/** Three small things for a short moment: missed questions, something to finish or a few words, one story. */
export default function ShortBreak({ mistakes, resume, dueWords, news, dateKey }: { mistakes: number; resume?: HomeResumeItem; dueWords: string[]; news: DashboardDiscoveries["news"]; dateKey: string }) {
  const story = useStory(news, dateKey);
  const questions = Math.min(10, mistakes);
  return (
    <section className={`${s.minutes} motion-enter`} aria-label="Cinq minutes ?" style={{ "--motion-order": 5 } as CSSProperties}>
      <h2>Cinq minutes ?</h2>
      <ul>
        {mistakes > 0 && (
          <Small
            href="/mes-erreurs"
            title="Revoir vos erreurs"
            note={questions > 1 ? `${questions} questions déjà ratées` : "1 question déjà ratée"}
            mark={
              <Mark tone="red">
                <TrainTaskIcon size={iconSize.lg} aria-hidden="true" />
              </Mark>
            }
          />
        )}
        {resume ? (
          <Small
            href={resume.href}
            title={resume.title}
            note={`À reprendre · ${resume.description.split(" · ")[0]}`}
            mark={
              <Mark>
                <RestartIcon size={iconSize.lg} aria-hidden="true" />
              </Mark>
            }
          />
        ) : (
          <Small
            href={dueWords.length ? "/flashcards?mode=vocabulary" : "/vocabulary"}
            title={dueWords.length ? "Réviser quelques mots" : "Explorer le vocabulaire"}
            note={dueWords.join(", ") || "Des mots à découvrir"}
            mark={
              <Mark>
                <RevisionIcon size={iconSize.lg} aria-hidden="true" />
              </Mark>
            }
          />
        )}
        {story ? (
          <Small href={`/easy-news/${encodeURIComponent(story.id)}`} title={story.title} note={`À lire · ${story.sourceName}`} mark={<StoryPicture key={story.id} url={story.imageUrl} />} />
        ) : (
          <Small href="/easy-news" title="Lire une actualité" note="En français facile" mark={<StoryPicture url={null} />} />
        )}
      </ul>
    </section>
  );
}
