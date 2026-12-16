// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import Badge from "@/components/ui/Badge";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import FilterGroup from "@/components/ui/FilterGroup";
import {
  ActivityListIcon,
  AddIcon,
  AiIcon,
  CloseIcon,
  ContinueIcon,
  DisclosureIcon,
  EditIcon,
  LaterIcon,
  LibraryIcon,
  PartialIcon,
  RestartIcon,
  ExamIcon,
  FormatIcon,
  LevelIcon,
  SortAscendingIcon,
  SortDescendingIcon,
  SortIcon,
  TaskIcon,
  WarningIcon,
  iconSize,
} from "@/components/ui/icons";
import PageWash from "@/components/ui/PageWash";
import ProgressRing from "@/components/ui/ProgressRing";
import SearchField from "@/components/ui/SearchField";
import SectionHeading, { RowMark } from "@/components/ui/SectionHeading";
import SkillEmblem from "@/components/ui/SkillEmblem";
import SkillMark from "@/components/ui/SkillMark";
import { skillIcons } from "@/components/ui/skill-icons";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import t from "@/components/ui/Type.module.css";
import {
  emptyQuery,
  filterLibrary,
  isActive,
  libraryOptions,
  resumeList,
  statusLabel,
  type LibraryQuery,
} from "@/lib/landing-library";
import { cefrName } from "@/lib/cefr";
import { lessonDepthKey } from "@/lib/lesson-build-view";
import type { LandingItem, LandingSkill, LibrarySkill } from "@/lib/server/skill-landing";
import { useAIProvider } from "@/lib/use-ai-provider";
import { useGlide } from "@/lib/use-glide";
import { landingCopy } from "./landing-copy";
import s from "./SkillLanding.module.css";

const short = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });
const order = (n: number) => ({ "--motion-order": n }) as CSSProperties;
const count = (n: number, [one, many]: readonly [string, string]) => `${n} ${n === 1 ? one : many}`;
/** While a lesson is being prepared, the page reads the library again this often. */
const LIVE_MS = 3000;
const SHOWN = 6;

function create(skill: LandingSkill) {
  window.dispatchEvent(new CustomEvent("frenchprep:create-lesson", { detail: { skill } }));
}

/** The mark that says what sort of thing a row is: an exam set, a writing exercise, a lesson. */
function kindIcon(item: Pick<LandingItem, "format">, skill: LibrarySkill) {
  if (item.format === "exam") return ActivityListIcon;
  return skill === "writing" ? EditIcon : skillIcons[skill];
}
function KindIcon({ skill, ...props }: { skill: LibrarySkill; size: number; "aria-hidden": "true" }) {
  const Icon = kindIcon({ format: "lesson" }, skill);
  return <Icon {...props} />;
}

/** Where an item stands, in words: « À faire », « 7/10 », « Brouillon · 12 sur 60 mots ». */
function standing(item: LandingItem) {
  if (item.status === "started") return `Brouillon · ${item.ring ? `${item.ring.value} sur ${item.ring.max} mots` : "en cours"}`;
  if (item.status === "done") return item.progress ?? statusLabel.done;
  return statusLabel[item.status];
}

function Standing({ item, skill }: { item: LandingItem; skill: LibrarySkill }) {
  const words = standing(item);
  if (item.status === "preparing" || item.status === "partial" || item.status === "failed")
    return (
      <Badge
        tone={item.status === "failed" ? "warn" : "neutral"}
        icon={
          item.status === "preparing" ? (
            <LaterIcon size={iconSize.xs} />
          ) : item.status === "failed" ? (
            <WarningIcon size={iconSize.xs} />
          ) : (
            <PartialIcon size={iconSize.xs} />
          )
        }
      >
        {words}
      </Badge>
    );
  return (
    <span className={s.standing}>
      <ProgressRing value={item.ring?.value} max={item.ring?.max} tone={skill} />
      <span className={`${t.meta} ${item.status === "started" ? s.draft : ""}`}>{words}</span>
    </span>
  );
}

/** Tries again what isn't done of a lesson whose preparation stopped. */
function useRetry() {
  const router = useRouter();
  const { provider } = useAIProvider();
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState<Record<string, string>>({});
  async function retry(id: string) {
    setBusy(id);
    setProblem((now) => ({ ...now, [id]: "" }));
    let questionCount: number | undefined;
    try {
      const saved = Number(localStorage.getItem(lessonDepthKey(id)));
      questionCount = Number.isInteger(saved) && saved > 0 ? saved : undefined;
    } catch {}
    try {
      const response = await fetch(`/api/lessons/${encodeURIComponent(id)}/build`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "retry", provider, questionCount }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "La préparation n’a pas pu reprendre. Réessayez.");
      router.refresh();
    } catch (error) {
      setProblem((now) => ({ ...now, [id]: error instanceof Error ? error.message : "La préparation n’a pas pu reprendre." }));
    } finally {
      setBusy("");
    }
  }
  return { retry, busy, problem, manual: provider === "manual" };
}

