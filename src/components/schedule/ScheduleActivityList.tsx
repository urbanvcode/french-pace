"use client";
import {
  Children,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ComponentProps,
  isValidElement,
} from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CalendarDays,
  Search,
  Layers,
} from "lucide-react";
import { CloseIcon, CorrectIcon, RestartIcon } from "@/components/ui/icons";
import TooltipButton from "@/components/ui/TooltipButton";
import VisualSelect from "@/components/ui/VisualSelect";
import {
  activitiesFor,
  formatDate,
  formatMinutes,
  localDate,
  type Activity,
} from "@/lib/schedule/planner";
import { stageLabels } from "@/lib/schedule/engine";
import { studentActivityCopy } from "@/lib/schedule/student-copy";
import { skills } from "./PlannerPrimitives";
import ActivityBoard from "./ActivityBoard";
import StageLabel, { stageIcons } from "./StageLabel";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import type { ScheduleDayData } from "./ScheduleView";
import s from "./ScheduleActivityList.module.css";

function FilterSelect(props: ComponentProps<typeof VisualSelect>) {
  const ref = useRef<HTMLDetailsElement>(null);
  const isSkill = props["aria-label"] === "Compétence";
  const isStage = props["aria-label"] === "Étape";
  const options = Children.toArray(props.children).flatMap((child) =>
    isValidElement<{ value?: string; children?: React.ReactNode }>(child)
      ? [
          {
            value: String(child.props.value || ""),
            label: String(child.props.children || ""),
          },
        ]
      : [],
  );
  const chosen = options.find((o) => o.value === String(props.value || ""));
  const iconFor = (value: string) =>
    isSkill
      ? skills[value]?.icon || Layers
      : isStage
        ? stageIcons[value as keyof typeof stageIcons] || Layers
        : Layers;
  const SelectedIcon = iconFor(chosen?.value || "");
  function choose(value: string) {
    props.onChange?.({
      target: { value },
      currentTarget: { value },
    } as React.ChangeEvent<HTMLSelectElement>);
    if (ref.current) ref.current.open = false;
  }
  return (
    <details ref={ref} name="schedule-activity-filter" className={s.filter}>
      <summary role="button" aria-label={`Filtrer : ${props["aria-label"]}`}>
        <SelectedIcon
          size={15}
          style={{
            color: isSkill ? skills[chosen?.value || ""]?.color : undefined,
          }}
        />
        {chosen?.label || "Tous"}
      </summary>
      <div className={s.options}>
        <div
          role="radiogroup"
          aria-label={props["aria-label"]}
          className={isStage ? s.stageOptions : s.filterChoices}
        >
          {options.map((option) => {
            const Icon = iconFor(option.value);
            const selected = String(props.value || "") === option.value;
            return (
              <TooltipButton
                key={option.value}
                tooltip={option.label}
                aria-label={option.label}
                role="radio"
                aria-checked={selected}
                className={`${s.filterChoice} ${selected ? s.chosen : ""}`}
                style={{
                  color: isSkill ? skills[option.value]?.color : undefined,
                }}
                onClick={() => choose(option.value)}
              >
                <Icon size={18} />
                {!isStage && <span>{option.label}</span>}
                {selected && <CorrectIcon size={12} />}
              </TooltipButton>
            );
          })}
        </div>
      </div>
    </details>
  );
}

type Row = { activity: Activity; date: string; status: string; scheduleId: string };
type Column =
  "date" | "title" | "skill" | "stage" | "level" | "minutes" | "status";
const statuses: Record<string, string> = {
  done: "Validée",
  overdue: "À rattraper",
  today: "Aujourd’hui",
  planned: "Planifiée",
};
const normalize = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr");

