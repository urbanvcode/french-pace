"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Badge from "@/components/ui/Badge";
import Chip from "@/components/ui/Chip";
import ControlButton, { ControlGroup, ControlLink } from "@/components/ui/ControlButton";
import DataTable, { type DataColumn } from "@/components/ui/DataTable";
import DateRangePicker from "@/components/ui/DateRangePicker";
import FilterGroup from "@/components/ui/FilterGroup";
import SearchField from "@/components/ui/SearchField";
import SkillMark from "@/components/ui/SkillMark";
import Surface from "@/components/ui/Surface";
import t from "@/components/ui/Type.module.css";
import {
  AddIcon,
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
  TodayIcon,
  UpcomingIcon,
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
  tasks,
  onToggle,
  onDelete,
}: {
  tasks: Task[];
  onToggle: (task: Task) => Promise<void>;
  onDelete: (task: Task) => Promise<void>;
}) {
  const router = useRouter();
  const { confirm, confirmDialog } = useConfirmDialog();
  const [view, setView] = useState<"cards" | "list">("cards");
  const [range, setRange] = useState<Range>("due"),
    [skill, setSkill] = useState("all"),
    [query, setQuery] = useState("");
  const [advanced, setAdvanced] = useState(false),
    [stage, setStage] = useState(""),
    [level, setLevel] = useState(""),
    [status, setStatus] = useState(""),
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
  const filtered = tasks.filter(
    (task) =>
      (skill === "all" || task.activity.skill === skill) &&
      inRange(task, range) &&
      (!stage || task.activity.learningStage === stage) &&
      (!level || task.activity.cefrLevel === level) &&
      (!status || state(task) === status) &&
      (!from || task.dateKey >= from) &&
      (!to || task.dateKey <= to) &&
      (!query ||
        normalizeTopic(
          [task.activity.title, task.activity.guidance, task.activity.objective, task.activity.focusItems?.join(" "), task.scheduleTitle].join(" "),
        ).includes(normalizeTopic(query))),
  );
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
  const order = rows.map((task) => `${task.scheduleId}:${task.activity.id}`).join("|");
  useGlide(grid, "article[id]", order);
  useGlide(table, "tr[id]", order);
  const reset = () => {
    setRange("due");
    setSkill("all");
    setQuery("");
    setStage("");
    setLevel("");
    setStatus("");
    setFrom("");
    setTo("");
    setPage(1);
  };
  const hasFilters = !!(query || skill !== "all" || range !== "due" || stage || level || status || from || to);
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
    (task.resumeAttemptId ? `&attempt=${encodeURIComponent(task.resumeAttemptId)}` : "");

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
    return (
      <span className={s.rowActions}>
        {(task.reportAttemptId || task.custom) && (
          <ControlGroup className={s.rowMore} aria-label={`Plus d’actions : ${title}`}>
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
            {task.custom && (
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
        <ControlButton variant="icon" emphasis tooltip={launch} aria-label={`${launch} : ${title}`} onClick={() => router.push(linkOf(task))}>
          {task.resumeAttemptId ? <ContinueIcon size={iconSize.md} /> : <PlayIcon size={iconSize.md} />}
        </ControlButton>
      </span>
    );
  };
  const current = ranges.find((item) => item.id === range)!;
  return (
    <section className={s.collection} aria-label="Activités planifiées">
      {confirmDialog}
      <ErrorMessage message={error} />
      <div className={s.bar}>
        <div className={s.ranges} role="group" aria-label="Date et statut">
          {ranges.map(({ id, label, short, icon: Icon }) => (
            <Chip
              key={id}
              aria-label={label}
              selected={range === id}
              icon={<Icon size={iconSize.md} aria-hidden="true" />}
              count={tasks.filter((task) => inRange(task, id)).length}
              onClick={() => filter(setRange)(id)}
            >
              {short}
            </Chip>
          ))}
        </div>
        <div className={s.barActions}>
          <ControlButton variant="icon" size="row" tooltip="Voir le programme" aria-label="Voir le programme" onClick={() => router.push("/schedule")}>
            <PlannerIcon size={iconSize.md} />
          </ControlButton>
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
            <span className={s.divider} aria-hidden="true" />
            <ControlButton variant="icon" tooltip="Vue cartes" aria-label="Vue cartes" aria-pressed={view === "cards"} onClick={() => setLayout("cards")}>
              <QuestionsIcon size={iconSize.md} />
            </ControlButton>
            <ControlButton variant="icon" tooltip="Vue liste" aria-label="Vue liste" aria-pressed={view === "list"} onClick={() => setLayout("list")}>
              <ListIcon size={iconSize.md} />
            </ControlButton>
          </ControlGroup>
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
          <div className={`${s.advanced} motion-fade-in`} aria-label="Filtres détaillés" role="group">
            <FilterGroup
              label="Étape"
              allLabel="Toutes les étapes"
              iconOnly
              value={stage}
              onChange={filter(setStage)}
              options={Object.entries(stageLabels).map(([id, label]) => {
                const Icon = stageIcons[id as keyof typeof stageIcons];
                return { value: id, label, icon: <Icon size={iconSize.md} /> };
              })}
            />
            <FilterGroup
              label="Niveau"
              allLabel="Tous les niveaux"
              value={level}
              onChange={filter(setLevel)}
              options={[...new Set(tasks.map((task) => task.activity.cefrLevel).filter(Boolean) as string[])].sort().map((id) => ({ value: id, label: id }))}
            />
            <FilterGroup
              label="Statut"
              allLabel="Tous les statuts"
              value={status}
              onChange={filter(setStatus)}
              options={Object.entries(statusLabels).map(([id, label]) => ({ value: id, label }))}
            />
            <DateRangePicker
              from={from}
              to={to}
              onChange={(nextFrom, nextTo) => {
                setFrom(nextFrom);
                setTo(nextTo);
                setPage(1);
              }}
            />
          </div>
        )}
      </Surface>

      <div className={s.results}>
        <span className={t.label}>
          {current.label}
          {skill !== "all" && ` · ${skillName(skill)}`}
        </span>
        <span className={t.meta} role="status">
          {filtered.length} / {tasks.length} activités · {formatMinutes(filtered.reduce((sum, task) => sum + task.activity.minutes, 0))}
        </span>
      </div>

      {!tasks.length ? (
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
              key={`${task.scheduleId}:${task.activity.id}`}
              task={task}
              today={today}
              order={index}
              pending={pending !== null}
              onToggle={() => void toggle(task)}
              onDelete={task.custom ? () => void remove(task) : undefined}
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
            rowKey={(task) => `${task.scheduleId}:${task.activity.id}`}
            rowLabel={(task) => `Ouvrir : ${studentActivityCopy(task.activity).heading}`}
            onOpen={(task) => router.push(linkOf(task))}
            sortState={{ column: sort.key, descending: sort.descending }}
            onSort={(next) => {
              setSort({ key: next.column as Sort, descending: sort.key === next.column ? next.descending : next.column === "date" });
              setPage(1);
            }}
            actions={rowActions}
            rowId={(task) => `activity-row-${task.scheduleId}-${task.activity.id}`}
            rowData={(task) => ({ "data-state": cardState(task, today) })}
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
