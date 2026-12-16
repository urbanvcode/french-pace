// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useId, useRef, useState, useTransition, type CSSProperties, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Chip, { AttachedChip } from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import FilterGroup from "@/components/ui/FilterGroup";
import Surface from "@/components/ui/Surface";
import Tabs from "@/components/ui/Tabs";
import t from "@/components/ui/Type.module.css";
import {
  AlphabeticalIcon,
  CloseIcon,
  DifficultyIcon,
  DisclosureIcon,
  EasyIcon,
  FavoriteIcon,
  FilterIcon,
  HardIcon,
  LevelIcon,
  ListIcon,
  NotFavoriteIcon,
  OldestIcon,
  ReverseAlphabeticalIcon,
  SortIcon,
  StatusIcon,
  TableIcon,
  ThemeIcon,
  VoiceIcon,
  WordKindIcon,
  iconSize,
  learningStatusIcons,
  partOfSpeechIcons,
  vocabularyThemeIcons,
} from "@/components/ui/icons";
import type { LucideIcon } from "lucide-react";
import { usePronunciationMode } from "./PronunciationToggle";
import s from "./DictionaryControls.module.css";

type Option = { value: string; label: string; count?: number; icon?: LucideIcon };
type Group = { key: string; label: string; icon: LucideIcon; options: Option[]; single?: boolean };

const FILTER_KEYS = ["pos", "theme", "list", "status", "level", "diff", "favorite"] as const;

/**
 * The saved words' bar (12.9, "Keep layout, restyle"): « Filtres » unfolds the groups, one at a time
 * as Tabs, each a row of Chips (several at once, with a mark and a count); what's applied stays
 * visible as removable chips; the sort and the pronunciation sit on the same row at its height.
 * Every choice goes into the address, so the server filters and the list can be shared.
 */
export default function DictionaryControls({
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
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(values);
  const current = useRef(values);
  const [pending, startTransition] = useTransition();
  const [group, setGroup] = useState("pos");
  useEffect(() => {
    try {
      setOpen(localStorage.getItem("frenchprep:dictionary-controls") === "open");
    } catch {}
  }, []);
  useEffect(() => {
    if (!pending) {
      current.current = values;
      setDraft(values);
    }
  }, [values, pending]);

  const groups: Group[] = [
    { key: "pos", label: "Catégorie", icon: WordKindIcon, options: categories.map((o) => ({ ...o, icon: partOfSpeechIcons[o.value] })) },
    { key: "theme", label: "Thème", icon: ThemeIcon, options: themes.map((o) => ({ ...o, icon: vocabularyThemeIcons[o.value] })) },
    ...(lists.length ? [{ key: "list", label: "Liste personnelle", icon: ListIcon, options: lists }] : []),
    {
      key: "status",
      label: "Progression",
      icon: StatusIcon,
      options: [
        { value: "to_learn", label: "À apprendre" },
        { value: "learning", label: "En cours" },
        { value: "mastered", label: "Acquis" },
        { value: "review", label: "À réviser" },
      ].map((o) => ({ ...o, icon: learningStatusIcons[o.value] })),
    },
    { key: "level", label: "Niveau", icon: LevelIcon, options: ["A1", "A2", "B1", "B2", "C1", "C2"].map((value) => ({ value, label: value })) },
    {
      key: "diff",
      label: "Difficulté",
      icon: DifficultyIcon,
      options: [
        { value: "easy", label: "Facile", icon: EasyIcon },
        { value: "medium", label: "Moyenne", icon: DifficultyIcon },
        { value: "hard", label: "Difficile", icon: HardIcon },
      ],
    },
    {
      key: "favorite",
      label: "Favoris",
      icon: FavoriteIcon,
      single: true,
      options: [
        { value: "1", label: "Favoris uniquement", icon: FavoriteIcon },
        { value: "0", label: "Sans favoris", icon: NotFavoriteIcon },
      ],
    },
  ];

  function navigate(next: Record<string, string>, clearSearch = false) {
    current.current = next;
    setDraft(next);
    const query = new URLSearchParams(window.location.search);
    for (const key of [...FILTER_KEYS, "sort"]) {
      const value = next[key];
      if (value && value !== "custom") query.set(key, value);
      else if (value !== "custom") query.delete(key);
    }
    query.delete("page");
    query.delete("open");
    if (next.sort !== values.sort) {
      query.delete("sortBy");
      query.delete("dir");
    }
    if (clearSearch) query.delete("q");
    startTransition(() => router.push(`/vocabulary?${query}`, { scroll: false }));
  }
  function chosen(key: string) {
    return (draft[key] || "").split(",").filter(Boolean);
  }
  function toggle(item: Group, value: string) {
    const selected = chosen(item.key);
    const next = item.single
      ? selected.includes(value) ? "" : value
      : (selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value]).join(",");
    navigate({ ...current.current, [item.key]: next });
  }
  function reset() {
    navigate(
      Object.fromEntries(Object.entries(current.current).map(([key, value]) => [key, key === "sort" ? value : ""])),
      true,
    );
  }

  const applied = [
    ...(draft.q ? [{ id: "q", label: `« ${draft.q} »`, remove: () => navigate(current.current, true) }] : []),
    ...groups.flatMap((item) =>
      chosen(item.key).map((value) => {
        const option = item.options.find((o) => o.value === value);
        return {
          id: `${item.key}:${value}`,
          label: option?.label || value,
          remove: () => toggle(item, value),
        };
      }),
    ),
  ];
  const activeCount = applied.length;
  const shown = groups.find((item) => item.key === group) || groups[0];

  return (
    <Surface as="section" material="panel" padding="none" className={s.bar} aria-label="Organisation du dictionnaire" aria-busy={pending}>
      <div className={s.row}>
        <ControlButton
          variant="secondary"
          size="row"
          icon={<FilterIcon size={iconSize.md} />}
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          data-active={activeCount ? "" : undefined}
          className={s.toggle}
          onClick={() => {
            setOpen(!open);
            try {
              localStorage.setItem("frenchprep:dictionary-controls", open ? "closed" : "open");
            } catch {}
          }}
        >
          Filtres
          {activeCount > 0 && <span className={s.count}>{activeCount}</span>}
          <DisclosureIcon size={iconSize.sm} aria-hidden="true" className={`${s.chevron} ${open ? s.chevronOpen : ""}`} />
        </ControlButton>
        <span className={s.tools}>
          <SortFilter value={draft.sort || "newest"} onChange={(sort) => navigate({ ...current.current, sort })} />
          <PronunciationTabs />
        </span>
      </div>

      {open && (
        <div id={panelId} className={`${s.panel} motion-unfold`}>
          <Tabs
            label="Groupes de filtres"
            size="row"
            value={shown.key}
            onChange={setGroup}
            items={groups.map((item) => {
              const Icon = item.icon;
              const count = chosen(item.key).length;
              return {
                id: item.key,
                label: item.label,
                icon: <Icon size={iconSize.sm} aria-hidden="true" />,
                count: count || undefined,
                ariaLabel: `Choisir le filtre ${item.label}`,
              };
            })}
          />
          <div className={s.choices} role="group" aria-label={`Filtrer : ${shown.label}`} key={shown.key} data-filter-kind={shown.key}>
            {shown.options.map((option, index) => {
              const Icon = option.icon;
              return (
                <Chip
                  key={option.value}
                  selected={chosen(shown.key).includes(option.value)}
                  icon={
                    shown.key === "level" ? (
                      <span className={s.level}>{option.value}</span>
                    ) : Icon ? (
                      <Icon size={iconSize.sm} aria-hidden="true" />
                    ) : undefined
                  }
                  count={option.count}
                  className="motion-enter"
                  style={{ "--motion-order": Math.min(index, 10) } as CSSProperties}
                  onClick={() => toggle(shown, option.value)}
                >
                  {shown.key === "level" ? levelName(option.value) : option.label}
                </Chip>
              );
            })}
          </div>
          <p className={`${t.meta} ${s.hint}`} role="status" aria-live="polite">
            {pending ? "Mise à jour…" : "Plusieurs choix par groupe ; les groupes se combinent."}
          </p>
        </div>
      )}

      {activeCount > 0 && (
        <div className={`${s.applied} motion-fade-in`} role="group" aria-label="Filtres actifs">
          {applied.map((item) => (
            <AttachedChip key={item.id} removeLabel={`Retirer le filtre : ${item.label}`} onRemove={item.remove}>
              {item.label}
            </AttachedChip>
          ))}
          <ControlButton variant="quiet" size="row" icon={<CloseIcon size={iconSize.md} />} onClick={reset}>
            Tout effacer
          </ControlButton>
        </div>
      )}
    </Surface>
  );
}

