"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";

import Link from "next/link";
import {
  BookOpen,
  BookText,
  Check,
  CheckSquare,
  FilePenLine,
  Grid2X2,
  Headphones,
  LayoutList,
  Mic2,
  MessageCircle,
  Search,
  SpellCheck,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { matchesLibrarySearch, examFormatLabels } from "@/lib/library-search";
import { skillColorFor } from "@/lib/skill-appearance";

export type LibraryKind =
  | "listening"
  | "reading"
  | "writing"
  | "grammar"
  | "vocabulary"
  | "speaking"
  | "daily-french";
export type LibraryEntity =
  | "lesson"
  | "writingPrompt"
  | "grammarLesson"
  | "dailyWordSet"
  | "vocabularyPack"
  | "speakingPrompt"
  | "dailyConversation"
  | "examSet";
// Exam sets have their own persisted attempts and deletion path.
export type LibraryItem = {
  id: string;
  kind: LibraryKind;
  entity: LibraryEntity;
  title: string;
  typeLabel: string;
  level: string;
  date: string;
  href: string;
  tags: string[];
  summary: string;
  activity: string;
  activityCount: number;
  format?: "lesson" | "exam";
  exam?: string;
  scope?: string;
  tasks?: string[];
};

const kinds: { id: LibraryKind; label: string; icon: typeof BookOpen }[] = [
  { id: "listening", label: "Compréhension orale", icon: Headphones },
  { id: "reading", label: "Compréhension écrite", icon: BookOpen },
  { id: "writing", label: "Expression écrite", icon: FilePenLine },
  { id: "speaking", label: "Expression orale", icon: Mic2 },
  { id: "daily-french", label: "Daily French", icon: MessageCircle },
  { id: "vocabulary", label: "Vocabulaire", icon: BookText },
  { id: "grammar", label: "Grammaire", icon: SpellCheck },
];
const levelOptions = ["A1", "A2", "B1", "B2", "C1", "C2", "Niveaux variés"];
const keyOf = (item: LibraryItem) => `${item.entity}:${item.id}`;

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export default function LessonLibrary({
  initialItems,
  heading = "Votre bibliothèque",
  showOverview = true,
}: {
  initialItems: LibraryItem[];
  heading?: string;
  showOverview?: boolean;
}) {
  const { confirm, confirmDialog } = useConfirmDialog();
  const [items, setItems] = useState(initialItems);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<LibraryKind | "all">("all");
  const [level, setLevel] = useState("all");
  const [format, setFormat] = useState("all");
  const [exam, setExam] = useState("all");
  const [scope, setScope] = useState("all");
  const [sort, setSort] = useState<"recent" | "old" | "title">("recent");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [selected, setSelected] = useState<string[]>([]);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [visibleLimit, setVisibleLimit] = useState(24);

  useEffect(() => {
    setItems(initialItems);
    const available = new Set(initialItems.map(keyOf));
    setSelected((current) => current.filter((key) => available.has(key)));
  }, [initialItems]);

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        document.getElementById("lesson-library-search")?.focus();
      }
    }
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);

  const filtered = useMemo(() => {
    const collator = new Intl.Collator("fr", {
      sensitivity: "base",
      numeric: true,
    });
    return items
      .filter((item) => kind === "all" || item.kind === kind)
      .filter(
        (item) => format === "all" || (item.format || "lesson") === format,
      )
      .filter((item) => exam === "all" || item.exam === exam)
      .filter(
        (item) =>
          scope === "all" ||
          (item.format === "exam" &&
            (scope === "full" ? item.scope === "full" : item.scope !== "full")),
      )
      .filter(
        (item) =>
          level === "all" || item.level.toUpperCase() === level.toUpperCase(),
      )
      .filter((item) =>
        matchesLibrarySearch(
          query,
          `${item.title} ${item.typeLabel} ${item.summary} ${item.activity} ${item.level} ${item.exam || ""} ${item.tags.join(" ")}`,
        ),
      )
      .sort((a, b) =>
        sort === "old"
          ? +new Date(a.date) - +new Date(b.date) ||
            keyOf(a).localeCompare(keyOf(b))
          : sort === "title"
            ? collator.compare(a.title, b.title) ||
              keyOf(a).localeCompare(keyOf(b))
            : +new Date(b.date) - +new Date(a.date) ||
              keyOf(a).localeCompare(keyOf(b)),
      );
  }, [items, query, kind, level, sort, format, exam, scope]);

  const visible = filtered.slice(0, visibleLimit);
  const activeSelected = selected.filter((key) =>
    items.some((item) => keyOf(item) === key),
  );
  const allVisibleSelected =
    visible.length > 0 &&
    visible.every((item) => activeSelected.includes(keyOf(item)));
  const practicedCount = items.filter((item) => item.activityCount > 0).length;
  const kindCounts = new Map<LibraryKind, number>();
  for (const item of items)
    kindCounts.set(item.kind, (kindCounts.get(item.kind) ?? 0) + 1);

  function toggleAllVisible() {
    const keys = visible.map(keyOf);
    setSelected((current) =>
      allVisibleSelected
        ? current.filter((key) => !keys.includes(key))
        : [...new Set([...current, ...keys])],
    );
  }

  async function removeItems(targets: LibraryItem[]) {
    if (!targets.length || deleting) return;
    const names =
      targets.length === 1
        ? `« ${targets[0].title} »`
        : `${targets.length} contenus sélectionnés`;
    if (
      !(await confirm({
        title: `Supprimer ${names} ?`,
        message:
          "Cette action est définitive. Les contenus supprimés ne pourront pas être récupérés.",
        confirmLabel: "Supprimer",
        destructive: true,
      }))
    )
      return;
    setDeleting(true);
    setError("");
    try {
      const response = await fetch("/api/library", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          items: targets.map(({ id, kind, entity }) => ({ id, kind, entity })),
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(result.error || "La suppression a échoué. Réessayez.");
      const keys = new Set(targets.map(keyOf));
      setItems((current) => current.filter((item) => !keys.has(keyOf(item))));
      setSelected((current) => current.filter((key) => !keys.has(key)));
      setVisibleLimit((current) => Math.max(24, current - targets.length));
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "La suppression a échoué. Réessayez.",
      );
    } finally {
      setDeleting(false);
    }
  }

  return formatQuotedNodes((
    <section className="lesson-library" aria-label="Bibliothèque de leçons">
      {showOverview && (
        <div className="lesson-library-overview">
          <article>
            <span className="lesson-library-stat-icon">
              <BookText size={17} />
            </span>
            <div>
              <small>CONTENUS ENREGISTRÉS</small>
              <b>{items.length.toLocaleString("fr-FR")}</b>
              <span>tous formats confondus</span>
            </div>
          </article>
          <article>
            <span className="lesson-library-stat-icon">
              <CheckSquare size={17} />
            </span>
            <div>
              <small>DÉJÀ PRATIQUÉS</small>
              <b>{practicedCount.toLocaleString("fr-FR")}</b>
              <span>avec une activité commencée</span>
            </div>
          </article>
          <article>
            <span className="lesson-library-stat-icon">
              <Grid2X2 size={17} />
            </span>
            <div>
              <small>DOMAINES</small>
              <b>{kindCounts.size}</b>
              <span>compétences et parcours</span>
            </div>
          </article>
        </div>
      )}

      <div className="lesson-library-panel">
        <header className="lesson-library-heading">
          <div>
            <span className="eyebrow">REPRENDRE OU EXPLORER</span>
            <h2>{heading}</h2>
            <p>
              Leçons, sujets, conversations et séries générés dans vos espaces
              d’apprentissage.
            </p>
          </div>
          <span className="lesson-library-total">
            <BookOpen size={16} />
            {items.length.toLocaleString("fr-FR")} contenus
          </span>
        </header>

        <nav
          className="lesson-library-kinds"
          aria-label="Filtrer par compétence"
        >
          <button
            type="button"
            className={kind === "all" ? "active" : ""}
            aria-pressed={kind === "all"}
            onClick={() => {
              setKind("all");
              setVisibleLimit(24);
            }}
          >
            Tout <small>{items.length}</small>
          </button>
          {kinds.map(({ id, label, icon: Icon }) => (
            <button
              type="button"
              key={id}
              className={kind === id ? "active" : ""}
              aria-pressed={kind === id}
              style={{ "--skill-color": skillColorFor(id) } as CSSProperties}
              onClick={() => {
                setKind(id);
                setVisibleLimit(24);
              }}
            >
              <Icon size={14} />
              {label}
              <small>{kindCounts.get(id) ?? 0}</small>
            </button>
          ))}
        </nav>

        <div className="lesson-library-tools">
          <label className="lesson-library-search">
            <Search size={18} />
            <span className="sr-only">Rechercher dans les leçons</span>
            <input
              id="lesson-library-search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setVisibleLimit(24);
              }}
              placeholder="Un titre, un thème, un niveau…"
            />
            <kbd>Ctrl K</kbd>
            {query && (
              <button
                type="button"
                aria-label="Effacer la recherche"
                onClick={() => setQuery("")}
              >
                <X size={15} />
              </button>
            )}
          </label>
          <div
            className="lesson-library-sort"
            role="group"
            aria-label="Ordre d’affichage"
          >
            <span>Trier</span>
            {(
              [
                ["recent", "Récent"],
                ["old", "Ancien"],
                ["title", "A–Z"],
              ] as const
            ).map(([value, label]) => (
              <button
                type="button"
                key={value}
                className={sort === value ? "active" : ""}
                aria-pressed={sort === value}
                onClick={() => setSort(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <div
            className="lesson-library-view"
            role="group"
            aria-label="Présentation"
          >
            <button
              type="button"
              aria-label="Vue en cartes"
              aria-pressed={view === "grid"}
              className={view === "grid" ? "active" : ""}
              onClick={() => setView("grid")}
            >
              <Grid2X2 size={16} />
            </button>
            <button
              type="button"
              aria-label="Vue en liste"
              aria-pressed={view === "list" ? "true" : "false"}
              className={view === "list" ? "active" : ""}
              onClick={() => setView("list")}
            >
              <LayoutList size={17} />
            </button>
          </div>
        </div>

        <div
          className="lesson-library-levels"
          role="group"
          aria-label="Filtrer par format"
        >
          <span>Format</span>
          {[
            ["all", "Tous"],
            ["lesson", "Leçons et exercices"],
            ["exam", "Format examen"],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              className={format === value ? "active" : ""}
              aria-pressed={format === value}
              onClick={() => {
                setFormat(value);
                setVisibleLimit(24);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div
          className="lesson-library-levels"
          role="group"
          aria-label="Filtrer par examen"
        >
          <span>Examen</span>
          {[
            ["all", "Tous"],
            ...examFormatLabels.map((value) => [value, value]),
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              className={exam === value ? "active" : ""}
              aria-pressed={exam === value}
              onClick={() => {
                setExam(value);
                setVisibleLimit(24);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        {items.some((item) => item.format === "exam") && (
          <div
            className="lesson-library-levels"
            role="group"
            aria-label="Filtrer par étendue"
          >
            <span>Étendue</span>
            {[
              ["all", "Toutes"],
              ["full", "Examen complet"],
              ["series", "Séries et extraits"],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={scope === value ? "active" : ""}
                aria-pressed={scope === value}
                onClick={() => {
                  setScope(value);
                  setVisibleLimit(24);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <div
          className="lesson-library-levels"
          role="group"
          aria-label="Filtrer par niveau"
        >
          <span>Niveau</span>
          <button
            type="button"
            className={level === "all" ? "active" : ""}
            aria-pressed={level === "all"}
            onClick={() => {
              setLevel("all");
              setVisibleLimit(24);
            }}
          >
            Tous
          </button>
          {levelOptions.map((value) => (
            <button
              type="button"
              key={value}
              className={level === value ? "active" : ""}
              aria-pressed={level === value}
              onClick={() => {
                setLevel(value);
                setVisibleLimit(24);
              }}
            >
              {value}
            </button>
          ))}
        </div>

        <div className="lesson-library-results">
          <span>
            {filtered.length.toLocaleString("fr-FR")} résultat
            {filtered.length === 1 ? "" : "s"}
          </span>
          <label>
            <input
              type="checkbox"
              checked={allVisibleSelected}
              onChange={toggleAllVisible}
            />
            <span>Sélectionner cette page</span>
          </label>
          {activeSelected.length > 0 && (
            <>
              <span className="lesson-library-selection-count">
                <Check size={14} />
                {activeSelected.length} sélectionné
                {activeSelected.length > 1 ? "s" : ""}
              </span>
              <button
                className="button danger small"
                type="button"
                disabled={deleting}
                onClick={() =>
                  void removeItems(
                    items.filter((item) =>
                      activeSelected.includes(keyOf(item)),
                    ),
                  )
                }
              >
                <Trash2 size={14} />
                {deleting ? "Suppression…" : "Supprimer"}
              </button>
              <button
                className="lesson-library-clear-selection"
                type="button"
                aria-label="Vider la sélection"
                onClick={() => setSelected([])}
              >
                <X size={15} />
              </button>
            </>
          )}
        </div>
        {error && (
          <p className="lesson-library-error" role="alert">
            {error}
          </p>
        )}

        {visible.length ? (
          <div className={`lesson-library-items ${view}`}>
            {visible.map((item) => {
              const key = keyOf(item);
              const Icon =
                kinds.find((entry) => entry.id === item.kind)?.icon ?? BookOpen;
              const isSelected = activeSelected.includes(key);
              return (
                <article
                  className={`lesson-library-card ${isSelected ? "selected" : ""}`}
                  key={key}
                  style={
                    {
                      "--skill-color": skillColorFor(item.kind),
                    } as CSSProperties
                  }
                >
                  <div className="lesson-library-leading">
                    <label className="lesson-library-check">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() =>
                          setSelected((current) =>
                            isSelected
                              ? current.filter((value) => value !== key)
                              : [...current, key],
                          )
                        }
                      />
                      <span className="sr-only">Sélectionner {item.title}</span>
                    </label>
                    <span className={`lesson-library-card-icon ${item.kind}`}>
                      <Icon size={17} />
                    </span>
                  </div>
                  <button
                    className="lesson-library-delete"
                    type="button"
                    disabled={deleting}
                    aria-label={`Supprimer ${item.title}`}
                    title="Supprimer"
                    onClick={() => void removeItems([item])}
                  >
                    <Trash2 size={15} />
                  </button>
                  <Link href={item.href} className="lesson-library-card-link">
                    <div className="lesson-library-card-content">
                      <div className="lesson-library-card-top">
                        <span>{item.typeLabel}</span>
                        <b>{item.level}</b>
                      </div>
                      <h3>{item.title}</h3>
                      <p>{item.summary}</p>
                      <div className="lesson-library-tags">
                        {item.tags.slice(0, 3).map((tag, index) => (
                          <span key={`${tag}-${index}`}>{tag}</span>
                        ))}
                      </div>
                      <div className="lesson-library-card-footer">
                        <span>{item.activity}</span>
                        <time dateTime={item.date}>{dateLabel(item.date)}</time>
                      </div>
                      <span className="lesson-library-open-label">
                        Ouvrir <span aria-hidden="true">→</span>
                      </span>
                    </div>
                  </Link>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="lesson-library-empty">
            <span>
              <Search size={20} />
            </span>
            <h3>
              {items.length
                ? "Aucun résultat"
                : "Votre bibliothèque commence ici"}
            </h3>
            <p>
              {items.length
                ? "Essayez un autre mot ou retirez quelques filtres."
                : "Les leçons, sujets et séries que vous créez dans les différents espaces apparaîtront ici."}
              {kind !== "all" ||
              level !== "all" ||
              format !== "all" ||
              exam !== "all" ||
              scope !== "all" ||
              query
                ? " Vous pouvez réinitialiser les filtres pour tout retrouver."
                : ""}
            </p>
            {(kind !== "all" ||
              level !== "all" ||
              format !== "all" ||
              exam !== "all" ||
              scope !== "all" ||
              query) && (
              <button
                type="button"
                className="button"
                onClick={() => {
                  setQuery("");
                  setKind("all");
                  setLevel("all");
                  setFormat("all");
                  setExam("all");
                  setScope("all");
                  setVisibleLimit(24);
                }}
              >
                Effacer les filtres
              </button>
            )}
          </div>
        )}

        {visibleLimit < filtered.length && (
          <button
            type="button"
            className="lesson-library-load-more"
            onClick={() => setVisibleLimit((current) => current + 24)}
          >
            Afficher 24 contenus de plus{" "}
            <span>
              {visible.length} sur {filtered.length}
            </span>
          </button>
        )}
      </div>
      {confirmDialog}
    </section>
  ));
}
