// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Chip, { AttachedChip } from "@/components/ui/Chip";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import DateRangePicker, { datePresets } from "@/components/ui/DateRangePicker";
import Popover from "@/components/ui/Popover";
import SearchField from "@/components/ui/SearchField";
import SkillDrawing from "@/components/ui/SkillDrawing";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Surface from "@/components/ui/Surface";
import Tabs from "@/components/ui/Tabs";
import t from "@/components/ui/Type.module.css";
import {
  ActivityListIcon,
  AddIcon,
  AllActivitiesIcon,
  CardsViewIcon,
  CatchUpIcon,
  CloseIcon,
  CorrectIcon,
  DisclosureIcon,
  FilterIcon,
  LevelIcon,
  ListIcon,
  NextIcon,
  PlannerIcon,
  PreviousIcon,
  SaveActivityIcon,
  SavedActivityIcon,
  TodayIcon,
  UpcomingIcon,
  iconSize,
} from "@/components/ui/icons";
import { ErrorMessage } from "@/components/ui";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { openCreator } from "@/components/create/events";
import { stageIcons } from "@/components/schedule/StageLabel";
import { stageLabels } from "@/lib/schedule/engine";
import { normalizeTopic, scheduledActivityLink } from "@/lib/schedule/activity-launch";
import { addDays, formatDate, formatMinutes, localDate, weekStart } from "@/lib/schedule/planner";
import { studentActivityCopy } from "@/lib/schedule/student-copy";
import { skillColors, skills, type SkillId } from "@/lib/skill-appearance";
import { useGlide } from "@/lib/use-glide";
import ActivityCard, { cardState, type ActivityTask } from "./ActivityCard";
import ActivityRow from "./ActivityRow";
import PageHero from "./PageHero";
import { useSavedActivities, versionOf } from "./useSavedActivities";
import s from "./ActivityCollection.module.css";

type Task = ActivityTask;
type Range = "due" | "overdue" | "future" | "done" | "saved" | "all";
type Sort = "day" | "length" | "title";

