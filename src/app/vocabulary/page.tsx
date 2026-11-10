import type { CSSProperties } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { vocabularySeriesSummaries } from "@/lib/server/vocabulary-series";
import DailyWords from "@/components/vocabulary/DailyWords";
import WordCard from "@/components/vocabulary/WordCard";
import { wordDetailsSchema, normalizeWord } from "@/lib/vocabulary";
import { searchVocabulary } from "@/lib/vocabulary-search";
import PageWash from "@/components/ui/PageWash";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import SkillMark from "@/components/ui/SkillMark";
import { RowMark } from "@/components/ui/SectionHeading";
import { ControlLink } from "@/components/ui/ControlButton";
import t from "@/components/ui/Type.module.css";
import {
  BackIcon,
  CloseIcon,
  DictionaryIcon,
  EssentialsIcon,
  ExpressionIcon,
  FrequencyIcon,
  GoIcon,
  RevisionIcon,
  SavedWordIcon,
  SearchIcon,
  SeriesIcon,
  WordIcon,
  iconSize,
} from "@/components/ui/icons";
import VocabularyLibraryTabs from "@/components/vocabulary/VocabularyLibraryTabs";
import v from "./Vocabulary.module.css";
import tile from "@/components/vocabulary/WordTileTrial.module.css";
import CardUpdates from "@/components/vocabulary/CardUpdates";
import CollectionPagination from "@/components/vocabulary/CollectionPagination";
import DictionaryControls from "@/components/vocabulary/DictionaryControls";
import DictionaryTable, {
  type DictionaryRow,
} from "@/components/vocabulary/DictionaryTable";
import {
  VOCABULARY_SORT_COLUMNS,
  sortVocabularyRows,
  type VocabularySortColumn,
} from "@/lib/vocabulary-table";
import DictionaryLookup from "@/components/vocabulary/DictionaryLookup";
import DictionaryLiveSync from "@/components/vocabulary/DictionaryLiveSync";
import FrequencyBrowser from "@/components/vocabulary/FrequencyBrowser";
import {
  PronunciationModeProvider,
} from "@/components/vocabulary/PronunciationToggle";
import ExerciseStudio from "@/components/vocabulary/ExerciseStudio";
import ExpressionsWorkspace from "@/components/vocabulary/ExpressionsWorkspace";
import EssentialsHub from "@/components/vocabulary/EssentialsHub";
import { FREQUENCY_WORDS } from "@/lib/frequency";
import {
  VOCABULARY_THEMES,
  vocabularyThemeMatches,
} from "@/lib/vocabulary-themes";

export const dynamic = "force-dynamic";

const order = (n: number) => ({ "--motion-order": n }) as CSSProperties;

function plain(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");
}

function seriesThemeKey(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("fr")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function distance(a: string, b: string) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const old = row[j];
      row[j] = Math.min(
        row[j] + 1,
        row[j - 1] + 1,
        prev + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      prev = old;
    }
  }
  return row[b.length];
}