function Row({
  item,
  skill,
  index,
  retry,
}: {
  item: LandingItem;
  skill: LibrarySkill;
  index: number;
  retry: ReturnType<typeof useRetry>;
}) {
  const meta = [item.detail, item.exam, item.level, short.format(new Date(item.createdAt))].filter(Boolean).join(" · ");
  const problem = retry.problem[item.id];
  return (
    <li id={`row-${item.id}`} className={`${s.item} motion-enter`} style={order(Math.min(index, 8))} data-status={item.status}>
      <SurfaceButton href={item.href} className={`${s.row} motion-lift`} data-whole-row>
        <RowMark icon={kindIcon(item, skill)} tone={skill} />
        <span className={s.rowText}>
          <span className={`${t.body} ${s.name}`}>{item.title}</span>
          <span className={`${t.meta} ${s.clamp}`}>{meta}</span>
        </span>
        <Standing item={item} skill={skill} />
      </SurfaceButton>
      {item.retry && !retry.manual && (
        <ControlButton
          variant="icon"
          tooltip="Reprendre la préparation"
          className={s.retry}
          disabled={retry.busy === item.id}
          onClick={() => void retry.retry(item.id)}
        >
          <RestartIcon size={iconSize.md} />
        </ControlButton>
      )}
      {problem && (
        <p className={`${t.meta} ${s.problem}`} role="alert">
          {problem}
        </p>
      )}
    </li>
  );
}

/** The hero: the competence, then the next thing with its one button, and its emblem beside. */
function Hero({ skill, items, scope }: { skill: LandingSkill; items: LandingItem[]; scope?: string }) {
  const copy = landingCopy[skill];
  const [replay, setReplay] = useState(0);
  const last = useRef(0);
  const again = () => {
    if (Date.now() - last.current < 1600) return;
    last.current = Date.now();
    setReplay((n) => n + 1);
  };
  const lead = resumeList(items, 1)[0];
  const done = items.filter((item) => item.status === "done").length;
  const preparing = items.filter((item) => item.status === "preparing").length;
  const exams = items.filter((item) => item.format === "exam").length;
  const summary = items.length
    ? [
        count(items.length - exams, copy.unit),
        exams ? count(exams, ["épreuve", "épreuves"]) : "",
        done ? `${done} faite${done === 1 ? "" : "s"}` : "",
        preparing ? `${preparing} en préparation` : "",
      ]
        .filter(Boolean)
        .join(" · ")
    : "Votre bibliothèque est vide";
  const createButton = (primary: boolean) => (
    <ControlButton
      variant={primary ? "primary" : "secondary"}
      size="comfortable"
      icon={<AiIcon size={iconSize.md} />}
      onClick={() => create(skill)}
      onMouseEnter={primary ? again : undefined}
      onFocus={primary ? again : undefined}
    >
      {copy.create}
    </ControlButton>
  );
  return (
    <Surface as="section" material="panel" padding="none" tint={skill} className={`${s.hero} motion-enter`} style={order(0)} aria-label={copy.title}>
      <div className={s.heroText}>
        <span className={s.titleRow}>
          <SkillMark skill={skill} size="lg" />
          <span className={s.titles}>
            <h1 className={t.pageTitle}>{copy.title}</h1>
            <span className={t.meta}>{scope ? `${scope} · ${summary}` : summary}</span>
          </span>
        </span>
        <div className={s.next} aria-label="Ensuite" role="group">
          <span className={t.label}>
            {lead ? (lead.status === "started" ? "Reprendre où vous en étiez" : "Ensuite") : items.length ? "Tout est fait" : "Pour commencer"}
          </span>
          {lead ? (
            <>
              <h2 className={t.panelTitle}>{lead.title}</h2>
              <span className={s.nextMeta}>
                <Standing item={lead} skill={skill} />
                <span className={t.meta}>{[lead.detail, lead.exam, lead.level].filter(Boolean).join(" · ")}</span>
              </span>
              <span className={s.actions}>
                <ControlLink
                  href={lead.href}
                  variant="primary"
                  size="comfortable"
                  icon={<ContinueIcon size={iconSize.md} />}
                  onMouseEnter={again}
                  onFocus={again}
                >
                  {lead.status === "started" ? "Continuer" : "Commencer"}
                </ControlLink>
                {createButton(false)}
              </span>
            </>
          ) : (
            <>
              <h2 className={t.panelTitle}>{items.length ? "Rien n’attend : à vous de choisir" : copy.first}</h2>
              <p className={`${t.meta} ${s.helper}`}>{items.length ? copy.allDone : copy.empty}</p>
              <span className={s.actions}>{createButton(true)}</span>
            </>
          )}
        </div>
      </div>
      <div className={s.heroMark}>
        <SkillEmblem skill={skill} replay={replay} />
      </div>
    </Surface>
  );
}