export default function ScheduleActivityList({
  days,
  pending,
  onToggle,
  onOpenDay,
}: {
  days: ScheduleDayData[];
  pending: boolean;
  onToggle: (date: string, activity: Activity) => void;
  onOpenDay: (date: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [skill, setSkill] = useState("");
  const [stage, setStage] = useState("");
  const [level, setLevel] = useState("");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState<{ column: Column; descending: boolean }>({
    column: "date",
    descending: false,
  });
  const [selected, setSelected] = useState<string | null>(null);
  const today = localDate();
  const rows = useMemo(
    () =>
      days.flatMap((day) =>
        activitiesFor(day).map((activity): Row => ({
          activity,
          scheduleId: day.scheduleId,
          date: day.dateKey,
          status: activity.checked
            ? "done"
            : day.dateKey < today
              ? "overdue"
              : day.dateKey === today
                ? "today"
                : "planned",
        })),
      ),
    [days, today],
  );
  const current = rows.find((row) => row.activity.id === selected);
  const filtered = rows.filter(
    ({ activity: a, date, status: state }) =>
      (!skill || a.skill === skill) &&
      (!stage || a.learningStage === stage) &&
      (!level || a.cefrLevel === level) &&
      (!status || state === status) &&
      (!from || date >= from) &&
      (!to || date <= to) &&
      (!query ||
        normalize(
          [
            a.title,
            a.guidance,
            a.objective,
            a.focusItems?.join(" "),
            skills[a.skill]?.label,
            date,
          ].join(" "),
        ).includes(normalize(query))),
  );
  function value(row: Row, column: Column): string | number {
    const a = row.activity;
    return column === "date"
      ? row.date
      : column === "title"
        ? studentActivityCopy(a).heading
        : column === "skill"
          ? skills[a.skill]?.label || a.skill
          : column === "stage"
            ? a.learningStage
              ? stageLabels[a.learningStage]
              : "Pratique"
            : column === "level"
              ? a.cefrLevel || ""
              : column === "minutes"
                ? a.minutes
                : statuses[row.status];
  }
  const sorted = [...filtered].sort((a, b) => {
    const x = value(a, sort.column),
      y = value(b, sort.column);
    const compared =
      typeof x === "number" && typeof y === "number"
        ? x - y
        : String(x).localeCompare(String(y), "fr", { numeric: true });
    return (
      (sort.descending ? -compared : compared) ||
      a.date.localeCompare(b.date) ||
      a.activity.id.localeCompare(b.activity.id)
    );
  });
  function reset() {
    setQuery("");
    setSkill("");
    setStage("");
    setLevel("");
    setStatus("");
    setFrom("");
    setTo("");
  }
  const columns: [Column, string][] = [
    ["date", "Date"],
    ["title", "Activité"],
    ["skill", "Compétence"],
    ["stage", "Étape"],
    ["level", "Niveau"],
    ["minutes", "Durée"],
    ["status", "Statut"],
  ];
  return (
    <section
      className={`pl-panel material-panel ${s.panel}`}
      aria-label="Toutes les activités"
    >
      <header className={s.heading}>
        <div>
          <span className="pl-kicker">VOTRE PROGRAMME COMPLET</span>
          <h2>Toutes les activités</h2>
        </div>
        <span role="status">
          {filtered.length} / {rows.length} activités ·{" "}
          {formatMinutes(
            filtered.reduce((n, row) => n + row.activity.minutes, 0),
          )}
        </span>
      </header>
      <div className={s.filters}>
        <label className={s.search}>
          <span>Rechercher</span>
          <div>
            <Search size={16} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Activité, notion, expression…"
            />
          </div>
        </label>
        <div className={s.dates}>
          <label>
            <span>Du</span>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label>
            <span>Au</span>
            <input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
        </div>
        <TooltipButton
          className="pl-icon-button"
          tooltip="Réinitialiser les filtres"
          aria-label="Réinitialiser les filtres"
          onClick={reset}
        >
          <CloseIcon size={17} />
        </TooltipButton>
        <div className={s.facets}>
        <label>
          <span>Compétence</span>
          <FilterSelect
            aria-label="Compétence"
            value={skill}
            onChange={(e) => setSkill(e.target.value)}
          >
            <option value="">Toutes</option>
            {Object.entries(skills).map(([id, item]) => (
              <option key={id} value={id}>
                {item.label}
              </option>
            ))}
          </FilterSelect>
        </label>
        <label>
          <span>Étape</span>
          <FilterSelect
            aria-label="Étape"
            value={stage}
            onChange={(e) => setStage(e.target.value)}
          >
            <option value="">Toutes</option>
            {Object.entries(stageLabels).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </FilterSelect>
        </label>
        <label>
          <span>Niveau</span>
          <FilterSelect
            aria-label="Niveau"
            value={level}
            onChange={(e) => setLevel(e.target.value)}
          >
            <option value="">Tous</option>
            {[...new Set(rows.map((r) => r.activity.cefrLevel).filter(Boolean))]
              .sort()
              .map((id) => (
                <option key={id} value={id}>
                  {id}
                </option>
              ))}
          </FilterSelect>
        </label>
        <label>
          <span>Statut</span>
          <FilterSelect
            aria-label="Statut"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">Tous</option>
            {Object.entries(statuses).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </FilterSelect>
        </label>
        </div>
      </div>
      {from && to && from > to && (
        <p role="alert">La date de début doit précéder la date de fin.</p>
      )}
      <div
        className={s.scroll}
        tabIndex={0}
        role="region"
        aria-label="Liste défilante des activités"
      >
        <table>
          <caption className={s.srOnly}>
            Activités du programme, triables et filtrables
          </caption>
          <thead>
            <tr>
              {columns.map(([id, label]) => (
                <th
                  key={id}
                  scope="col"
                  aria-sort={
                    sort.column === id
                      ? sort.descending
                        ? "descending"
                        : "ascending"
                      : "none"
                  }
                >
                  <button
                    onClick={() =>
                      setSort({
                        column: id,
                        descending:
                          sort.column === id ? !sort.descending : false,
                      })
                    }
                  >
                    {label}
                    {sort.column === id ? (
                      sort.descending ? (
                        <ArrowDown size={13} />
                      ) : (
                        <ArrowUp size={13} />
                      )
                    ) : (
                      <ArrowUpDown size={13} />
                    )}
                  </button>
                </th>
              ))}
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((row) => {
              const a = row.activity,
                copy = studentActivityCopy(a),
                appearance = skills[a.skill] || skills.reading,
                Icon = appearance.icon;
              return (
                <tr key={a.id} className={a.checked ? s.done : ""}>
                  <td>{formatDate(row.date)}</td>
                  <td className={s.activity}>
                    <button
                      onClick={(event) => {
                        if (
                          (event.target as Element).closest(
                            ".global-word-menu,.interactive-word",
                          )
                        )
                          return;
                        setSelected(a.id);
                      }}
                    >
                      <InteractiveText text={copy.heading} />
                    </button>
                    {copy.context && (
                      <small>
                        <InteractiveText text={copy.context} />
                      </small>
                    )}
                  </td>
                  <td>
                    <span
                      className={s.skill}
                      style={
                        { "--skill-color": appearance.color } as CSSProperties
                      }
                    >
                      <Icon size={14} />
                      {appearance.label}
                    </span>
                  </td>
                  <td>
                    <StageLabel stage={a.learningStage} iconOnly size={17} />
                  </td>
                  <td>{a.cefrLevel || "—"}</td>
                  <td>{formatMinutes(a.minutes)}</td>
                  <td>
                    <span
                      className={`${s.status} ${row.status === "overdue" ? s.overdue : row.status === "done" ? s.validated : ""}`}
                    >
                      {statuses[row.status]}
                    </span>
                  </td>
                  <td>
                    <div className={s.actions}>
                      <TooltipButton
                        className="pl-icon-button"
                        tooltip="Voir la séance"
                        aria-label={`Voir la séance du ${formatDate(row.date)}`}
                        onClick={() => onOpenDay(row.date)}
                      >
                        <CalendarDays size={16} />
                      </TooltipButton>
                      <TooltipButton
                        className="pl-icon-button"
                        tooltip={
                          a.checked
                            ? "Annuler la validation"
                            : "Valider après votre pratique"
                        }
                        aria-label={`${a.checked ? "Décocher" : "Terminer"} : ${a.title}`}
                        aria-pressed={!!a.checked}
                        disabled={pending}
                        onClick={() => onToggle(row.date, a)}
                      >
                        {a.checked ? (
                          <RestartIcon size={16} />
                        ) : (
                          <CorrectIcon size={16} />
                        )}
                      </TooltipButton>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!sorted.length && (
          <div className={s.empty}>
            Aucune activité ne correspond à vos filtres.
          </div>
        )}
      </div>
      {current && (
        <ActivityBoard
          scheduleId={current.scheduleId}
          key={current.activity.id}
          activities={[current.activity]}
          detailOnly
          pending={pending}
          onDetailClose={() => setSelected(null)}
          onToggle={(a) => onToggle(current.date, a)}
        />
      )}
    </section>
  );
}
