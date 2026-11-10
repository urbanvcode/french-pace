"use client";

import { useRef, useState, type CSSProperties } from "react";
import Badge from "@/components/ui/Badge";
import Chip from "@/components/ui/Chip";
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
  SortIcon,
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
  type LibraryQuery,
} from "@/lib/landing-library";
import type { LandingData, LandingItem, LandingSkill } from "@/lib/server/skill-landing";
import { useGlide } from "@/lib/use-glide";
import { landingCopy, sampleNotes } from "./content";
import s from "./landings.module.css";

const short = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });
const order = (n: number) => ({ "--motion-order": n }) as CSSProperties;
const count = (n: number, [one, many]: readonly [string, string]) => `${n} ${n === 1 ? one : many}`;
const skillName: Record<LandingSkill, string> = { listening: "Écoute", reading: "Lecture", writing: "Écriture" };

function create(skill: LandingSkill) {
  window.dispatchEvent(new CustomEvent("frenchprep:create-lesson", { detail: { skill } }));
}

/** The mark that says what sort of thing a row is: an exam set, a writing exercise, a lesson. */
function kindIcon(item: LandingItem, skill: LandingSkill) {
  if (item.format === "exam") return ActivityListIcon;
  return skill === "writing" ? EditIcon : skillIcons[skill];
}

/** Where an item stands, in words: « À faire », « 7/10 », « Brouillon · 12 sur 60 mots ». */
function standing(item: LandingItem) {
  if (item.status === "started") return `Brouillon · ${item.ring ? `${item.ring.value} sur ${item.ring.max} mots` : "en cours"}`;
  if (item.status === "done") return item.progress ?? "Faite";
  if (item.status === "preparing") return "En préparation";
  if (item.status === "partial") return "Prête en partie";
  return "À faire";
}

