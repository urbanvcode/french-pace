// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ErrorMessage } from "@/components/ui";
import Badge from "@/components/ui/Badge";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import DataTable, { type DataColumn } from "@/components/ui/DataTable";
import FilterGroup from "@/components/ui/FilterGroup";
import IconMark from "@/components/ui/IconMark";
import { formatQuotedNodes } from "@/components/ui/QuotedText";
import SearchField from "@/components/ui/SearchField";
import SkillMark from "@/components/ui/SkillMark";
import Surface from "@/components/ui/Surface";
import Tabs from "@/components/ui/Tabs";
import TickRing from "@/components/ui/TickRing";
import t from "@/components/ui/Type.module.css";
import {
  AllCategoriesIcon,
  CloseIcon,
  ConversationIcon,
  DeleteIcon,
  ExamIcon,
  FilterIcon,
  FormatIcon,
  LevelIcon,
  LoadingIcon,
  MyLessonsIcon,
  SelectAllIcon,
  SelectManyIcon,
  iconSize,
} from "@/components/ui/icons";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { matchesLibrarySearch } from "@/lib/library-search";
import {
  libraryKeyOf,
  shelfIcons,
  shelfLabels,
  shelfOf,
  shelfOrder,
  type LibraryItem,
  type LibraryShelf,
} from "@/lib/library-items";
import { skills, type SkillId } from "@/lib/skill-appearance";
import s from "./LibraryList.module.css";

type Sort = { column: string; descending: boolean };
const levels = ["A1", "A2", "B1", "B2", "C1", "C2", "Niveaux variés"];
const dateLabel = (value: string) =>
  new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));

/** What can go: everything but a planned activity, which belongs to the plan (Planifier). */
export const canDelete = (item: LibraryItem) =>
  item.entity !== "scheduledActivity" || !!item.task?.custom;

function ItemMark({ item }: { item: LibraryItem }) {
  return item.kind === "daily-french" ? (
    <IconMark tint="var(--tint-flag-a)" size="small">
      <ConversationIcon size={iconSize.sm} />
    </IconMark>
  ) : (
    <SkillMark skill={item.kind as SkillId} size="sm" />
  );
}

/** Deletes items where each lives: the library route, or the on-demand route for one's own activities. */
async function deleteItems(targets: LibraryItem[]) {
  const activities = targets.filter(
    (item) => item.entity === "scheduledActivity",
  );
  const others = targets.filter((item) => item.entity !== "scheduledActivity");
  if (others.length) {
    const response = await fetch("/api/library", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        items: others.map(({ id, kind, entity }) => ({ id, kind, entity })),
      }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok)
      throw new Error(result.error || "La suppression a échoué. Réessayez.");
  }
  for (const item of activities) {
    const response = await fetch("/api/scheduled-activities/on-demand", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        scheduleId: item.task!.scheduleId,
        activityId: item.task!.activity.id,
      }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok)
      throw new Error(result.error || "La suppression a échoué. Réessayez.");
  }
}

/**
 * « Mes leçons » (12.22): one list of everything the learner made or practised. The kinds lead as a
 * row of icon tabs; one glass panel holds the search, the filters (closed by default, in one row)
 * and the table, whose headers sort. Each row opens where the item lives.
 */
