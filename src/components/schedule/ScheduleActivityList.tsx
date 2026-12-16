// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useCallback, useMemo, useRef, useState } from "react";
import Badge from "@/components/ui/Badge";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import DataTable, { type DataColumn } from "@/components/ui/DataTable";
import DateRangePicker from "@/components/ui/DateRangePicker";
import FilterGroup from "@/components/ui/FilterGroup";
import SearchField from "@/components/ui/SearchField";
import SkillMark from "@/components/ui/SkillMark";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { AllActivitiesIcon, AllCategoriesIcon, CloseIcon, CorrectIcon, LevelIcon, RestartIcon, StageIcon, StatusIcon, TodayIcon, iconSize } from "@/components/ui/icons";
import SectionHeading from "@/components/ui/SectionHeading";
import {
  activitiesFor,
  formatDate,
  formatMinutes,
  localDate,
  type Activity,
} from "@/lib/schedule/planner";
import { stageLabels } from "@/lib/schedule/engine";
import { studentActivityCopy } from "@/lib/schedule/student-copy";
import { skillIdOf } from "@/lib/schedule/week-blocks";
import { skills } from "./PlannerPrimitives";
import ActivityBoard from "./ActivityBoard";
import StageLabel, { stageIcons } from "./StageLabel";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import type { ScheduleDayData } from "./ScheduleView";
import t from "@/components/ui/Type.module.css";
import s from "./ScheduleActivityList.module.css";

type Row = { activity: Activity; date: string; status: string; scheduleId: string };

const statuses: Record<string, string> = {
  done: "Validée",
  overdue: "À rattraper",
  today: "Aujourd’hui",
  planned: "Planifiée",
};

const normalize = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr");

