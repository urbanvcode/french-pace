"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";

import Link from "next/link";
import {
  BookOpen,
  BookText,
  CheckSquare,
  FilePenLine,
  Grid2X2,
  Headphones,
  LayoutList,
  Mic2,
  MessageCircle,
  Search,
  SpellCheck,
} from "lucide-react";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import Chip from "@/components/ui/Chip";
import s from "./LessonLibrary.module.css";
import {
  ClearChoiceIcon,
  ConfirmIcon,
  DeleteIcon,
  DisclosureIcon,
  DismissIcon,
  iconSize,
} from "@/components/ui/icons";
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

  return formatQuotedNodes(
    <section className="lesson-library" aria-label="Bibliothèque de leçons">
      {showOverview && (
        <div className="lesson-library-overview">
          <article className="material-panel">
            <span className="lesson-library-stat-icon">
              <BookText size={17} />
            </span>
            <div>
              <small>CONTENUS ENREGISTRÉS</small>
              <b>{items.length.toLocaleString("fr-FR")}</b>
              <span>tous formats confondus</span>
            </div>
          </article>
          <article className="material-panel">
            <span className="lesson-library-stat-icon">
              <CheckSquare size={17} />
            </span>
            <div>
              <small>DÉJÀ PRATIQUÉS</small>
              <b>{practicedCount.toLocaleString("fr-FR")}</b>
              <span>avec une activité commencée</span>
            </div>
          </article>
          <article className="material-panel">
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

      <div className="lesson-library-panel material-panel">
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
          <Chip
            selected={kind === "all"}
            count={items.length}
            onClick={() => {
              setKind("all");
              setVisibleLimit(24);
            }}
          >
            Tout
          </Chip>
          {kinds.map(({ id, label, icon: Icon }) => (
            <Chip
              key={id}
              selected={kind === id}
              className={s.skillChip}
              icon={<Icon size={iconSize.sm} aria-hidden="true" />}
              count={kindCounts.get(id) ?? 0}
              style={{ "--skill-color": skillColorFor(id) } as CSSProperties}
              onClick={() => {
                setKind(id);
                setVisibleLimit(24);
              }}
            >
              {label}
            </Chip>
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
              <ControlButton
                variant="icon"
                size="inline"
                tooltip="Effacer la recherche"
                onClick={() => setQuery("")}
              >
                <DismissIcon size={iconSize.sm} aria-hidden="true" />
              </ControlButton>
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
              <Chip
                key={value}
                selected={sort === value}
                onClick={() => setSort(value)}
              >
                {label}
              </Chip>
            ))}
          </div>
          <ControlGroup
            className="lesson-library-view"
            aria-label="Présentation"
          >
            <ControlButton
              variant="icon"
              size="row"
              tooltip="Vue en cartes"
              aria-pressed={view === "grid"}
              onClick={() => setView("grid")}
            >
              <Grid2X2 size={iconSize.md} aria-hidden="true" />
            </ControlButton>
            <ControlButton
              variant="icon"
              size="row"
              tooltip="Vue en liste"
              aria-pressed={view === "list"}
              onClick={() => setView("list")}
            >
              <LayoutList size={iconSize.md} aria-hidden="true" />
            </ControlButton>
          </ControlGroup>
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
            <Chip
              key={value}
              selected={format === value}
              onClick={() => {
                setFormat(value);
                setVisibleLimit(24);
              }}
            >
              {label}
            </Chip>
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
            <Chip
              key={value}
              selected={exam === value}
              onClick={() => {
                setExam(value);
                setVisibleLimit(24);
              }}
            >
              {label}
            </Chip>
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
              <Chip
                key={value}
                selected={scope === value}
                onClick={() => {
                  setScope(value);
                  setVisibleLimit(24);
                }}
              >
                {label}
              </Chip>
            ))}
          </div>
        )}
        <div
          className="lesson-library-levels"
          role="group"
          aria-label="Filtrer par niveau"
        >
          <span>Niveau</span>
          <Chip
            selected={level === "all"}
            onClick={() => {
              setLevel("all");
              setVisibleLimit(24);
            }}
          >
            Tous
          </Chip>
          {levelOptions.map((value) => (
            <Chip
              key={value}
              selected={level === value}
              onClick={() => {
                setLevel(value);
                setVisibleLimit(24);
              }}
            >
              {value}
            </Chip>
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
                <ConfirmIcon size={14} />
                {activeSelected.length} sélectionné
                {activeSelected.length > 1 ? "s" : ""}
              </span>
              <ControlButton
                variant="danger"
                type="button"
                icon={<DeleteIcon size={iconSize.sm} aria-hidden />}
                disabled={deleting}
                onClick={() =>
                  void removeItems(
                    items.filter((item) =>
                      activeSelected.includes(keyOf(item)),
                    ),
                  )
                }
              >
                {deleting ? "Suppression…" : "Supprimer"}
              </ControlButton>
              <ControlButton
                variant="icon"
                tooltip="Vider la sélection"
                onClick={() => setSelected([])}
              >
                <DismissIcon size={iconSize.md} aria-hidden="true" />
              </ControlButton>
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
                  <ControlButton
                    variant="icon"
                    size="inline"
                    danger
                    className="lesson-library-delete"
                    disabled={deleting}
                    tooltip="Supprimer"
                    aria-label={`Supprimer ${item.title}`}
                    onClick={() => void removeItems([item])}
                  >
                    <DeleteIcon size={iconSize.sm} aria-hidden="true" />
                  </ControlButton>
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
              <ControlButton
                type="button"
                icon={<ClearChoiceIcon size={iconSize.md} aria-hidden />}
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
              </ControlButton>
            )}
          </div>
        )}

        {visibleLimit < filtered.length && (
          <ControlButton
            size="comfortable"
            className={s.loadMore}
            icon={<DisclosureIcon size={iconSize.md} aria-hidden="true" />}
            onClick={() => setVisibleLimit((current) => current + 24)}
          >
            Afficher 24 contenus de plus{" "}
            <span className={s.loadMoreCount}>
              {visible.length} sur {filtered.length}
            </span>
          </ControlButton>
        )}
      </div>
      {confirmDialog}
    </section>,
  );
}
