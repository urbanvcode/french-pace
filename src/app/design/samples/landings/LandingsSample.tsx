"use client";

import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import Badge from "@/components/ui/Badge";
import Chip, { ChipRow } from "@/components/ui/Chip";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import FilterGroup from "@/components/ui/FilterGroup";
import {
  ActivityListIcon,
  AddIcon,
  AiIcon,
  CloseIcon,
  ContinueIcon,
  CorrectIcon,
  DisclosureIcon,
  EditIcon,
  LaterIcon,
  LibraryIcon,
  PartialIcon,
  SortIcon,
  iconSize,
} from "@/components/ui/icons";
import PageWash from "@/components/ui/PageWash";
import SearchField from "@/components/ui/SearchField";
import SectionHeading, { RowMark } from "@/components/ui/SectionHeading";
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
  levelRank,
  libraryOptions,
  resumeList,
  statusLabel,
  type LibraryQuery,
} from "@/lib/landing-library";
import type { LandingData, LandingItem, LandingSkill, LandingStatus } from "@/lib/server/skill-landing";
import { directionNotes, landingCopy } from "./content";
import s from "./landings.module.css";

const short = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });
const order = (n: number) => ({ "--motion-order": n }) as CSSProperties;
const count = (n: number, [one, many]: readonly [string, string]) => `${n} ${n === 1 ? one : many}`;
const skillName: Record<LandingSkill, string> = { listening: "Écoute", reading: "Lecture", writing: "Écriture" };

function create(skill: LandingSkill) {
  window.dispatchEvent(new CustomEvent("frenchprep:create-lesson", { detail: { skill } }));
}

/** The status at the end of a row; nothing for « à faire », which is the quiet default. */
function StatusBadge({ item }: { item: LandingItem }) {
  if (item.status === "new") return null;
  const icon = {
    done: <CorrectIcon size={iconSize.xs} />,
    started: <EditIcon size={iconSize.xs} />,
    preparing: <LaterIcon size={iconSize.xs} />,
    partial: <PartialIcon size={iconSize.xs} />,
  }[item.status];
  return (
    <Badge icon={icon} tone={item.status === "started" ? "word" : "neutral"}>
      {item.status === "done" && item.progress ? item.progress : statusLabel[item.status]}
    </Badge>
  );
}

function Row({ item, skill, showLevel = true }: { item: LandingItem; skill: LandingSkill; showLevel?: boolean }) {
  const meta = [item.detail, item.exam, showLevel ? item.level : undefined, short.format(new Date(item.createdAt))]
    .filter(Boolean)
    .join(" · ");
  return (
    <li>
      <SurfaceButton href={item.href} className={s.row} data-whole-row>
        <RowMark icon={item.format === "exam" ? ActivityListIcon : skillIcons[skill]} tone={skill} />
        <span className={s.rowText}>
          <span className={`${t.body} ${s.name}`}>{item.title}</span>
          <span className={`${t.meta} ${s.clamp}`}>{meta}</span>
        </span>
        <StatusBadge item={item} />
      </SurfaceButton>
    </li>
  );
}

/** Search, filters and sort: shared controls only, one row that wraps. */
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

function Starts({ skill, compact = false }: { skill: LandingSkill; compact?: boolean }) {
  return (
    <ul className={s.rows}>
      {landingCopy[skill].starts.map((start) => (
        <li key={start.name}>
          <SurfaceButton className={`${s.row} ${s.start}`} onClick={() => create(skill)} data-whole-row>
            <RowMark icon={start.icon} tone={skill} />
            <span className={s.rowText}>
              <span className={`${t.body} ${s.name}`}>{start.name}</span>
              {!compact && <span className={t.meta}>{start.meta}</span>}
            </span>
            <AddIcon size={iconSize.md} aria-hidden="true" className={s.trail} />
          </SurfaceButton>
        </li>
      ))}
    </ul>
  );
}

