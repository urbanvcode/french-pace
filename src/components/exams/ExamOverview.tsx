// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Badge from "@/components/ui/Badge";
import ControlButton, { ControlGroup, ControlLink } from "@/components/ui/ControlButton";
import FilterGroup from "@/components/ui/FilterGroup";
import PageWash from "@/components/ui/PageWash";
import RingMeter from "@/components/ui/RingMeter";
import SearchField from "@/components/ui/SearchField";
import SkillMark from "@/components/ui/SkillMark";
import Surface from "@/components/ui/Surface";
import Tabs from "@/components/ui/Tabs";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ErrorMessage } from "@/components/ui";
import t from "@/components/ui/Type.module.css";
import {
  AddIcon,
  AllCategoriesIcon,
  CloseIcon,
  ContinueIcon,
  DeleteIcon,
  DurationIcon,
  ExamIcon,
  FilterIcon,
  FormatIcon,
  HistoryIcon,
  LevelIcon,
  LibraryIcon,
  PlayIcon,
  ReportIcon,
  RestartIcon,
  SelectedIcon,
  SortIcon,
  StatusIcon,
  iconSize,
} from "@/components/ui/icons";
import { formatDuration } from "@/lib/format-duration";
import { competencyLabels, type Competency, type ExamName } from "@/lib/exam-scoring";
import { matchesLibrarySearch } from "@/lib/library-search";
import { skills } from "@/lib/skill-appearance";
import type { ExamAttemptRow, ExamOverview as Overview, ExamSetRow } from "@/lib/server/exam-overview";
import ExamSetCard, { examSetGrid } from "./ExamSetCard";
import { attemptLevel, attemptNclc, attemptShare, examLabel, modeLabel, shortDate } from "./exam-overview-format";
import s from "./ExamOverview.module.css";

type View = "sets" | "attempts";
const pageSize = 24;
const order = (index: number) => ({ "--motion-order": Math.min(index, 11) }) as CSSProperties;

/** Opens the lesson creator on an exam-format series, for one competence and exam, or to choose. */
function createSeries(skill?: Competency, exam?: ExamName) {
  window.dispatchEvent(
    new CustomEvent("frenchprep:create-lesson", {
      detail: skill
        ? { skill, exam, examFormat: true, ...(skill === "reading" ? { readingFormat: "exam" } : {}) }
        : { chooseSkill: true, examFormat: true, readingFormat: "exam" },
    }),
  );
}

/**
 * The exams page (13.9, the user's pick « B · Repenser », 11 Nov 2026). Where you stand leads: one
 * panel with the latest estimate for each competence of the chosen exam. Open attempts follow, to take
 * up again. Then one collection with two views, the series and every attempt, sharing one search and
 * one set of filter pills. Flag colours for the page (it mixes competences); each competence's colour
 * marks its own things.
 */
