// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import Badge from "@/components/ui/Badge";
import ControlButton, { ControlGroup, ControlLink } from "@/components/ui/ControlButton";
import FilterGroup from "@/components/ui/FilterGroup";
import PageWash from "@/components/ui/PageWash";
import RingMeter from "@/components/ui/RingMeter";
import SearchField from "@/components/ui/SearchField";
import SkillMark from "@/components/ui/SkillMark";
import Surface from "@/components/ui/Surface";
import Tabs from "@/components/ui/Tabs";
import { ProgressBar } from "@/components/ui/Progress";
import { RowMark } from "@/components/ui/SectionHeading";
import t from "@/components/ui/Type.module.css";
import {
  AddIcon,
  AnalyseIcon,
  ContinueIcon,
  DateIcon,
  DurationIcon,
  ExamIcon,
  FormatIcon,
  HistoryIcon,
  InfoIcon,
  LevelIcon,
  LibraryIcon,
  ListIcon,
  PlayIcon,
  QuestionsIcon,
  ReportIcon,
  RestartIcon,
  SelectedIcon,
  SortIcon,
  StatusIcon,
  TrainTaskIcon,
  iconSize,
} from "@/components/ui/icons";
import { skillIcons } from "@/components/ui/skill-icons";
import ExamResults from "@/components/exams/ExamResults";
import QuizResults from "@/components/quiz-system/QuizResults";
import type { ReviewItem } from "@/components/quiz-system/results";
import { formatDuration } from "@/lib/format-duration";
import { competencyLabels, type Competency, type LevelEstimate } from "@/lib/exam-scoring";
import type { AnalysisSource } from "@/lib/quiz/answer-analysis";
import { skills } from "@/lib/skill-appearance";
import type { ExamAttemptRow, ExamOverview, ExamSetRow } from "@/lib/server/exam-overview";
import s from "./samples.module.css";

export type SampleBilan = {
  attempt: ExamAttemptRow;
  source: AnalysisSource;
  estimate: LevelEstimate;
  unanswered: number;
  items: ReviewItem[];
};

const examLabel = (exam: string) => `${exam.toUpperCase()} Canada`;
const day = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
const order = (index: number) => ({ "--motion-order": Math.min(index, 11) }) as CSSProperties;
const share = (a: ExamAttemptRow | null) => (a && a.right !== null && a.total ? a.right / a.total : null);
const levelOf = (a: ExamAttemptRow | null) =>
  a?.estimate?.status === "provisional" ? a.estimate.cefr : a ? "À compléter" : "—";
const nclcOf = (a: ExamAttemptRow | null) => {
  const n = a?.estimate?.status === "provisional" ? a.estimate.nclc : "";
  return n ? (n === "10+" ? "≥10" : n) : "—";
};

/** The label on each sample: what it is, and what isn't real yet. */
function SampleNote({ title, real, notReal }: { title: string; real: string; notReal: string }) {
  return (
    <Surface material="frost" padding="regular" className={s.note} role="note">
      <InfoIcon size={iconSize.md} aria-hidden="true" className={s.noteIcon} />
      <div className={s.noteText}>
        <strong className={t.label}>{title}</strong>
        <span className={t.meta}>Réel : {real}</span>
        <span className={t.meta}>Pas encore : {notReal}</span>
      </div>
    </Surface>
  );
}