const ranges: { id: Range; label: string; short: string; icon: typeof TodayIcon }[] = [
  { id: "due", label: "Activités d’aujourd’hui", short: "Aujourd’hui", icon: TodayIcon },
  { id: "overdue", label: "Activités manquées et non terminées", short: "À rattraper", icon: CatchUpIcon },
  { id: "future", label: "À venir", short: "À venir", icon: UpcomingIcon },
  { id: "done", label: "Validées", short: "Validées", icon: CorrectIcon },
  { id: "saved", label: "Activités enregistrées", short: "Enregistrées", icon: SaveActivityIcon },
  { id: "all", label: "Toutes les activités", short: "Toutes", icon: AllActivitiesIcon },
];
const skillOrder: SkillId[] = ["listening", "reading", "writing", "speaking", "vocabulary", "grammar"];
/** What the page says first, for each range. « Aujourd’hui » says what is left instead. */
const titles: Record<Exclude<Range, "due">, string> = {
  overdue: "À rattraper, quand vous voulez",
  future: "Les jours qui viennent",
  done: "Ce que vous avez fini",
  saved: "Vos activités enregistrées",
  all: "Tout votre programme",
};
/** The same, inside a sentence. */
const places: Record<Range, string> = { due: "aujourd’hui", overdue: "à rattraper", future: "à venir", done: "parmi vos activités finies", saved: "parmi vos activités enregistrées", all: "dans votre programme" };
const longDay = (date: string, today: string) =>
  date === today ? "Aujourd’hui" : date === addDays(today, 1) ? "Demain" : new Date(`${date}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const skillOf = (skill: string) => (skill in skills ? skill : "reading") as SkillId;
const VIEW_KEY = "frenchprep:activities-view";
/** A long list shows this many, then the rest on demand. */
const FIRST = 30;

/** One line of the filter panel: its name, then its choices. */
function Facet({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className={s.facet} role="group" aria-label={name}>
      <span>{name}</span>
      <div>{children}</div>
    </div>
  );
}

/**
 * The activities (22 Dec 2026): a sentence that says where you are, one bar (when, a search, « Filtrer »),
 * then each day as equal cards or as rows, a week at a time. Both follow the same colour rule. A filter
 * with nothing here shows where it does exist.
 */
export default function ActivityCollection({
  tasks: planTasks,
  onToggle,
  onDelete,
  saved: startSaved = false,
  head,
}: {
  tasks: Task[];
  onToggle: (task: Task) => Promise<void>;
  onDelete: (task: Task) => Promise<void>;
  /** Opens on « Enregistrées », the kept versions. */
  saved?: boolean;
  /** The page's switch and « Créer », the first line of its first card. */
  head: ReactNode;
}) {
  const savedList = useSavedActivities();
  const [range, setRange] = useState<Range>(startSaved ? "saved" : "due");
  const saved = range === "saved";
  const tasks = saved ? savedList.tasks : planTasks;
  /** One entry per card: a saved version is its own, even beside another of the same activity. */
  const keyOf = (task: Task) => task.savedAttemptId || `${task.scheduleId}:${task.activity.id}`;
  const { confirm, confirmDialog } = useConfirmDialog();
  const [view, setView] = useState<"cards" | "list">("cards");
  const [skill, setSkill] = useState<SkillId | null>(null);
  const [query, setQuery] = useState("");
  const [stages, setStages] = useState<string[]>([]);
  const [levels, setLevels] = useState<string[]>([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState<Sort>("day");
  const [everything, setEverything] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState("");
  /** The card that shows its back, and the week in front. */
  const [turned, setTurned] = useState<string | null>(null);
  const [week, setWeek] = useState<string | null>(null);
  useEffect(() => {
    try {
      if (localStorage.getItem(VIEW_KEY) === "list") setView("list");
    } catch {}
  }, []);
  const today = localDate();
  const state = (task: Task) => (task.activity.checked ? "done" : task.dateKey < today ? "overdue" : task.dateKey === today ? "today" : "planned");
  const inRange = (task: Task, id: Range) =>
    id === "all" ||
    id === "saved" ||
    (id === "due" && task.dateKey === today) ||
    (id === "overdue" && state(task) === "overdue") ||
    (id === "future" && state(task) === "planned") ||
    (id === "done" && state(task) === "done");
  const searchText = (task: Task) => normalizeTopic([task.activity.title, task.activity.guidance, task.activity.objective, task.activity.focusItems?.join(" "), task.scheduleTitle].join(" "));
  type Side = "skill" | "stage" | "level" | "dates" | "range";
  /** Every filter but the one named, so a group only offers what choosing in it would find. */
  const matches = (task: Task, except?: Side) =>
    (except === "skill" || !skill || task.activity.skill === skill) &&
    (except === "range" || inRange(task, range)) &&
    (except === "stage" || !stages.length || stages.includes(task.activity.learningStage || "")) &&
    (except === "level" || !levels.length || levels.includes(task.activity.cefrLevel || "")) &&
    (except === "dates" || ((!from || task.dateKey >= from) && (!to || task.dateKey <= to))) &&
    (!query || searchText(task).includes(normalizeTopic(query)));
  const filtered = tasks.filter((task) => matches(task));
  const offers = (side: Side, chosen: boolean, test: (task: Task) => boolean) => chosen || tasks.some((task) => matches(task, side) && test(task));

  const newestFirst = range === "done" || saved;
  const titleOf = (task: Task) => studentActivityCopy(task.activity).heading;
  const sorted = [...filtered].sort((a, b) =>
    sort === "length" ? a.activity.minutes - b.activity.minutes : sort === "title" ? titleOf(a).localeCompare(titleOf(b), "fr") : a.dateKey.localeCompare(b.dateKey) * (newestFirst ? -1 : 1),
  );
  // By day, a week at a time once there are several: the latest first when they are done.
  const weeks = [...new Set(sorted.map((task) => weekStart(task.dateKey)))].sort();
  const thisWeek = weekStart(today);
  const paged = sort === "day" && !saved && range !== "due" && range !== "overdue" && weeks.length > 1;
  const shownWeek = week && weeks.includes(week) ? week : (newestFirst ? weeks.at(-1) : (weeks.find((item) => item >= thisWeek) ?? weeks.at(-1)));
  const weekAt = shownWeek ? weeks.indexOf(shownWeek) : -1;
  const inWeek = paged ? sorted.filter((task) => weekStart(task.dateKey) === shownWeek) : sorted;
  const shown = paged || everything ? inWeek : inWeek.slice(0, FIRST);
  // One group when the day is known already, or isn't the order.
  const flat = sort !== "day" || saved || range === "due" || range === "overdue";
  const days = flat ? [{ key: "all", name: "", tasks: shown }] : [...new Set(shown.map((task) => task.dateKey))].map((date) => ({ key: date, name: longDay(date, today), tasks: shown.filter((task) => task.dateKey === date) }));
  const weekName = !shownWeek ? "" : shownWeek === thisWeek ? "Cette semaine" : shownWeek === addDays(thisWeek, 7) ? "La semaine prochaine" : `Semaine du ${new Date(`${shownWeek}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}`;

  // What to do now: something begun first, then the first one still to do.
  const dueNow = planTasks.filter((task) => state(task) === "today");
  const nextOne = dueNow.find((task) => cardState(task, today) === "progress") ?? dueNow.find((task) => cardState(task, today) === "today");
  const title =
    range !== "due"
      ? titles[range]
      : dueNow.length
        ? `Encore ${dueNow.length} ${dueNow.length > 1 ? "activités" : "activité"}, ${formatMinutes(dueNow.reduce((sum, task) => sum + task.activity.minutes, 0))}`
        : planTasks.some((task) => task.dateKey === today)
          ? "Votre journée est faite"
          : "Rien de prévu aujourd’hui";
  const doneToday = planTasks.filter((task) => task.dateKey === today && task.activity.checked);
  const minutesDone = formatMinutes(doneToday.reduce((sum, task) => sum + task.activity.minutes, 0));
  const note = {
    due: doneToday.length ? `${doneToday.length} ${doneToday.length > 1 ? "activités finies" : "activité finie"}, ${minutesDone} de français.` : dueNow.length ? "Commencez par celle que vous voulez." : "Prenez de l’avance, ou créez une activité.",
    overdue: "Rien ne presse : elles vous attendent ici.",
    future: "Vous pouvez prendre de l’avance quand vous voulez.",
    done: "Revoyez une correction, ou refaites une activité.",
    saved: "Celles que vous avez gardées pour plus tard.",
    all: "Du premier jour au dernier.",
  }[range];
  /** Nothing here: the nearest that match elsewhere in the programme, what is still to do first. */
  const rank = { today: 0, overdue: 1, planned: 2, done: 3 };
  const elsewhere = filtered.length || saved ? [] : tasks.filter((task) => matches(task, "range")).sort((a, b) => rank[state(a)] - rank[state(b)] || a.dateKey.localeCompare(b.dateKey) * (state(a) === "done" ? -1 : 1)).slice(0, 5);

  // Cards and rows glide to their new place when a filter, the order or the week changes.
  const grid = useRef<HTMLDivElement>(null);
  useGlide(grid, "article[id]", shown.map(keyOf).join("|"));
  /** Any change of what is listed starts from its beginning, with every card face up. */
  const start = () => {
    setWeek(null);
    setTurned(null);
    setEverything(false);
  };
  const filter = <T,>(set: (value: T) => void) => (next: T) => {
    set(next);
    start();
  };
  const toggleIn = (list: string[], set: (next: string[]) => void, id: string) => filter(set)(list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);
  const clear = () => {
    setSkill(null);
    setQuery("");
    setStages([]);
    setLevels([]);
    setFrom("");
    setTo("");
    start();
  };
  const setLayout = (next: "cards" | "list") => {
    setView(next);
    setTurned(null);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {}
  };
  async function toggle(task: Task) {
    setPending(`${task.scheduleId}:${task.activity.id}`);
    setError("");
    try {
      await onToggle(task);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setPending(null);
    }
  }
  async function remove(task: Task) {
    if (
      !(await confirm({
        title: "Supprimer cette activité ?",
        message: "Cette activité personnalisée, ses réponses et ses corrections seront supprimées.",
        confirmLabel: "Supprimer",
        destructive: true,
      }))
    )
      return;
    setPending(`${task.scheduleId}:${task.activity.id}`);
    setError("");
    try {
      await onDelete(task);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Suppression impossible.");
    } finally {
      setPending(null);
    }
  }
  const linkOf = (task: Task) =>
    (scheduledActivityLink(task.activity, task.scheduleId) || "/flashcards?tab=activities") +
    (task.resumeAttemptId ? `&attempt=${encodeURIComponent(task.resumeAttemptId)}` : "") +
    (task.savedAttemptId ? "&from=saved" : "");
  async function toggleSaved(task: Task) {
    const version = versionOf(task);
    if (!version) return;
    setPending(keyOf(task));
    setError("");
    try {
      await savedList.toggle(version, !savedList.ids.has(version));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Enregistrement impossible.");
    } finally {
      setPending(null);
    }
  }
  const saveOf = (task: Task) => {
    const version = versionOf(task);
    return version ? { saved: savedList.ids.has(version), pending: pending !== null, onToggle: () => void toggleSaved(task) } : undefined;
  };

  /** What narrows the list, each removable on its own. */
  const active: { id: string; label: string; remove: () => void }[] = [
    ...(skill ? [{ id: "skill", label: skills[skill].shortLabel, remove: () => filter(setSkill)(null) }] : []),
    ...stages.map((id) => ({ id: `stage-${id}`, label: stageLabels[id as keyof typeof stageLabels], remove: () => toggleIn(stages, setStages, id) })),
    ...levels.map((id) => ({ id: `level-${id}`, label: `Niveau ${id}`, remove: () => toggleIn(levels, setLevels, id) })),
    ...(from || to
      ? [{ id: "dates", label: from && to ? `${formatDate(from)} → ${formatDate(to)}` : from ? `Depuis le ${formatDate(from)}` : `Jusqu’au ${formatDate(to)}`, remove: () => { setFrom(""); setTo(""); start(); } }]
      : []),
  ];
  const narrowed = active.length > 0 || !!query;
  const itemOf = (task: Task, index: number, date?: string) => {
    const shared = { task, today, pending: pending !== null, next: range === "due" && task === nextOne, date, href: linkOf(task), onToggle: () => void toggle(task), onDelete: task.custom && !saved ? () => void remove(task) : undefined, save: saveOf(task) };
    return view === "list" ? <ActivityRow key={keyOf(task)} {...shared} /> : <ActivityCard key={keyOf(task)} {...shared} order={index} turned={turned === keyOf(task)} onTurn={() => setTurned(turned === keyOf(task) ? null : keyOf(task))} />;
  };
  const listOf = (items: Task[], dated: (task: Task) => string | undefined) => <div className={view === "list" ? s.rows : s.cards}>{items.map((task, index) => itemOf(task, index, dated(task)))}</div>;
  const levelOptions = [...new Set(tasks.map((task) => task.activity.cefrLevel).filter(Boolean) as string[])].sort();

  return (
    <section className={s.collection} aria-label="Activités planifiées">
      {confirmDialog}
      <ErrorMessage message={error} />
      <PageHero top={head} title={title} note={note}>
        <Tabs<Range>
          label="Date et statut"
          size="row"
          className={s.ranges}
          value={range}
          onChange={filter(setRange)}
          items={ranges.map(({ id, label, short, icon: Icon }) => ({ id, label: short, ariaLabel: label, icon: <Icon size={iconSize.md} aria-hidden="true" /> }))}
        />
        <SearchField className={s.search} label="Rechercher une activité" value={query} placeholder="Rechercher…" onChange={(event) => filter(setQuery)(event.target.value)}>
          {query && (
            <ControlButton variant="icon" tooltip="Effacer la recherche" aria-label="Effacer la recherche" onClick={() => filter(setQuery)("")}>
              <CloseIcon size={iconSize.sm} />
            </ControlButton>
          )}
        </SearchField>
        <Popover
          label="Filtrer et trier"
          className={s.panel}
          trigger={(props) => (
            <ControlButton size="row" className={s.filter} data-on={active.length > 0 || undefined} icon={<FilterIcon size={iconSize.md} aria-hidden="true" />} {...props}>
              {active.length ? `Filtrer · ${active.length}` : "Filtrer"}
            </ControlButton>
          )}
        >
          <div className={s.facets}>
            <div className={s.pictures} role="group" aria-label="Compétence">
              {skillOrder.map((id) => (
                <SurfaceButton key={id} aria-pressed={skill === id} aria-label={skills[id].shortLabel} disabled={!offers("skill", skill === id, (task) => task.activity.skill === id)} style={{ "--tone": skillColors[id] } as CSSProperties} onClick={() => filter(setSkill)(skill === id ? null : id)}>
                  <SkillDrawing skill={id} />
                  {skills[id].shortLabel}
                </SurfaceButton>
              ))}
            </div>
            <Facet name="Étape">
              {Object.entries(stageLabels).filter(([id]) => offers("stage", stages.includes(id), (task) => task.activity.learningStage === id)).map(([id, label]) => {
                const Icon = stageIcons[id as keyof typeof stageIcons];
                return (
                  <Chip key={id} selected={stages.includes(id)} icon={<Icon size={iconSize.sm} aria-hidden="true" />} onClick={() => toggleIn(stages, setStages, id)}>
                    {label}
                  </Chip>
                );
              })}
            </Facet>
            {levelOptions.length > 1 && (
              <Facet name="Niveau">
                {levelOptions.filter((id) => offers("level", levels.includes(id), (task) => task.activity.cefrLevel === id)).map((id) => (
                  <Chip key={id} selected={levels.includes(id)} icon={<LevelIcon size={iconSize.sm} aria-hidden="true" />} onClick={() => toggleIn(levels, setLevels, id)}>
                    {id}
                  </Chip>
                ))}
              </Facet>
            )}
            {range !== "due" && (
              <Facet name="Dates">
                <DateRangePicker
                  from={from}
                  to={to}
                  presets={datePresets(today)}
                  onChange={(nextFrom, nextTo) => {
                    setFrom(nextFrom);
                    setTo(nextTo);
                    start();
                  }}
                />
              </Facet>
            )}
            <Facet name="Trier par">
              <Tabs<Sort> size="row" label="Trier par" value={sort} onChange={filter(setSort)} items={[{ id: "day", label: "Jour" }, { id: "length", label: "Durée" }, { id: "title", label: "Titre" }]} />
            </Facet>
            <Facet name="Afficher en">
              <Tabs<"cards" | "list">
                size="row"
                label="Afficher en"
                value={view}
                onChange={setLayout}
                items={[
                  { id: "cards", label: "Cartes", icon: <CardsViewIcon size={iconSize.md} aria-hidden="true" /> },
                  { id: "list", label: "Liste", icon: <ListIcon size={iconSize.md} aria-hidden="true" /> },
                ]}
              />
            </Facet>
          </div>
        </Popover>
      </PageHero>
      <span className="sr-only" role="status">
        {filtered.length} / {tasks.length} activités · {formatMinutes(filtered.reduce((sum, task) => sum + task.activity.minutes, 0))}
      </span>
      {active.length > 0 && (
        <div className={`${s.active} motion-fade-in`} role="group" aria-label="Filtres actifs">
          {active.map((item) => (
            <AttachedChip key={item.id} removeLabel={`Retirer le filtre : ${item.label}`} onRemove={item.remove}>
              {item.label}
            </AttachedChip>
          ))}
          <ControlButton variant="quiet" size="row" icon={<CloseIcon size={iconSize.md} />} onClick={clear}>
            Tout effacer
          </ControlButton>
        </div>
      )}
      {paged && (
        <div className={s.week} role="group" aria-label="Semaine">
          <ControlButton variant="icon" size="row" tooltip="Semaine d’avant" disabled={weekAt <= 0} onClick={() => { setWeek(weeks[weekAt - 1]); setTurned(null); }}>
            <PreviousIcon size={iconSize.md} />
          </ControlButton>
          <b aria-live="polite">{weekName}</b>
          <ControlButton variant="icon" size="row" tooltip="Semaine d’après" disabled={weekAt >= weeks.length - 1} onClick={() => { setWeek(weeks[weekAt + 1]); setTurned(null); }}>
            <NextIcon size={iconSize.md} />
          </ControlButton>
        </div>
      )}

      {saved && !savedList.loaded ? null : saved && !tasks.length ? (
        <Surface material="surface" padding="none" className={s.empty}>
          <SavedActivityIcon size={iconSize.xl} aria-hidden="true" className={s.emptyIcon} />
          <h3 className={t.panelTitle}>Aucune activité enregistrée</h3>
          <p className={t.meta}>Une activité vous a plu ? Touchez son signet, au dos de sa carte ou en haut de l’activité : cette version vous attendra ici.</p>
          <div className={s.emptyActions}>
            <ControlButton size="row" icon={<ActivityListIcon size={iconSize.md} />} onClick={() => filter(setRange)("due")}>
              Voir les activités du jour
            </ControlButton>
          </div>
        </Surface>
      ) : !tasks.length ? (
        <Surface material="surface" padding="none" className={s.empty}>
          <AllActivitiesIcon size={iconSize.xl} aria-hidden="true" className={s.emptyIcon} />
          <h3 className={t.panelTitle}>Aucune activité pour l’instant</h3>
          <p className={t.meta}>Créez une activité pour aujourd’hui, ou un programme dans le Planifier : ses activités viendront ici.</p>
          <div className={s.emptyActions}>
            <ControlLink href="/schedule" icon={<PlannerIcon size={iconSize.md} />}>
              Ouvrir le Planifier
            </ControlLink>
            <ControlButton variant="primary" size="row" icon={<AddIcon size={iconSize.md} />} onClick={() => openCreator("activity")}>
              Créer une activité
            </ControlButton>
          </div>
        </Surface>
      ) : !filtered.length ? (
        <section className={s.elsewhere} aria-label="Ailleurs dans votre programme">
          <div className={s.nowhere}>
            <div>
              <h2 className={s.nothing}>
                {!narrowed
                  ? range === "overdue"
                    ? "Rien à rattraper"
                    : "Rien ici pour le moment"
                  : query
                    ? `Rien pour « ${query.trim()} » ${places[range]}`
                    : skill && active.length === 1
                      ? `Pas de ${skills[skillOf(skill)].label.toLowerCase()} ${places[range]}`
                      : `Rien avec ces filtres ${places[range]}`}
              </h2>
              {elsewhere.length > 0 && <p className={s.nearest}>{narrowed ? "Mais votre programme en a. Les plus proches :" : "Les plus proches de votre programme :"}</p>}
            </div>
            {narrowed && (
              <ControlButton size="row" icon={<AllActivitiesIcon size={iconSize.md} />} onClick={clear}>
                Tout afficher
              </ControlButton>
            )}
          </div>
          {elsewhere.length > 0 && <div data-activity-grid>{listOf(elsewhere, (task) => longDay(task.dateKey, today))}</div>}
        </section>
      ) : (
        <div className={s.days} ref={grid} data-activity-grid data-view={view}>
          {days.map((day) => (
            <section key={day.key} aria-label={day.name || ranges.find((item) => item.id === range)!.label}>
              {day.name && <h2 className={s.day}>{day.name}</h2>}
              {listOf(day.tasks, (task) => (day.name || range === "due" ? undefined : formatDate(task.dateKey)))}
            </section>
          ))}
          {shown.length < inWeek.length && (
            <ControlButton size="row" className={s.rest} icon={<DisclosureIcon size={iconSize.md} aria-hidden="true" />} onClick={() => setEverything(true)}>
              Voir la suite
            </ControlButton>
          )}
        </div>
      )}
    </section>
  );
}
