// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import Link from "next/link";
import {
  ArrowRight,
  ArrowDown,
  ArrowUp,
  BookOpen,
  ChevronDown,
  ChevronUp,
  FilePenLine,
  Headphones,
  Search,
} from "lucide-react";
import ControlButton from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { AiIcon, OptionsIcon, RecordIcon, iconSize } from "@/components/ui/icons";
import { useMemo, useState, type CSSProperties } from "react";
import { examFormatLabels, matchesLibrarySearch } from "@/lib/library-search";
import { skillColorFor } from "@/lib/skill-appearance";

export type SkillLibraryItem = {
  id: string;
  title: string;
  href: string;
  label: string;
  level: string;
  detail: string;
  createdAt: Date | string;
  exam?: string;
  task?: string;
  searchText?: string;
  format?: "lesson" | "exam";
  scope?: string;
  tasks?: string[];
};

const examOptions: string[] = [...examFormatLabels];
const speakingTasksByExam: Record<string, string[]> = {
  "TCF Canada": ["Tâche 1", "Tâche 2", "Tâche 3"],
  "TEF Canada": ["Section A", "Section B"],
  "Français général": ["Dialogue naturel", "Monologue d’opinion"],
};

export default function SkillLibrary({
  skill,
  items,
  totalLabel,
}: {
  skill: "listening" | "reading" | "writing" | "speaking";
  items: SkillLibraryItem[];
  totalLabel: string;
}) {
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [formatFilter, setFormatFilter] = useState("all");
  const [lessonFormat, setLessonFormat] = useState("all");
  const [scopeFilter, setScopeFilter] = useState("all");
  const [levelFilter, setLevelFilter] = useState("all");
  const [taskFilter, setTaskFilter] = useState("all");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest" | "title">(
    "newest",
  );
  const icon =
    skill === "listening" ? (
      <Headphones size={23} strokeWidth={1.7} />
    ) : skill === "reading" ? (
      <BookOpen size={23} strokeWidth={1.7} />
    ) : skill === "writing" ? (
      <FilePenLine size={23} strokeWidth={1.7} />
    ) : (
      <RecordIcon size={23} strokeWidth={1.7} />
    );
  const formatOptions = useMemo(
    () => [
      ...examOptions,
      ...new Set(
        items
          .map((item) => item.exam)
          .filter(
            (exam): exam is string => !!exam && !examOptions.includes(exam),
          ),
      ),
    ],
    [items],
  );
  const levelOptions = useMemo(
    () =>
      [...new Set(items.map((item) => item.level))].sort(
        (left, right) =>
          ["A1", "A2", "B1", "B2", "C1", "C2"].indexOf(left.toUpperCase()) -
          ["A1", "A2", "B1", "B2", "C1", "C2"].indexOf(right.toUpperCase()),
      ),
    [items],
  );
  const taskOptions = useMemo(() => {
    if (skill === "speaking")
      return formatFilter === "all"
        ? Object.values(speakingTasksByExam).flat()
        : (speakingTasksByExam[formatFilter] ?? []);
    return [
      ...new Set(
        items
          .filter(
            (item) =>
              formatFilter === "all" ||
              (item.exam || item.label) === formatFilter,
          )
          .flatMap((item) => [item.task, ...(item.tasks || [])])
          .filter(Boolean),
      ),
    ] as string[];
  }, [items, formatFilter, skill]);
  const filtered = useMemo(() => {
    return items
      .filter((item) => {
        const matchesQuery = matchesLibrarySearch(
          query,
          `${item.title} ${item.label} ${item.exam || ""} ${item.task || ""} ${item.tasks?.join(" ") || ""} ${item.level} ${item.detail} ${item.searchText || ""}`,
        );
        return (
          matchesQuery &&
          (formatFilter === "all" ||
            (item.exam || item.label) === formatFilter) &&
          (levelFilter === "all" ||
            item.level.toUpperCase() === levelFilter.toUpperCase()) &&
          (taskFilter === "all" ||
            item.task === taskFilter ||
            !!item.tasks?.includes(taskFilter)) &&
          (lessonFormat === "all" ||
            (item.format || "lesson") === lessonFormat) &&
          (scopeFilter === "all" ||
            (item.format === "exam" &&
              (scopeFilter === "full"
                ? item.scope === "full"
                : item.scope !== "full")))
        );
      })
      .sort((left, right) => {
        if (sortOrder === "title")
          return (
            left.title.localeCompare(right.title, "fr", {
              sensitivity: "base",
              numeric: true,
            }) || left.id.localeCompare(right.id)
          );
        const difference =
          new Date(left.createdAt).getTime() -
          new Date(right.createdAt).getTime();
        return (
          (sortOrder === "newest" ? -difference : difference) ||
          left.id.localeCompare(right.id)
        );
      });
  }, [
    items,
    query,
    formatFilter,
    levelFilter,
    taskFilter,
    sortOrder,
    lessonFormat,
    scopeFilter,
  ]);
  const hasActiveFilters =
    !!query.trim() ||
    formatFilter !== "all" ||
    levelFilter !== "all" ||
    taskFilter !== "all" ||
    lessonFormat !== "all" ||
    scopeFilter !== "all";
  const activeFilterCount =
    Number(!!query.trim()) +
    Number(formatFilter !== "all") +
    Number(levelFilter !== "all") +
    Number(taskFilter !== "all") +
    Number(lessonFormat !== "all") +
    Number(scopeFilter !== "all");
  const visible =
    hasActiveFilters || expanded ? filtered : filtered.slice(0, 3);

  function clearFilters() {
    setQuery("");
    setFormatFilter("all");
    setLessonFormat("all");
    setScopeFilter("all");
    setLevelFilter("all");
    setTaskFilter("all");
    setSortOrder("newest");
    setExpanded(false);
  }

  return (
    <section
      className="skill-library"
      aria-label="Bibliothèque des exercices"
      style={{ "--skill-color": skillColorFor(skill) } as CSSProperties}
    >
      <div className="skill-library-head">
        <div>
          <span className="eyebrow">VOTRE BIBLIOTHÈQUE</span>
          <h2>
            {skill === "writing"
              ? "Exercices récents"
              : skill === "reading"
                ? "Textes et analyses"
                : skill === "speaking"
                  ? "Séances et épreuves orales"
                  : "Reprendre une séance"}
          </h2>
          <p>
            {skill === "speaking"
              ? "Retrouvez vos sujets par examen ou par épreuve, puis triez-les à votre façon."
              : "Les trois derniers exercices sont prêts à reprendre. Recherchez dans toute votre bibliothèque quand elle grandit."}
          </p>
        </div>
        <span className="small muted">
          {items.length} {totalLabel}
        </span>
      </div>
      {items.length > 0 && (
        <>
          <div className="skill-library-toolbar">
            <label className="skill-library-search">
              <Search size={16} />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Titre, thème, tâche, examen ou niveau…"
                aria-label="Rechercher un exercice"
              />
            </label>
            <SurfaceButton
              type="button"
              className={`skill-library-controls-toggle ${filtersOpen ? "is-open" : ""}`}
              aria-expanded={filtersOpen}
              aria-controls="skill-library-filters"
              onClick={() => setFiltersOpen((open) => !open)}
            >
              <OptionsIcon size={15} />
              <span>Filtres et tri</span>
              {activeFilterCount > 0 && <small>{activeFilterCount}</small>}
              <ChevronDown size={15} className="skill-library-toggle-chevron" />
            </SurfaceButton>
          </div>
          <div
            id="skill-library-filters"
            className={`skill-library-controls-shell ${filtersOpen ? "is-open" : ""}`}
            aria-hidden={!filtersOpen}
            inert={!filtersOpen}
          >
            <div className="skill-library-controls">
              <div className="skill-library-filter-row">
                <span className="skill-library-control-label">Format</span>
                <div
                  className="skill-library-chips"
                  role="group"
                  aria-label="Filtrer les leçons et examens"
                >
                  {[
                    ["all", "Tous"],
                    ["lesson", "Leçons et exercices"],
                    ["exam", "Format examen"],
                  ].map(([value, label]) => (
                    <SurfaceButton
                      key={value}
                      type="button"
                      className={lessonFormat === value ? "active" : ""}
                      aria-pressed={lessonFormat === value}
                      onClick={() => setLessonFormat(value)}
                    >
                      {label}
                    </SurfaceButton>
                  ))}
                </div>
              </div>
              {items.some((item) => item.format === "exam") && (
                <div className="skill-library-filter-row">
                  <span className="skill-library-control-label">Étendue</span>
                  <div
                    className="skill-library-chips"
                    role="group"
                    aria-label="Filtrer par étendue"
                  >
                    {[
                      ["all", "Toutes"],
                      ["full", "Examen complet"],
                      ["series", "Séries et extraits"],
                    ].map(([value, label]) => (
                      <SurfaceButton
                        key={value}
                        type="button"
                        className={scopeFilter === value ? "active" : ""}
                        aria-pressed={scopeFilter === value}
                        onClick={() => setScopeFilter(value)}
                      >
                        {label}
                      </SurfaceButton>
                    ))}
                  </div>
                </div>
              )}
              {(skill === "speaking" || formatOptions.length > 1) && (
                <div className="skill-library-filter-row">
                  <span className="skill-library-control-label">Examen</span>
                  <div
                    className="skill-library-chips"
                    role="group"
                    aria-label="Filtrer par format"
                  >
                    <SurfaceButton
                      type="button"
                      className={formatFilter === "all" ? "active" : ""}
                      aria-pressed={formatFilter === "all"}
                      onClick={() => {
                        setFormatFilter("all");
                        setTaskFilter("all");
                      }}
                    >
                      Tous
                    </SurfaceButton>
                    {formatOptions.map((format) => (
                      <SurfaceButton
                        type="button"
                        key={format}
                        className={formatFilter === format ? "active" : ""}
                        aria-pressed={formatFilter === format}
                        onClick={() => {
                          setFormatFilter(format);
                          setTaskFilter("all");
                        }}
                      >
                        {format}
                      </SurfaceButton>
                    ))}
                  </div>
                </div>
              )}
              {levelOptions.length > 1 && (
                <div className="skill-library-filter-row">
                  <span className="skill-library-control-label">Niveau</span>
                  <div
                    className="skill-library-chips"
                    role="group"
                    aria-label="Filtrer par niveau"
                  >
                    <SurfaceButton
                      type="button"
                      className={levelFilter === "all" ? "active" : ""}
                      aria-pressed={levelFilter === "all"}
                      onClick={() => setLevelFilter("all")}
                    >
                      Tous
                    </SurfaceButton>
                    {levelOptions.map((value) => (
                      <SurfaceButton
                        type="button"
                        key={value}
                        className={levelFilter === value ? "active" : ""}
                        aria-pressed={levelFilter === value}
                        onClick={() => setLevelFilter(value)}
                      >
                        {value}
                      </SurfaceButton>
                    ))}
                  </div>
                </div>
              )}
              {(skill === "speaking" || skill === "writing") &&
                taskOptions.length > 1 && (
                  <div className="skill-library-filter-row">
                    <span className="skill-library-control-label">
                      {skill === "speaking" ? "Épreuve" : "Exercice"}
                    </span>
                    <div
                      className="skill-library-chips"
                      role="group"
                      aria-label="Filtrer par épreuve"
                    >
                      <SurfaceButton
                        type="button"
                        className={taskFilter === "all" ? "active" : ""}
                        aria-pressed={taskFilter === "all"}
                        onClick={() => setTaskFilter("all")}
                      >
                        Toutes
                      </SurfaceButton>
                      {taskOptions.map((task) => (
                        <SurfaceButton
                          type="button"
                          key={task}
                          className={taskFilter === task ? "active" : ""}
                          aria-pressed={taskFilter === task}
                          onClick={() => setTaskFilter(task)}
                        >
                          {task}
                        </SurfaceButton>
                      ))}
                    </div>
                  </div>
                )}
              <div className="skill-library-filter-row skill-library-sort-row">
                <span className="skill-library-control-label">Trier</span>
                <div
                  className="skill-library-chips"
                  role="group"
                  aria-label="Trier les exercices"
                >
                  <SurfaceButton
                    type="button"
                    className={sortOrder === "newest" ? "active" : ""}
                    aria-pressed={sortOrder === "newest"}
                    onClick={() => setSortOrder("newest")}
                  >
                    <ArrowDown size={13} /> Plus récents
                  </SurfaceButton>
                  <SurfaceButton
                    type="button"
                    className={sortOrder === "oldest" ? "active" : ""}
                    aria-pressed={sortOrder === "oldest"}
                    onClick={() => setSortOrder("oldest")}
                  >
                    <ArrowUp size={13} /> Plus anciens
                  </SurfaceButton>
                  <SurfaceButton
                    type="button"
                    className={sortOrder === "title" ? "active" : ""}
                    aria-pressed={sortOrder === "title"}
                    onClick={() => setSortOrder("title")}
                  >
                    A–Z
                  </SurfaceButton>
                </div>
                {hasActiveFilters && (
                  <SurfaceButton
                    type="button"
                    className="skill-library-clear"
                    onClick={clearFilters}
                  >
                    Effacer les filtres
                  </SurfaceButton>
                )}
              </div>
            </div>
          </div>
        </>
      )}
      {visible.length > 0 ? (
        <div className="skill-library-list">
          {visible.map((item) => (
            <Link className="skill-library-item" href={item.href} key={item.id}>
              <div className={`skill-library-icon ${skill}`}>{icon}</div>
              <div className="skill-library-copy">
                <div className="skill-library-meta">
                  <span className="skill-library-kind">{item.label}</span>
                  {item.exam &&
                    item.exam !== item.label &&
                    item.exam !== "Format non indiqué" && (
                      <span className="skill-library-tag">{item.exam}</span>
                    )}
                  {item.task && (
                    <span className="skill-library-tag">{item.task}</span>
                  )}
                  <span className="badge">{item.level}</span>
                </div>
                <h3>{item.title}</h3>
                <small>
                  {item.detail} ·{" "}
                  {new Date(item.createdAt).toLocaleDateString("fr-FR")}
                </small>
              </div>
              <ArrowRight size={18} className="muted" />
            </Link>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="skill-library-empty-state">
          <h3>Votre bibliothèque commence ici</h3>
          <p>
            {skill === "writing"
              ? "Créez un exercice adapté à votre examen ou à votre objectif."
              : skill === "reading"
                ? "Générez un texte long ou importez un article français."
                : skill === "listening"
                  ? "Importez un audio ou créez une séance d’écoute."
                  : "Générez une leçon orale TCF/TEF avec une situation adaptée à votre épreuve."}
          </p>
          <ControlButton
            type="button"
            icon={<AiIcon size={iconSize.md} aria-hidden />}
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent("frenchprep:create-lesson", {
                  detail: {
                    skill,
                    ...(skill === "speaking" ? { exam: "tcf", step: 2 } : {}),
                  },
                }),
              )
            }
          >
            Créer une leçon
          </ControlButton>
        </div>
      ) : (
        <div className="skill-library-empty">
          <Search size={18} />
          <span>Aucun exercice ne correspond à cette recherche.</span>
        </div>
      )}
      {items.length > 3 && !hasActiveFilters && (
        <SurfaceButton
          type="button"
          className="skill-library-toggle"
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? (
            <>
              <ChevronUp size={15} /> Afficher seulement les 3 derniers
            </>
          ) : (
            <>
              <ChevronDown size={15} /> Afficher toute la bibliothèque (
              {items.length})
            </>
          )}
        </SurfaceButton>
      )}
      {hasActiveFilters && (
        <p className="skill-library-result-count small muted">
          {filtered.length} résultat{filtered.length !== 1 ? "s" : ""}
        </p>
      )}
    </section>
  );
}