/** One exam set as a card, in the Activités card's manner: the competence gives it its identity. */
function SetCard({ set, index, selecting, selected, onSelect }: {
  set: ExamSetRow;
  index: number;
  selecting: boolean;
  selected: boolean;
  onSelect: () => void;
}) {
  const Motif = skillIcons[set.skill];
  const last = share(set.last);
  return (
    <div className={`${s.place} motion-enter`} style={order(index)}>
      <Surface as="article" material="panel" padding="none" tint={set.skill} className={`${s.card} motion-lift`} data-skill={set.skill} data-selected={selected || undefined}>
        <Motif className={s.motif} aria-hidden="true" />
        <div className={s.cardTop}>
          <SkillMark skill={set.skill} size="md" />
          <span className={s.cardKind}>
            <span className={t.label}>{examLabel(set.exam)}</span>
            <span className={t.meta}>{skills[set.skill].shortLabel} · {set.scopeLabel}</span>
          </span>
          {selecting ? (
            <ControlButton variant="icon" tooltip={selected ? "Retirer de la sélection" : "Sélectionner"} aria-pressed={selected} onClick={onSelect}>
              <SelectedIcon size={iconSize.md} />
            </ControlButton>
          ) : (
            <Badge>{set.level}</Badge>
          )}
        </div>
        <h3 className={`${t.panelTitle} ${s.cardTitle}`}>
          <Link href={set.href}>{set.title}</Link>
        </h3>
        <span className={`${t.meta} ${s.marks}`}>
          <span className={s.markItem}><QuestionsIcon size={iconSize.sm} aria-hidden="true" />{set.size}</span>
          {set.minutes && <span className={s.markItem}><DurationIcon size={iconSize.sm} aria-hidden="true" />{set.minutes} min</span>}
          <span className={s.markItem}><DateIcon size={iconSize.sm} aria-hidden="true" />{day(set.date)}</span>
        </span>
        <footer className={s.cardFoot}>
          <span className={s.lastTry}>
            {last !== null ? (
              <RingMeter share={last} tone={set.skill} size="sm">{Math.round(last * 100)}%</RingMeter>
            ) : null}
            <span className={t.meta}>
              {set.attempts === 0
                ? "Pas encore tentée"
                : `${set.completed} sur ${set.attempts} ${set.attempts > 1 ? "tentatives terminées" : "tentative terminée"}`}
            </span>
          </span>
          <ControlButton
            variant="icon"
            size="row"
            className={s.go}
            tooltip={set.open ? "Reprendre" : "Commencer"}
            aria-label={`${set.open ? "Reprendre" : "Commencer"} : ${set.title}`}
          >
            {set.open ? <ContinueIcon size={iconSize.md} /> : <PlayIcon size={iconSize.md} />}
          </ControlButton>
        </footer>
      </Surface>
    </div>
  );
}

/** Filters shared by both samples' lists: the real data, filtered for real. */
function useSetFilters(sets: ExamSetRow[]) {
  const [query, setQuery] = useState("");
  const [exam, setExam] = useState("");
  const [skill, setSkill] = useState("");
  const [scope, setScope] = useState("");
  const [level, setLevel] = useState("");
  const [sort, setSort] = useState("");
  const levels = [...new Set(sets.map((set) => set.level))].sort();
  const shown = useMemo(
    () =>
      sets
        .filter(
          (set) =>
            (!exam || set.exam === exam) &&
            (!skill || set.skill === skill) &&
            (!scope || set.scope === scope) &&
            (!level || set.level === level) &&
            (!query || `${set.title} ${set.scopeLabel} ${competencyLabels[set.skill]}`.toLowerCase().includes(query.toLowerCase())),
        )
        .sort((a, b) => (sort === "title" ? a.title.localeCompare(b.title, "fr") : sort === "old" ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date))),
    [sets, query, exam, skill, scope, level, sort],
  );
  const tools = (
    <>
      <FilterGroup label="Examen" icon={<ExamIcon size={iconSize.md} />} value={exam} onChange={setExam} options={[{ value: "tcf", label: "TCF Canada" }, { value: "tef", label: "TEF Canada" }]} />
      <FilterGroup label="Étendue" icon={<FormatIcon size={iconSize.md} />} allLabel="Toutes" value={scope} onChange={setScope} options={[{ value: "full", label: "Examen complet" }, { value: "practice", label: "Séries et extraits" }]} />
      <FilterGroup label="Niveau" icon={<LevelIcon size={iconSize.md} />} value={level} onChange={setLevel} options={levels.map((id) => ({ value: id, label: id, icon: <Badge>{id.length > 2 ? "A–C" : id}</Badge> }))} />
      <FilterGroup label="Trier" icon={<SortIcon size={iconSize.md} />} allLabel="Récent" value={sort} onChange={setSort} options={[{ value: "old", label: "Ancien" }, { value: "title", label: "A–Z" }]} />
    </>
  );
  const search = (
    <SearchField className={s.search} label="Rechercher une série" placeholder="Titre, compétence, format…" value={query} onChange={(e) => setQuery(e.target.value)} />
  );
  const skillFilter = (
    <FilterGroup
      label="Compétence"
      icon={<QuestionsIcon size={iconSize.md} />}
      allLabel="Toutes"
      value={skill}
      onChange={setSkill}
      options={(Object.keys(competencyLabels) as Competency[]).map((id) => ({ value: id, label: competencyLabels[id], icon: <SkillMark skill={id} size="sm" />, colour: `var(--skill-${id})` }))}
    />
  );
  return { shown, tools, search, skillFilter, skill, setSkill };
}

