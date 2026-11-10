"use client";

import { useMemo, useState, type CSSProperties, type MouseEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Badge from "@/components/ui/Badge";
import Chip from "@/components/ui/Chip";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import DataTable, { type DataColumn } from "@/components/ui/DataTable";
import PageWash from "@/components/ui/PageWash";
import SearchField from "@/components/ui/SearchField";
import SectionHeading from "@/components/ui/SectionHeading";
import SkillMark from "@/components/ui/SkillMark";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import t from "@/components/ui/Type.module.css";
import {
  AddIcon,
  AllActivitiesIcon,
  CorrectIcon,
  ReportIcon,
  PlannerIcon,
  PlayIcon,
  RestartIcon,
  TodayIcon,
  UpcomingIcon,
  CatchUpIcon,
  iconSize,
} from "@/components/ui/icons";
import { skillIcons } from "@/components/ui/skill-icons";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import OnDemandActivity from "@/components/flashcards/OnDemandActivity";
import { formatDate, formatMinutes, localDate } from "@/lib/schedule/planner";
import { normalizeTopic } from "@/lib/schedule/activity-launch";
import { skills, type SkillId } from "@/lib/skill-appearance";
import s from "./ActivitesSample.module.css";

export type SampleTask = {
  key: string;
  scheduleId: string;
  activityId: string;
  dateKey: string;
  skill: SkillId;
  heading: string;
  context: string;
  level: string;
  minutes: number;
  stage: string;
  custom: boolean;
  checked: boolean;
  state: "done" | "overdue" | "today" | "planned";
  href: string;
  resumed: boolean;
  reportHref: string | null;
};
type Range = "today" | "overdue" | "planned" | "done" | "all";

const skillOrder: SkillId[] = ["listening", "reading", "speaking", "writing", "grammar", "vocabulary"];
const statusLabel = { done: "Validée", overdue: "À rattraper", today: "Aujourd’hui", planned: "Planifiée" } as const;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const total = (list: SampleTask[]) => formatMinutes(list.reduce((sum, task) => sum + task.minutes, 0));
const order = (n: number) => ({ "--motion-order": n }) as CSSProperties;
/** A click on a word opens its card, not the activity. */
const wordClick = (event: MouseEvent) => {
  if ((event.target as Element).closest(".interactive-word,.global-word-menu")) event.preventDefault();
};

/** The way between the two directions: the shared Tabs, the choice kept in ?direction=. */
function Notice({ direction }: { direction: "a" | "b" }) {
  const router = useRouter();
  return (
    <div className={s.notice}>
      <Tabs<"a" | "b">
        label="Choisir l’échantillon"
        value={direction}
        onChange={(next) => router.push(`/design/samples/activites?direction=${next}`)}
        items={[
          { id: "a", label: <>Échantillon A<span className={s.switchNote}> · Ce qui vient d’abord</span></> },
          { id: "b", label: <>Échantillon B<span className={s.switchNote}> · Par compétence</span></> },
        ]}
      />
      <span className={`${t.meta} ${s.onWash}`}>
        Vos vraies activités. Réel : ouvrir une activité, la valider, filtrer, chercher, « Créer une activité ».
        Pas encore : supprimer une activité personnalisée, les filtres détaillés, la pagination.
      </span>
    </div>
  );
}

function useToggle() {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState("");
  async function toggle(task: SampleTask) {
    setPending(task.key);
    setError("");
    try {
      const response = await fetch(`/api/schedule/${task.scheduleId}/day`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ dateKey: task.dateKey, activityId: task.activityId, checked: !task.checked, today: localDate() }),
      });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "Impossible de mettre à jour l’activité.");
      router.refresh();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setPending(null);
    }
  }
  return { pending, error, toggle };
}