function levelName(level: string) {
  return { A1: "Débutant", A2: "Élémentaire", B1: "Intermédiaire", B2: "Avancé", C1: "Autonome", C2: "Maîtrise" }[level] || level;
}

function SortFilter({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const mark = (Icon: LucideIcon) => <Icon size={iconSize.sm} aria-hidden="true" />;
  return (
    <FilterGroup
      label="Trier par"
      icon={<SortIcon size={iconSize.md} aria-hidden="true" />}
      allLabel="Plus récents"
      value={value === "newest" ? "" : value}
      onChange={(next) => onChange(next || "newest")}
      options={[
        { value: "oldest", label: "Plus anciens", icon: mark(OldestIcon) },
        { value: "az", label: "A → Z", icon: mark(AlphabeticalIcon) },
        { value: "za", label: "Z → A", icon: mark(ReverseAlphabeticalIcon) },
        { value: "favorites", label: "Favoris d’abord", icon: mark(FavoriteIcon) },
        ...(value === "custom" ? [{ value: "custom", label: "Tri des colonnes", icon: mark(TableIcon) }] : []),
      ]}
    />
  );
}

/** « IPA » or « Simplifiée » on every card, as Tabs at the row height. */
function PronunciationTabs(): ReactNode {
  const { mode, setMode } = usePronunciationMode();
  return (
    <span className={s.pronunciation}>
      <VoiceIcon size={iconSize.sm} aria-hidden="true" className={s.pronunciationMark} />
      <Tabs<"ipa" | "simple">
        label="Affichage de la prononciation"
        size="row"
        value={mode}
        onChange={setMode}
        items={[
          { id: "simple", label: "Simplifiée", ariaLabel: "Prononciation simplifiée" },
          { id: "ipa", label: "IPA", ariaLabel: "Prononciation en alphabet phonétique (IPA)" },
        ]}
      />
    </span>
  );
}