function SetGrid({ sets }: { sets: ExamSetRow[] }) {
  const [selecting, setSelecting] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  return (
    <>
      <div className={s.listHead}>
        <span className={t.meta} role="status">{sets.length} séries</span>
        <ControlButton
          variant="secondary"
          size="row"
          icon={<SelectedIcon size={iconSize.md} />}
          aria-pressed={selecting}
          onClick={() => { setSelecting(!selecting); setChosen([]); }}
        >
          {selecting ? `${chosen.length} sélectionnée(s)` : "Sélectionner"}
        </ControlButton>
      </div>
      <div className={s.grid}>
        {sets.map((set, index) => (
          <SetCard
            key={set.id}
            set={set}
            index={index}
            selecting={selecting}
            selected={chosen.includes(set.id)}
            onSelect={() => setChosen((list) => (list.includes(set.id) ? list.filter((id) => id !== set.id) : [...list, set.id]))}
          />
        ))}
      </div>
    </>
  );
}

/** One attempt as a row: a ring of its score, what it was, the result, the way to its bilan. */
function AttemptRow({ attempt, index }: { attempt: ExamAttemptRow; index: number }) {
  const done = attempt.status === "completed";
  const part = share(attempt);
  return (
    <li className={`${s.row} motion-enter`} style={order(index)}>
      {done && part !== null && attempt.skill !== "writing" && attempt.skill !== "speaking" ? (
        <RingMeter share={part} tone={attempt.skill} size="sm">{Math.round(part * 100)}%</RingMeter>
      ) : (
        <SkillMark skill={attempt.skill} size="md" />
      )}
      <span className={s.rowText}>
        <span className={s.rowTitle}>{attempt.setTitle}</span>
        <span className={`${t.meta} ${s.marks}`}>
          <span>{attempt.mode === "simulation" ? "Simulation" : "Pratique accompagnée"}</span>
          <span>{day(attempt.date)}</span>
          {attempt.seconds != null && <span className={s.markItem}><DurationIcon size={iconSize.sm} aria-hidden="true" />{formatDuration(attempt.seconds)}</span>}
        </span>
      </span>
      <span className={s.rowResult}>
        {!done ? (
          <Badge tone="warn" icon={<StatusIcon size={iconSize.sm} aria-hidden="true" />}>En cours</Badge>
        ) : attempt.interrupted ? (
          <Badge tone="warn" icon={<StatusIcon size={iconSize.sm} aria-hidden="true" />}>Interrompue</Badge>
        ) : (
          <Badge>{attempt.estimate?.status === "provisional" ? `${attempt.estimate.cefr} · NCLC ${nclcOf(attempt)}` : attempt.marks}</Badge>
        )}
      </span>
      <ControlLink size="row" href={attempt.href} icon={done ? <ReportIcon size={iconSize.md} /> : <ContinueIcon size={iconSize.md} />}>
        {done ? "Voir le bilan" : "Reprendre"}
      </ControlLink>
    </li>
  );
}

/* ---------------------------------------------------------------- A · keep the layout, restyled */

