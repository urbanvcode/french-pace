"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Shapes,
  Tags,
  List,
  Bookmark,
  GraduationCap,
  Gauge,
  Star,
  ArrowDownUp,
  RotateCcw,
  Clock3,
  CircleCheck,
  AlertTriangle,
  Feather,
  Dumbbell,
  CalendarArrowDown,
  CalendarArrowUp,
  ArrowDownAZ,
  ArrowUpAZ,
  StarOff,
  CalendarDays,
  UsersRound,
  Home,
  ShoppingBag,
  MessageCircleHeart,
  BriefcaseBusiness,
  HeartPulse,
  TrainFront,
  Plane,
  Utensils,
  BookOpenText,
  Languages,
  Leaf,
  Grid2X2,
  Banknote,
  ClipboardList,
  Radio,
  Smile,
  BookOpen,
  Type,
  Link2,
  MessageSquare,
  Layers,
} from "lucide-react";
import { PronunciationModeControl } from "./PronunciationToggle";
import s from "./DictionaryCollection.module.css";
type Option = { value: string; label: string; count?: number };
export default function DictionaryFilters({
  values,
  categories,
  themes,
  lists,
}: {
  values: Record<string, string>;
  categories: Option[];
  themes: Option[];
  lists: Option[];
}) {
  const router = useRouter();
  const [draft, setDraft] = useState(values);
  const [activeGroup, setActiveGroup] = useState("pos");
  const current = useRef(values);
  const [pending, startTransition] = useTransition();
  useEffect(() => {
    if (!pending) {
      current.current = values;
      setDraft(values);
    }
  }, [values, pending]);
  function navigate(
    next: Record<string, string>,
    reset = false,
    sortChanged = false,
  ) {
    current.current = next;
    setDraft(next);
    const query = new URLSearchParams(window.location.search);
    for (const field of fields) {
      const value = next[field.key];
      if (value && value !== "custom") query.set(field.key, value);
      else if (value !== "custom") query.delete(field.key);
    }
    query.delete("page");
    query.delete("open");
    if (sortChanged || next.sort !== values.sort) {
      query.delete("sortBy");
      query.delete("dir");
    }
    if (reset) query.delete("q");
    startTransition(() =>
      router.push(`/vocabulary?${query}`, { scroll: false }),
    );
  }
  function change(key: string, value: string) {
    const previous = current.current;
    const selected = (previous[key] || "").split(",").filter(Boolean);
    const nextValue =
      key === "sort" || key === "favorite" || !value
        ? value
        : (selected.includes(value)
            ? selected.filter((item) => item !== value)
            : [...selected, value]
          ).join(",");
    navigate({ ...previous, [key]: nextValue }, false, key === "sort");
  }
  const fields = [
    { key: "pos", label: "Catégorie", options: categories },
    {
      key: "theme",
      label: "Thème",
      options: [{ value: "", label: "Tous les thèmes" }, ...themes],
    },
    ...(lists.length
      ? [
          {
            key: "list",
            label: "Liste personnelle",
            options: [{ value: "", label: "Toutes les listes" }, ...lists],
          },
        ]
      : []),
    {
      key: "status",
      label: "Progression",
      options: [
        { value: "", label: "Tous les statuts" },
        { value: "to_learn", label: "À apprendre" },
        { value: "learning", label: "En cours" },
        { value: "mastered", label: "Acquis" },
        { value: "review", label: "À réviser" },
      ],
    },
    {
      key: "level",
      label: "Niveau",
      options: [
        { value: "", label: "Tous les niveaux" },
        ...["A1", "A2", "B1", "B2", "C1", "C2"].map((value) => ({
          value,
          label: value,
        })),
      ],
    },
    {
      key: "diff",
      label: "Difficulté",
      options: [
        { value: "", label: "Toutes les difficultés" },
        { value: "easy", label: "Facile" },
        { value: "medium", label: "Moyenne" },
        { value: "hard", label: "Difficile" },
      ],
    },
    {
      key: "favorite",
      label: "Favoris",
      options: [
        { value: "", label: "Tous les mots" },
        { value: "1", label: "Favoris uniquement" },
        { value: "0", label: "Sans favoris" },
      ],
    },
    {
      key: "sort",
      label: "Trier par",
      options: [
        { value: "newest", label: "Plus récents" },
        { value: "oldest", label: "Plus anciens" },
        { value: "az", label: "A → Z" },
        { value: "za", label: "Z → A" },
        { value: "favorites", label: "Favoris d’abord" },
        ...(values.sort === "custom"
          ? [{ value: "custom", label: "Tri des colonnes" }]
          : []),
      ],
    },
  ];
  const icons: Record<string, typeof Shapes> = {
    pos: Shapes,
    theme: Tags,
    list: List,
    status: Bookmark,
    level: GraduationCap,
    diff: Gauge,
    favorite: Star,
    sort: ArrowDownUp,
  };
  const themeIcons: Record<string, typeof Shapes> = {
    daily: CalendarDays,
    personal: UsersRound,
    housing: Home,
    clothing: ShoppingBag,
    relations: MessageCircleHeart,
    work: BriefcaseBusiness,
    studies: GraduationCap,
    health: HeartPulse,
    transport: TrainFront,
    travel: Plane,
    food: Utensils,
    shopping: ShoppingBag,
    society: BookOpenText,
    language: Languages,
    nature: Leaf,
    culture: BookOpenText,
    technology: Grid2X2,
    finance: Banknote,
    administration: ClipboardList,
    media: Radio,
    emotions: Smile,
    sports: Dumbbell,
  };
  const optionIcons: Record<string, Record<string, typeof Shapes>> = {
    status: {
      to_learn: Bookmark,
      learning: Clock3,
      mastered: CircleCheck,
      review: AlertTriangle,
    },
    diff: { easy: Feather, medium: Gauge, hard: Dumbbell },
    sort: {
      newest: CalendarArrowDown,
      oldest: CalendarArrowUp,
      az: ArrowDownAZ,
      za: ArrowUpAZ,
      favorites: Star,
    },
    favorite: { "1": Star, "0": StarOff },
    pos: {
      verbe: Languages,
      nom: BookOpen,
      adjectif: Type,
      adverbe: MessageSquare,
      connecteur: Link2,
      locution: Layers,
    },
    theme: themeIcons,
  };
  return (
    <div className={s.filterPanel}>
      <div className={s.filterIntro}>
        <span>Combinez plusieurs choix dans chaque groupe.</span>
        <small>Les groupes se combinent pour affiner les résultats.</small>
      </div>
      <nav className={s.filterCategories} aria-label="Catégories de filtres">
        {fields.map((field) => {
          const Icon = icons[field.key];
          const count = (draft[field.key] || "")
            .split(",")
            .filter(Boolean).length;
          return (
            <button
              type="button"
              key={field.key}
              aria-pressed={activeGroup === field.key}
              aria-label={`Choisir le filtre ${field.label}`}
              data-filter-kind={field.key}
              onClick={() => setActiveGroup(field.key)}
            >
              <span>
                <Icon size={21} />
                {count > 0 && field.key !== "sort" && <b>{count}</b>}
              </span>
              <small>{field.label}</small>
            </button>
          );
        })}
      </nav>
      <div className={s.choiceGroups}>
        {fields.map((field) => {
          const Icon = icons[field.key];
          const selected = (draft[field.key] || "").split(",").filter(Boolean);
          return (
            <div
              className={`${s.choiceGroup} ${field.key === "theme" || field.key === "pos" ? s.wideGroup : ""}`}
              key={field.key}
              hidden={activeGroup !== field.key}
              data-filter-kind={field.key}
            >
              <div className={s.choiceHeading}>
                <Icon size={15} />
                <strong>{field.label}</strong>
                {field.key !== "sort" && selected.length > 0 && (
                  <small>{selected.length}</small>
                )}
              </div>
              <div
                className={s.choiceOptions}
                role="group"
                aria-label={`Filtrer : ${field.label}`}
              >
                {field.options.map((option) => {
                  const active = option.value
                    ? selected.includes(option.value)
                    : selected.length === 0;
                  const ChoiceIcon =
                    optionIcons[field.key]?.[option.value] || Icon;
                  return (
                    <button
                      type="button"
                      key={option.value}
                      aria-pressed={active}
                      className={active ? s.selectedChoice : ""}
                      onClick={() => change(field.key, option.value)}
                    >
                      <ChoiceIcon size={13} />
                      <span>{option.label}</span>
                      {"count" in option && <b>{option.count}</b>}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <div className={s.filterFooter}>
        <div className={s.filterActions}>
          <button
            className={s.resetFilters}
            onClick={() =>
              navigate(
                Object.fromEntries(
                  Object.entries(current.current).map(([key, value]) => [
                    key,
                    key === "sort" ? value : "",
                  ]),
                ),
                true,
              )
            }
          >
            <RotateCcw size={13} />
            Réinitialiser
          </button>
          <small role="status" aria-live="polite">
            {pending
              ? "Mise à jour…"
              : "Les choix s’appliquent automatiquement."}
          </small>
        </div>
        <PronunciationModeControl />
      </div>
    </div>
  );
}
