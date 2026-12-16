// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Badge from "@/components/ui/Badge";
import Chip, { AttachedChip } from "@/components/ui/Chip";
import ControlButton, { ControlGroup, ControlLink } from "@/components/ui/ControlButton";
import DataTable, { type DataColumn } from "@/components/ui/DataTable";
import DateRangePicker, { datePresets } from "@/components/ui/DateRangePicker";
import SearchField from "@/components/ui/SearchField";
import SkillMark from "@/components/ui/SkillMark";
import Surface from "@/components/ui/Surface";
import Tabs from "@/components/ui/Tabs";
import t from "@/components/ui/Type.module.css";
import {
  AddIcon,
  ActivityListIcon,
  AllActivitiesIcon,
  CatchUpIcon,
  CloseIcon,
  ContinueIcon,
  CorrectIcon,
  DeleteIcon,
  FilterIcon,
  ListIcon,
  NextIcon,
  OptionsIcon,
  PlannerIcon,
  PlayIcon,
  PreviousIcon,
  QuestionsIcon,
  ReportIcon,
  RestartIcon,
  SaveActivityIcon,
  SavedActivityIcon,
  TodayIcon,
  UpcomingIcon,
  LevelIcon,
  iconSize,
} from "@/components/ui/icons";
import { ErrorMessage } from "@/components/ui";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { stageIcons } from "@/components/schedule/StageLabel";
import { stageLabels } from "@/lib/schedule/engine";
import { scheduledActivityLink, normalizeTopic } from "@/lib/schedule/activity-launch";
import { formatDate, formatMinutes, localDate } from "@/lib/schedule/planner";
import { studentActivityCopy } from "@/lib/schedule/student-copy";
import { skills, type SkillId } from "@/lib/skill-appearance";
import { useGlide } from "@/lib/use-glide";
import ActivityCard, { activityCardGrid, cardState, stateMarks, type ActivityTask } from "./ActivityCard";
import TickRing from "@/components/ui/TickRing";
import OnDemandActivity from "./OnDemandActivity";
import { useSavedActivities, versionOf } from "./useSavedActivities";
import s from "./ActivityCollection.module.css";

type Task = ActivityTask;
type Sort = "date" | "title" | "skill" | "stage" | "level" | "minutes" | "status";
type Range = "due" | "overdue" | "future" | "done" | "all";

const statusLabels: Record<string, string> = {
  done: "Validée",
  overdue: "À rattraper",
  today: "Aujourd’hui",
  planned: "Planifiée",
};
const ranges: { id: Range; label: string; short: string; icon: typeof TodayIcon }[] = [
  { id: "due", label: "Activités d’aujourd’hui", short: "Aujourd’hui", icon: TodayIcon },
  { id: "overdue", label: "Activités manquées et non terminées", short: "À rattraper", icon: CatchUpIcon },
  { id: "future", label: "À venir", short: "À venir", icon: UpcomingIcon },
  { id: "done", label: "Validées", short: "Validées", icon: CorrectIcon },
  { id: "all", label: "Toutes les activités", short: "Tout parcourir", icon: AllActivitiesIcon },
];
const statusIcons: Record<string, typeof TodayIcon> = {
  done: CorrectIcon,
  overdue: CatchUpIcon,
  today: TodayIcon,
  planned: UpcomingIcon,
};
const skillOrder: SkillId[] = ["grammar", "vocabulary", "reading", "writing", "speaking", "listening"];
const skillName = (skill: string) => (skill in skills ? skills[skill as SkillId].shortLabel : "Vocabulaire");
const skillOf = (skill: string) => (skill in skills ? skill : "reading") as SkillId;
const VIEW_KEY = "frenchprep:activities-view";

/**
 * The Activités list (12.15): the ranges and the page's two actions, one glass panel of filters
 * (search, competences, the utilities, and the detailed filters when opened), then the cards or the
 * table, and the pages. Every part is shared; the layout is the one learners already know.
 */