function LibraryA({ overview }: { overview: ExamOverview }) {
  const f = useSetFilters(overview.sets);
  const [mode, setMode] = useState("");
  const history = overview.attempts.filter((a) => a.status === "completed" && (!mode || a.mode === mode));
  return (
    <>
      <header className={s.head}>
        <h1 className={t.pageTitle}>Mes examens et mes progrès</h1>
        <p className={t.meta}>Chaque compétence garde son résultat, sa date et son échelle.</p>
      </header>
      {(["tcf", "tef"] as const).map((exam, e) => (
        <Surface key={exam} as="section" material="panel" padding="none" className={`${s.panel} motion-enter`} style={order(e)}>
          <header className={s.panelHead}>
            <RowMark icon={ExamIcon} tone={e ? "flag-3" : "flag-1"} />
            <h2 className={t.panelTitle}>{examLabel(exam)}</h2>
          </header>
          <div className={s.tiles}>
            {overview.board
              .filter((cell) => cell.exam === exam)
              .map((cell) => (
                <div key={cell.skill} className={s.tile} data-skill={cell.skill}>
                  <span className={s.tileHead}>
                    <SkillMark skill={cell.skill} size="sm" />
                    <span className={t.label}>{competencyLabels[cell.skill]}</span>
                  </span>
                  <strong className={s.level}>{levelOf(cell.latest)}</strong>
                  <span className={t.meta}>NCLC {nclcOf(cell.latest)}{cell.latest ? ` · ${day(cell.latest.date)}` : ""}</span>
                  {cell.latest ? (
                    <ControlLink size="row" href={cell.latest.href} icon={<ReportIcon size={iconSize.md} />}>Voir le bilan</ControlLink>
                  ) : (
                    <ControlButton size="row" variant="quiet" icon={<AddIcon size={iconSize.md} />}>Créer une série</ControlButton>
                  )}
                </div>
              ))}
          </div>
        </Surface>
      ))}

      <section className={s.section} aria-labelledby="a-sets">
        <h2 id="a-sets" className={t.panelTitle}>Vos séries et examens</h2>
        <Surface material="panel" padding="none" className={s.tools}>
          {f.search}
          <div className={s.filters}>{f.skillFilter}{f.tools}</div>
        </Surface>
        <SetGrid sets={f.shown} />
      </section>

      <section className={s.section} aria-labelledby="a-history">
        <h2 id="a-history" className={t.panelTitle}>Historique des tentatives</h2>
        <Surface material="panel" padding="none" className={s.tools}>
          <div className={s.filters}>
            <FilterGroup label="Mode" icon={<StatusIcon size={iconSize.md} />} value={mode} onChange={setMode} options={[{ value: "simulation", label: "Simulation" }, { value: "practice", label: "Pratique" }]} />
            <span className={t.meta}>Examen, compétence, étendue et tri comme ci-dessus</span>
          </div>
        </Surface>
        <Surface material="panel" padding="none">
          <ul className={s.rows}>{history.map((a, i) => <AttemptRow key={a.id} attempt={a} index={i} />)}</ul>
        </Surface>
      </section>
    </>
  );
}

/* ----------------------------------------------------------------------------- B · rethought */

