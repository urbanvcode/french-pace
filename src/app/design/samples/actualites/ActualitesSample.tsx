"use client";

import { useMemo, useState, type CSSProperties } from "react";
import PageWash from "@/components/ui/PageWash";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import Chip, { ChipRow } from "@/components/ui/Chip";
import SearchField from "@/components/ui/SearchField";
import ControlButton, { ControlGroup, ControlLink } from "@/components/ui/ControlButton";
import SoundBars from "@/components/ui/SoundBars";
import {
  AddIcon,
  ContinueIcon,
  DateIcon,
  ListenIcon,
  NewsIcon,
  PauseIcon,
  PlayIcon,
  RefreshIcon,
  SelectedIcon,
  StatusIcon,
  iconSize,
} from "@/components/ui/icons";
import { EasyNewsCategoryIcon, easyNewsCategoryStyle } from "@/components/easy-news/EasyNewsCategory";
import s from "./sample.module.css";

export type SampleStory = {
  id: string;
  title: string;
  excerpt: string;
  category: string;
  sourceName: string;
  imageUrl: string | null;
  done: boolean;
};

const order = (value: number) => ({ "--motion-order": value }) as CSSProperties;

function longDate(dateKey: string) {
  return new Date(`${dateKey}T12:00:00`).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

/** The page's tools, the same in both directions: archives, refresh, add an article. */
function EditionTools() {
  return (
    <ControlGroup aria-label="Gérer l’édition">
      <ControlButton variant="icon" tooltip="Les éditions précédentes">
        <DateIcon size={iconSize.md} />
      </ControlButton>
      <ControlButton variant="icon" tooltip="Actualiser l’édition">
        <RefreshIcon size={iconSize.md} />
      </ControlButton>
      <ControlButton variant="icon" tooltip="Ajouter un article">
        <AddIcon size={iconSize.md} />
      </ControlButton>
    </ControlGroup>
  );
}

function Rubric({ category }: { category: string }) {
  return (
    <span className={s.rubric} style={easyNewsCategoryStyle(category)}>
      <EasyNewsCategoryIcon category={category} size={iconSize.sm} />
      {category}
    </span>
  );
}

function Photo({ story, className }: { story: SampleStory; className: string }) {
  return story.imageUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={story.imageUrl} alt="" className={className} loading="lazy" />
  ) : (
    <span className={`${className} ${s.noPhoto}`} style={easyNewsCategoryStyle(story.category)}>
      <EasyNewsCategoryIcon category={story.category} size={iconSize.xl} />
    </span>
  );
}

/** The round way into a story, in its rubric's colour; a studied story's is the quiet one. */
function GoButton({ story }: { story: SampleStory }) {
  return (
    <ControlLink
      href={`/easy-news/${story.id}`}
      size="row"
      variant={story.done ? "quiet" : "secondary"}
      className={story.done ? s.goQuiet : s.go}
      style={easyNewsCategoryStyle(story.category)}
      icon={<ContinueIcon size={iconSize.md} />}
      aria-label={`Lire et comprendre : ${story.title}`}
    >
      {story.done ? "Relire" : "Lire"}
    </ControlLink>
  );
}

/** « Le résumé du jour » as a radio strip: one press plays the day in easy French. */
function Broadcast({ stories, upright = false }: { stories: SampleStory[]; upright?: boolean }) {
  const [playing, setPlaying] = useState(false);
  const titles = stories.slice(0, 6);
  return (
    <Surface
      as="section"
      material="panel"
      padding="none"
      className={`${s.broadcast} ${upright ? s.broadcastUpright : ""} motion-enter`}
      aria-label="Le résumé du jour"
    >
      <div className={s.broadcastHead}>
        <ControlButton
          variant="icon"
          size="comfortable"
          className={s.play}
          tooltip={playing ? "Mettre en pause le résumé" : "Écouter le résumé du jour"}
          aria-pressed={playing}
          onClick={() => setPlaying(!playing)}
        >
          {playing ? <PauseIcon size={iconSize.lg} /> : <PlayIcon size={iconSize.lg} />}
        </ControlButton>
        <div className={s.broadcastTitles}>
          <h2>Le résumé du jour</h2>
          <span>
            {playing ? (
              <>
                <SoundBars /> En lecture · 1 sur {titles.length}
              </>
            ) : (
              <>L’essentiel en français facile · {titles.length} titres · environ 6 min</>
            )}
          </span>
        </div>
      </div>
      <ol className={s.chapters}>
        {titles.map((story, index) => (
          <li key={story.id} data-current={playing && index === 0 ? "" : undefined}>
            <span className={s.chapterMark} style={easyNewsCategoryStyle(story.category)}>
              <EasyNewsCategoryIcon category={story.category} size={iconSize.sm} />
            </span>
            <span className={s.chapterTitle}>{story.title}</span>
          </li>
        ))}
      </ol>
    </Surface>
  );
}

function Filters({
  stories,
  rubric,
  setRubric,
}: {
  stories: SampleStory[];
  rubric: string;
  setRubric: (value: string) => void;
}) {
  const rubrics = useMemo(() => [...new Set(stories.map((story) => story.category))], [stories]);
  return (
    <div className={s.filters}>
      <SearchField label="Rechercher dans les actualités" placeholder="Un sujet, un mot, une rubrique…" className={s.search} />
      <ChipRow label="Filtrer par rubrique" className={s.rubrics}>
        <Chip selected={rubric === ""} onClick={() => setRubric("")} count={stories.length}>
          Toutes
        </Chip>
        {rubrics.map((value) => (
          <Chip
            key={value}
            selected={rubric === value}
            onClick={() => setRubric(value)}
            className={s.rubricChip}
            style={easyNewsCategoryStyle(value)}
            icon={<EasyNewsCategoryIcon category={value} size={iconSize.sm} />}
            count={stories.filter((story) => story.category === value).length}
          >
            {value}
          </Chip>
        ))}
      </ChipRow>
    </div>
  );
}