/** One activity: a ring to validate, the name over quieter meta (the whole middle opens it), and its start. */
function Row({
  task,
  mark = true,
  date = false,
  pending,
  onToggle,
}: {
  task: SampleTask;
  mark?: boolean;
  date?: boolean;
  pending: boolean;
  onToggle: () => void;
}) {
  const launch = task.resumed ? "Reprendre" : "Commencer";
  const meta = [
    date ? formatDate(task.dateKey) : "",
    task.level,
    formatMinutes(task.minutes),
    task.stage,
  ].filter(Boolean);
  return (
    <li className={s.row} data-done={task.checked || undefined}>
      <ControlButton
        variant="icon"
        className={s.tick}
        tooltip={task.checked ? "Annuler la validation" : "Valider après votre pratique"}
        aria-label={`${task.checked ? "Annuler la validation" : "Valider"} : ${task.heading}`}
        aria-pressed={task.checked}
        disabled={pending}
        onClick={onToggle}
      >
        <CorrectIcon size={iconSize.md} />
      </ControlButton>
      <SurfaceButton href={task.href} className={s.rowBody} aria-label={`${launch} : ${task.heading}`} onClick={wordClick}>
        {mark && <SkillMark skill={task.skill} size="sm" title={skills[task.skill].label} />}
        <span className={s.rowText}>
          <span className={`${t.body} ${s.name}`}>
            <InteractiveText text={task.heading} />
          </span>
          <span className={t.meta}>{meta.join(" · ")}</span>
        </span>
      </SurfaceButton>
      <span className={s.rowEnd}>
        {task.resumed && !task.checked && <Badge>En cours</Badge>}
        {task.custom && <Badge>À la demande</Badge>}
        {task.reportHref && (
          <ControlButton
            variant="icon"
            tooltip="Voir le dernier bilan"
            aria-label={`Voir le dernier bilan : ${task.heading}`}
            onClick={() => (window.location.href = task.reportHref!)}
          >
            <ReportIcon size={iconSize.md} />
          </ControlButton>
        )}
      </span>
    </li>
  );
}

function Rows(props: { tasks: SampleTask[]; mark?: boolean; date?: boolean; toggle: ReturnType<typeof useToggle> }) {
  return (
    <ul className={s.rows}>
      {props.tasks.map((task) => (
        <Row
          key={task.key}
          task={task}
          mark={props.mark}
          date={props.date}
          pending={props.toggle.pending === task.key}
          onToggle={() => void props.toggle.toggle(task)}
        />
      ))}
    </ul>
  );
}

function Header({ tasks, day, onCreate }: { tasks: SampleTask[]; day: string; onCreate: () => void }) {
  const router = useRouter();
  const today = tasks.filter((task) => task.dateKey === day);
  const left = today.filter((task) => !task.checked);
  const late = tasks.filter((task) => task.state === "overdue");
  return (
    <header className={`${s.head} motion-fade-in`}>
      <div className={s.headText}>
        <h1 className={t.pageTitle}>Activités</h1>
        <p className={`${t.meta} ${s.onWash}`}>
          {today.length
            ? `${plural(left.length, "activité")} sur ${today.length} aujourd’hui · ${total(left)}`
            : "Rien de prévu aujourd’hui"}
          {late.length ? ` · ${plural(late.length, "activité")} à rattraper` : ""}
        </p>
      </div>
      <ControlGroup className={s.headActions}>
        <ControlButton variant="icon" size="row" tooltip="Voir le programme" onClick={() => router.push("/schedule")}>
          <PlannerIcon size={iconSize.md} />
        </ControlButton>
        <ControlButton variant="primary" size="row" icon={<AddIcon size={iconSize.md} />} onClick={onCreate}>
          Créer une activité
        </ControlButton>
      </ControlGroup>
    </header>
  );
}