function LibraryB({ overview }: { overview: ExamOverview }) {
  const [exam, setExam] = useState<"tcf" | "tef">("tcf");
  const [view, setView] = useState<"sets" | "attempts">("sets");
  const f = useSetFilters(overview.sets);
  const open = overview.attempts.filter((a) => a.status === "in_progress");
  const attempts = overview.attempts.filter((a) => !f.skill || a.skill === f.skill);
  return (
    <>
      <header className={s.headRow}>
        <span className={s.head}>
          <h1 className={t.pageTitle}>Examens</h1>
          <p className={t.meta}>Vos niveaux estimés, vos séries et chaque tentative.</p>
        </span>
        <ControlButton variant="primary" size="row" icon={<AddIcon size={iconSize.md} />}>Nouvelle série</ControlButton>
      </header>

      <Surface as="section" material="panel" padding="none" className={`${s.board} motion-enter`} aria-labelledby="b-board">
        <header className={s.panelHead}>
          <h2 id="b-board" className={t.panelTitle}>Où vous en êtes</h2>
          <Tabs<"tcf" | "tef">
            label="Examen"
            size="row"
            value={exam}
            onChange={setExam}
            items={[
              { id: "tcf", label: "TCF Canada", icon: <ExamIcon size={iconSize.md} aria-hidden="true" /> },
              { id: "tef", label: "TEF Canada", icon: <ExamIcon size={iconSize.md} aria-hidden="true" /> },
            ]}
          />
        </header>
        <div key={exam} className={`${s.boardRow} motion-fade-in`}>
          {overview.board
            .filter((cell) => cell.exam === exam)
            .map((cell) => {
              const part = share(cell.latest);
              const comprehension = cell.skill === "reading" || cell.skill === "listening";
              return (
                <div key={cell.skill} className={s.boardCell} data-empty={!cell.latest || undefined}>
                  <RingMeter share={comprehension && part !== null ? part : cell.latest ? 1 : 0} tone={cell.skill} size="md">
                    <SkillMark skill={cell.skill} size="sm" />
                  </RingMeter>
                  <span className={t.label}>{skills[cell.skill].shortLabel}</span>
                  <strong className={s.level}>{cell.latest ? levelOf(cell.latest) : "—"}</strong>
                  <span className={t.meta}>
                    {cell.latest ? `NCLC ${nclcOf(cell.latest)} · ${cell.count} ${cell.count > 1 ? "tentatives" : "tentative"}` : "Pas encore passé"}
                  </span>
                  {cell.latest ? (
                    <ControlLink size="row" variant="quiet" href={cell.latest.href} icon={<ReportIcon size={iconSize.md} />}>Bilan</ControlLink>
                  ) : (
                    <ControlButton size="row" variant="quiet" icon={<PlayIcon size={iconSize.md} />}>Commencer</ControlButton>
                  )}
                </div>
              );
            })}
        </div>
      </Surface>

      {open.length > 0 && (
        <section className={s.section} aria-labelledby="b-open">
          <h2 id="b-open" className={t.label}>À reprendre</h2>
          <div className={s.resume}>
            {open.slice(0, 3).map((a, i) => (
              <Surface key={a.id} material="panel" padding="none" tint={a.skill} className={`${s.resumeItem} motion-enter`} style={order(i)}>
                <SkillMark skill={a.skill} size="md" />
                <span className={s.rowText}>
                  <span className={s.rowTitle}>{a.setTitle}</span>
                  <span className={t.meta}>Commencée le {day(a.date)}</span>
                </span>
                <ControlButton variant="icon" size="row" className={s.go} tooltip="Reprendre" aria-label={`Reprendre : ${a.setTitle}`}>
                  <ContinueIcon size={iconSize.md} />
                </ControlButton>
              </Surface>
            ))}
          </div>
        </section>
      )}

      <section className={s.section} aria-label="Séries et tentatives">
        <Surface material="panel" padding="none" className={s.tools}>
          <div className={s.toolRow}>
            <Tabs<"sets" | "attempts">
              label="Afficher"
              size="row"
              value={view}
              onChange={setView}
              items={[
                { id: "sets", label: "Séries", icon: <LibraryIcon size={iconSize.md} aria-hidden="true" />, count: overview.sets.length },
                { id: "attempts", label: "Tentatives", icon: <HistoryIcon size={iconSize.md} aria-hidden="true" />, count: overview.attempts.length },
              ]}
            />
            {f.search}
          </div>
          <div className={s.filters}>{f.skillFilter}{f.tools}</div>
        </Surface>
        {view === "sets" ? (
          <SetGrid sets={f.shown} />
        ) : (
          <Surface material="panel" padding="none">
            <ul className={s.rows}>{attempts.map((a, i) => <AttemptRow key={a.id} attempt={a} index={i} />)}</ul>
          </Surface>
        )}
      </section>
    </>
  );
}

/* ------------------------------------------------------------------------------------ Bilans */

function bilanParts(bilan: SampleBilan) {
  const resultsControls = { questions: [], startReview: () => undefined, resultsView: null, setResultsView: () => undefined };
  const summary = (actions: ReactNode) => (
    <div className={s.summaryStack}>
      <ExamResults
        estimate={bilan.estimate}
        marks={bilan.attempt.marks}
        unanswered={bilan.unanswered}
        exam={bilan.attempt.exam}
        skill={bilan.attempt.skill}
        elapsedSeconds={bilan.attempt.seconds ?? undefined}
      />
      <div className={s.summaryActions}>{actions}</div>
    </div>
  );
  return { resultsControls, summary };
}