/** Direction A, « L’édition »: a front page you read down. The radio strip leads, then the lead story and the rest as rows. */
function Edition({ stories }: { stories: SampleStory[] }) {
  const [rubric, setRubric] = useState("");
  const shown = stories.filter((story) => !rubric || story.category === rubric);
  const [lead, ...rest] = shown;
  return (
    <>
      <Broadcast stories={stories} />
      <Filters stories={stories} rubric={rubric} setRubric={setRubric} />
      {lead && (
        <Surface
          as="article"
          material="panel"
          padding="none"
          className={`${s.lead} motion-enter`}
          style={easyNewsCategoryStyle(lead.category)}
        >
          <Photo story={lead} className={s.leadPhoto} />
          <div className={s.leadCopy}>
            <Rubric category={lead.category} />
            <h3>{lead.title}</h3>
            <p>{lead.excerpt}</p>
            <div className={s.rowFoot}>
              <span className={s.meta}>{lead.sourceName} · À la une</span>
              <span className={s.actions}>
                <ControlButton variant="icon" size="row" tooltip="Écouter l’article">
                  <ListenIcon size={iconSize.md} />
                </ControlButton>
                <GoButton story={lead} />
              </span>
            </div>
          </div>
        </Surface>
      )}
      <Surface as="section" material="panel" padding="none" className={s.rows} aria-label="Les autres articles">
        {rest.map((story, index) => (
          <article
            key={story.id}
            className={`${s.row} motion-enter`}
            data-done={story.done || undefined}
            style={{ ...order(Math.min(index, 10)), ...easyNewsCategoryStyle(story.category) }}
          >
            <Photo story={story} className={s.thumb} />
            <div className={s.rowCopy}>
              <Rubric category={story.category} />
              <h3>{story.title}</h3>
              <p>{story.excerpt}</p>
            </div>
            <span className={s.rowState}>
              {story.done ? (
                <>
                  <SelectedIcon size={iconSize.sm} aria-hidden="true" /> Étudié
                </>
              ) : (
                <>{story.sourceName}</>
              )}
            </span>
            <GoButton story={story} />
          </article>
        ))}
      </Surface>
    </>
  );
}

/** Direction B, « Par rubrique »: the radio stays beside the page; the day is grouped by rubric, each a row of cards. */
function ByRubric({ stories }: { stories: SampleStory[] }) {
  const groups = useMemo(() => {
    const map = new Map<string, SampleStory[]>();
    for (const story of stories) map.set(story.category, [...(map.get(story.category) || []), story]);
    return [...map.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [stories]);
  return (
    <div className={s.split}>
      <div className={s.side}>
        <Broadcast stories={stories} upright />
      </div>
      <div className={s.sections}>
        {groups.map(([category, items], groupIndex) => (
          <section key={category} className={`${s.section} motion-enter`} style={order(groupIndex)} aria-label={category}>
            <h2 className={s.sectionHead} style={easyNewsCategoryStyle(category)}>
              <span className={s.sectionMark}>
                <EasyNewsCategoryIcon category={category} size={iconSize.md} />
              </span>
              {category}
              <span className={s.sectionCount}>{items.length}</span>
            </h2>
            <div className={s.cards}>
              {items.map((story) => (
                <Surface
                  key={story.id}
                  as={SurfaceButton}
                  {...{ href: `/easy-news/${story.id}` }}
                  material="panel"
                  padding="none"
                  tint="own"
                  className={s.card}
                  data-done={story.done || undefined}
                  style={easyNewsCategoryStyle(story.category)}
                >
                  <Photo story={story} className={s.cardPhoto} />
                  <span className={s.cardCopy}>
                    <span className={s.cardTitle}>{story.title}</span>
                    <span className={s.cardFoot}>
                      <span className={s.meta}>
                        {story.done ? (
                          <>
                            <SelectedIcon size={iconSize.sm} aria-hidden="true" /> Étudié
                          </>
                        ) : (
                          story.sourceName
                        )}
                      </span>
                      <span className={s.goMark} aria-hidden="true">
                        <ContinueIcon size={iconSize.md} />
                      </span>
                    </span>
                  </span>
                </Surface>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

export default function ActualitesSample({ dateKey, stories }: { dateKey: string; stories: SampleStory[] }) {
  const [direction, setDirection] = useState<"edition" | "rubrics">("edition");
  const studied = stories.filter((story) => story.done).length;
  return (
    <div className={s.page}>
      <PageWash />
      <p className={s.sampleNote} role="note">
        <StatusIcon size={iconSize.sm} aria-hidden="true" />
        Échantillon 12.17, pas encore l’application : deux directions pour Actualités, sur l’édition
        réelle d’aujourd’hui. Les boutons ne font rien ici, sauf ouvrir un article.
      </p>
      <Tabs
        label="Direction"
        size="row"
        value={direction}
        onChange={setDirection}
        items={[
          { id: "edition", label: "A · L’édition" },
          { id: "rubrics", label: "B · Par rubrique" },
        ]}
      />
      <header className={s.head}>
        <div>
          <h1>
            <NewsIcon size={iconSize.xl} aria-hidden="true" className={s.headMark} />
            <span className={s.headDate}>{longDate(dateKey)}</span>
          </h1>
          <p>
            Actualités faciles · {stories.length} articles · {studied} étudié{studied > 1 ? "s" : ""}
          </p>
        </div>
        <EditionTools />
      </header>
      {direction === "edition" ? <Edition stories={stories} /> : <ByRubric stories={stories} />}
    </div>
  );
}