/** Direction A: what to do next leads, then what's late and what's coming, with the whole library below. */
function DirectionA({ tasks, day, toggle }: { tasks: SampleTask[]; day: string; toggle: ReturnType<typeof useToggle> }) {
  const todays = tasks.filter((task) => task.dateKey === day);
  const open = todays.filter((task) => !task.checked);
  const next = open.find((task) => task.resumed) || open[0];
  const rest = todays.filter((task) => task !== next);
  const late = tasks.filter((task) => task.state === "overdue").sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  const coming = tasks.filter((task) => task.state === "planned").sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  return (
    <>
      <Surface as="section" material="panel" padding="none" className={`${s.panel} motion-enter`} style={order(0)} aria-label="Aujourd’hui">
        <div className={s.panelHead}>
          <SectionHeading icon={TodayIcon} tone="flag-1">Aujourd’hui</SectionHeading>
          <span className={t.meta}>
            {todays.length ? `${todays.length - open.length} sur ${todays.length} validées` : ""}
          </span>
        </div>
        {next ? (
          <div className={s.lead}>
            <SkillMark skill={next.skill} size="lg" title={skills[next.skill].label} />
            <div className={s.leadText}>
              <span className={t.label}>{next.resumed ? "À reprendre" : "Pour commencer"}</span>
              <Link href={next.href} className={`${t.panelTitle} ${s.leadName}`} onClick={wordClick}>
                <InteractiveText text={next.heading} />
              </Link>
              {next.context && <span className={t.meta}>{next.context}</span>}
              <span className={t.meta}>
                {[skills[next.skill].label, next.level, formatMinutes(next.minutes), next.stage].filter(Boolean).join(" · ")}
              </span>
            </div>
            <ControlButton
              variant="primary"
              size="comfortable"
              icon={next.resumed ? <RestartIcon size={iconSize.md} /> : <PlayIcon size={iconSize.md} />}
              onClick={() => (window.location.href = next.href)}
            >
              {next.resumed ? "Reprendre" : "Commencer"}
            </ControlButton>
          </div>
        ) : (
          <p className={`${t.body} ${s.empty}`}>
            {todays.length ? "Tout est validé pour aujourd’hui." : "Rien de prévu aujourd’hui. Créez une activité ou avancez sur la suite."}
          </p>
        )}
        {rest.length > 0 && <Rows tasks={rest} toggle={toggle} />}
      </Surface>
      <div className={s.pair}>
        <Surface as="section" material="panel" padding="none" className={`${s.panel} motion-enter`} style={order(1)} aria-label="À rattraper">
          <div className={s.panelHead}>
            <SectionHeading icon={CatchUpIcon} tone="flag-3">À rattraper</SectionHeading>
            <span className={t.meta}>{late.length ? `${plural(late.length, "activité")} · ${total(late)}` : ""}</span>
          </div>
          {late.length ? <Rows tasks={late.slice(0, 5)} date toggle={toggle} /> : <p className={`${t.meta} ${s.empty}`}>Rien en retard.</p>}
        </Surface>
        <Surface as="section" material="panel" padding="none" className={`${s.panel} motion-enter`} style={order(2)} aria-label="À venir">
          <div className={s.panelHead}>
            <SectionHeading icon={UpcomingIcon} tone="flag-1">À venir</SectionHeading>
            <span className={t.meta}>{coming.length ? plural(coming.length, "activité") : ""}</span>
          </div>
          {coming.length ? <Rows tasks={coming.slice(0, 5)} date toggle={toggle} /> : <p className={`${t.meta} ${s.empty}`}>Rien de prévu ensuite.</p>}
        </Surface>
      </div>
      <Library tasks={tasks} />
    </>
  );
}