function BilanA({ bilan }: { bilan: SampleBilan }) {
  const { resultsControls, summary } = bilanParts(bilan);
  return (
    <>
      <header className={s.head}>
        <span className={t.label}>{examLabel(bilan.attempt.exam)} · {competencyLabels[bilan.attempt.skill]}</span>
        <h1 className={t.pageTitle}>{bilan.attempt.setTitle}</h1>
        <p className={t.meta}>Votre bilan · {bilan.attempt.mode === "simulation" ? "Simulation" : "Pratique accompagnée"} · Épreuve terminée</p>
      </header>
      <QuizResults
        items={bilan.items}
        skill={bilan.attempt.skill}
        controls={resultsControls}
        analysisAttempt={{ source: bilan.source, id: bilan.attempt.id }}
        summary={summary(
          <>
            <ControlButton size="row" icon={<AnalyseIcon size={iconSize.md} />}>Analyser mes réponses</ControlButton>
            <ControlButton size="row" icon={<RestartIcon size={iconSize.md} />}>Refaire cette épreuve</ControlButton>
            <ControlButton size="row" variant="quiet" icon={<TrainTaskIcon size={iconSize.md} />}>Entraînement ciblé</ControlButton>
          </>,
        )}
      />
      <Surface material="panel" padding="none" className={s.panel}>
        <header className={s.panelHead}>
          <RowMark icon={HistoryIcon} tone="flag-1" />
          <h2 className={t.panelTitle}>Mes tentatives</h2>
        </header>
        <p className={`${t.meta} ${s.panelBody}`}>Ici, la liste réelle « Mes tentatives » de la série, restylée comme les lignes de l’historique.</p>
      </Surface>
    </>
  );
}

function BilanB({ bilan, attempts }: { bilan: SampleBilan; attempts: ExamAttemptRow[] }) {
  const { resultsControls, summary } = bilanParts(bilan);
  const same = attempts.filter((a) => a.setId === bilan.attempt.setId);
  const [mode, setMode] = useState<"practice" | "simulation">("practice");
  return (
    <>
      <header className={s.headRow}>
        <span className={s.head}>
          <span className={t.label}>{examLabel(bilan.attempt.exam)} · {competencyLabels[bilan.attempt.skill]}</span>
          <h1 className={t.pageTitle}>{bilan.attempt.setTitle}</h1>
        </span>
        <ControlButton variant="primary" size="row" icon={<AnalyseIcon size={iconSize.md} />}>Analyser mes réponses</ControlButton>
      </header>
      <div className={s.split}>
        <div className={s.main}>
          <QuizResults
            items={bilan.items}
            skill={bilan.attempt.skill}
            controls={resultsControls}
            analysisAttempt={{ source: bilan.source, id: bilan.attempt.id }}
            summary={summary(null)}
          />
        </div>
        <aside className={s.rail} aria-label="Cette série">
          <Surface material="panel" padding="none" className={s.panel}>
            <header className={s.panelHead}>
              <RowMark icon={HistoryIcon} tone={bilan.attempt.skill} />
              <h2 className={t.panelTitle}>Mes tentatives</h2>
            </header>
            <ol className={s.timeline}>
              {same.map((a) => {
                const part = share(a);
                return (
                  <li key={a.id} className={s.timelineItem} data-current={a.id === bilan.attempt.id || undefined}>
                    {part !== null ? <RingMeter share={part} tone={a.skill} size="sm">{Math.round(part * 100)}%</RingMeter> : <SkillMark skill={a.skill} size="sm" />}
                    <span className={s.rowText}>
                      <Link href={a.href} className={s.rowTitle}>{day(a.date)}</Link>
                      <span className={t.meta}>{a.status === "completed" ? (a.interrupted ? "Interrompue" : a.marks) : "En cours"}</span>
                    </span>
                  </li>
                );
              })}
            </ol>
          </Surface>
          <Surface material="panel" padding="none" className={s.panel}>
            <header className={s.panelHead}>
              <RowMark icon={RestartIcon} tone="flag-3" />
              <h2 className={t.panelTitle}>Prochaine tentative</h2>
            </header>
            <div className={s.panelBody}>
              <Tabs<"practice" | "simulation">
                label="Mode"
                fill
                value={mode}
                onChange={setMode}
                items={[
                  { id: "practice", label: "Pratique", icon: <ListIcon size={iconSize.md} aria-hidden="true" /> },
                  { id: "simulation", label: "Simulation", icon: <DurationIcon size={iconSize.md} aria-hidden="true" /> },
                ]}
              />
              <ControlGroup aria-label="Recommencer">
                <ControlButton size="row" icon={<PlayIcon size={iconSize.md} />}>Refaire</ControlButton>
                <ControlButton size="row" variant="quiet" icon={<TrainTaskIcon size={iconSize.md} />}>Ciblé</ControlButton>
              </ControlGroup>
            </div>
          </Surface>
        </aside>
      </div>
    </>
  );
}

