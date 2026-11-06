"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CalendarClock,
  CalendarDays,
  CalendarX2,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Filter,
  Layers,
  LayoutGrid,
  List,
  Search,
  SpellCheck,
  Languages,
  StepForward,
  GraduationCap,
  FileCheck2,
  BookOpenText,
  Headphones,
  PenLine,
  Mic,
} from "lucide-react";
import { AddIcon, CloseIcon, CorrectIcon, DeleteIcon, DurationIcon, OptionsIcon, PlayIcon, RestartIcon } from "@/components/ui/icons";
import { ErrorMessage } from "@/components/ui";
import TooltipButton from "@/components/ui/TooltipButton";
import ActivityFilterSelect from "./ActivityFilterSelect";
import OnDemandActivity from "./OnDemandActivity";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import StageLabel, { stageIcons } from "@/components/schedule/StageLabel";
import { stageLabels } from "@/lib/schedule/engine";
import { skillColorFor } from "@/lib/skill-appearance";
import {
  scheduledActivityLink,
  normalizeTopic,
} from "@/lib/schedule/activity-launch";
import {
  formatDate,
  formatMinutes,
  localDate,
  type Activity,
} from "@/lib/schedule/planner";
import { studentActivityCopy } from "@/lib/schedule/student-copy";
import s from "./ActivityCollection.module.css";

type Task = {
  custom?: boolean;
  scheduleId: string;
  scheduleTitle?: string;
  dateKey: string;
  activity: Activity;
  resumeAttemptId?: string | null;
  reportAttemptId?: string | null;
  lastAttemptedAt?: string | null;
  lastCorrectedAt?: string | null;
  checkedAt?: string | null;
};
type Sort =
  "date" | "title" | "skill" | "stage" | "level" | "minutes" | "status";