function Starts({ skill }: { skill: LandingSkill }) {
  return (
    <section className={s.starts} aria-label="Commencer autre chose">
      <SectionHeading icon={AddIcon} tone={skill} className={s.onWash}>
        Commencer autre chose
      </SectionHeading>
      <div className={s.tiles}>
        {landingCopy[skill].starts.map((start, index) => (
          <Surface
            key={start.name}
            as={SurfaceButton}
            material="panel"
            padding="none"
            className={`${s.tile} motion-enter motion-lift`}
            style={order(index + 1)}
            onClick={() => create(skill)}
            data-whole-row
          >
            <RowMark icon={start.icon} tone={skill} size="lg" />
            <span className={`${t.body} ${s.name}`}>{start.name}</span>
            <span className={t.meta}>{start.meta}</span>
          </Surface>
        ))}
      </div>
    </section>
  );
}

function LibraryControls({
  items,
  skill,
  query,
  setQuery,
}: {
  items: LandingItem[];
  skill: LibrarySkill;
  query: LibraryQuery;
  setQuery: (next: LibraryQuery) => void;
}) {
  const options = libraryOptions(items);
  const set = (part: Partial<LibraryQuery>) => setQuery({ ...query, ...part });
  return (
    <div className={s.controls}>
      <SearchField
        label="Rechercher dans la bibliothèque"
        placeholder="Titre, thème, tâche, examen ou niveau"
        value={query.text}
        onChange={(event) => set({ text: event.target.value })}
        className={s.search}
      />
      {options.exams.length > 1 && (
        <FilterGroup label="Examen" icon={<ExamIcon size={iconSize.md} />} value={query.exam} onChange={(exam) => set({ exam, task: "" })}
          options={options.exams.map((value) => ({ value, label: value }))} />
      )}
      {options.levels.length > 1 && (
        <FilterGroup label="Niveau" icon={<LevelIcon size={iconSize.md} />} value={query.level} onChange={(level) => set({ level })}
          options={options.levels.map((value) => {
            // A level's badge beside its CECRL name (« B1 » Seuil); « Niveaux variés » has neither.
            const name = cefrName(value);
            return name ? { value, label: name, icon: <Badge size="default">{value}</Badge> } : { value, label: value };
          })} />
      )}
      {skill === "writing" && options.tasks.length > 1 && (
        <FilterGroup label="Tâche" icon={<TaskIcon size={iconSize.md} />} value={query.task} allLabel="Toutes" onChange={(task) => set({ task })}
          options={options.tasks.map((value) => ({ value, label: value }))} />
      )}
      {options.hasExams && (
        // One filter for what kind of thing it is, the old « Étendue » included: an exam set is
        // either a complete exam or a series. The options carry the rows' own kind marks.
        <FilterGroup
          label="Format"
          icon={<FormatIcon size={iconSize.md} />}
          value={query.format === "exam" && query.scope ? `exam:${query.scope}` : query.format}
          onChange={(value) => {
            const [format, scope = ""] = value.split(":");
            set({ format: format as LibraryQuery["format"], scope: scope as LibraryQuery["scope"] });
          }}
          options={[
            { value: "lesson", label: skill === "writing" ? "Exercices" : "Leçons", icon: <KindIcon skill={skill} size={iconSize.md} aria-hidden="true" /> },
            { value: "exam", label: "Format examen", icon: <ActivityListIcon size={iconSize.md} aria-hidden="true" /> },
            { value: "exam:full", label: "Examen complet", icon: <ActivityListIcon size={iconSize.md} aria-hidden="true" /> },
            { value: "exam:series", label: "Séries et extraits", icon: <ActivityListIcon size={iconSize.md} aria-hidden="true" /> },
          ]}
        />
      )}
      <FilterGroup
        label="Tri"
        // The pill shows the order in use: newest first unless another is chosen.
        icon={<SortDescendingIcon size={iconSize.md} />}
        allLabel="Plus récents"
        value={query.sort === "newest" ? "" : query.sort}
        onChange={(sort) => set({ sort: (sort || "newest") as LibraryQuery["sort"] })}
        options={[
          { value: "oldest", label: "Plus anciens", icon: <SortAscendingIcon size={iconSize.md} /> },
          { value: "title", label: "A–Z", icon: <SortIcon size={iconSize.md} /> },
        ]}
      />
      {isActive(query) && (
        <ControlButton variant="quiet" size="row" icon={<CloseIcon size={iconSize.md} />} onClick={() => setQuery(emptyQuery)}>
          Effacer les filtres
        </ControlButton>
      )}
    </div>
  );
}