/** The whole library, as the Planifier's table: search, competence chips, sortable columns. */
function Library({ tasks }: { tasks: SampleTask[] }) {
  const [query, setQuery] = useState("");
  const [skill, setSkill] = useState<SkillId | "all">("all");
  const [limit, setLimit] = useState(12);
  const rows = tasks.filter(
    (task) => (skill === "all" || task.skill === skill) && (!query || normalizeTopic(`${task.heading} ${task.context}`).includes(normalizeTopic(query))),
  );
  const columns: DataColumn<SampleTask>[] = [
    { id: "date", label: "Date", render: (task) => formatDate(task.dateKey), sort: (task) => task.dateKey },
    {
      id: "title",
      label: "Activité",
      main: true,
      sort: (task) => task.heading,
      render: (task) => (
        <span className={s.cell}>
          <SkillMark skill={task.skill} size="sm" title={skills[task.skill].label} />
          <span className={t.body}>{task.heading}</span>
        </span>
      ),
    },
    { id: "stage", label: "Étape", render: (task) => task.stage, sort: (task) => task.stage },
    { id: "minutes", label: "Durée", render: (task) => formatMinutes(task.minutes), sort: (task) => task.minutes },
    { id: "status", label: "Statut", render: (task) => <Badge>{statusLabel[task.state]}</Badge>, sort: (task) => statusLabel[task.state] },
  ];
  return (
    <Surface as="section" material="panel" padding="none" className={`${s.panel} motion-enter`} style={order(3)} aria-label="Toutes les activités">
      <div className={s.panelHead}>
        <SectionHeading icon={AllActivitiesIcon} tone="flag-3">Toutes les activités</SectionHeading>
        <span className={t.meta} role="status">{plural(rows.length, "activité")}</span>
      </div>
      <div className={s.filters}>
        <SearchField label="Rechercher une activité" placeholder="Activité, notion, expression…" value={query} onChange={(event) => setQuery(event.target.value)} />
        <div className={s.chips} role="group" aria-label="Compétence">
          <Chip selected={skill === "all"} onClick={() => setSkill("all")}>Toutes</Chip>
          {skillOrder.map((id) => {
            const Icon = skillIcons[id];
            return (
              <Chip key={id} selected={skill === id} icon={<Icon size={iconSize.sm} aria-hidden="true" />} onClick={() => setSkill(id)}>
                {skills[id].shortLabel}
              </Chip>
            );
          })}
        </div>
      </div>
      <DataTable
        label="Tableau des activités"
        caption="Toutes vos activités, planifiées et à la demande"
        columns={columns}
        rows={rows.slice(0, limit)}
        rowKey={(task) => task.key}
        rowLabel={(task) => `Ouvrir : ${task.heading}`}
        onOpen={(task) => (window.location.href = task.href)}
        initialSort={{ column: "date", descending: true }}
        empty={<p className={t.meta}>Aucune activité dans cette sélection.</p>}
      />
      {rows.length > limit && (
        <div className={s.more}>
          <ControlButton variant="secondary" size="row" icon={<AddIcon size={iconSize.md} />} onClick={() => setLimit(limit + 24)}>
            Afficher plus
          </ControlButton>
        </div>
      )}
    </Surface>
  );
}

