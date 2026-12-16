// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useMemo, useState, type CSSProperties } from "react";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import Surface from "@/components/ui/Surface";
import Badge from "@/components/ui/Badge";
import DemoBadge from "@/components/ui/DemoBadge";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import SearchField from "@/components/ui/SearchField";
import SectionHeading, { RowMark } from "@/components/ui/SectionHeading";
import {
  DeleteIcon,
  LevelIcon,
  LoadingIcon,
  MyLessonsIcon,
  NextIcon,
  NotionIcon,
  RefreshIcon,
  iconSize,
} from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import { GRAMMAR_CATEGORIES, LAB_LEVELS } from "@/lib/grammar-lab/catalogue";
import type { LabHistoryItem } from "@/lib/grammar-lab/history";
import { normalizeTopicText } from "@/lib/grammar-topics";
import { grammarCategoryIcons } from "./grammar-marks";
import s from "./LabLibrary.module.css";

/** One concept across my lessons: its name, its meaning, and the lessons that teach it. */
type Concept = {
  key: string;
  name: string;
  description: string;
  lessons: LabHistoryItem[];
};

const ARTICLE = /^(?:le |la |les |l[’'])/i;
const conceptKey = (label: string) =>
  normalizeTopicText(label.split(" · ")[0].replace(ARTICLE, "")).trim();
const conceptName = (label: string) => {
  const bare = label.split(" · ")[0].replace(ARTICLE, "").trim();
  return bare.charAt(0).toLocaleUpperCase("fr") + bare.slice(1);
};

function collectConcepts(items: LabHistoryItem[]): Concept[] {
  const map = new Map<string, Concept>();
  for (const item of items)
    for (const c of item.concepts) {
      const key = conceptKey(c.label);
      if (!key) continue;
      const found = map.get(key);
      if (!found)
        map.set(key, { key, name: conceptName(c.label), description: c.description, lessons: [item] });
      else {
        if (!found.lessons.includes(item)) found.lessons.push(item);
        if (!found.description && c.description) found.description = c.description;
        if (conceptName(c.label).length < found.name.length) found.name = conceptName(c.label);
      }
    }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, "fr"));
}

/**
 * Where a saved lesson opens: Studio lessons (« studio:<id> ») in the Studio's viewer, original
 * lessons on their older page, lab lessons in the lab's reader.
 */
const lessonHref = (item: LabHistoryItem) =>
  item.format === "original"
    ? `/grammar/${encodeURIComponent(item.id)}`
    : item.id.startsWith("studio:")
      ? `/grammar?lesson=${encodeURIComponent(item.id.slice("studio:".length))}`
      : `/grammar-lab/${item.id}`;
const categoryName = (id: string) =>
  GRAMMAR_CATEGORIES.find((c) => c.id === id)?.shortTitle;
const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });

/**
 * « Mes leçons » as a place to look a concept up (12.11; the user picked the index over shelves):
 * every concept of my lessons A–Z, beside the lessons that teach the chosen one.
 */