/** A count that settles when it changes. */
const Count = ({ n }: { n: number }) => (
  <span key={n} className="motion-settle">
    {n}
  </span>
);

/** The library: what's left, what's done, search, filters and sort. The speaking landing shares it (12.6). */
export function Library({ skill, items }: { skill: LibrarySkill; items: LandingItem[] }) {
  const [query, setQuery] = useState(emptyQuery);
  // Open on what's left to do; with nothing left, on everything rather than an empty tab.
  const [tab, setTab] = useState<"todo" | "done" | "all">(() =>
    items.some((item) => item.status !== "done") ? "todo" : "all",
  );
  const [all, setAll] = useState(false);
  const retry = useRetry();
  const list = useRef<HTMLUListElement>(null);
  const filtered = filterLibrary(items, query);
  const todo = filtered.filter((item) => item.status !== "done");
  const done = filtered.filter((item) => item.status === "done");
  const chosen = tab === "todo" ? todo : tab === "done" ? done : filtered;
  const shown = all || isActive(query) ? chosen : chosen.slice(0, SHOWN);
  useGlide(list, "li[id]", shown.map((item) => item.id).join());
  if (!items.length) return null;
  return (
    <Surface as="section" material="panel" padding="none" className={`${s.panel} motion-enter`} style={order(4)} aria-label="Bibliothèque">
      <div className={s.libraryHead}>
        <SectionHeading icon={LibraryIcon} tone={skill}>Bibliothèque</SectionHeading>
        <Tabs
          label="Afficher"
          value={tab}
          onChange={(value) => {
            setTab(value);
            setAll(false);
          }}
          items={[
            { id: "todo", label: <>À faire · <Count n={todo.length} /></> },
            { id: "done", label: <>Faites · <Count n={done.length} /></> },
            { id: "all", label: <>Tout · <Count n={filtered.length} /></> },
          ]}
        />
      </div>
      <LibraryControls items={items} skill={skill} query={query} setQuery={setQuery} />
      {isActive(query) && (
        <p className={t.meta} role="status">
          {filtered.length} résultat{filtered.length === 1 ? "" : "s"}
        </p>
      )}
      {shown.length ? (
        <ul className={s.rows} ref={list}>
          {shown.map((item, index) => (
            <Row key={item.id} item={item} skill={skill} index={index} retry={retry} />
          ))}
        </ul>
      ) : (
        <p className={`${t.meta} ${s.none}`}>
          {tab === "done" && !isActive(query)
            ? "Rien de fait pour l’instant : ce que vous terminez viendra ici."
            : tab === "todo" && !isActive(query)
              ? "Tout est fait ici : retrouvez tout dans « Tout »."
              : "Rien ne correspond. Changez la recherche ou effacez les filtres."}
        </p>
      )}
      {!all && !isActive(query) && chosen.length > SHOWN && (
        <span>
          <ControlButton variant="secondary" size="row" icon={<DisclosureIcon size={iconSize.md} />} onClick={() => setAll(true)}>
            Tout afficher ({chosen.length})
          </ControlButton>
        </span>
      )}
    </Surface>
  );
}

/**
 * A skill's landing (12.2, the user's pick: « Reprendre d'abord », enriched). Over the competence's
 * wash: the hero with the next thing to do and the skill's emblem, the ways to start something new,
 * then the library with what's left, what's done, search, filters and sort. While a lesson is
 * being prepared the page reads the library again, so it shows the moment it's ready or stopped.
 */
export default function SkillLanding({
  skill,
  items,
  scope,
}: {
  skill: LandingSkill;
  items: LandingItem[];
  /** A narrower view, such as the exercises of one lesson, named in the hero's line. */
  scope?: string;
}) {
  const router = useRouter();
  const live = items.some((item) => item.status === "preparing");
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => router.refresh(), LIVE_MS);
    return () => clearInterval(timer);
  }, [live, router]);
  return (
    <div className={s.page} data-page="skill-landing" data-skill={skill}>
      <PageWash skill={skill} />
      <Hero skill={skill} items={items} scope={scope} />
      <Starts skill={skill} />
      <Library skill={skill} items={items} />
    </div>
  );
}