export default async function Vocabulary({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    level?: string;
    status?: string;
    pos?: string;
    diff?: string;
    favorite?: string;
    list?: string;
    set?: string;
    pack?: string;
    mode?: string;
    view?: string;
    page?: string;
    open?: string;
    sort?: string;
    theme?: string;
    layout?: string;
    sortBy?: string;
    dir?: string;
    schedule?: string;
    stage?: string;
    instructions?: string;
    focus?: string;
    returnTo?: string;
    activityWords?: string;
  }>;
}) {
  const search = await searchParams;
  const activityWords = [
    ...new Map(
      (search.activityWords || "")
        .split("|")
        .map((word) => word.trim())
        .filter(Boolean)
        .map((word) => [normalizeWord(word), word]),
    ).values(),
  ];
  const activeMode = search.pack
    ? "daily"
    : ["daily", "dictionary", "shortcuts", "essentials"].includes(
          search.mode || "",
        )
      ? search.mode!
      : "dictionary";
  const activeView = search.view === "corpus" ? "corpus" : "collection";

  const [set, pack, seriesRecords] =
    activeMode === "daily"
      ? await Promise.all([
          search.set
            ? db.dailyWordSet.findUnique({ where: { id: search.set } })
            : Promise.resolve(null),
          search.pack
            ? db.vocabularyPack.findUnique({ where: { id: search.pack } })
            : Promise.resolve(null),
          db.dailyWordSet.findMany({
            orderBy: { createdAt: "desc" },
            select: {
              id: true,
              theme: true,
              createdAt: true,
              wordIdsJson: true,
            },
          }),
        ])
      : [null, null, []];
  if (search.schedule === "1" && search.theme) {
    const candidates = seriesRecords.filter((item) => {
      if (seriesThemeKey(item.theme) !== seriesThemeKey(search.theme!))
        return false;
      try {
        return JSON.parse(item.wordIdsJson).length > 0;
      } catch {
        return false;
      }
    });
    const ids = candidates.flatMap(
      (item) => JSON.parse(item.wordIdsJson) as string[],
    );
    const words = ids.length
      ? await db.vocabularyItem.findMany({
          where: { id: { in: ids } },
          select: { id: true, french: true, detailsJson: true },
        })
      : [];
    const categories: Record<string, string> = {
      nouns: "nom",
      verbs: "verbe",
      adjectives: "adjectif",
      adverbs: "adverbe",
      connectors: "locution",
      expressions: "locution",
    };
    const category = categories[search.focus || ""];
    const existing = candidates.find((item) => {
      const wordIds = JSON.parse(item.wordIdsJson) as string[];
      if (
        !activityWords.every((required) =>
          words.some(
            (word) =>
              wordIds.includes(word.id) &&
              normalizeWord(word.french) === normalizeWord(required),
          ),
        )
      )
        return false;
      return wordIds.some((id) =>
        words.some((word) => {
          if (word.id !== id) return false;
          if (!category) return true;
          try {
            return (
              JSON.parse(word.detailsJson || "{}").partOfSpeech === category
            );
          } catch {
            return false;
          }
        }),
      );
    });
    if (existing) {
      if (search.stage === "discovery")
        redirect(
          `/vocabulary?mode=daily&set=${encodeURIComponent(existing.id)}`,
        );
      redirect(
        `/flashcards?${new URLSearchParams({ mode: "vocabulary", series: existing.id, focus: search.instructions || "" })}`,
      );
    }
  }
  const series = await vocabularySeriesSummaries(seriesRecords);
  const selectedSeriesNumber = set
    ? series.find((item) => item.id === set.id)?.seriesNumber
    : undefined;
  const customLists =
    activeMode === "dictionary"
      ? await db.vocabularyList.findMany({
          orderBy: { name: "asc" },
          select: { id: true, name: true, _count: { select: { words: true } } },
        })
      : [];
  const savedVocabularyItems = await db.vocabularyItem.findMany({
    where: { saved: true },
    select: {
      id: true,
      french: true,
      english: true,
      definitionFrench: true,
      partOfSpeech: true,
      detailsJson: true,
    },
  });
  const vocabularyThemeCounts = Object.fromEntries(
    VOCABULARY_THEMES.map(({ id }) => [
      id,
      savedVocabularyItems.filter((word) => {
        try {
          const tags: unknown = JSON.parse(word.detailsJson || "{}").tags;
          return (
            Array.isArray(tags) &&
            tags.some(
              (tag) =>
                typeof tag === "string" && vocabularyThemeMatches(id, tag),
            )
          );
        } catch {
          return false;
        }
      }).length,
    ]),
  );

  let ids: string[] | undefined = set || pack ? [] : undefined;
  try {
    const savedIds: unknown = set
      ? JSON.parse(set.wordIdsJson)
      : pack
        ? JSON.parse(pack.wordIdsJson)
        : undefined;
    if (Array.isArray(savedIds))
      ids = savedIds.filter((id): id is string => typeof id === "string");
  } catch {
    ids = undefined;
  }
  const page = Math.max(1, parseInt(search.page || "1", 10) || 1);
  const pageSize = 36;
  const sort = ["newest", "oldest", "az", "za", "favorites"].includes(
    search.sort || "",
  )
    ? search.sort!
    : "newest";
  const layout = search.layout === "table" ? "table" : "cards";
  const customTableSort =
    layout === "table" &&
    VOCABULARY_SORT_COLUMNS.includes(search.sortBy as VocabularySortColumn)
      ? (search.sortBy as VocabularySortColumn)
      : undefined;
  const effectiveSortBy: VocabularySortColumn =
    customTableSort ||
    (sort === "az" || sort === "za"
      ? "french"
      : sort === "favorites"
        ? "favorite"
        : "createdAt");
  const tableDirection: "asc" | "desc" = customTableSort
    ? search.dir === "desc"
      ? "desc"
      : "asc"
    : sort === "oldest" || sort === "az"
      ? "asc"
      : "desc";
  const alphabetical = !customTableSort && (sort === "az" || sort === "za");
  const sortAll = alphabetical || !!customTableSort;

  const choices = (value?: string) => (value || "").split(",").filter(Boolean);
  const posFilters = choices(search.pos).filter((value) => value !== "all");
  const selectedThemes = VOCABULARY_THEMES.filter((item) =>
    choices(search.theme).includes(item.id),
  );
  const themeWordIds = selectedThemes.length
    ? savedVocabularyItems
        .filter((word) => {
          try {
            const tags: unknown = JSON.parse(word.detailsJson || "{}").tags;
            return (
              Array.isArray(tags) &&
              tags.some(
                (tag) =>
                  typeof tag === "string" &&
                  selectedThemes.some((theme) =>
                    vocabularyThemeMatches(theme.id, tag),
                  ),
              )
            );
          } catch {
            return false;
          }
        })
        .map((word) => word.id)
    : undefined;
  const customListWordIds = search.list
    ? (
        await db.vocabularyListWord.findMany({
          where: { listId: { in: choices(search.list) } },
          select: { wordId: true },
        })
      ).map((entry) => entry.wordId)
    : undefined;
  const idFilters = [ids, themeWordIds, customListWordIds].filter(
    (value): value is string[] => Array.isArray(value),
  );
  const filteredIds = idFilters.length
    ? idFilters
        .slice(1)
        .reduce(
          (current, value) => current.filter((id) => value.includes(id)),
          idFilters[0],
        )
    : undefined;

  const whereClause: any = {
    saved: true,
    ...(filteredIds ? { id: { in: filteredIds } } : {}),
    ...(search.level ? { cefrLevel: { in: choices(search.level) } } : {}),
    ...(posFilters.length ? { partOfSpeech: { in: posFilters } } : {}),
    ...(search.favorite === "1" ? { favorite: true } : {}),
    ...(search.favorite === "0" ? { favorite: false } : {}),
    ...(search.diff ? { difficulty: { in: choices(search.diff) } } : {}),
    ...(search.status
      ? {
          status: {
            in: choices(search.status)
              .map((value) => (value === "learned" ? "mastered" : value))
              .filter((value) =>
                ["to_learn", "learning", "mastered", "review"].includes(value),
              ),
          },
        }
      : {}),
    ...(search.q
      ? {
          AND: [
            {
              id: {
                in: searchVocabulary(search.q, savedVocabularyItems).map(
                  (word) => word.id,
                ),
              },
            },
          ],
        }
      : {}),
  };
  if (search.open) whereClause.id = search.open;

  const [
    fetchedWords,
    matchingCount,
    total,
    due,
    verbCount,
    adjCount,
    advCount,
    connCount,
    locutionCount,
    nounCount,
    matchingRows,
  ] = await Promise.all([
    db.vocabularyItem.findMany({
      where: whereClause,
      orderBy: [
        ...(sort === "favorites" ? [{ favorite: "desc" as const }] : []),
        { createdAt: sort === "oldest" ? "asc" : "desc" },
        { id: "asc" },
      ],
      take: ids || sortAll ? undefined : pageSize,
      skip: ids || sortAll ? undefined : (page - 1) * pageSize,
    }),
    db.vocabularyItem.count({ where: whereClause }),
    db.vocabularyItem.count({ where: { saved: true } }),
    db.vocabularyItem.count({
      where: { saved: true, nextReviewDate: { lte: new Date() } },
    }),
    db.vocabularyItem.count({ where: { saved: true, partOfSpeech: "verbe" } }),
    db.vocabularyItem.count({
      where: { saved: true, partOfSpeech: "adjectif" },
    }),
    db.vocabularyItem.count({
      where: { saved: true, partOfSpeech: "adverbe" },
    }),
    db.vocabularyItem.count({
      where: { saved: true, partOfSpeech: "connecteur" },
    }),
    db.vocabularyItem.count({
      where: { saved: true, partOfSpeech: "locution" },
    }),
    db.vocabularyItem.count({ where: { saved: true, partOfSpeech: "nom" } }),
    layout === "table"
      ? db.vocabularyItem.findMany({ where: whereClause, select: { id: true } })
      : Promise.resolve([]),
  ]);

  const collator = new Intl.Collator("fr", {
    sensitivity: "base",
    numeric: true,
  });
  const orderedWords = customTableSort
    ? sortVocabularyRows(fetchedWords, customTableSort, tableDirection)
    : alphabetical
      ? fetchedWords.sort(
          (a, b) =>
            (sort === "za" ? -1 : 1) * collator.compare(a.french, b.french) ||
            a.id.localeCompare(b.id),
        )
      : fetchedWords;
  const words =
    sortAll && !ids
      ? orderedWords.slice((page - 1) * pageSize, page * pageSize)
      : orderedWords;
  const collectionRows: DictionaryRow[] = words.map((word) => {
    let details = null;
    try {
      const parsed = wordDetailsSchema.safeParse(
        JSON.parse(word.detailsJson || "null"),
      );
      if (parsed.success) details = parsed.data;
    } catch {}
    return {
      id: word.id,
      french: word.french,
      english: word.english,
      definitionFrench: word.definitionFrench,
      grammarFrench: word.grammarFrench,
      cefrLevel: word.cefrLevel,
      partOfSpeech: word.partOfSpeech,
      notes: word.notes,
      contextSentence: word.contextSentence,
      repetitions: word.repetitions,
      learned: !!word.learnedAt || word.status === "mastered",
      status: word.status,
      difficulty: word.difficulty,
      favorite: word.favorite,
      details,
      createdAt: word.createdAt.toISOString(),
    };
  });

  const suggestions =
    search.q && words.length === 0
      ? (
          await db.vocabularyItem.findMany({
            where: { saved: true },
            select: { french: true, english: true },
            take: 500,
          })
        )
          .map((word) => ({
            ...word,
            score: Math.min(
              distance(plain(search.q!), plain(word.french)),
              distance(plain(search.q!), plain(word.english)),
            ),
          }))
          .sort((a, b) => a.score - b.score)
          .slice(0, 4)
      : [];

  function collectionHref(changes: Record<string, string | null> = {}) {
    const params = new URLSearchParams();
    params.set("mode", "dictionary");
    params.set("view", "collection");
    for (const key of [
      "q",
      "pos",
      "theme",
      "level",
      "status",
      "diff",
      "favorite",
      "list",
      "sort",
      "layout",
      "sortBy",
      "dir",
    ]) {
      const value =
        key in changes ? changes[key] : search[key as keyof typeof search];
      if (typeof value === "string" && value) params.set(key, value);
    }
    for (const [key, value] of Object.entries(changes)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    return `/vocabulary?${params.toString()}`;
  }

  const activityReturn = search.returnTo?.startsWith(
    "/flashcards?tab=activities",
  )
    ? search.returnTo
    : null;
  const seriesReturn = activityReturn || "/vocabulary?mode=daily";
  const selectedSeriesView =
    activeMode === "daily" && set ? (
      <div className="vocabulary-series-overlay" role="presentation">
        <section
          className="vocabulary-selected-series vocabulary-series-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="vocabulary-series-title"
        >
          <header>
            <div>
              <Link
                href={seriesReturn}
                scroll={false}
                className="vocabulary-series-back"
              >
                <BackIcon size={iconSize.sm} />{" "}
                {activityReturn ? "Retour à l’activité" : "Toutes les séries"}
              </Link>
              <span className="eyebrow">
                SÉRIE ENREGISTRÉE · SÉRIE N°{selectedSeriesNumber || 1}
              </span>
              <h2 id="vocabulary-series-title">
                {series.find((item) => item.id === set.id)?.title || set.theme}
              </h2>
              <p>
                Créée le{" "}
                {set.createdAt.toLocaleString("fr-FR", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}{" "}
                · {words.length} mots · niveaux attribués mot par mot. Ouvrez
                une fiche pour la consulter.
              </p>
            </div>
            <Link
              href={seriesReturn}
              scroll={false}
              className="vocabulary-series-close"
              aria-label="Fermer la série"
            >
              <CloseIcon size={iconSize.lg} />
            </Link>
            <div className="vocabulary-series-count">
              <SeriesIcon size={iconSize.md} />
              {words.length} mots
              {set && (
                <div className="series-count-refresh">
                  <CardUpdates
                    count={words.length}
                    seriesId={set.id}
                    iconOnly
                  />
                </div>
              )}
            </div>
          </header>
          <div className="word-grid dictionary-collection-grid">
            {words.map((w) => {
              let details = null;
              try {
                const parsed = wordDetailsSchema.safeParse(
                  JSON.parse(w.detailsJson || "null"),
                );
                if (parsed.success) details = parsed.data;
              } catch {}
              return (
                <WordCard
                  key={w.id}
                  word={{
                    id: w.id,
                    french: w.french,
                    english: w.english,
                    definitionFrench: w.definitionFrench,
                    grammarFrench: w.grammarFrench,
                    cefrLevel: w.cefrLevel,
                    partOfSpeech: w.partOfSpeech,
                    notes: w.notes,
                    contextSentence: w.contextSentence,
                    repetitions: w.repetitions,
                    learned: !!w.learnedAt || w.status === "mastered",
                    status: w.status,
                    difficulty: w.difficulty,
                    favorite: w.favorite,
                    details,
                  }}
                />
              );
            })}
          </div>
        </section>
      </div>
    ) : null;
  return (
    <div className={v.page} data-page="vocabulary" data-skill="vocabulary">
      <PageWash skill="vocabulary" />
      <header className={`${v.head} motion-enter`} style={order(0)}>
        <div className={v.headText}>
          <span className={v.headLabel}>
            <SkillMark skill="vocabulary" size="md" />
            <span className={t.label}>Les mots ouvrent des portes</span>
          </span>
          <h1 className={t.pageTitle}>Vocabulaire</h1>
          <p className={`${t.body} ${v.lede}`}>
            Découvrez, comprenez, utilisez et retenez les mots dans leur
            contexte authentique.
          </p>
        </div>
        <Surface
          as={SurfaceButton}
          {...({ href: "/flashcards" } as Record<string, string>)}
          material="panel"
          padding="none"
          className={`${v.review} motion-lift`}
          aria-label={`${due} mots à réviser`}
        >
          <RowMark icon={RevisionIcon} tone="vocabulary" size="lg" />
          <span className={v.reviewText}>
            <span className={v.reviewCount}>{due}</span>
            <span className={t.meta}>à réviser</span>
          </span>
          <span className={v.round} aria-hidden="true">
            <GoIcon size={iconSize.md} />
          </span>
        </Surface>
      </header>

      <nav
        className={v.destinations}
        aria-label="Espaces de vocabulaire"
      >
        {[
          {
            id: "dictionary",
            title: "Dictionnaire & Répertoire",
            text: "Vos mots, leurs nuances",
            Icon: DictionaryIcon,
          },
          {
            id: "daily",
            title: "Créer une série",
            text: "Un sujet, de nouvelles découvertes",
            Icon: SeriesIcon,
          },
          {
            id: "shortcuts",
            title: "Expressions",
            text: "Le français qui se parle",
            Icon: ExpressionIcon,
          },
          {
            id: "essentials",
            title: "Repères essentiels",
            text: "Les bases à portée de main",
            Icon: EssentialsIcon,
          },
        ].map(({ id, title, text, Icon }, index) => (
          <Surface
            as={SurfaceButton}
            {...({ href: `/vocabulary?mode=${id}` } as Record<string, string>)}
            key={id}
            material="panel"
            padding="none"
            tint={activeMode === id ? "vocabulary" : undefined}
            data-destination={id}
            aria-current={activeMode === id ? "page" : undefined}
            className={`${v.destination} motion-enter motion-lift`}
            style={order(index + 1)}
          >
            <RowMark icon={Icon} tone="vocabulary" size="lg" />
            <span className={v.destinationText}>
              <span className={v.destinationTitle}>{title}</span>
              <span className={t.meta}>{text}</span>
            </span>
          </Surface>
        ))}
      </nav>

      {/* MODE 1: DAILY WORDS */}
      {activeMode === "daily" && (
        <DailyWords
          series={series}
          themeCounts={vocabularyThemeCounts}
          activityDraft={
            activityWords.length
              ? {
                  theme: search.theme || "",
                  instructions: search.instructions || "",
                  words: activityWords,
                }
              : undefined
          }
        />
      )}
      {selectedSeriesView}
      {activeMode === "daily" && pack && (
        <section className="vocabulary-selected-series" id="serie-active">
          <header>
            <div>
              <Link href="/lessons" className="vocabulary-series-back">
                <BackIcon size={iconSize.sm} /> Mes leçons
              </Link>
              <span className="eyebrow">PARCOURS ENREGISTRÉ</span>
              <h2>{pack.title}</h2>
              <p>
                {words.length} mots · {pack.cefrLevel} · Retrouvez les fiches et
                entraînez-vous à partir de ce parcours.
              </p>
            </div>
            <span className="vocabulary-series-count">
              <SeriesIcon size={iconSize.md} />
              {words.length} mots
            </span>
          </header>
          <div className="word-grid dictionary-collection-grid">
            {words.map((w) => {
              let details = null;
              try {
                const parsed = wordDetailsSchema.safeParse(
                  JSON.parse(w.detailsJson || "null"),
                );
                if (parsed.success) details = parsed.data;
              } catch {}
              return (
                <WordCard
                  key={w.id}
                  word={{
                    id: w.id,
                    french: w.french,
                    english: w.english,
                    definitionFrench: w.definitionFrench,
                    grammarFrench: w.grammarFrench,
                    cefrLevel: w.cefrLevel,
                    partOfSpeech: w.partOfSpeech,
                    notes: w.notes,
                    contextSentence: w.contextSentence,
                    repetitions: w.repetitions,
                    learned: !!w.learnedAt || w.status === "mastered",
                    status: w.status,
                    difficulty: w.difficulty,
                    favorite: w.favorite,
                    details,
                  }}
                />
              );
            })}
          </div>
          <div className="vocabulary-series-practice">
            <div>
              <span className="eyebrow">PASSER À LA PRATIQUE</span>
              <h3>Utilisez ces mots en contexte</h3>
              <p>Générez un exercice IA à partir de ce parcours.</p>
            </div>
            <ExerciseStudio key={pack.id} initialSource="set" setId={pack.id} />
          </div>
        </section>
      )}
      {activeMode === "shortcuts" && <ExpressionsWorkspace />}
      {activeMode === "essentials" && <EssentialsHub />}

      {/* MODE 2: DICTIONARY & CORPUS REPERTOIRE */}
      {activeMode === "dictionary" && (
        <>
          <DictionaryLiveSync />
          <DictionaryLookup initialQuery={search.q || ""} />
          <section className={v.hub} aria-label="Dictionnaire et répertoire">
            <div className={v.hubIntro}>
              <h2 className={t.panelTitle}>
                {activeView === "collection"
                  ? "Vos mots enregistrés"
                  : "Le français fréquent"}
              </h2>
              <p className={`${t.meta} ${v.muted}`}>
                {activeView === "collection"
                  ? "Retrouvez vos fiches, explorez les mots par catégorie et reprenez votre apprentissage."
                  : "Explorez les mots les plus utiles et ajoutez ceux que vous souhaitez apprendre."}
              </p>
            </div>
            <VocabularyLibraryTabs
              view={activeView}
              total={total}
              frequent={FREQUENCY_WORDS.length}
            />
          </section>

          {/* VIEW A: CORPUS BROWSER */}
          {activeView === "corpus" && (
            <FrequencyBrowser
              savedWords={savedVocabularyItems.map(({ id, french }) => ({
                id,
                french,
              }))}
            />
          )}

          {/* VIEW B: PERSONAL COLLECTION WITH ADVANCED GRAMMAR & LIFECYCLE FILTERS */}
          {activeView === "collection" && (
            <section
              className={v.collection}
              aria-labelledby="dictionary-collection-title"
            >
              <PronunciationModeProvider>
                <header className={v.collectionHead}>
                  <div className={v.collectionTitle}>
                    <h3
                      id="dictionary-collection-title"
                      className={v.collectionName}
                    >
                      Vos fiches de vocabulaire
                    </h3>
                    <p className={`${t.meta} ${v.muted}`}>
                      Chaque mot enregistré, classé et prêt à revoir.
                    </p>
                  </div>
                  <CardUpdates count={matchingCount} />
                </header>

                <DictionaryControls
                  values={{
                    q: search.q || "",
                    pos: search.pos || "",
                    theme: search.theme || "",
                    list: search.list || "",
                    status: search.status || "",
                    level: search.level || "",
                    diff: search.diff || "",
                    favorite: search.favorite || "",
                    sort: customTableSort ? "custom" : sort,
                  }}
                  categories={[
                    { value: "verbe", label: "Verbes", count: verbCount },
                    { value: "nom", label: "Noms", count: nounCount },
                    { value: "adjectif", label: "Adjectifs", count: adjCount },
                    { value: "adverbe", label: "Adverbes", count: advCount },
                    {
                      value: "connecteur",
                      label: "Connecteurs",
                      count: connCount,
                    },
                    {
                      value: "locution",
                      label: "Locutions",
                      count: locutionCount,
                    },
                  ]}
                  themes={VOCABULARY_THEMES.map(({ id, label }) => ({
                    value: id,
                    label,
                    count: vocabularyThemeCounts[id] || 0,
                  }))}
                  lists={customLists.map((list) => ({
                    value: list.id,
                    label: list.name,
                    count: list._count.words,
                  }))}
                />
                {/* Search Suggestions */}
                {!!suggestions.length && (
                  <Surface
                    as="div"
                    material="panel"
                    padding="none"
                    className={v.suggestions}
                  >
                    <span className={v.suggestionsText}>
                      <RowMark icon={SearchIcon} tone="vocabulary" />
                      <span className={v.stack}>
                        <span className={t.label}>Vouliez-vous dire…</span>
                        <span className={`${t.meta} ${v.muted}`}>
                          Des mots proches dans votre collection.
                        </span>
                      </span>
                    </span>
                    <span className={v.suggestionLinks}>
                      {suggestions.map((item) => (
                        <ControlLink
                          key={item.french}
                          size="row"
                          variant="secondary"
                          icon={<WordIcon size={iconSize.sm} />}
                          href={`/vocabulary?mode=dictionary&q=${encodeURIComponent(item.french)}`}
                        >
                          <span lang="fr">{item.french}</span>
                          <span className={v.suggestionEnglish} lang="en">
                            {item.english}
                          </span>
                        </ControlLink>
                      ))}
                    </span>
                  </Surface>
                )}

                {matchingCount > pageSize && !ids && (
                  <CollectionPagination
                    position="top"
                    page={page}
                    totalPages={Math.ceil(matchingCount / pageSize)}
                    count={matchingCount}
                    baseHref={collectionHref({ page: null })}
                  />
                )}
                {/* Word Grid */}
                {layout === "table" ? (
                  <DictionaryTable
                    rows={collectionRows}
                    matchingIds={matchingRows.map((word) => word.id)}
                    sortBy={effectiveSortBy}
                    direction={tableDirection}
                    activeListId={
                      search.list?.includes(",") ? undefined : search.list
                    }
                    selectionScope={JSON.stringify([
                      search.q,
                      search.pos,
                      search.theme,
                      search.level,
                      search.status,
                      search.diff,
                      search.favorite,
                      search.list,
                    ])}
                    lists={customLists.map((list) => ({
                      id: list.id,
                      name: list.name,
                    }))}
                  />
                ) : (
                  <div
                    className={`word-grid dictionary-collection-grid ${v.grid} ${tile.tiles}`}
                  >
                    {collectionRows.map((word, index) => (
                      <div
                        key={word.id}
                        className={`${v.gridItem} motion-enter`}
                        style={order(Math.min(index, 8))}
                      >
                        <WordCard
                          initialOpen={search.open === word.id}
                          word={word}
                        />
                      </div>
                    ))}
                  </div>
                )}

                {/* Pagination */}
                {matchingCount > pageSize && !ids && (
                  <CollectionPagination
                    page={page}
                    totalPages={Math.ceil(matchingCount / pageSize)}
                    count={matchingCount}
                    baseHref={collectionHref({ page: null })}
                  />
                )}

                {/* Empty state */}
                {!words.length && (
                  <Surface
                    as="div"
                    material="panel"
                    padding="none"
                    className={v.empty}
                  >
                    <RowMark icon={SavedWordIcon} tone="vocabulary" size="lg" />
                    <h3 className={v.emptyTitle}>
                      {search.q
                        ? "Aucun mot de votre collection ne correspond à cette recherche."
                        : total
                          ? "Aucun mot ne correspond à ces filtres."
                          : "Votre collection attend ses premiers mots."}
                    </h3>
                    <p className={`${t.meta} ${v.muted}`}>
                      Explorez le répertoire de mots fréquents ou créez une
                      nouvelle série thématique.
                    </p>
                    <span className={v.emptyActions}>
                      <ControlLink
                        href="/vocabulary?mode=dictionary&view=corpus"
                        size="row"
                        variant="secondary"
                        icon={<FrequencyIcon size={iconSize.md} />}
                      >
                        Explorer le répertoire fréquent
                      </ControlLink>
                      <ControlLink
                        href="/vocabulary?mode=daily"
                        size="row"
                        variant="secondary"
                        icon={<SeriesIcon size={iconSize.md} />}
                      >
                        Créer une série
                      </ControlLink>
                    </span>
                  </Surface>
                )}
              </PronunciationModeProvider>
            </section>
          )}
        </>
      )}
    </div>
  );
}