export default function LabLibrary({
  items,
  ready,
  working,
  onRegenerate,
  onRemove,
}: {
  items: LabHistoryItem[];
  ready: boolean;
  working: Record<string, string>;
  onRegenerate: (item: LabHistoryItem) => void;
  onRemove: (item: LabHistoryItem) => void;
}) {
  const [query, setQuery] = useState(""),
    [level, setLevel] = useState("all"),
    [concept, setConcept] = useState("");
  const concepts = useMemo(() => collectConcepts(items), [items]);
  const key = normalizeTopicText(query.trim());
  const matches = (item: LabHistoryItem) =>
    (level === "all" || item.level === level) &&
    (!concept || item.concepts.some((c) => conceptKey(c.label) === concept)) &&
    (!key ||
      normalizeTopicText(
        `${item.title} ${item.topic} ${item.summary} ${item.concepts.map((c) => c.label).join(" ")}`,
      ).includes(key));
  const shown = items.filter(matches);
  const levels = LAB_LEVELS.filter((l) => items.some((i) => i.level === l));

  const actions = (item: LabHistoryItem) => (
    <ControlGroup className={s.actions} aria-label={`Actions pour ${item.title}`}>
      <ControlButton
        variant="icon"
        tooltip="Régénérer la leçon"
        aria-label={`Régénérer ${item.title}`}
        disabled={!ready || !!working[item.id]}
        onClick={() => onRegenerate(item)}
      >
        {working[item.id] === "regenerate" ? (
          <LoadingIcon size={iconSize.md} className="motion-turn" />
        ) : (
          <RefreshIcon size={iconSize.md} />
        )}
      </ControlButton>
      <ControlButton
        variant="icon"
        danger
        tooltip="Supprimer la leçon"
        aria-label={`Supprimer ${item.title}`}
        disabled={!!working[item.id]}
        onClick={() => onRemove(item)}
      >
        <DeleteIcon size={iconSize.md} />
      </ControlButton>
    </ControlGroup>
  );
  const levelTag = (l: string) => <span className={s.levelTag}>{l}</span>;
  const head = (
    <header className={s.head}>
      <RowMark icon={MyLessonsIcon} tone="grammar" size="lg" />
      <div className={s.headCopy}>
        <h2 id="lab-history-title" className={t.panelTitle}>
          Mes leçons <span className={s.count}>{items.length}</span>
        </h2>
        <p className={t.meta}>
          Retrouvez une notion, puis la leçon qui l’explique.
        </p>
      </div>
    </header>
  );
  const search = (
    <SearchField
      label="Rechercher dans mes leçons"
      className={s.search}
      value={query}
      onChange={(e) => setQuery(e.target.value)}
      placeholder="Une notion, un titre… (subjonctif, Y, accord…)"
    />
  );
  const empty = (
    <div className={s.empty}>
      <RowMark icon={NotionIcon} tone="grammar" size="lg" />
      <h3 className={s.emptyTitle}>
        {items.length ? "Aucune leçon pour cette recherche." : "Vos leçons prendront place ici."}
      </h3>
      <p className={t.meta}>
        {items.length
          ? "Essayez une autre notion ou un autre niveau."
          : "Choisissez une notion ou créez votre propre sujet pour commencer."}
      </p>
    </div>
  );

  // The index: every concept A–Z on the left, the lessons that teach the chosen one on the right.
  const listed = concepts.filter(
    (c) =>
      (level === "all" || c.lessons.some((i) => i.level === level)) &&
      (!key || normalizeTopicText(`${c.name} ${c.description}`).includes(key) || c.lessons.some(matches)),
  );
  const letters = [...new Set(listed.map((c) => normalizeTopicText(c.name).charAt(0).toUpperCase()))];
  const chosen = concepts.find((c) => c.key === concept);
  const lessons = chosen ? chosen.lessons.filter((i) => level === "all" || i.level === level) : shown;
  return (
    <Surface
      as="section"
      material="panel"
      padding="none"
      id="mes-lecons"
      className={`${s.panel} motion-enter`}
      style={{ "--motion-order": 2 } as CSSProperties}
      aria-labelledby="lab-history-title"
    >
      {head}
      <div className={s.bar}>
        {search}
        <Tabs
          label="Niveau des leçons"
          value={level}
          onChange={setLevel}
          size="row"
          items={[
            { id: "all", label: "Tous", icon: <LevelIcon size={iconSize.sm} aria-hidden="true" /> },
            ...levels.map((l) => ({ id: l, label: l })),
          ]}
        />
      </div>
      <div className={s.index}>
        <nav className={s.indexList} aria-label="Index des notions">
          <SurfaceButton
            className={s.indexItem}
            aria-pressed={!concept}
            onClick={() => setConcept("")}
          >
            <span className={s.indexName}>Toutes les leçons</span>
            <span className={s.indexCount}>{items.length}</span>
          </SurfaceButton>
          {letters.map((letter) => (
            <div key={letter} className={s.letter}>
              <span className={s.letterMark} aria-hidden="true">
                {letter}
              </span>
              <div className={s.letterItems}>
                {listed
                  .filter((c) => normalizeTopicText(c.name).charAt(0).toUpperCase() === letter)
                  .map((c) => (
                    <SurfaceButton
                      key={c.key}
                      className={s.indexItem}
                      aria-pressed={concept === c.key}
                      onClick={() => setConcept(c.key)}
                    >
                      <span className={s.indexName}>{c.name}</span>
                      <span className={s.indexCount}>{c.lessons.length}</span>
                    </SurfaceButton>
                  ))}
              </div>
            </div>
          ))}
          {!listed.length && <p className={`${t.meta} ${s.indexEmpty}`}>Aucune notion trouvée.</p>}
        </nav>
        <div className={s.detail} key={concept || "all"}>
          <div className={`${s.detailHead} motion-fade-in`}>
            <span className={t.label}>{chosen ? "Notion" : "Récentes"}</span>
            <h3 className={s.detailTitle}>{chosen ? chosen.name : "Toutes mes leçons"}</h3>
            {chosen?.description && <p className={s.detailText}>{chosen.description}</p>}
            <p className={t.meta}>
              {lessons.length} leçon{lessons.length > 1 ? "s" : ""}
              {chosen ? " l’expliquent" : ", de la plus récente à la plus ancienne"}
            </p>
          </div>
          <div className={s.rows}>
            {lessons.map((item, i) => {
              const Icon = grammarCategoryIcons[item.category];
              return (
                <article
                  key={item.id}
                  className={`${s.row} motion-enter`}
                  data-history-lesson={item.id}
                  style={{ "--motion-order": Math.min(i, 8) } as CSSProperties}
                >
                  <SurfaceButton href={lessonHref(item)} className={s.rowLink}>
                    <RowMark icon={Icon} tone="grammar" />
                    <span className={s.rowCopy}>
                      <span className={s.rowTitle}>{item.title}</span>
                      {item.summary && <span className={s.rowText}>{item.summary}</span>}
                      <span className={s.rowMeta}>
                        {levelTag(item.level)}
                        <DemoBadge kind="grammarLessons" id={item.id} />
                        <span>{categoryName(item.category)}</span>
                        {item.minutes && <span>{item.minutes} min</span>}
                        <span>{shortDate(item.updatedAt)}</span>
                        {item.format === "original" && (
                          <Badge
                            tone="warn"
                            icon={<RefreshIcon size={iconSize.xs} aria-hidden="true" />}
                            title="Ancienne présentation et anciennes règles de génération : régénérez-la pour la nouvelle leçon."
                          >
                            À régénérer · ancienne version
                          </Badge>
                        )}
                      </span>
                    </span>
                    <NextIcon size={iconSize.md} aria-hidden="true" className={s.rowGo} />
                  </SurfaceButton>
                  {actions(item)}
                </article>
              );
            })}
            {!lessons.length && empty}
          </div>
        </div>
      </div>
    </Surface>
  );
}