/**
 * « Toutes les activités » (12.13): the whole programme in one panel. One row of filters (search,
 * dates, competence, stage, level, status), one count line, then the shared data table: the whole
 * row opens the activity's popup, the day and the tick are its own controls.
 */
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
  // Speed pass (11 Nov): the filtered rows, columns and actions keep their identity between renders,
  // so the table redraws only the rows that changed (opening one used to redraw all 391).
  const filtered = useMemo(() => rows.filter(
    ({ activity: a, date, status: state }) =>
      (!skill || a.skill === skill) &&
      (!stage || a.learningStage === stage) &&
      (!level || a.cefrLevel === level) &&
      (!status || state === status) &&
      (!from || date >= from) &&
      (!to || date <= to) &&
      (!query ||
        normalize(
          [a.title, a.guidance, a.objective, a.focusItems?.join(" "), skills[a.skill]?.label, date].join(" "),
        ).includes(normalize(query))),
  ), [rows, skill, stage, level, status, from, to, query]);
  const filtering = !!(query || skill || stage || level || status || from || to);
  function reset() {
    setQuery("");
    setSkill("");
    setStage("");
    setLevel("");
    setStatus("");
    setFrom("");
    setTo("");
  }
  const columns = useMemo((): DataColumn<Row>[] => [
    { id: "date", label: "Date", sort: (r) => r.date, render: (r) => formatDate(r.date) },
    {
      id: "title",
      label: "Activité",
      main: true,
      sort: (r) => studentActivityCopy(r.activity).heading,
      render: (r) => {
        const copy = studentActivityCopy(r.activity);
        return (
          <span className={s.activity}>
            <SurfaceButton className={s.title} data-row-open aria-label={`Voir les consignes : ${r.activity.title}`}>
              <InteractiveText text={copy.heading} />
            </SurfaceButton>
            {copy.context && (
              <span className={t.meta}>
                <InteractiveText text={copy.context} />
              </span>
            )}
          </span>
        );
      },
    },
    {
      id: "skill",
      label: "Compétence",
      sort: (r) => skills[r.activity.skill]?.label || r.activity.skill,
      render: (r) => {
        const id = skillIdOf(r.activity.skill);
        return (
          <span className={s.skill}>
            {id && <SkillMark skill={id} size="sm" />}
            {skills[r.activity.skill]?.label || r.activity.skill}
          </span>
        );
      },
    },
    {
      id: "stage",
      label: "Étape",
      sort: (r) => (r.activity.learningStage ? stageLabels[r.activity.learningStage] : "Pratique"),
      render: (r) => <StageLabel stage={r.activity.learningStage} size={14} />,
    },
    { id: "level", label: "Niveau", sort: (r) => r.activity.cefrLevel || "", render: (r) => r.activity.cefrLevel || "—" },
    { id: "minutes", label: "Durée", sort: (r) => r.activity.minutes, render: (r) => formatMinutes(r.activity.minutes) },
    {
      id: "status",
      label: "Statut",
      sort: (r) => statuses[r.status],
      render: (r) => <Badge tone={r.status === "overdue" ? "warn" : "neutral"}>{statuses[r.status]}</Badge>,
    },
  ], []);
  const handlers = useRef({ onToggle, onOpenDay });
  handlers.current = { onToggle, onOpenDay };
  const actions = useCallback(
    (r: Row) => (
      <ControlGroup aria-label={`Actions : ${r.activity.title}`} className={s.actions}>
        <ControlButton
          variant="icon"
          tooltip="Voir la séance"
          aria-label={`Voir la séance du ${formatDate(r.date)}`}
          onClick={() => handlers.current.onOpenDay(r.date)}
        >
          <TodayIcon size={iconSize.md} />
        </ControlButton>
        <ControlButton
          variant="icon"
          tooltip={r.activity.checked ? "Annuler la validation" : "Valider après votre pratique"}
          aria-label={`${r.activity.checked ? "Décocher" : "Terminer"} : ${r.activity.title}`}
          aria-pressed={!!r.activity.checked}
          disabled={pending}
          onClick={() => handlers.current.onToggle(r.date, r.activity)}
        >
          {r.activity.checked ? <RestartIcon size={iconSize.md} /> : <CorrectIcon size={iconSize.md} />}
        </ControlButton>
      </ControlGroup>
    ),
    [pending],
  );
  return (
    <Surface
      as="section"
      material="panel"
      padding="none"
      className={s.panel}
      aria-label="Toutes les activités"
      data-part="activity-list"
    >
      <header className={s.head}>
        <SectionHeading as="span" icon={AllActivitiesIcon} tone="flag-1">
          Votre programme complet
        </SectionHeading>
        <h2 className={t.panelTitle}>Toutes les activités</h2>
        <p className={t.meta} role="status">
          {filtered.length} / {rows.length} activités ·{" "}
          {formatMinutes(filtered.reduce((n, row) => n + row.activity.minutes, 0))}
        </p>
      </header>
      <div className={s.filters}>
        <SearchField
          className={s.search}
          label="Rechercher une activité"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Activité, notion, expression…"
        />
        <DateRangePicker
          from={from}
          to={to}
          onChange={(f, tt) => {
            setFrom(f);
            setTo(tt);
          }}
        />
        <FilterGroup
          label="Compétence"
          icon={<AllCategoriesIcon size={iconSize.md} />}
          allLabel="Toutes"
          value={skill}
          onChange={setSkill}
          options={Object.entries(skills).map(([id, item]) => {
            const mark = skillIdOf(id);
            return {
              value: id,
              label: item.label,
              icon: mark ? <SkillMark skill={mark} size="sm" /> : undefined,
              colour: mark ? `var(--skill-${mark})` : undefined,
            };
          })}
        />
        <FilterGroup
          label="Étape"
          icon={<StageIcon size={iconSize.md} />}
          allLabel="Toutes"
          iconOnly
          value={stage}
          onChange={setStage}
          options={Object.entries(stageLabels).map(([id, label]) => {
            const Icon = stageIcons[id as keyof typeof stageIcons];
            return { value: id, label, icon: Icon ? <Icon size={iconSize.md} /> : undefined };
          })}
        />
        <FilterGroup
          label="Niveau"
          icon={<LevelIcon size={iconSize.md} />}
          value={level}
          onChange={setLevel}
          options={[...new Set(rows.map((r) => r.activity.cefrLevel).filter(Boolean) as string[])]
            .sort()
            .map((id) => ({ value: id, label: id }))}
        />
        <FilterGroup
          label="Statut"
          icon={<StatusIcon size={iconSize.md} />}
          value={status}
          onChange={setStatus}
          options={Object.entries(statuses).map(([id, label]) => ({ value: id, label }))}
        />
        {filtering && (
          <ControlButton
            variant="icon"
            size="row"
            tooltip="Réinitialiser les filtres"
            aria-label="Réinitialiser les filtres"
            onClick={reset}
          >
            <CloseIcon size={iconSize.md} />
          </ControlButton>
        )}
      </div>
      <DataTable<Row>
        label="Liste des activités"
        caption="Activités du programme, triables et filtrables"
        columns={columns}
        rows={filtered}
        rowKey={(r) => `${r.date}-${r.activity.id}`}
        rowLabel={(r) => `Ouvrir : ${r.activity.title}, ${formatDate(r.date)}`}
        onOpen={(r) => setSelected(r.activity.id)}
        initialSort={{ column: "date", descending: false }}
        empty="Aucune activité ne correspond à vos filtres."
        actions={actions}
      />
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
    </Surface>
  );
}