export default function ActivityCollection({
  tasks: planTasks,
  onToggle,
  onDelete,
  saved = false,
}: {
  tasks: Task[];
  onToggle: (task: Task) => Promise<void>;
  onDelete: (task: Task) => Promise<void>;
  /** « Activités enregistrées »: the saved versions, with the same search, competences and views. */
  saved?: boolean;
}) {
  const router = useRouter();
  const savedList = useSavedActivities();
  const tasks = saved ? savedList.tasks : planTasks;
  const startRange: Range = saved ? "all" : "due";
  /** One entry per card: a saved version is its own, even beside another of the same activity. */
  const keyOf = (task: Task) => task.savedAttemptId || `${task.scheduleId}:${task.activity.id}`;
  const { confirm, confirmDialog } = useConfirmDialog();
  const [view, setView] = useState<"cards" | "list">("cards");
  const [range, setRange] = useState<Range>(startRange),
    [skill, setSkill] = useState("all"),
    [query, setQuery] = useState("");
  const [advanced, setAdvanced] = useState(false),
    [stages, setStages] = useState<string[]>([]),
    [levels, setLevels] = useState<string[]>([]),
    [statuses, setStatuses] = useState<string[]>([]),
    [from, setFrom] = useState(""),
    [to, setTo] = useState("");
  const [sort, setSort] = useState<{ key: Sort; descending: boolean }>({ key: "date", descending: true });
  const [page, setPage] = useState(1);
  const [pending, setPending] = useState<string | null>(null),
    [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem(VIEW_KEY) === "list") setView("list");
    } catch {}
  }, []);
  const today = localDate();
  const eventDate = (value: string) =>
    new Date(value).toLocaleString("fr-FR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const recentEvent = (task: Task) => {
    const checked = task.checkedAt ? Date.parse(task.checkedAt) : 0;
    const attempted = task.lastAttemptedAt ? Date.parse(task.lastAttemptedAt) : 0;
    if (attempted > checked && task.lastAttemptedAt) return `Essayée ${eventDate(task.lastAttemptedAt)}`;
    if (task.checkedAt) return `Validée ${eventDate(task.checkedAt)}`;
    if (task.lastAttemptedAt) return `Essayée ${eventDate(task.lastAttemptedAt)}`;
    return null;
  };
  const state = (task: Task) =>
    task.activity.checked ? "done" : task.dateKey < today ? "overdue" : task.dateKey === today ? "today" : "planned";
  const inRange = (task: Task, id: Range) =>
    id === "all" ||
    (id === "due" && state(task) === "today") ||
    (id === "overdue" && state(task) === "overdue") ||
    (id === "future" && state(task) === "planned") ||
    (id === "done" && state(task) === "done");
  const searchText = (task: Task) =>
    normalizeTopic(
      [task.activity.title, task.activity.guidance, task.activity.objective, task.activity.focusItems?.join(" "), task.scheduleTitle].join(" "),
    );
  type Facet = "skill" | "stage" | "level" | "status" | "dates";
  /** Every filter but the one named, so a group's counts say what choosing in it would give. */
  const matches = (task: Task, except?: Facet) =>
    (except === "skill" || skill === "all" || task.activity.skill === skill) &&
    inRange(task, range) &&
    (except === "stage" || !stages.length || stages.includes(task.activity.learningStage || "")) &&
    (except === "level" || !levels.length || levels.includes(task.activity.cefrLevel || "")) &&
    (except === "status" || !statuses.length || statuses.includes(state(task))) &&
    (except === "dates" || ((!from || task.dateKey >= from) && (!to || task.dateKey <= to))) &&
    (!query || searchText(task).includes(normalizeTopic(query)));
  const filtered = tasks.filter((task) => matches(task));
  const countIn = (facet: Facet, test: (task: Task) => boolean) => tasks.filter((task) => matches(task, facet) && test(task)).length;
  const toggleIn = (list: string[], set: (next: string[]) => void, id: string) => {
    set(list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);
    setPage(1);
  };
  const value = (task: Task, key: Sort): string | number =>
    key === "date"
      ? task.dateKey
      : key === "title"
        ? studentActivityCopy(task.activity).heading
        : key === "minutes"
          ? task.activity.minutes
          : key === "status"
            ? statusLabels[state(task)]
            : key === "skill"
              ? task.activity.skill
              : key === "level"
                ? task.activity.cefrLevel || ""
                : task.activity.learningStage || "";
  const sorted = [...filtered].sort((a, b) => {
    const x = value(a, sort.key),
      y = value(b, sort.key);
    return (
      (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "fr", { numeric: true })) *
        (sort.descending ? -1 : 1) || b.dateKey.localeCompare(a.dateKey)
    );
  });
  const size = view === "cards" ? 12 : 25,
    pages = Math.max(1, Math.ceil(sorted.length / size)),
    currentPage = Math.min(page, pages),
    rows = sorted.slice((currentPage - 1) * size, currentPage * size);
  // Cards glide to their new place when a filter, the sort or the page changes.
  const grid = useRef<HTMLDivElement>(null);
  const table = useRef<HTMLElement>(null);
  const order = rows.map(keyOf).join("|");
  useGlide(grid, "article[id]", order);
  useGlide(table, "tr[id]", order);
  const reset = () => {
    setRange(startRange);
    setSkill("all");
    setQuery("");
    setStages([]);
    setLevels([]);
    setStatuses([]);
    setFrom("");
    setTo("");
    setPage(1);
  };
  const hasFilters = !!(query || skill !== "all" || range !== startRange || stages.length || levels.length || statuses.length || from || to);
  const levelOptions = [...new Set(tasks.map((task) => task.activity.cefrLevel).filter(Boolean) as string[])].sort();
  const setLayout = (next: "cards" | "list") => {
    setView(next);
    setPage(1);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {}
  };
  const filter = <T,>(set: (value: T) => void) => (next: T) => {
    set(next);
    setPage(1);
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

  const columns: DataColumn<Task>[] = [
    {
      id: "date",
      label: "Date",
      sort: (task) => task.dateKey,
      render: (task) => (
        <span className={s.cellStack}>
          <span>{formatDate(task.dateKey)}</span>
          {recentEvent(task) && <span className={t.meta}>{recentEvent(task)}</span>}
        </span>
      ),
    },
    {
      id: "title",
      label: "Activité",
      main: true,
      sort: (task) => studentActivityCopy(task.activity).heading,
      render: (task) => {
        const copy = studentActivityCopy(task.activity);
        const toggleLabel = task.activity.checked ? "Marquer comme non terminée" : "Marquer comme terminée";
        return (
          <span className={s.titleCell}>
            <TickRing
              checked={!!task.activity.checked}
              tooltip={toggleLabel}
              label={`${toggleLabel} : ${copy.heading}`}
              disabled={pending !== null}
              onToggle={() => void toggle(task)}
            />
            <span className={s.cellStack}>
              <Link href={linkOf(task)} className={s.rowName}>
                <InteractiveText text={copy.heading} />
              </Link>
              {copy.context && <span className={`${t.meta} ${s.rowContext}`}>{copy.context}</span>}
            </span>
          </span>
        );
      },
    },
    {
      id: "skill",
      label: "Compétence",
      sort: (task) => task.activity.skill,
      render: (task) => (
        <span className={s.cellLine}>
          <SkillMark skill={skillOf(task.activity.skill)} size="sm" />
          {skillName(task.activity.skill)}
        </span>
      ),
    },
    {
      id: "stage",
      label: "Étape",
      sort: (task) => task.activity.learningStage || "",
      render: (task) => {
        const Stage = task.activity.learningStage ? stageIcons[task.activity.learningStage] : PlayIcon;
        return (
          <span className={s.cellLine}>
            <Stage size={iconSize.sm} aria-hidden="true" />
            {task.activity.learningStage ? stageLabels[task.activity.learningStage] : "Pratique"}
          </span>
        );
      },
    },
    { id: "level", label: "Niveau", sort: (task) => task.activity.cefrLevel || "", render: (task) => task.activity.cefrLevel || "—" },
    { id: "minutes", label: "Durée", sort: (task) => task.activity.minutes, render: (task) => formatMinutes(task.activity.minutes) },
    {
      id: "status",
      label: "Statut",
      sort: (task) => statusLabels[state(task)],
      render: (task) => {
        const shown = stateMarks[cardState(task, today)];
        const Icon = shown.icon;
        return (
          <span className={s.cellLine}>
            <Badge tone={shown.tone} icon={<Icon size={iconSize.sm} aria-hidden="true" className={cardState(task, today) === "generating" ? s.turning : undefined} />}>
              {shown.label}
            </Badge>
            {task.custom && <Badge icon={<AddIcon size={iconSize.sm} aria-hidden="true" />}>À la demande</Badge>}
          </span>
        );
      },
    },
  ];
  const rowActions = (task: Task) => {
    const title = studentActivityCopy(task.activity).heading;
    const launch = task.resumeAttemptId ? "Reprendre l’activité" : "Ouvrir l’activité";
    const save = saveOf(task);
    return (
      <span className={s.rowActions}>
        {(task.reportAttemptId || task.custom || save) && (
          <ControlGroup className={s.rowMore} aria-label={`Plus d’actions : ${title}`}>
            {save && (
              <ControlButton
                variant="icon"
                tooltip={save.saved ? "Retirer des activités enregistrées" : "Enregistrer cette version"}
                aria-label={`${save.saved ? "Retirer des activités enregistrées" : "Enregistrer cette version"} : ${title}`}
                aria-pressed={save.saved}
                disabled={save.pending}
                onClick={save.onToggle}
              >
                {save.saved ? <SavedActivityIcon size={iconSize.md} /> : <SaveActivityIcon size={iconSize.md} />}
              </ControlButton>
            )}
            {task.reportAttemptId && (
              <ControlButton
                variant="icon"
                tooltip="Voir le dernier bilan"
                aria-label={`Voir le dernier bilan : ${title}`}
                onClick={() => router.push(`${scheduledActivityLink(task.activity, task.scheduleId)!}&attempt=${encodeURIComponent(task.reportAttemptId!)}&report=1`)}
              >
                <ReportIcon size={iconSize.md} />
              </ControlButton>
            )}
            {task.custom && !saved && (
              <ControlButton
                variant="icon"
                danger
                tooltip="Supprimer l’activité personnalisée"
                aria-label={`Supprimer l’activité personnalisée : ${title}`}
                disabled={pending !== null}
                onClick={() => void remove(task)}
              >
                <DeleteIcon size={iconSize.md} />
              </ControlButton>
            )}
          </ControlGroup>
        )}
        <ControlButton
          variant="icon"
          size="row"
          className={task.activity.checked ? s.rowQuiet : s.rowRound}
          tooltip={launch}
          aria-label={`${launch} : ${title}`}
          onClick={() => router.push(linkOf(task))}
        >
          {task.resumeAttemptId ? <ContinueIcon size={iconSize.md} /> : <PlayIcon size={iconSize.md} />}
        </ControlButton>
      </span>
    );
  };
  const current = ranges.find((item) => item.id === range)!;
  /** What narrows the list beyond its range, each removable on its own. */
  const active: { id: string; label: string; remove: () => void }[] = [
    ...(query ? [{ id: "query", label: `« ${query} »`, remove: () => filter(setQuery)("") }] : []),
    ...(skill !== "all" ? [{ id: "skill", label: skillName(skill), remove: () => filter(setSkill)("all") }] : []),
    ...stages.map((id) => ({ id: `stage-${id}`, label: stageLabels[id as keyof typeof stageLabels], remove: () => toggleIn(stages, setStages, id) })),
    ...levels.map((id) => ({ id: `level-${id}`, label: `Niveau ${id}`, remove: () => toggleIn(levels, setLevels, id) })),
    ...statuses.map((id) => ({ id: `status-${id}`, label: statusLabels[id], remove: () => toggleIn(statuses, setStatuses, id) })),
    ...(from || to
      ? [{ id: "dates", label: from && to ? `${formatDate(from)} → ${formatDate(to)}` : from ? `Depuis le ${formatDate(from)}` : `Jusqu’au ${formatDate(to)}`, remove: () => { setFrom(""); setTo(""); setPage(1); } }]
      : []),
  ];
  return (
    <section className={s.collection} aria-label="Activités planifiées">
      {confirmDialog}
      <ErrorMessage message={error} />
      <div className={s.bar}>
        {saved ? (
          <span className={`${t.panelTitle} ${s.savedTitle}`}>
            <SavedActivityIcon size={iconSize.md} aria-hidden="true" />
            Activités enregistrées
          </span>
        ) : (
        <Tabs<Range>
          label="Date et statut"
          size="row"
          className={s.ranges}
          value={range}
          onChange={filter(setRange)}
          items={ranges.map(({ id, label, short, icon: Icon }) => ({
            id,
            label: short,
            ariaLabel: label,
            icon: <Icon size={iconSize.md} aria-hidden="true" />,
            count: tasks.filter((task) => inRange(task, id)).length,
          }))}
        />
        )}
        {!saved && (
        <div className={s.barActions}>
          <ControlButton
            variant="primary"
            size="row"
            icon={<AddIcon size={iconSize.md} />}
            aria-label="Créer une activité pour aujourd’hui"
            onClick={() => setCreating(true)}
          >
            Créer une activité
          </ControlButton>
        </div>
        )}
      </div>
      {creating && <OnDemandActivity buttonClass="" hideTrigger initialOpen onDismiss={() => setCreating(false)} />}

      <Surface material="panel" padding="none" className={s.tools}>
        <div className={s.toolRow}>
          <SearchField
            className={s.search}
            label="Rechercher une activité"
            value={query}
            placeholder="Activité, notion, expression…"
            onChange={(event) => filter(setQuery)(event.target.value)}
          >
            {query && (
              <ControlButton variant="icon" tooltip="Effacer la recherche" aria-label="Effacer la recherche" onClick={() => filter(setQuery)("")}>
                <CloseIcon size={iconSize.sm} />
              </ControlButton>
            )}
          </SearchField>
          <ControlGroup className={s.utilities} aria-label="Outils de la liste">
            <ControlButton
              variant="icon"
              tooltip="Filtres détaillés"
              aria-label="Filtres détaillés"
              aria-expanded={advanced}
              aria-pressed={advanced}
              onClick={() => setAdvanced(!advanced)}
            >
              <OptionsIcon size={iconSize.md} />
            </ControlButton>
            <ControlButton variant="icon" tooltip="Réinitialiser les filtres" aria-label="Réinitialiser les filtres" disabled={!hasFilters} onClick={reset}>
              <RestartIcon size={iconSize.md} />
            </ControlButton>
          </ControlGroup>
          <Tabs<"cards" | "list">
            label="Affichage"
            size="row"
            value={view}
            onChange={setLayout}
            items={[
              { id: "cards", label: "Cartes", ariaLabel: "Vue cartes", icon: <QuestionsIcon size={iconSize.md} aria-hidden="true" /> },
              { id: "list", label: "Liste", ariaLabel: "Vue liste", icon: <ListIcon size={iconSize.md} aria-hidden="true" /> },
            ]}
          />
        </div>
        <div className={s.skills} role="group" aria-label="Compétence">
          <Chip aria-label="Toutes les compétences" selected={skill === "all"} onClick={() => filter(setSkill)("all")}>
            Toutes
          </Chip>
          {skillOrder.map((id) => (
            <Chip
              key={id}
              aria-label={skills[id].shortLabel}
              selected={skill === id}
              icon={<SkillMark skill={id} size="sm" />}
              onClick={() => filter(setSkill)(id)}
            >
              {skills[id].shortLabel}
            </Chip>
          ))}
        </div>
        {advanced && (
          <div className={`${s.advanced} motion-unfold`} aria-label="Filtres détaillés" role="group">
            <div className={s.facet} role="group" aria-label="Étape">
              <span className={t.label}>Étape</span>
              <div className={s.facetChips}>
                {Object.entries(stageLabels).map(([id, label]) => {
                  const Icon = stageIcons[id as keyof typeof stageIcons];
                  return (
                    <Chip
                      key={id}
                      selected={stages.includes(id)}
                      icon={<Icon size={iconSize.sm} aria-hidden="true" />}
                      count={countIn("stage", (task) => task.activity.learningStage === id)}
                      onClick={() => toggleIn(stages, setStages, id)}
                    >
                      {label}
                    </Chip>
                  );
                })}
              </div>
            </div>
            <div className={s.facet} role="group" aria-label="Niveau">
              <span className={t.label}>Niveau</span>
              <div className={s.facetChips}>
                {levelOptions.map((id) => (
                  <Chip
                    key={id}
                    selected={levels.includes(id)}
                    icon={<LevelIcon size={iconSize.sm} aria-hidden="true" />}
                    count={countIn("level", (task) => task.activity.cefrLevel === id)}
                    onClick={() => toggleIn(levels, setLevels, id)}
                  >
                    {id}
                  </Chip>
                ))}
              </div>
            </div>
            <div className={s.facet} role="group" aria-label="Statut">
              <span className={t.label}>Statut</span>
              <div className={s.facetChips}>
                {Object.entries(statusLabels).map(([id, label]) => {
                  const Icon = statusIcons[id];
                  return (
                    <Chip
                      key={id}
                      selected={statuses.includes(id)}
                      icon={<Icon size={iconSize.sm} aria-hidden="true" />}
                      count={countIn("status", (task) => state(task) === id)}
                      onClick={() => toggleIn(statuses, setStatuses, id)}
                    >
                      {label}
                    </Chip>
                  );
                })}
              </div>
            </div>
            <div className={s.facet}>
              <span className={t.label}>Dates</span>
              <div className={s.facetChips}>
                <DateRangePicker
                  from={from}
                  to={to}
                  presets={datePresets(today)}
                  onChange={(nextFrom, nextTo) => {
                    setFrom(nextFrom);
                    setTo(nextTo);
                    setPage(1);
                  }}
                />
              </div>
            </div>
          </div>
        )}
        {active.length > 0 && (
          <div className={`${s.active} motion-fade-in`} role="group" aria-label="Filtres actifs">
            {active.map((item) => (
              <AttachedChip key={item.id} removeLabel={`Retirer le filtre : ${item.label}`} onRemove={item.remove}>
                {item.label}
              </AttachedChip>
            ))}
            <ControlButton variant="quiet" size="row" icon={<CloseIcon size={iconSize.md} />} onClick={reset}>
              Tout effacer
            </ControlButton>
          </div>
        )}
      </Surface>

      <div className={s.results}>
        <span className={t.label}>
          {saved ? "Activités enregistrées" : current.label}
          {skill !== "all" && ` · ${skillName(skill)}`}
        </span>
        <span className={t.meta} role="status">
          {filtered.length} / {tasks.length} activités · {formatMinutes(filtered.reduce((sum, task) => sum + task.activity.minutes, 0))}
        </span>
      </div>

      {saved && !savedList.loaded ? null : saved && !tasks.length ? (
        <Surface material="panel" padding="none" className={s.empty}>
          <SaveActivityIcon size={iconSize.xl} aria-hidden="true" className={s.emptyIcon} />
          <h3 className={t.panelTitle}>Aucune activité enregistrée</h3>
          <p className={t.meta}>
            Une activité vous a plu ? Touchez son signet, sur sa carte ou en haut de l’activité : cette version vous attendra ici.
          </p>
          <div className={s.emptyActions}>
            <ControlLink href="/flashcards?tab=activities" icon={<ActivityListIcon size={iconSize.md} />}>
              Voir les activités du jour
            </ControlLink>
          </div>
        </Surface>
      ) : !tasks.length ? (
        <Surface material="panel" padding="none" className={s.empty}>
          <AllActivitiesIcon size={iconSize.xl} aria-hidden="true" className={s.emptyIcon} />
          <h3 className={t.panelTitle}>Aucune activité pour l’instant</h3>
          <p className={t.meta}>Créez une activité pour aujourd’hui, ou un programme dans le Planifier : ses activités viendront ici.</p>
          <div className={s.emptyActions}>
            <ControlLink href="/schedule" icon={<PlannerIcon size={iconSize.md} />}>
              Ouvrir le Planifier
            </ControlLink>
            <ControlButton variant="primary" size="row" icon={<AddIcon size={iconSize.md} />} onClick={() => setCreating(true)}>
              Créer une activité
            </ControlButton>
          </div>
        </Surface>
      ) : !rows.length ? (
        <Surface material="panel" padding="none" className={s.empty}>
          <FilterIcon size={iconSize.xl} aria-hidden="true" className={s.emptyIcon} />
          <h3 className={t.panelTitle}>Aucune activité dans cette sélection</h3>
          <p className={t.meta}>Essayez un autre filtre ou recherchez une autre notion.</p>
          <div className={s.emptyActions}>
            <ControlButton variant="secondary" size="row" icon={<RestartIcon size={iconSize.md} />} onClick={reset}>
              Réinitialiser les filtres
            </ControlButton>
          </div>
        </Surface>
      ) : view === "cards" ? (
        <div className={activityCardGrid} ref={grid} data-activity-grid>
          {rows.map((task, index) => (
            <ActivityCard
              key={keyOf(task)}
              task={task}
              today={today}
              order={index}
              pending={pending !== null}
              onToggle={() => void toggle(task)}
              onDelete={task.custom && !saved ? () => void remove(task) : undefined}
              save={saveOf(task)}
            />
          ))}
        </div>
      ) : (
        <Surface material="panel" padding="none" className={s.tablePanel} data-activity-table ref={table}>
          <DataTable<Task>
            label="Liste des activités"
            caption="Vos activités, triables et filtrables"
            columns={columns}
            rows={rows}
            rowKey={keyOf}
            rowLabel={(task) => `Ouvrir : ${studentActivityCopy(task.activity).heading}`}
            onOpen={(task) => router.push(linkOf(task))}
            sortState={{ column: sort.key, descending: sort.descending }}
            onSort={(next) => {
              setSort({ key: next.column as Sort, descending: sort.key === next.column ? next.descending : next.column === "date" });
              setPage(1);
            }}
            actions={rowActions}
            rowId={(task) => `activity-row-${keyOf(task).replace(":", "-")}`}
            rowData={(task) => ({ "data-state": cardState(task, today), "data-skill": skillOf(task.activity.skill) })}
            empty={null}
          />
        </Surface>
      )}

      {rows.length > 0 && (
        <footer className={s.pagination}>
          <span className={t.meta}>
            {(currentPage - 1) * size + 1}–{Math.min(currentPage * size, filtered.length)} sur {filtered.length} activités
          </span>
          <ControlGroup aria-label="Pages">
            <ControlButton variant="icon" tooltip="Page précédente" aria-label="Page précédente" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>
              <PreviousIcon size={iconSize.md} />
            </ControlButton>
            <span className={`${t.meta} ${s.pageCount}`}>
              Page {currentPage} / {pages}
            </span>
            <ControlButton variant="icon" tooltip="Page suivante" aria-label="Page suivante" disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)}>
              <NextIcon size={iconSize.md} />
            </ControlButton>
          </ControlGroup>
        </footer>
      )}
    </section>
  );
}