const statusLabels: Record<string, string> = {
  done: "Validée",
  overdue: "À rattraper",
  today: "Aujourd’hui",
  planned: "Planifiée",
};
const ranges = [
  { id: "due", label: "Activités d’aujourd’hui", icon: CalendarClock },
  {
    id: "overdue",
    label: "Activités manquées et non terminées",
    icon: CalendarX2,
  },
  { id: "future", label: "À venir", icon: CalendarDays },
  { id: "done", label: "Validées", icon: CheckCheck },
  { id: "all", label: "Toutes les activités", icon: Layers },
];
const competencies = [
  { id: "all", label: "Toutes les compétences", icon: Layers },
  { id: "grammar", label: "Grammaire", icon: SpellCheck },
  { id: "vocabulary", label: "Vocabulaire", icon: Languages },
  { id: "reading", label: "Lecture", icon: BookOpenText },
  { id: "writing", label: "Écriture", icon: PenLine },
  { id: "speaking", label: "Expression orale", icon: Mic },
  { id: "listening", label: "Écoute", icon: Headphones },
];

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
  const [range, setRange] = useState("due"),
    [skill, setSkill] = useState("all"),
    [query, setQuery] = useState("");
  const [advanced, setAdvanced] = useState(false),
    [stage, setStage] = useState(""),
    [level, setLevel] = useState(""),
    [status, setStatus] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState("");
  const [sort, setSort] = useState<{ key: Sort; descending: boolean }>({
    key: "date",
    descending: true,
  });
  const [page, setPage] = useState(1);
  const [pending, setPending] = useState<string | null>(null),
    [error, setError] = useState("");
  useEffect(() => {
    const saved = localStorage.getItem("frenchprep:activities-view");
    if (saved === "list") setView("list");
  }, []);
  const today = localDate();
  const eventDate = (value: string) =>
    new Date(value).toLocaleString("fr-FR", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  const recentEvent = (task: Task) => {
    const checked = task.checkedAt ? Date.parse(task.checkedAt) : 0;
    const attempted = task.lastAttemptedAt
      ? Date.parse(task.lastAttemptedAt)
      : 0;
    if (attempted > checked && task.lastAttemptedAt)
      return `Essayée ${eventDate(task.lastAttemptedAt)}`;
    if (task.checkedAt) return `Validée ${eventDate(task.checkedAt)}`;
    if (task.lastAttemptedAt)
      return `Essayée ${eventDate(task.lastAttemptedAt)}`;
    return null;
  };
  const state = (t: Task) =>
    t.activity.checked
      ? "done"
      : t.dateKey < today
        ? "overdue"
        : t.dateKey === today
          ? "today"
          : "planned";
  const filtered = tasks.filter(
    (t) =>
      (skill === "all" || t.activity.skill === skill) &&
      (range === "all" ||
        (range === "done" && t.activity.checked) ||
        (range === "overdue" && t.dateKey < today && !t.activity.checked) ||
        (range === "future" && t.dateKey > today && !t.activity.checked) ||
        (range === "due" && t.dateKey === today && !t.activity.checked)) &&
      (!stage || t.activity.learningStage === stage) &&
      (!level || t.activity.cefrLevel === level) &&
      (!status || state(t) === status) &&
      (!from || t.dateKey >= from) &&
      (!to || t.dateKey <= to) &&
      (!query ||
        normalizeTopic(
          [
            t.activity.title,
            t.activity.guidance,
            t.activity.objective,
            t.activity.focusItems?.join(" "),
            t.scheduleTitle,
          ].join(" "),
        ).includes(normalizeTopic(query))),
  );
  const value = (t: Task, key: Sort): string | number =>
    key === "date"
      ? t.dateKey
      : key === "title"
        ? studentActivityCopy(t.activity).heading
        : key === "minutes"
          ? t.activity.minutes
          : key === "status"
            ? statusLabels[state(t)]
            : key === "skill"
              ? t.activity.skill
              : key === "level"
                ? t.activity.cefrLevel || ""
                : t.activity.learningStage || "";
  const sorted = [...filtered].sort((a, b) => {
    const x = value(a, sort.key),
      y = value(b, sort.key);
    return (
      (typeof x === "number" && typeof y === "number"
        ? x - y
        : String(x).localeCompare(String(y), "fr", { numeric: true })) *
        (sort.descending ? -1 : 1) || b.dateKey.localeCompare(a.dateKey)
    );
  });
  const size = view === "cards" ? 12 : 25,
    pages = Math.max(1, Math.ceil(sorted.length / size)),
    currentPage = Math.min(page, pages),
    rows = sorted.slice((currentPage - 1) * size, currentPage * size);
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
  const hasFilters =
    query ||
    skill !== "all" ||
    range !== "due" ||
    stage ||
    level ||
    status ||
    from ||
    to;
  const setLayout = (next: "cards" | "list") => {
    setView(next);
    setPage(1);
    localStorage.setItem("frenchprep:activities-view", next);
  };
  const changeSort = (key: Sort) => {
    setSort({
      key,
      descending: sort.key === key ? !sort.descending : key === "date",
    });
    setPage(1);
  };
  function iconAction(task: Task) {
    const label = task.resumeAttemptId
      ? "Reprendre l’activité"
      : "Ouvrir l’activité";
    const title = studentActivityCopy(task.activity).heading;
    return (
      <div className={s.rowActions}>
        {task.reportAttemptId && (
          <TooltipButton
            className={s.icon}
            tooltip="Voir le dernier bilan"
            aria-label={`Voir le dernier bilan : ${title}`}
            onClick={() =>
              router.push(
                `${scheduledActivityLink(task.activity, task.scheduleId)!}&attempt=${encodeURIComponent(task.reportAttemptId!)}&report=1`,
              )
            }
          >
            <FileCheck2 size={18} />
          </TooltipButton>
        )}
        <TooltipButton
          className={`${s.icon} ${s.play}`}
          tooltip={label}
          aria-label={`${label} : ${title}`}
          onClick={() =>
            router.push(
              scheduledActivityLink(task.activity, task.scheduleId)! +
                (task.resumeAttemptId
                  ? `&attempt=${encodeURIComponent(task.resumeAttemptId)}`
                  : ""),
            )
          }
        >
          {task.resumeAttemptId ? (
            <StepForward size={18} />
          ) : (
            <PlayIcon size={18} />
          )}
        </TooltipButton>
        <TooltipButton
          className={`${s.icon} ${s.completion}`}
          tooltip={
            task.activity.checked
              ? "Marquer comme non terminée"
              : "Marquer comme terminée"
          }
          aria-label={`${task.activity.checked ? "Marquer comme non terminée" : "Marquer comme terminée"} : ${title}`}
          aria-pressed={!!task.activity.checked}
          disabled={pending !== null}
          onClick={async () => {
            setPending(`${task.scheduleId}:${task.activity.id}`);
            setError("");
            try {
              await onToggle(task);
            } catch (cause) {
              setError((cause as Error).message);
            } finally {
              setPending(null);
            }
          }}
        >
          {task.activity.checked ? (
            <RestartIcon size={17} />
          ) : (
            <CorrectIcon size={18} />
          )}
        </TooltipButton>
        {task.custom && (
          <TooltipButton
            className={s.icon}
            tooltip="Supprimer l’activité personnalisée"
            aria-label={`Supprimer l’activité personnalisée : ${title}`}
            disabled={pending !== null}
            onClick={async () => {
              if (
                !(await confirm({
                  title: "Supprimer cette activité ?",
                  message:
                    "Cette activité personnalisée, ses réponses et ses corrections seront supprimées.",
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
                setError(
                  cause instanceof Error
                    ? cause.message
                    : "Suppression impossible.",
                );
              } finally {
                setPending(null);
              }
            }}
          >
            <DeleteIcon size={17} />
          </TooltipButton>
        )}
      </div>
    );
  }
  return (
    <section className={s.collection} aria-label="Activités planifiées">
      {confirmDialog}
      <ErrorMessage message={error} />
      <header className={s.heading}>
        {/* Its own class: the studio dialog sits inside this header, and must not inherit these. */}
        <div className={s.headingText}>
          <h2>Vos activités</h2>
          <p>{tasks.length} activités dans votre bibliothèque.</p>
        </div>
        <div className={s.headingActions}>
          <span className={s.total}>
            <b>{tasks.length}</b>
            <span>activités planifiées</span>
          </span>
          <TooltipButton
            className={s.icon}
            tooltip="Voir le programme"
            aria-label="Voir le programme"
            onClick={() => router.push("/schedule")}
          >
            <CalendarDays size={19} />
          </TooltipButton>
          <OnDemandActivity
            buttonClass={s.createAction}
            triggerLabel="Créer une activité"
          />
        </div>
      </header>
      <div className={s.library}>
        <div className={s.workspace}>
          <div
            className={s.rangeOptions}
            role="group"
            aria-label="Date et statut"
          >
            {ranges.map(({ id, label, icon: Icon }) => {
              const count = tasks.filter(
                (task) =>
                  id === "all" ||
                  (id === "due" && state(task) === "today") ||
                  (id === "overdue" && state(task) === "overdue") ||
                  (id === "future" && state(task) === "planned") ||
                  (id === "done" && state(task) === "done"),
              ).length;
              return (
                <button
                  key={id}
                  type="button"
                  aria-label={label}
                  aria-pressed={range === id}
                  onClick={() => {
                    setRange(id);
                    setPage(1);
                  }}
                >
                  <Icon size={17} />
                  <span>
                    {
                      {
                        due: "Aujourd’hui",
                        overdue: "À rattraper",
                        future: "À venir",
                        done: "Validées",
                        all: "Tout parcourir",
                      }[id]
                    }
                  </span>
                  <b>{count}</b>
                </button>
              );
            })}
          </div>
          <div className={s.toolbar}>
            <label className={s.search}>
              <Search size={18} />
              <input
                type="search"
                aria-label="Rechercher une activité"
                value={query}
                placeholder="Activité, notion, expression…"
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
              />
              {query && (
                <TooltipButton
                  className={s.clearSearch}
                  tooltip="Effacer la recherche"
                  aria-label="Effacer la recherche"
                  onClick={() => {
                    setQuery("");
                    setPage(1);
                  }}
                >
                  <CloseIcon size={15} />
                </TooltipButton>
              )}
            </label>
            <div
              className={s.skillOptions}
              role="group"
              aria-label="Compétence"
            >
              {competencies.map(({ id, label, icon: Icon }) => (
                <TooltipButton
                  key={id}
                  className={s.icon}
                  style={
                    id !== "all"
                      ? ({
                          "--control-color": skillColorFor(id),
                        } as CSSProperties)
                      : undefined
                  }
                  tooltip={label}
                  aria-label={label}
                  aria-pressed={skill === id}
                  onClick={() => {
                    setSkill(id);
                    setPage(1);
                  }}
                >
                  <Icon size={19} />
                  <span>{id === "all" ? "Tout" : label}</span>
                </TooltipButton>
              ))}
            </div>
            <div className={s.toolbarEnd}>
              <TooltipButton
                className={s.icon}
                tooltip="Filtres détaillés"
                aria-label="Filtres détaillés"
                aria-expanded={advanced}
                onClick={() => setAdvanced(!advanced)}
              >
                <OptionsIcon size={19} />
              </TooltipButton>
              <TooltipButton
                className={s.icon}
                tooltip="Réinitialiser les filtres"
                aria-label="Réinitialiser les filtres"
                disabled={!hasFilters}
                onClick={reset}
              >
                <RestartIcon size={18} />
              </TooltipButton>
              <div className={s.iconGroup} role="group" aria-label="Affichage">
                <TooltipButton
                  className={s.icon}
                  tooltip="Vue cartes"
                  aria-label="Vue cartes"
                  aria-pressed={view === "cards"}
                  onClick={() => setLayout("cards")}
                >
                  <LayoutGrid size={19} />
                </TooltipButton>
                <TooltipButton
                  className={s.icon}
                  tooltip="Vue liste"
                  aria-label="Vue liste"
                  aria-pressed={view === "list"}
                  onClick={() => setLayout("list")}
                >
                  <List size={19} />
                </TooltipButton>
              </div>
            </div>
          </div>
          {advanced && (
            <div className={s.advanced}>
              <label>
                <span>Étape</span>
                <ActivityFilterSelect
                  label="Étape"
                  value={stage}
                  onChange={(value) => {
                    setStage(value);
                    setPage(1);
                  }}
                  options={[
                    { value: "", label: "Toutes les étapes", icon: Layers },
                    ...Object.entries(stageLabels).map(([value, label]) => ({
                      value,
                      label,
                      icon: stageIcons[value as keyof typeof stageIcons],
                    })),
                  ]}
                />
              </label>
              <label>
                <span>Niveau</span>
                <ActivityFilterSelect
                  label="Niveau"
                  value={level}
                  onChange={(value) => {
                    setLevel(value);
                    setPage(1);
                  }}
                  options={[
                    {
                      value: "",
                      label: "Tous les niveaux",
                      icon: GraduationCap,
                    },
                    ...[
                      ...new Set(
                        tasks.map((t) => t.activity.cefrLevel).filter(Boolean),
                      ),
                    ]
                      .sort()
                      .map((value) => ({
                        value: value!,
                        label: value!,
                        icon: GraduationCap,
                      })),
                  ]}
                />
              </label>
              <label>
                <span>Statut</span>
                <ActivityFilterSelect
                  label="Statut"
                  value={status}
                  onChange={(value) => {
                    setStatus(value);
                    setPage(1);
                  }}
                  options={[
                    { value: "", label: "Tous les statuts", icon: Layers },
                    ...Object.entries(statusLabels).map(([value, label]) => ({
                      value,
                      label,
                      icon:
                        value === "done"
                          ? CheckCheck
                          : value === "overdue"
                            ? RestartIcon
                            : value === "today"
                              ? CalendarClock
                              : CalendarDays,
                    })),
                  ]}
                />
              </label>
              <label>
                <span>Du</span>
                <input
                  type="date"
                  value={from}
                  onChange={(e) => {
                    setFrom(e.target.value);
                    setPage(1);
                  }}
                />
              </label>
              <label>
                <span>Au</span>
                <input
                  type="date"
                  min={from || undefined}
                  value={to}
                  onChange={(e) => {
                    setTo(e.target.value);
                    setPage(1);
                  }}
                />
              </label>
            </div>
          )}
          <div className={s.resultsHeading}>
            <span className={s.selection}>
              <span className={s.selectionDot} />
              {ranges.find((r) => r.id === range)?.label}
              {skill !== "all" &&
                ` · ${skill === "speaking" ? "Expression orale" : skill === "grammar" ? "Grammaire" : skill === "listening" ? "Écoute" : skill === "reading" ? "Lecture" : skill === "writing" ? "Écriture" : "Vocabulaire"}`}
            </span>
            <span role="status">
              {filtered.length} / {tasks.length} activités ·{" "}
              {formatMinutes(
                filtered.reduce((sum, t) => sum + t.activity.minutes, 0),
              )}
            </span>
          </div>
          {view === "cards" ? (
            <div className={s.grid}>
              {rows.map((t) => {
                const a = t.activity,
                  copy = studentActivityCopy(a),
                  Icon =
                    a.skill === "grammar"
                      ? SpellCheck
                      : a.skill === "speaking"
                        ? Mic
                      : a.skill === "listening"
                        ? Headphones
                        : a.skill === "reading"
                          ? BookOpenText
                          : a.skill === "writing"
                            ? PenLine
                            : Languages;
                const summary =
                  copy.objective ||
                  (a.guidance !== copy.heading && a.guidance !== copy.context
                    ? a.guidance
                    : "");
                return (
                  <article
                    key={`${t.scheduleId}:${a.id}`}
                    className={`${s.activityCard} ${t.custom ? s.customCard : ""}`}
                    style={
                      { "--skill": skillColorFor(a.skill) } as CSSProperties
                    }
                    onClick={(e) => {
                      if (
                        (e.target as Element).closest(
                          "button,a,.interactive-word,.global-word-menu",
                        ) ||
                        window.getSelection()?.toString().trim()
                      )
                        return;
                      router.push(scheduledActivityLink(a, t.scheduleId)!);
                    }}
                  >
                    <div className={s.cardTop}>
                      <span className={s.skillMark}>
                        <Icon size={24} />
                      </span>
                      <div className={s.cardCategory}>
                        <span>
                          {a.skill === "grammar"
                            ? "Grammaire"
                            : a.skill === "speaking"
                              ? "Expression orale"
                            : a.skill === "listening"
                              ? "Écoute"
                              : a.skill === "reading"
                                ? "Lecture"
                                : a.skill === "writing"
                                  ? "Écriture"
                                  : "Vocabulaire"}
                        </span>
                        <small>{a.cefrLevel || "Français général"}</small>
                      </div>
                      <div className={s.cardLabels}>
                        {t.custom && (
                          <span
                            className={`${s.status} ${s.customIcon}`}
                            role="img"
                            aria-label="Activité à la demande"
                            title="Activité à la demande"
                          >
                            <AddIcon size={12} aria-hidden="true" />
                          </span>
                        )}
                        <span
                          className={`${s.status} ${state(t) === "done" ? s.done : ""}`}
                        >
                          {state(t) === "done" && <CorrectIcon size={12} />}
                          {statusLabels[state(t)]}
                        </span>
                      </div>
                    </div>
                    <h3>
                      <Link href={scheduledActivityLink(a, t.scheduleId)!}>
                        {copy.heading}
                      </Link>
                    </h3>
                    {copy.context && (
                      <p className={s.cardContext}>{copy.context}</p>
                    )}
                    {summary && (
                      <div className={s.cardMission}>
                        <span>Votre mission</span>
                        <p className={s.summary}>{summary}</p>
                      </div>
                    )}
                    <div className={s.cardFacts}>
                      <div className={s.cardMeta}>
                        <span>
                          <CalendarDays size={15} />
                          {formatDate(t.dateKey)}
                        </span>
                        <span>
                          <DurationIcon size={15} />
                          {formatMinutes(a.minutes)}
                        </span>
                      </div>
                      <div
                        className={s.activityDates}
                        aria-hidden={!recentEvent(t)}
                        title={[
                          t.checkedAt && `Validée le ${eventDate(t.checkedAt)}`,
                          t.lastAttemptedAt &&
                            `Essayée le ${eventDate(t.lastAttemptedAt)}`,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      >
                        {recentEvent(t) || "\u00a0"}
                      </div>
                    </div>
                    <footer className={s.cardFooter}>
                      <span className={s.stage}>
                        <StageLabel stage={a.learningStage} size={14} />
                      </span>
                      {iconAction(t)}
                    </footer>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className={s.tableScroll}>
              <table>
                <thead>
                  <tr>
                    {(
                      [
                        ["date", "Date"],
                        ["title", "Activité"],
                        ["skill", "Compétence"],
                        ["stage", "Étape"],
                        ["level", "Niveau"],
                        ["minutes", "Durée"],
                        ["status", "Statut"],
                      ] as [Sort, string][]
                    ).map(([id, label]) => {
                      const Icon =
                        sort.key !== id
                          ? ArrowUpDown
                          : sort.descending
                            ? ArrowDown
                            : ArrowUp;
                      return (
                        <th
                          key={id}
                          aria-sort={
                            sort.key === id
                              ? sort.descending
                                ? "descending"
                                : "ascending"
                              : "none"
                          }
                        >
                          <span className={s.columnHeading}>
                            {label}
                            <TooltipButton
                              className={s.sortIcon}
                              tooltip={`Trier par ${label.toLocaleLowerCase("fr")}`}
                              aria-label={`Trier par ${label.toLocaleLowerCase("fr")}`}
                              onClick={() => changeSort(id)}
                            >
                              <Icon size={13} />
                            </TooltipButton>
                          </span>
                        </th>
                      );
                    })}
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((t) => {
                    const a = t.activity,
                      Icon =
                        a.skill === "grammar"
                          ? SpellCheck
                          : a.skill === "speaking"
                            ? Mic
                            : a.skill === "listening"
                            ? Headphones
                            : a.skill === "reading"
                              ? BookOpenText
                              : a.skill === "writing"
                                ? PenLine
                                : Languages,
                      StageIcon = a.learningStage
                        ? stageIcons[a.learningStage]
                        : PlayIcon;
                    return (
                      <tr
                        key={`${t.scheduleId}:${a.id}`}
                        className={t.custom ? s.customRow : undefined}
                        style={
                          { "--skill": skillColorFor(a.skill) } as CSSProperties
                        }
                      >
                        <td
                          className={s.dateCell}
                          title={[
                            t.checkedAt &&
                              `Validée le ${eventDate(t.checkedAt)}`,
                            t.lastAttemptedAt &&
                              `Essayée le ${eventDate(t.lastAttemptedAt)}`,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        >
                          {formatDate(t.dateKey)}
                          {recentEvent(t) && (
                            <small className={s.listEvent}>
                              {recentEvent(t)}
                            </small>
                          )}
                        </td>
                        <td className={s.titleCell}>
                          <Link href={scheduledActivityLink(a, t.scheduleId)!}>
                            {studentActivityCopy(a).heading}
                          </Link>
                          {studentActivityCopy(a).context && (
                            <small>{studentActivityCopy(a).context}</small>
                          )}
                        </td>
                        <td>
                          <span className={s.skillText}>
                            <Icon size={16} />
                            {a.skill === "grammar"
                              ? "Grammaire"
                              : a.skill === "speaking"
                                ? "Expression orale"
                              : a.skill === "listening"
                                ? "Écoute"
                                : a.skill === "reading"
                                  ? "Lecture"
                                  : a.skill === "writing"
                                    ? "Écriture"
                                    : "Vocabulaire"}
                          </span>
                        </td>
                        <td>
                          <TooltipButton
                            className={s.stageIcon}
                            tooltip={
                              a.learningStage
                                ? stageLabels[a.learningStage]
                                : "Pratique"
                            }
                            aria-label={
                              a.learningStage
                                ? stageLabels[a.learningStage]
                                : "Pratique"
                            }
                            onClick={() => {
                              setStage(a.learningStage || "");
                              setPage(1);
                              setAdvanced(true);
                            }}
                          >
                            <StageIcon size={16} />
                            <span>
                              {a.learningStage
                                ? stageLabels[a.learningStage]
                                : "Pratique"}
                            </span>
                          </TooltipButton>
                        </td>
                        <td>
                          <span className={s.level}>{a.cefrLevel || "—"}</span>
                        </td>
                        <td className={s.dateCell}>
                          {formatMinutes(a.minutes)}
                        </td>
                        <td>
                          <span className={s.status}>
                            {statusLabels[state(t)]}
                          </span>
                        </td>
                        <td>{iconAction(t)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {!rows.length && (
            <div className={s.empty}>
              <Filter size={30} />
              <h3>Aucune activité dans cette sélection</h3>
              <p>Essayez un autre filtre ou recherchez une autre notion.</p>
              <TooltipButton
                className={s.icon}
                tooltip="Réinitialiser les filtres"
                aria-label="Réinitialiser les filtres"
                onClick={reset}
              >
                <RestartIcon size={19} />
              </TooltipButton>
            </div>
          )}
          {rows.length > 0 && (
            <footer className={s.pagination}>
              <span>
                {(currentPage - 1) * size + 1}–
                {Math.min(currentPage * size, filtered.length)} sur{" "}
                {filtered.length} activités
              </span>
              <div>
                <TooltipButton
                  className={s.icon}
                  tooltip="Page précédente"
                  aria-label="Page précédente"
                  disabled={currentPage <= 1}
                  onClick={() => setPage(currentPage - 1)}
                >
                  <ChevronLeft size={18} />
                </TooltipButton>
                <span>
                  Page {currentPage} / {pages}
                </span>
                <TooltipButton
                  className={s.icon}
                  tooltip="Page suivante"
                  aria-label="Page suivante"
                  disabled={currentPage >= pages}
                  onClick={() => setPage(currentPage + 1)}
                >
                  <ChevronRight size={18} />
                </TooltipButton>
              </div>
            </footer>
          )}
        </div>
      </div>
    </section>
  );
}