function Head({ skill, items, action }: { skill: LandingSkill; items: LandingItem[]; action?: ReactNode }) {
  const copy = landingCopy[skill];
  const exams = items.filter((item) => item.format === "exam").length;
  const own = items.length - exams;
  return (
    <header className={`${s.head} motion-fade-in`}>
      <span className={s.titleRow}>
        <SkillMark skill={skill} size="lg" />
        <h1 className={t.pageTitle}>{copy.title}</h1>
      </span>
      <p className={t.meta}>
        {items.length
          ? [count(own, copy.unit), exams ? count(exams, ["épreuve", "épreuves"]) : ""].filter(Boolean).join(" · ")
          : "Rien pour l’instant"}
      </p>
      <div className={s.headActions}>
        {action}
        <ControlButton variant="primary" size="row" icon={<AiIcon size={iconSize.md} />} onClick={() => create(skill)}>
          {copy.create}
        </ControlButton>
      </div>
    </header>
  );
}

/** A · Reprendre d'abord: the next thing leads, then new ways in, then the library by status. */
function DirectionA({ skill, items }: { skill: LandingSkill; items: LandingItem[] }) {
  const [query, setQuery] = useState(emptyQuery);
  const [tab, setTab] = useState<"todo" | "done" | "all">("todo");
  const [all, setAll] = useState(false);
  const next = resumeList(items, 3);
  const [lead, ...more] = next;
  const filtered = filterLibrary(items, query);
  const todo = filtered.filter((item) => item.status !== "done");
  const done = filtered.filter((item) => item.status === "done");
  const list = tab === "todo" ? todo : tab === "done" ? done : filtered;
  const shown = all || isActive(query) ? list : list.slice(0, 6);
  return (
    <>
      <Head skill={skill} items={items} />
      <div className={s.gridA}>
        <Surface as="section" material="panel" padding="none" tint={skill} className={`${s.panel} motion-enter`} style={order(1)} aria-label="Reprendre">
          <SectionHeading icon={ContinueIcon} tone={skill}>
            {lead?.status === "started" ? "Reprendre" : "Ensuite"}
          </SectionHeading>
          {lead ? (
            <>
              <div className={s.lead}>
                <span className={t.label}>{[lead.detail, lead.exam, lead.level].filter(Boolean).join(" · ")}</span>
                <h2 className={t.panelTitle}>{lead.title}</h2>
                <span className={t.meta}>
                  {lead.status === "started" ? lead.progress : `${statusLabel[lead.status]} · ajoutée le ${short.format(new Date(lead.createdAt))}`}
                </span>
                <span>
                  <ControlLink href={lead.href} variant="primary" size="comfortable" icon={<ContinueIcon size={iconSize.md} />}>
                    {lead.status === "started" ? "Continuer" : "Commencer"}
                  </ControlLink>
                </span>
              </div>
              {more.length > 0 && <ul className={s.rows}>{more.map((item) => <Row key={item.id} item={item} skill={skill} />)}</ul>}
            </>
          ) : (
            <div className={s.lead}>
              <h2 className={t.panelTitle}>{items.length ? "Tout est fait" : "Votre première séance"}</h2>
              <p className={t.meta}>{items.length ? "Rien n’attend : commencez quelque chose de nouveau." : landingCopy[skill].empty}</p>
            </div>
          )}
        </Surface>
        <Surface as="section" material="panel" padding="none" className={`${s.panel} motion-enter`} style={order(2)} aria-label="Commencer autre chose">
          <SectionHeading icon={AddIcon} tone={skill}>Commencer autre chose</SectionHeading>
          <Starts skill={skill} />
        </Surface>
      </div>
      {items.length > 0 && (
        <Surface as="section" material="panel" padding="none" className={`${s.panel} motion-enter`} style={order(3)} aria-label="Bibliothèque">
          <div className={s.libraryHead}>
            <SectionHeading icon={LibraryIcon} tone={skill}>Bibliothèque</SectionHeading>
            <Tabs
              label="Afficher"
              value={tab}
              onChange={(value) => { setTab(value); setAll(false); }}
              items={[
                { id: "todo", label: `À faire · ${todo.length}` },
                { id: "done", label: `Faites · ${done.length}` },
                { id: "all", label: `Tout · ${filtered.length}` },
              ]}
            />
          </div>
          <LibraryControls items={items} skill={skill} query={query} setQuery={setQuery} />
          {shown.length ? (
            <ul className={s.rows}>{shown.map((item) => <Row key={item.id} item={item} skill={skill} />)}</ul>
          ) : (
            <p className={`${t.meta} ${s.none}`}>Rien ne correspond. Changez la recherche ou effacez les filtres.</p>
          )}
          {!all && !isActive(query) && list.length > 6 && (
            <span>
              <ControlButton variant="secondary" size="row" icon={<DisclosureIcon size={iconSize.md} />} onClick={() => setAll(true)}>
                Tout afficher ({list.length})
              </ControlButton>
            </span>
          )}
        </Surface>
      )}
    </>
  );
}