export default function LibraryList({
  initialItems,
}: {
  initialItems: LibraryItem[];
}) {
  const router = useRouter();
  const { confirm, confirmDialog } = useConfirmDialog();
  const [items, setItems] = useState(initialItems);
  const [shelf, setShelf] = useState<LibraryShelf | "all">("all");
  const [query, setQuery] = useState("");
  const [skill, setSkill] = useState("all");
  const [level, setLevel] = useState("all");
  const [exam, setExam] = useState("all");
  const [scope, setScope] = useState("all");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sort, setSort] = useState<Sort>({ column: "date", descending: true });
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => setItems(initialItems), [initialItems]);
  useEffect(() => {
    // « / » jumps to the search; Ctrl K stays the app-wide search's (the old page took both).
    function focusSearch(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (
        target?.closest(
          "input, textarea, select, [contenteditable='true'], dialog",
        )
      )
        return;
      if (
        event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey
      ) {
        event.preventDefault();
        document.getElementById("lesson-library-search")?.focus();
      }
    }
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);

  // Everything but the kind: the tabs count what the other filters leave.
  const matching = useMemo(
    () =>
      items
        .filter((item) => skill === "all" || item.kind === skill)
        .filter(
          (item) =>
            level === "all" || item.level.toUpperCase() === level.toUpperCase(),
        )
        .filter((item) => exam === "all" || item.exam === exam)
        .filter(
          (item) =>
            scope === "all" ||
            (item.format === "exam" &&
              (scope === "full"
                ? item.scope === "full"
                : item.scope !== "full")),
        )
        .filter((item) =>
          matchesLibrarySearch(
            query,
            `${item.title} ${item.typeLabel} ${item.summary} ${item.activity} ${item.level} ${item.exam || ""} ${item.tags.join(" ")}`,
          ),
        ),
    [items, skill, level, exam, scope, query],
  );
  const counts = useMemo(() => {
    const map = new Map<LibraryShelf, number>();
    for (const item of matching)
      map.set(shelfOf(item), (map.get(shelfOf(item)) ?? 0) + 1);
    return map;
  }, [matching]);
  const rows = useMemo(() => {
    const collator = new Intl.Collator("fr", {
      sensitivity: "base",
      numeric: true,
    });
    const value = (item: LibraryItem): string | number =>
      sort.column === "title"
        ? item.title
        : sort.column === "shelf"
          ? shelfOrder.indexOf(shelfOf(item))
          : sort.column === "level"
            ? item.level
            : sort.column === "progress"
              ? item.activityCount
              : +new Date(item.date);
    return matching
      .filter((item) => shelf === "all" || shelfOf(item) === shelf)
      .map((item) => ({ item, key: value(item) }))
      .sort((a, b) => {
        const compared =
          typeof a.key === "number" && typeof b.key === "number"
            ? a.key - b.key
            : collator.compare(String(a.key), String(b.key));
        return (
          (sort.descending ? -compared : compared) ||
          libraryKeyOf(a.item).localeCompare(libraryKeyOf(b.item))
        );
      })
      .map(({ item }) => item);
  }, [matching, shelf, sort]);

  const filtered =
    skill !== "all" || level !== "all" || exam !== "all" || scope !== "all";
  const activeFilters = [skill, level, exam, scope].filter(
    (value) => value !== "all",
  ).length;
  const selectable = rows.filter(canDelete);
  const chosen = items.filter((item) => selected.includes(libraryKeyOf(item)));
  const toggleChosen = useCallback(
    (key: string) =>
      setSelected((current) =>
        current.includes(key)
          ? current.filter((value) => value !== key)
          : [...current, key],
      ),
    [],
  );

  async function remove(targets: LibraryItem[]) {
    if (!targets.length || deleting) return;
    const names =
      targets.length === 1
        ? `« ${targets[0].title} »`
        : `${targets.length} contenus`;
    const ok = await confirm({
      title: `Supprimer ${names} ?`,
      message:
        "Cette action est définitive. Les contenus supprimés ne pourront pas être récupérés.",
      confirmLabel: "Supprimer",
      destructive: true,
    });
    if (!ok) return;
    setDeleting(true);
    setError("");
    try {
      await deleteItems(targets);
      const keys = new Set(targets.map(libraryKeyOf));
      setItems((current) =>
        current.filter((item) => !keys.has(libraryKeyOf(item))),
      );
      setSelected((current) => current.filter((key) => !keys.has(key)));
      router.refresh();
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

  const columns: DataColumn<LibraryItem>[] = [
    {
      id: "title",
      label: "Titre",
      main: true,
      sort: (item) => item.title,
      render: (item) => {
        const key = libraryKeyOf(item);
        return (
          <span className={s.titleCell}>
            {selecting && canDelete(item) ? (
              <TickRing
                checked={selected.includes(key)}
                label={`Sélectionner ${item.title}`}
                tooltip={
                  selected.includes(key)
                    ? "Retirer de la sélection"
                    : "Ajouter à la sélection"
                }
                onToggle={() => toggleChosen(key)}
              />
            ) : (
              <ItemMark item={item} />
            )}
            <span className={s.cellStack}>
              <Link
                href={item.href}
                className={s.rowName}
                onClick={(event) => {
                  if (
                    (event.target as Element).closest(
                      ".interactive-word,.global-word-menu",
                    )
                  )
                    event.preventDefault();
                }}
              >
                <InteractiveText text={item.title} />
              </Link>
              <span className={`${t.meta} ${s.rowLine}`}>
                {item.kind === "daily-french"
                  ? "Daily French"
                  : skills[item.kind as SkillId]?.shortLabel}{" "}
                · {item.typeLabel}
                {/* On a phone the Niveau column gives way; the level joins this line. */}
                <span className={s.narrowOnly}> · {item.level}</span>
              </span>
            </span>
          </span>
        );
      },
    },
    {
      id: "shelf",
      label: "Genre",
      sort: (item) => shelfOrder.indexOf(shelfOf(item)),
      render: (item) => {
        const id = shelfOf(item);
        const Icon = shelfIcons[id];
        return (
          <span className={s.cellLine}>
            <Icon
              size={iconSize.sm}
              aria-hidden="true"
              className={s.shelfIcon}
              data-library-shelf={id}
            />
            {shelfLabels[id].short}
          </span>
        );
      },
    },
    {
      id: "level",
      label: "Niveau",
      sort: (item) => item.level,
      render: (item) => <Badge>{item.level}</Badge>,
    },
    {
      id: "progress",
      label: "Suivi",
      sort: (item) => item.activityCount,
      render: (item) => (
        <span className={`${t.meta} ${s.progress}`}>{item.activity}</span>
      ),
    },
    {
      id: "date",
      label: "Date",
      sort: (item) => +new Date(item.date),
      render: (item) => (
        <time className={`${t.meta} ${s.date}`} dateTime={item.date}>
          {dateLabel(item.date)}
        </time>
      ),
    },
  ];

  return formatQuotedNodes(
    <section className={s.library} aria-label="Bibliothèque">
      <Tabs<LibraryShelf | "all">
        label="Genre de contenu"
        size="row"
        className={s.kinds}
        value={shelf}
        onChange={(next) => {
          setShelf(next);
          if (next !== "exams") setScope("all");
        }}
        items={[
          {
            id: "all",
            label: "Tout",
            ariaLabel: "Tous les contenus",
            icon: (
              <MyLessonsIcon
                size={iconSize.md}
                aria-hidden="true"
                className={s.shelfIcon}
              />
            ),
            count: matching.length,
          },
          ...shelfOrder.map((id) => {
            const Icon = shelfIcons[id];
            return {
              id,
              label: shelfLabels[id].short,
              ariaLabel: shelfLabels[id].title,
              tooltip: shelfLabels[id].line,
              icon: (
                <Icon
                  size={iconSize.md}
                  aria-hidden="true"
                  className={s.shelfIcon}
                  data-library-shelf={id}
                />
              ),
              count: counts.get(id) ?? 0,
              disabled: !counts.get(id) && shelf !== id,
            };
          }),
        ]}
      />

      <Surface as="div" material="panel" padding="none" className={s.panel}>
        <div className={s.tools}>
          <SearchField
            id="lesson-library-search"
            aria-keyshortcuts="/"
            label="Rechercher dans les leçons"
            className={s.search}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Un titre, un thème, un niveau…"
          >
            <kbd className={`${t.meta} ${s.kbd}`} aria-hidden="true">
              /
            </kbd>
          </SearchField>
          <ControlGroup aria-label="Outils de la liste">
            <ControlButton
              variant="icon"
              size="row"
              tooltip={
                filtersOpen
                  ? "Masquer les filtres"
                  : activeFilters
                    ? `Filtres (${activeFilters} actifs)`
                    : "Filtres"
              }
              aria-label="Filtres"
              aria-expanded={filtersOpen}
              aria-pressed={filtersOpen || filtered}
              onClick={() => setFiltersOpen(!filtersOpen)}
            >
              <FilterIcon size={iconSize.md} />
            </ControlButton>
            <ControlButton
              variant="icon"
              size="row"
              tooltip={
                selecting ? "Annuler la sélection" : "Sélectionner des contenus"
              }
              aria-label={
                selecting ? "Annuler la sélection" : "Sélectionner des contenus"
              }
              aria-pressed={selecting}
              onClick={() => {
                setSelecting(!selecting);
                setSelected([]);
              }}
            >
              {selecting ? (
                <CloseIcon size={iconSize.md} />
              ) : (
                <SelectManyIcon size={iconSize.md} />
              )}
            </ControlButton>
          </ControlGroup>
        </div>

        {filtersOpen && (
          <div className={`${s.filters} motion-unfold`}>
            <FilterGroup
              label="Compétence"
              icon={<AllCategoriesIcon size={iconSize.md} />}
              allLabel="Toutes"
              value={skill}
              onChange={setSkill}
              options={[
                ...(Object.keys(skills) as SkillId[]).map((id) => ({
                  value: id,
                  label: skills[id].shortLabel,
                })),
                { value: "daily-french", label: "Daily French" },
              ]}
            />
            <FilterGroup
              label="Niveau"
              icon={<LevelIcon size={iconSize.md} />}
              allLabel="Tous"
              value={level}
              onChange={setLevel}
              options={levels.map((value) => ({ value, label: value }))}
            />
            <FilterGroup
              label="Examen"
              icon={<ExamIcon size={iconSize.md} />}
              allLabel="Tous"
              value={exam}
              onChange={setExam}
              options={[
                { value: "TCF Canada", label: "TCF Canada" },
                { value: "TEF Canada", label: "TEF Canada" },
                { value: "Français général", label: "Français général" },
              ]}
            />
            {shelf === "exams" && (
              <FilterGroup
                label="Étendue"
                icon={<FormatIcon size={iconSize.md} />}
                allLabel="Toutes"
                value={scope}
                onChange={setScope}
                options={[
                  { value: "full", label: "Examen complet" },
                  { value: "series", label: "Séries et extraits" },
                ]}
              />
            )}
            {filtered && (
              <ControlButton
                variant="quiet"
                size="row"
                icon={<CloseIcon size={iconSize.md} />}
                onClick={() => {
                  setSkill("all");
                  setLevel("all");
                  setExam("all");
                  setScope("all");
                }}
              >
                Effacer les filtres
              </ControlButton>
            )}
          </div>
        )}

        {selecting && (
          <div className={`${s.selection} motion-unfold`}>
            <ControlButton
              variant="quiet"
              size="row"
              icon={<SelectAllIcon size={iconSize.md} />}
              onClick={() =>
                setSelected(
                  chosen.length === selectable.length
                    ? []
                    : selectable.map(libraryKeyOf),
                )
              }
            >
              {chosen.length && chosen.length === selectable.length
                ? "Tout désélectionner"
                : "Tout sélectionner"}
            </ControlButton>
            <span aria-live="polite" className={t.meta}>
              {chosen.length} sélectionné{chosen.length === 1 ? "" : "s"}
            </span>
            <ControlButton
              variant="icon"
              size="row"
              danger
              tooltip="Supprimer la sélection"
              aria-label="Supprimer la sélection"
              disabled={!chosen.length || deleting}
              onClick={() => void remove(chosen)}
            >
              {deleting ? (
                <LoadingIcon size={iconSize.md} className="spin" />
              ) : (
                <DeleteIcon size={iconSize.md} />
              )}
            </ControlButton>
          </div>
        )}

        <ErrorMessage message={error} />

        <p className={`${t.meta} ${s.count}`} aria-live="polite">
          {rows.length.toLocaleString("fr-FR")} contenu
          {rows.length === 1 ? "" : "s"}
          {shelf !== "all" ? ` · ${shelfLabels[shelf].title}` : ""}
        </p>

        <DataTable<LibraryItem>
          label="Contenus de la bibliothèque"
          caption="Vos contenus, triables et filtrables"
          columns={columns}
          rows={rows}
          rowKey={libraryKeyOf}
          rowLabel={(item) => `Ouvrir : ${item.title}`}
          onOpen={(item) =>
            selecting && canDelete(item)
              ? toggleChosen(libraryKeyOf(item))
              : router.push(item.href)
          }
          sortState={sort}
          onSort={(next) =>
            setSort({
              column: next.column,
              // Dates and progress read newest and most first; names from A.
              descending:
                sort.column === next.column
                  ? next.descending
                  : ["date", "progress"].includes(next.column),
            })
          }
          rowData={(item) => ({
            "data-library-shelf": shelfOf(item),
            "data-chosen": selected.includes(libraryKeyOf(item))
              ? "true"
              : undefined,
          })}
          actions={(item) =>
            canDelete(item) && !selecting ? (
              <ControlGroup className={s.rowMore}>
                <ControlButton
                  variant="icon"
                  danger
                  tooltip="Supprimer"
                  aria-label={`Supprimer ${item.title}`}
                  disabled={deleting}
                  onClick={() => void remove([item])}
                >
                  <DeleteIcon size={iconSize.md} />
                </ControlButton>
              </ControlGroup>
            ) : null
          }
          empty={
            <div className={s.empty}>
              <span className={t.label}>
                {items.length
                  ? "Aucun résultat"
                  : "Votre bibliothèque commence ici"}
              </span>
              <span className={t.meta}>
                {items.length
                  ? "Essayez un autre mot ou retirez un filtre."
                  : "Les leçons, séries, activités et conversations que vous créez apparaîtront ici."}
              </span>
            </div>
          }
        />
      </Surface>
      {confirmDialog}
    </section>,
  );
}