function Standing({ item, skill }: { item: LandingItem; skill: LandingSkill }) {
  const words = standing(item);
  if (item.status === "preparing" || item.status === "partial")
    return (
      <Badge icon={item.status === "preparing" ? <LaterIcon size={iconSize.xs} /> : <PartialIcon size={iconSize.xs} />}>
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

function Row({ item, skill, index }: { item: LandingItem; skill: LandingSkill; index: number }) {
  const meta = [item.detail, item.exam, item.level, short.format(new Date(item.createdAt))].filter(Boolean).join(" · ");
  return (
    <li id={`row-${item.id}`} className="motion-enter" style={order(Math.min(index, 8))}>
      <SurfaceButton href={item.href} className={`${s.row} motion-lift`} data-whole-row>
        <RowMark icon={kindIcon(item, skill)} tone={skill} />
        <span className={s.rowText}>
          <span className={`${t.body} ${s.name}`}>{item.title}</span>
          <span className={`${t.meta} ${s.clamp}`}>{meta}</span>
        </span>
        <Standing item={item} skill={skill} />
      </SurfaceButton>
    </li>
  );
}

/** The hero: the competence, then the next thing with its one button, and the emblem beside. */
function Hero({ skill, items }: { skill: LandingSkill; items: LandingItem[] }) {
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
            <span className={t.meta}>{summary}</span>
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
  skill: LandingSkill;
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
        <FilterGroup label="Examen" value={query.exam} onChange={(exam) => set({ exam, task: "" })}
          options={options.exams.map((value) => ({ value, label: value }))} />
      )}
      {options.levels.length > 1 && (
        <FilterGroup label="Niveau" value={query.level} onChange={(level) => set({ level })}
          options={options.levels.map((value) => ({ value, label: value }))} />
      )}
      {skill === "writing" && options.tasks.length > 1 && (
        <FilterGroup label="Tâche" value={query.task} allLabel="Toutes" onChange={(task) => set({ task })}
          options={options.tasks.map((value) => ({ value, label: value }))} />
      )}
      {options.hasExams && (
        <FilterGroup label="Format" value={query.format} onChange={(format) => set({ format: format as LibraryQuery["format"] })}
          options={[{ value: "lesson", label: "Leçons et exercices" }, { value: "exam", label: "Format examen" }]} />
      )}
      <FilterGroup
        label="Tri"
        allLabel="Plus récents"
        value={query.sort === "newest" ? "" : query.sort}
        onChange={(sort) => set({ sort: (sort || "newest") as LibraryQuery["sort"] })}
        options={[
          { value: "oldest", label: "Plus anciens", icon: <SortIcon size={iconSize.md} /> },
          { value: "title", label: "A–Z", icon: <SortIcon size={iconSize.md} /> },
        ]}
      />
      {isActive(query) && (
        <ControlButton variant="quiet" size="row" icon={<CloseIcon size={iconSize.md} />} onClick={() => setQuery(emptyQuery)}>
          Effacer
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

function Library({ skill, items }: { skill: LandingSkill; items: LandingItem[] }) {
  const [query, setQuery] = useState(emptyQuery);
  // Open on what's left to do; with nothing left, on everything rather than an empty tab.
  const [tab, setTab] = useState<"todo" | "done" | "all">(() =>
    items.some((item) => item.status !== "done") ? "todo" : "all",
  );
  const [all, setAll] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const filtered = filterLibrary(items, query);
  const todo = filtered.filter((item) => item.status !== "done");
  const done = filtered.filter((item) => item.status === "done");
  const chosen = tab === "todo" ? todo : tab === "done" ? done : filtered;
  const shown = all || isActive(query) ? chosen : chosen.slice(0, 6);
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
      {shown.length ? (
        <ul className={s.rows} ref={list}>
          {shown.map((item, index) => (
            <Row key={item.id} item={item} skill={skill} index={index} />
          ))}
        </ul>
      ) : (
        <p className={`${t.meta} ${s.none}`}>
          {tab === "done" && !isActive(query) ? "Rien de fait pour l’instant : vos séances terminées viendront ici." : "Rien ne correspond. Changez la recherche ou effacez les filtres."}
        </p>
      )}
      {!all && !isActive(query) && chosen.length > 6 && (
        <span>
          <ControlButton variant="secondary" size="row" icon={<DisclosureIcon size={iconSize.md} />} onClick={() => setAll(true)}>
            Tout afficher ({chosen.length})
          </ControlButton>
        </span>
      )}
    </Surface>
  );
}

export default function LandingsSample({ data }: { data: LandingData[] }) {
  const [skill, setSkill] = useState<LandingSkill>("listening");
  const [empty, setEmpty] = useState(false);
  const items = empty ? [] : (data.find((entry) => entry.skill === skill)?.items ?? []);
  return (
    <div className={s.page} data-page="landings-sample" data-skill={skill}>
      <PageWash skill={skill} />
      <Surface as="section" material="panel" padding="none" className={s.sampleBar} aria-label="Échantillon">
        <span className={t.label}>Échantillon A · Reprendre d’abord, version enrichie</span>
        <p className={t.meta}>{sampleNotes.real}</p>
        <div className={s.sampleControls}>
          <Tabs label="Compétence" value={skill} onChange={setSkill}
            items={(["listening", "reading", "writing"] as const).map((id) => ({ id, label: skillName[id] }))} />
          <Chip selected={empty} onClick={() => setEmpty(!empty)}>Bibliothèque vide</Chip>
        </div>
      </Surface>
      <div key={`${skill}-${empty}`} className={s.screen}>
        <Hero skill={skill} items={items} />
        <Starts skill={skill} />
        <Library skill={skill} items={items} />
      </div>
      <Surface as="section" material="panel" padding="none" className={s.panel} aria-label="L’idée">
        <h2 className={t.panelTitle}>L’idée</h2>
        {sampleNotes.lines.map((line) => (
          <p key={line} className={t.body}>{line}</p>
        ))}
      </Surface>
    </div>
  );
}