const NO_EXAM = "Sans format";

/** B · Par examen: the library leads, on shelves by exam then level; where you stand sits beside. */
function DirectionB({ skill, items }: { skill: LandingSkill; items: LandingItem[] }) {
  const [query, setQuery] = useState(emptyQuery);
  const [shelf, setShelf] = useState("all");
  const [status, setStatus] = useState<"" | LandingStatus>("");
  const resume = resumeList(items, 1)[0];
  const shelves = useMemo(() => {
    const names = [...new Set(items.map((item) => item.exam || NO_EXAM))];
    return names.sort((a, b) => Number(a === NO_EXAM) - Number(b === NO_EXAM) || a.localeCompare(b));
  }, [items]);
  const onShelf = filterLibrary(items, query).filter(
    (item) => (shelf === "all" || (item.exam || NO_EXAM) === shelf) && (!status || item.status === status),
  );
  const byLevel = [...new Set(onShelf.map((item) => item.level))]
    .sort((a, b) => levelRank(a) - levelRank(b) || a.localeCompare(b))
    .map((level) => ({ level, rows: onShelf.filter((item) => item.level === level) }));
  const tally = (wanted: LandingStatus) => items.filter((item) => item.status === wanted).length;
  return (
    <>
      <Head
        skill={skill}
        items={items}
        action={
          resume && (
            <ControlLink href={resume.href} variant="secondary" size="row" icon={<ContinueIcon size={iconSize.md} />}
              aria-label={`${resume.status === "started" ? "Reprendre" : "Commencer le suivant"} : ${resume.title}`}>
              {resume.status === "started" ? "Reprendre" : "Commencer le suivant"}
            </ControlLink>
          )
        }
      />
      <div className={s.gridB}>
        <Surface as="section" material="panel" padding="none" className={`${s.panel} motion-enter`} style={order(1)} aria-label="Bibliothèque">
          <SectionHeading icon={LibraryIcon} tone={skill}>Bibliothèque</SectionHeading>
          {items.length ? (
            <>
              <Tabs
                label="Rayon"
                value={shelf}
                onChange={setShelf}
                items={[{ id: "all", label: "Tout" }, ...shelves.map((name) => ({ id: name, label: name }))]}
                className={s.shelves}
              />
              <LibraryControls items={items} skill={skill} query={query} setQuery={setQuery} />
              {byLevel.length ? (
                byLevel.map((group) => (
                  <div key={group.level} className={s.group}>
                    <h3 className={t.label}>
                      {group.level} · {count(group.rows.length, landingCopy[skill].unit)}
                    </h3>
                    <ul className={s.rows}>
                      {group.rows.map((item) => <Row key={item.id} item={item} skill={skill} showLevel={false} />)}
                    </ul>
                  </div>
                ))
              ) : (
                <p className={`${t.meta} ${s.none}`}>Rien sur ce rayon avec ces choix.</p>
              )}
            </>
          ) : (
            <div className={s.lead}>
              <h2 className={t.panelTitle}>Votre bibliothèque est vide</h2>
              <p className={t.meta}>{landingCopy[skill].empty}</p>
            </div>
          )}
        </Surface>
        <div className={s.side}>
          {items.length > 0 && (
            <Surface as="section" material="panel" padding="none" tint={skill} className={`${s.panel} motion-enter`} style={order(2)} aria-label="Où vous en êtes">
              <SectionHeading icon={ContinueIcon} tone={skill}>Où vous en êtes</SectionHeading>
              <ChipRow label="Filtrer par état">
                {(["started", "new", "done"] as const).map((value) => (
                  <Chip key={value} selected={status === value} count={tally(value)} onClick={() => setStatus(status === value ? "" : value)}>
                    {statusLabel[value]}
                  </Chip>
                ))}
              </ChipRow>
              {resume && (
                <>
                  <span className={t.label}>{resume.status === "started" ? "Vous en étiez là" : "Le suivant"}</span>
                  <ul className={s.rows}>
                    <Row item={resume} skill={skill} />
                  </ul>
                </>
              )}
            </Surface>
          )}
          <Surface as="section" material="panel" padding="none" className={`${s.panel} motion-enter`} style={order(3)} aria-label="Commencer">
            <SectionHeading icon={AddIcon} tone={skill}>Commencer</SectionHeading>
            <Starts skill={skill} compact />
          </Surface>
        </div>
      </div>
    </>
  );
}