export default function ExamSamples({ overview, bilan }: { overview: ExamOverview; bilan: SampleBilan | null }) {
  const [sample, setSample] = useState<"a" | "b">("a");
  const [screen, setScreen] = useState<"library" | "bilan">("library");
  return (
    <div className={s.page}>
      <PageWash />
      <div className={s.switches}>
        <Tabs<"a" | "b">
          label="Échantillon"
          size="row"
          value={sample}
          onChange={setSample}
          items={[
            { id: "a", label: "A · Garder la mise en page", icon: <LibraryIcon size={iconSize.md} aria-hidden="true" /> },
            { id: "b", label: "B · Repenser", icon: <RestartIcon size={iconSize.md} aria-hidden="true" /> },
          ]}
        />
        <Tabs<"library" | "bilan">
          label="Écran"
          size="row"
          value={screen}
          onChange={setScreen}
          items={[
            { id: "library", label: "Bibliothèque", icon: <ListIcon size={iconSize.md} aria-hidden="true" /> },
            { id: "bilan", label: "Bilan", icon: <ReportIcon size={iconSize.md} aria-hidden="true" /> },
          ]}
        />
      </div>
      {screen === "library" ? (
        sample === "a" ? (
          <>
            <SampleNote
              title="Échantillon A · même ordre qu’aujourd’hui, dans le nouveau langage"
              real="vos séries, tentatives et niveaux de cette copie ; filtres, recherche, tri et sélection fonctionnent."
              notReal="les boutons Commencer, Créer et la suppression groupée ; l’historique n’a ici que le filtre Mode."
            />
            <LibraryA overview={overview} />
          </>
        ) : (
          <>
            <SampleNote
              title="Échantillon B · repensé : vos niveaux d’abord, puis une seule collection"
              real="vos séries, tentatives et niveaux de cette copie ; onglets, filtres, recherche, tri et sélection fonctionnent."
              notReal="Nouvelle série, Commencer, Reprendre et la suppression groupée."
            />
            <LibraryB overview={overview} />
          </>
        )
      ) : !bilan ? (
        <Surface material="panel" padding="regular">Aucune tentative terminée avec un score sur cette copie.</Surface>
      ) : sample === "a" ? (
        <>
          <SampleNote
            title="Échantillon A · le bilan dans son ordre actuel, avec la liste de réponses partagée"
            real="le résultat et les réponses d’une vraie tentative terminée ; filtres « À revoir » et « Tout », bouton Analyser par question."
            notReal="les boutons d’en-tête, l’ouverture d’une question et « Mes tentatives » (ici un emplacement)."
          />
          <BilanA bilan={bilan} />
        </>
      ) : (
        <>
          <SampleNote
            title="Échantillon B · repensé : le bilan à gauche, la série à droite"
            real="le résultat, les réponses et les tentatives de cette série sur cette copie."
            notReal="Analyser en tête de page, Refaire et Ciblé ; sur téléphone la colonne passe sous le bilan."
          />
          <BilanB bilan={bilan} attempts={overview.attempts} />
        </>
      )}
    </div>
  );
}