export default function ExamOverview({ overview, initialView = "sets" }: { overview: Overview; initialView?: View }) {
  const router = useRouter();
  const [sets, setSets] = useState(overview.sets);
  const [attempts, setAttempts] = useState(overview.attempts);
  const [exam, setExam] = useState<ExamName>(() => (overview.board.some((c) => c.exam === "tcf" && c.latest) || !overview.board.some((c) => c.latest) ? "tcf" : "tef"));
  const [view, setView] = useState<View>(initialView);
  const [query, setQuery] = useState("");
  const [skill, setSkill] = useState("");
  const [examFilter, setExamFilter] = useState("");
  const [scope, setScope] = useState("");
  const [level, setLevel] = useState("");
  const [mode, setMode] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("");
  const [limit, setLimit] = useState(pageSize);
  const [selecting, setSelecting] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { confirm, confirmDialog } = useConfirmDialog();

  const filter = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setLimit(pageSize);
  };
  const reset = () => {
    setQuery("");
    setSkill("");
    setExamFilter("");
    setScope("");
    setLevel("");
    setMode("");
    setStatus("");
    setSort("");
    setLimit(pageSize);
  };
  const filtering = !!(query || skill || examFilter || scope || (view === "sets" ? level : mode || status));

  const byDate = (a: { date: string; id: string }, b: { date: string; id: string }) =>
    (sort === "old" ? 1 : -1) * a.date.localeCompare(b.date) || a.id.localeCompare(b.id);
  const byTitle = (a: string, b: string) => a.localeCompare(b, "fr", { sensitivity: "base", numeric: true });
  const shownSets = useMemo(
    () =>
      sets
        .filter(
          (set) =>
            (!skill || set.skill === skill) &&
            (!examFilter || set.exam === examFilter) &&
            (!scope || set.scope === scope) &&
            (!level || set.level === level) &&
            matchesLibrarySearch(query, `${set.title} ${examLabel(set.exam)} ${competencyLabels[set.skill]} ${set.scopeLabel} ${set.level}`),
        )
        .sort((a, b) => (sort === "title" ? byTitle(a.title, b.title) || a.id.localeCompare(b.id) : byDate(a, b))),
    // byDate and byTitle read only `sort`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sets, query, skill, examFilter, scope, level, sort],
  );
  const shownAttempts = useMemo(
    () =>
      attempts
        .filter(
          (a) =>
            (!skill || a.skill === skill) &&
            (!examFilter || a.exam === examFilter) &&
            (!scope || a.scope === scope) &&
            (!mode || a.mode === mode) &&
            (!status || statusOf(a) === status) &&
            matchesLibrarySearch(
              query,
              `${a.setTitle} ${examLabel(a.exam)} ${competencyLabels[a.skill]} ${a.estimate?.cefr ?? ""} NCLC ${a.estimate?.nclc ?? ""} ${modeLabel(a.mode)}`,
            ),
        )
        .sort((a, b) => (sort === "title" ? byTitle(a.setTitle, b.setTitle) || a.id.localeCompare(b.id) : byDate(a, b))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [attempts, query, skill, examFilter, scope, mode, status, sort],
  );
  const levels = [...new Set(sets.map((set) => set.level))].sort((a, b) => byTitle(a, b));
  const open = attempts.filter((a) => a.status === "in_progress").sort((a, b) => b.date.localeCompare(a.date));
  const shown = view === "sets" ? shownSets : shownAttempts;

  async function deleteSets(targets: ExamSetRow[]) {
    if (!targets.length) return;
    const one = targets.length === 1;
    if (
      !(await confirm({
        title: one ? "Supprimer cette série ?" : `Supprimer ${targets.length} séries ?`,
        message: "Ses tentatives et leurs résultats seront supprimés aussi. Cette action est définitive.",
        confirmLabel: one ? "Supprimer la série" : "Supprimer les séries",
        destructive: true,
      }))
    )
      return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/library", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ items: targets.map(({ id, skill, entity }) => ({ id, kind: skill, entity })) }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "La suppression a échoué. Réessayez.");
      const gone = new Set(targets.map((set) => set.id));
      setSets((list) => list.filter((set) => !gone.has(set.id)));
      setAttempts((list) => list.filter((a) => !gone.has(a.setId)));
      setChosen([]);
      setSelecting(false);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "La suppression a échoué. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteAttempt(attempt: ExamAttemptRow) {
    if (
      !(await confirm({
        title: "Supprimer cette tentative ?",
        message: "Son résultat et ses réponses seront supprimés. La série reste disponible pour une nouvelle tentative.",
        confirmLabel: "Supprimer la tentative",
        destructive: true,
      }))
    )
      return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/exams/attempts", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reference: attempt.setId, family: attempt.family, attemptId: attempt.id }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "La suppression a échoué. Réessayez.");
      setAttempts((list) => list.filter((a) => a.id !== attempt.id));
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "La suppression a échoué. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  const board = overview.board.filter((cell) => cell.exam === exam);
  return (
    <div className={s.page} data-exams-overview>
      <PageWash />
      {confirmDialog}
      <header className={s.head}>
        <div className={s.headText}>
          <h1 className={t.pageTitle}>Examens</h1>
          <p className={`${t.meta} ${s.onWash}`}>Vos niveaux estimés, vos séries et chaque tentative.</p>
        </div>
        <ControlButton variant="primary" size="row" icon={<AddIcon size={iconSize.md} />} onClick={() => createSeries()}>
          Nouvelle série
        </ControlButton>
      </header>

      <Surface as="section" material="panel" padding="none" className={`${s.board} motion-enter`} aria-labelledby="exams-board-title" data-exams-board>
        <header className={s.boardHead}>
          <h2 id="exams-board-title" className={t.panelTitle}>
            Où vous en êtes
          </h2>
          <Tabs<ExamName>
            label="Examen"
            size="row"
            value={exam}
            onChange={setExam}
            items={(["tcf", "tef"] as const).map((id) => ({
              id,
              label: examLabel(id),
              icon: <ExamIcon size={iconSize.md} aria-hidden="true" />,
            }))}
          />
        </header>
        <ul key={exam} className={`${s.boardRow} motion-fade-in`} aria-label={`Vos niveaux au ${examLabel(exam)}`}>
          {board.map((cell) => {
            const share = attemptShare(cell.latest) ?? 0;
            return (
              <li key={cell.skill} className={s.cell} data-skill={cell.skill} data-empty={!cell.latest || undefined} data-exams-cell={cell.skill}>
                <RingMeter share={share} tone={cell.skill} size="md">
                  <SkillMark skill={cell.skill} size="sm" />
                </RingMeter>
                <span className={t.label}>{competencyLabels[cell.skill]}</span>
                <strong className={s.level}>{attemptLevel(cell.latest)}</strong>
                <span className={t.meta}>
                  {cell.latest
                    ? `NCLC ${attemptNclc(cell.latest)} · ${shortDate(cell.latest.date)}`
                    : "Pas encore passé"}
                </span>
                {cell.latest ? (
                  <ControlLink variant="quiet" href={cell.latest.href} icon={<ReportIcon size={iconSize.md} />} aria-label={`Voir le bilan : ${competencyLabels[cell.skill]}`}>
                    Voir le bilan
                  </ControlLink>
                ) : (
                  <ControlButton
                    variant="quiet"
                    size="row"
                    icon={<PlayIcon size={iconSize.md} />}
                    aria-label={`Créer une série : ${competencyLabels[cell.skill]}, ${examLabel(exam)}`}
                    onClick={() => createSeries(cell.skill, exam)}
                  >
                    Commencer
                  </ControlButton>
                )}
              </li>
            );
          })}
        </ul>
        <p className={`${t.meta} ${s.boardNote}`}>Niveaux estimés pour vos entraînements, avec la date et l’échelle de chaque tentative.</p>
      </Surface>

      {open.length > 0 && (
        <section className={s.section} aria-labelledby="exams-open-title" data-exams-open>
          <h2 id="exams-open-title" className={`${t.label} ${s.onWash}`}>
            À reprendre
          </h2>
          <ul className={s.resume}>
            {open.slice(0, 3).map((a, i) => (
              <li key={a.id} className={`${s.resumePlace} motion-enter`} style={order(i)}>
                <Surface material="panel" padding="none" tint={a.skill} className={s.resumeItem} data-skill={a.skill}>
                  <SkillMark skill={a.skill} size="md" />
                  <span className={s.rowText}>
                    <Link href={a.href} className={s.rowTitle}>
                      {a.setTitle}
                    </Link>
                    <span className={t.meta}>
                      {modeLabel(a.mode)} · commencée le {shortDate(a.date)}
                    </span>
                  </span>
                  <ControlButton variant="icon" size="row" className={s.go} tooltip="Reprendre" aria-label={`Reprendre : ${a.setTitle}`} onClick={() => router.push(a.href)}>
                    <ContinueIcon size={iconSize.md} />
                  </ControlButton>
                </Surface>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={s.section} aria-label="Séries et tentatives" data-exams-collection>
        <ErrorMessage message={error} />
        <Surface material="panel" padding="none" className={s.tools}>
          <div className={s.toolRow}>
            <Tabs<View>
              label="Afficher"
              size="row"
              value={view}
              onChange={(next) => {
                setView(next);
                setLimit(pageSize);
                setSelecting(false);
                setChosen([]);
              }}
              items={[
                { id: "sets", label: "Séries", icon: <LibraryIcon size={iconSize.md} aria-hidden="true" />, count: sets.length },
                { id: "attempts", label: "Tentatives", icon: <HistoryIcon size={iconSize.md} aria-hidden="true" />, count: attempts.length },
              ]}
            />
            <SearchField
              className={s.search}
              label={view === "sets" ? "Rechercher une série" : "Rechercher une tentative"}
              placeholder={view === "sets" ? "Titre, compétence, format…" : "Titre, compétence, résultat…"}
              value={query}
              onChange={(event) => filter(setQuery)(event.target.value)}
            >
              {query && (
                <ControlButton variant="icon" tooltip="Effacer la recherche" aria-label="Effacer la recherche" onClick={() => filter(setQuery)("")}>
                  <CloseIcon size={iconSize.sm} />
                </ControlButton>
              )}
            </SearchField>
          </div>
          <div className={s.filters}>
            <FilterGroup
              label="Compétence"
              icon={<AllCategoriesIcon size={iconSize.md} />}
              allLabel="Toutes"
              value={skill}
              onChange={filter(setSkill)}
              options={(Object.keys(competencyLabels) as Competency[]).map((id) => ({
                value: id,
                label: competencyLabels[id],
                icon: <SkillMark skill={id} size="sm" />,
                colour: `var(--skill-${id})`,
              }))}
            />
            <FilterGroup
              label="Examen"
              icon={<ExamIcon size={iconSize.md} />}
              value={examFilter}
              onChange={filter(setExamFilter)}
              options={[
                { value: "tcf", label: "TCF Canada" },
                { value: "tef", label: "TEF Canada" },
              ]}
            />
            <FilterGroup
              label="Étendue"
              icon={<FormatIcon size={iconSize.md} />}
              allLabel="Toutes"
              value={scope}
              onChange={filter(setScope)}
              options={[
                { value: "full", label: "Examen complet" },
                { value: "practice", label: "Séries et extraits" },
              ]}
            />
            {view === "sets" ? (
              <FilterGroup
                label="Niveau"
                icon={<LevelIcon size={iconSize.md} />}
                value={level}
                onChange={filter(setLevel)}
                options={levels.map((id) => ({ value: id, label: id, icon: <Badge>{/^[ABC][12]$/.test(id) ? id : "A–C"}</Badge> }))}
              />
            ) : (
              <>
                <FilterGroup
                  label="Mode"
                  icon={<DurationIcon size={iconSize.md} />}
                  value={mode}
                  onChange={filter(setMode)}
                  options={[
                    { value: "simulation", label: "Simulation" },
                    { value: "practice", label: "Pratique accompagnée" },
                  ]}
                />
                <FilterGroup
                  label="Statut"
                  icon={<StatusIcon size={iconSize.md} />}
                  value={status}
                  onChange={filter(setStatus)}
                  options={Object.entries(statusLabels).map(([value, label]) => ({ value, label }))}
                />
              </>
            )}
            <FilterGroup
              label="Trier"
              icon={<SortIcon size={iconSize.md} />}
              allLabel="Récent"
              value={sort}
              onChange={filter(setSort)}
              options={[
                { value: "old", label: "Ancien" },
                { value: "title", label: "A–Z" },
              ]}
            />
            {filtering && (
              <ControlButton variant="icon" size="row" tooltip="Réinitialiser les filtres" aria-label="Réinitialiser les filtres" onClick={reset}>
                <RestartIcon size={iconSize.md} />
              </ControlButton>
            )}
          </div>
        </Surface>

        <div className={s.listHead}>
          <span className={`${t.meta} ${s.onWash}`} role="status" data-exams-count>
            {view === "sets"
              ? `${shownSets.length} ${shownSets.length > 1 ? "séries" : "série"}`
              : `${shownAttempts.length} ${shownAttempts.length > 1 ? "tentatives" : "tentative"}`}
          </span>
          {view === "sets" && sets.length > 0 && (
            <span className={s.selection}>
              {selecting ? (
                <ControlGroup aria-label="Sélection">
                  <span className={`${t.meta} ${s.selectionCount}`}>
                    {chosen.length} {chosen.length > 1 ? "sélectionnées" : "sélectionnée"}
                  </span>
                  <ControlButton
                    variant="icon"
                    tooltip="Sélectionner toutes les séries affichées"
                    aria-label="Sélectionner toutes les séries affichées"
                    onClick={() => setChosen(shownSets.slice(0, limit).map((set) => set.id))}
                  >
                    <SelectedIcon size={iconSize.md} />
                  </ControlButton>
                  <ControlButton
                    variant="icon"
                    danger
                    disabled={!chosen.length || busy}
                    tooltip="Supprimer la sélection"
                    aria-label="Supprimer la sélection"
                    onClick={() => void deleteSets(sets.filter((set) => chosen.includes(set.id)))}
                  >
                    <DeleteIcon size={iconSize.md} />
                  </ControlButton>
                  <ControlButton
                    variant="icon"
                    tooltip="Terminer la sélection"
                    aria-label="Terminer la sélection"
                    onClick={() => {
                      setSelecting(false);
                      setChosen([]);
                    }}
                  >
                    <CloseIcon size={iconSize.md} />
                  </ControlButton>
                </ControlGroup>
              ) : (
                <ControlButton variant="secondary" size="row" icon={<SelectedIcon size={iconSize.md} />} onClick={() => setSelecting(true)}>
                  Sélectionner
                </ControlButton>
              )}
            </span>
          )}
        </div>

        {(view === "sets" ? !sets.length : !attempts.length) ? (
          <Surface material="panel" padding="none" className={s.empty} data-exams-empty={view}>
            {view === "sets" ? <ExamIcon size={iconSize.xl} aria-hidden="true" className={s.emptyIcon} /> : <HistoryIcon size={iconSize.xl} aria-hidden="true" className={s.emptyIcon} />}
            <h3 className={t.panelTitle}>{view === "sets" ? "Aucune série pour l’instant" : "Aucune tentative pour l’instant"}</h3>
            <p className={t.meta}>
              {view === "sets"
                ? "Créez une série au format TCF ou TEF : elle viendra ici, avec ses tentatives."
                : "Vos passages apparaîtront ici, avec leur résultat et leur bilan."}
            </p>
            <ControlButton variant="secondary" size="row" icon={<AddIcon size={iconSize.md} />} onClick={() => createSeries()}>
              Nouvelle série
            </ControlButton>
          </Surface>
        ) : !shown.length ? (
          <Surface material="panel" padding="none" className={s.empty} data-exams-empty="filters">
            <FilterIcon size={iconSize.xl} aria-hidden="true" className={s.emptyIcon} />
            <h3 className={t.panelTitle}>Rien dans cette sélection</h3>
            <p className={t.meta}>Essayez un autre filtre ou une autre recherche.</p>
            <ControlButton variant="secondary" size="row" icon={<RestartIcon size={iconSize.md} />} onClick={reset}>
              Réinitialiser les filtres
            </ControlButton>
          </Surface>
        ) : view === "sets" ? (
          <div className={examSetGrid} data-exams-sets>
            {shownSets.slice(0, limit).map((set, index) => (
              <ExamSetCard
                key={set.id}
                set={set}
                order={index}
                selecting={selecting}
                selected={chosen.includes(set.id)}
                busy={busy}
                onSelect={() => setChosen((list) => (list.includes(set.id) ? list.filter((id) => id !== set.id) : [...list, set.id]))}
                onDelete={() => void deleteSets([set])}
              />
            ))}
          </div>
        ) : (
          <Surface material="panel" padding="none" data-exams-attempts>
            <ul key={`${skill}${examFilter}${scope}${mode}${status}${sort}`} className={`${s.rows} motion-fade-in-quick`}>
              {shownAttempts.slice(0, limit).map((a) => (
                <AttemptRow key={a.id} attempt={a} busy={busy} onDelete={() => void deleteAttempt(a)} />
              ))}
            </ul>
          </Surface>
        )}

        {limit < shown.length && (
          <ControlButton variant="secondary" size="row" className={s.more} icon={<AddIcon size={iconSize.md} />} onClick={() => setLimit((n) => n + pageSize)}>
            Afficher plus
          </ControlButton>
        )}
      </section>
    </div>
  );
}

const statusLabels = { done: "Terminée", interrupted: "Interrompue", open: "En cours" } as const;
function statusOf(attempt: ExamAttemptRow): keyof typeof statusLabels {
  return attempt.status === "in_progress" ? "open" : attempt.interrupted ? "interrupted" : "done";
}

/** One attempt as a row: its score as a ring, what it was, its result, the way to its bilan. */
function AttemptRow({ attempt, busy, onDelete }: { attempt: ExamAttemptRow; busy: boolean; onDelete: () => void }) {
  const share = attemptShare(attempt);
  const state = statusOf(attempt);
  const done = attempt.status === "completed";
  return (
    <li className={s.row} data-skill={attempt.skill} data-exams-attempt={attempt.id} data-state={state}>
      {share !== null ? (
        <RingMeter share={share} tone={attempt.skill} size="sm">
          {Math.round(share * 100)}%
        </RingMeter>
      ) : (
        <span className={s.rowMark}>
          <SkillMark skill={attempt.skill} size="md" title={skills[attempt.skill].label} />
        </span>
      )}
      <span className={s.rowText}>
        <Link href={attempt.href} className={s.rowTitle}>
          {attempt.setTitle}
        </Link>
        <span className={`${t.meta} ${s.rowMeta}`}>
          <span>{modeLabel(attempt.mode)}</span>
          <span>{shortDate(attempt.date)}</span>
          {attempt.seconds != null && (
            <span className={s.metaItem}>
              <DurationIcon size={iconSize.sm} aria-hidden="true" />
              {formatDuration(attempt.seconds)}
            </span>
          )}
        </span>
      </span>
      <span className={s.rowResult}>
        {state === "open" ? (
          <Badge tone="warn" icon={<StatusIcon size={iconSize.sm} aria-hidden="true" />}>
            En cours
          </Badge>
        ) : state === "interrupted" ? (
          <Badge tone="warn" icon={<StatusIcon size={iconSize.sm} aria-hidden="true" />}>
            Interrompue
          </Badge>
        ) : attempt.estimate?.status === "provisional" ? (
          <Badge>
            {attemptLevel(attempt)} · NCLC {attemptNclc(attempt)}
          </Badge>
        ) : (
          <Badge>{attempt.marks}</Badge>
        )}
      </span>
      <span className={s.rowActions}>
        <ControlLink href={attempt.href} icon={done ? <ReportIcon size={iconSize.md} /> : <ContinueIcon size={iconSize.md} />} aria-label={`${done ? "Voir le bilan" : "Reprendre"} : ${attempt.setTitle}, ${shortDate(attempt.date)}`}>
          {done ? "Voir le bilan" : "Reprendre"}
        </ControlLink>
        {done && (
          <ControlButton
            variant="icon"
            size="row"
            danger
            disabled={busy}
            tooltip="Supprimer cette tentative"
            aria-label={`Supprimer la tentative : ${attempt.setTitle}, ${shortDate(attempt.date)}`}
            onClick={onDelete}
          >
            <DeleteIcon size={iconSize.md} />
          </ControlButton>
        )}
      </span>
    </li>
  );
}