export default function LandingsSample({ data }: { data: LandingData[] }) {
  const [direction, setDirection] = useState<"a" | "b">("a");
  const [skill, setSkill] = useState<LandingSkill>("listening");
  const [empty, setEmpty] = useState(false);
  const items = empty ? [] : (data.find((entry) => entry.skill === skill)?.items ?? []);
  const notes = directionNotes[direction];
  return (
    <div className={s.page} data-page="landings-sample" data-direction={direction} data-skill={skill}>
      <PageWash skill={skill} />
      <Surface as="section" material="panel" padding="none" className={s.sampleBar} aria-label="Échantillon">
        <span className={t.label}>
          Échantillon {direction.toUpperCase()} · {notes.name}
        </span>
        <p className={t.meta}>
          Échantillon, pas l’app. Réel : vos séances, épreuves et exercices, leurs liens, leur état (quiz fait, brouillon,
          corrections), la recherche, les filtres et le créateur. Pas encore : l’état d’une génération en direct, et
          les vraies pages restent les anciennes.
        </p>
        <div className={s.sampleControls}>
          <Tabs label="Direction" value={direction} onChange={setDirection}
            items={[{ id: "a", label: "A · Reprendre d’abord" }, { id: "b", label: "B · Par examen" }]} />
          <Tabs label="Compétence" value={skill} onChange={setSkill}
            items={(["listening", "reading", "writing"] as const).map((id) => ({ id, label: skillName[id] }))} />
          <Chip selected={empty} onClick={() => setEmpty(!empty)}>Bibliothèque vide</Chip>
        </div>
      </Surface>
      {direction === "a" ? (
        <DirectionA key={`a-${skill}-${empty}`} skill={skill} items={items} />
      ) : (
        <DirectionB key={`b-${skill}-${empty}`} skill={skill} items={items} />
      )}
      <Surface as="section" material="panel" padding="none" className={s.panel} aria-label="L’idée">
        <h2 className={t.panelTitle}>L’idée de {direction.toUpperCase()}</h2>
        {notes.lines.map((line) => (
          <p key={line} className={t.body}>{line}</p>
        ))}
      </Surface>
    </div>
  );
}