/** Direction B: one view at a time (Tabs), then one tinted panel per competence. */
function DirectionB({ tasks, toggle }: { tasks: SampleTask[]; toggle: ReturnType<typeof useToggle> }) {
  const [range, setRange] = useState<Range>("today");
  const [query, setQuery] = useState("");
  const counts = useMemo(() => {
    const count = (r: Range) => tasks.filter((task) => r === "all" || task.state === r).length;
    return { today: count("today"), overdue: count("overdue"), planned: count("planned"), done: count("done"), all: tasks.length };
  }, [tasks]);
  const shown = tasks
    .filter((task) => (range === "all" || task.state === range) && (!query || normalizeTopic(`${task.heading} ${task.context}`).includes(normalizeTopic(query))))
    .sort((a, b) => (range === "planned" ? a.dateKey.localeCompare(b.dateKey) : b.dateKey.localeCompare(a.dateKey)));
  const groups = skillOrder.map((id) => ({ id, tasks: shown.filter((task) => task.skill === id) })).filter((group) => group.tasks.length);
  const label = (text: string, n: number) => (
    <span className={s.tabLabel}>
      {text}
      <span className={s.tabCount}>{n}</span>
    </span>
  );
  return (
    <>
      <div className={s.bar}>
        <Tabs<Range>
          label="Quelles activités"
          value={range}
          onChange={setRange}
          items={[
            { id: "today", label: label("Aujourd’hui", counts.today) },
            { id: "overdue", label: label("À rattraper", counts.overdue) },
            { id: "planned", label: label("À venir", counts.planned) },
            { id: "done", label: label("Validées", counts.done) },
            { id: "all", label: label("Toutes", counts.all) },
          ]}
        />
        <SearchField label="Rechercher une activité" placeholder="Activité, notion, expression…" value={query} onChange={(event) => setQuery(event.target.value)} className={s.barSearch} />
      </div>
      {groups.length ? (
        <div className={s.skillGrid}>
          {groups.map((group, index) => (
            <Surface
              key={group.id}
              as="section"
              material="panel"
              padding="none"
              tint={group.id}
              className={`${s.panel} motion-enter`}
              style={order(index)}
              aria-label={skills[group.id].label}
            >
              <div className={s.panelHead}>
                <SectionHeading icon={skillIcons[group.id]} tone={group.id}>{skills[group.id].label}</SectionHeading>
                <span className={t.meta}>{`${plural(group.tasks.length, "activité")} · ${total(group.tasks)}`}</span>
              </div>
              <Rows tasks={group.tasks.slice(0, 6)} mark={false} date={range !== "today"} toggle={toggle} />
              {group.tasks.length > 6 && <p className={`${t.meta} ${s.moreNote}`}>Et {plural(group.tasks.length - 6, "autre")}.</p>}
            </Surface>
          ))}
        </div>
      ) : (
        <Surface as="section" material="panel" padding="none" className={s.panel}>
          <p className={`${t.body} ${s.empty}`}>
            {query ? "Aucune activité ne correspond à cette recherche." : range === "today" ? "Rien de prévu aujourd’hui." : "Aucune activité ici."}
          </p>
        </Surface>
      )}
    </>
  );
}

export default function ActivitesSample({ direction, tasks, today }: { direction: "a" | "b"; tasks: SampleTask[]; today: string }) {
  const toggle = useToggle();
  const [creating, setCreating] = useState(false);
  return (
    <div className={s.page} data-activites-sample={direction}>
      <PageWash />
      <Notice direction={direction} />
      <Header tasks={tasks} day={today} onCreate={() => setCreating(true)} />
      {toggle.error && <p className={t.meta} role="alert">{toggle.error}</p>}
      {direction === "a" ? <DirectionA tasks={tasks} day={today} toggle={toggle} /> : <DirectionB tasks={tasks} toggle={toggle} />}
      <Surface as="aside" material="panel" padding="none" className={s.idea} aria-label="L’idée de cet échantillon">
        {direction === "a" ? (
          <ul className={`${t.meta} ${s.ideaList}`}>
            <li>L’idée : l’écran répond d’abord à « que faire maintenant ? ». L’activité suivante mène, avec son bouton.</li>
            <li>Le reste du jour suit en lignes simples, puis « À rattraper » et « À venir » côte à côte.</li>
            <li>Toute la bibliothèque reste en bas, en tableau, avec la recherche et les compétences.</li>
            <li>Le prix : une page plus longue, et parcourir par compétence demande un clic sur une pastille.</li>
          </ul>
        ) : (
          <ul className={`${t.meta} ${s.ideaList}`}>
            <li>L’idée : on choisit d’abord quand (Aujourd’hui, À rattraper…), puis on voit un panneau par compétence.</li>
            <li>Chaque panneau prend la couleur de sa compétence, pour trouver vite « une écoute » ou « une lecture ».</li>
            <li>Moins de défilement : une seule vue à la fois, et la recherche est toujours là.</li>
            <li>Le prix : aucune activité ne mène, l’ordre du jour se perd entre les panneaux, et le tableau disparaît.</li>
          </ul>
        )}
      </Surface>
      {creating && <OnDemandActivity buttonClass="" hideTrigger initialOpen onDismiss={() => setCreating(false)} />}
    </div>
  );
}
