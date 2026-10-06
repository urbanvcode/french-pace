import Link from "next/link";
import { db } from "@/lib/db";
import DailyWords from "@/components/vocabulary/DailyWords";
import WordCard from "@/components/vocabulary/WordCard";
import { wordDetailsSchema } from "@/lib/vocabulary";
import ModeSelector from "@/components/ModeSelector";
import {
  ArrowLeft,
  ArrowDownAZ,
  ArrowUpAZ,
  CalendarArrowDown,
  CalendarArrowUp,
  ArrowDownUp,
  BookOpen,
  BrainCircuit,
  LibraryBig,
  Search,
  Sparkles,
  WandSparkles,
  Layers,
  Compass,
  Bookmark,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Star,
  Check,
  Filter,
  Lightbulb,
  X,
} from "lucide-react";
import DictionaryLookup from "@/components/vocabulary/DictionaryLookup";
import DictionaryLiveSync from "@/components/vocabulary/DictionaryLiveSync";
import FrequencyBrowser from "@/components/vocabulary/FrequencyBrowser";
import {
  PronunciationModeControl,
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
  }>;
}) {
  const search = await searchParams;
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
  const series = seriesRecords.map((item) => ({
    id: item.id,
    theme: item.theme,
    createdAt: item.createdAt.toISOString(),
    seriesNumber: (() => {
      const sameTheme = seriesRecords.filter(
        (candidate) =>
          seriesThemeKey(candidate.theme) === seriesThemeKey(item.theme),
      );
      return (
        sameTheme.length -
        sameTheme.findIndex((candidate) => candidate.id === item.id)
      );
    })(),
    wordCount: (() => {
      try {
        return (JSON.parse(item.wordIdsJson) as string[]).length;
      } catch {
        return 0;
      }
    })(),
  }));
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
    select: { id: true, french: true, detailsJson: true },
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
  const alphabetical = sort === "az" || sort === "za";

  const posFilter = search.pos && search.pos !== "all" ? search.pos : undefined;
  const selectedTheme = VOCABULARY_THEMES.find(
    (item) => item.id === search.theme,
  );
  const themeWordIds = selectedTheme
    ? savedVocabularyItems
        .filter((word) => {
          try {
            const tags: unknown = JSON.parse(word.detailsJson || "{}").tags;
            return (
              Array.isArray(tags) &&
              tags.some(
                (tag) =>
                  typeof tag === "string" &&
                  vocabularyThemeMatches(selectedTheme.id, tag),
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
          where: { listId: search.list },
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
    ...(search.level ? { cefrLevel: search.level } : {}),
    ...(posFilter ? { partOfSpeech: posFilter } : {}),
    ...(search.favorite === "1" ? { favorite: true } : {}),
    ...(search.favorite === "0" ? { favorite: false } : {}),
    ...(search.diff ? { difficulty: search.diff } : {}),
    ...(search.status === "mastered" || search.status === "learned"
      ? { status: "mastered" }
      : search.status === "to_learn"
        ? { status: "to_learn" }
        : search.status === "review"
          ? { status: "review" }
          : search.status === "learning"
            ? { status: "learning" }
            : {}),
    ...(search.q
      ? {
          OR: [
            { french: { contains: search.q } },
            { english: { contains: search.q } },
            { definitionFrench: { contains: search.q } },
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
  ] = await Promise.all([
    db.vocabularyItem.findMany({
      where: whereClause,
      orderBy: [
        ...(sort === "favorites" ? [{ favorite: "desc" as const }] : []),
        { createdAt: sort === "oldest" ? "asc" : "desc" },
        { id: "asc" },
      ],
      take: ids || alphabetical ? undefined : pageSize,
      skip: ids || alphabetical ? undefined : (page - 1) * pageSize,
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
  ]);

  const collator = new Intl.Collator("fr", {
    sensitivity: "base",
    numeric: true,
  });
  const orderedWords = alphabetical
    ? fetchedWords.sort(
        (a, b) =>
          (sort === "za" ? -1 : 1) * collator.compare(a.french, b.french) ||
          a.id.localeCompare(b.id),
      )
    : fetchedWords;
  const words =
    alphabetical && !ids
      ? orderedWords.slice((page - 1) * pageSize, page * pageSize)
      : orderedWords;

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

  return (
    <>
      <div className="page-heading row between align-center">
        <div>
          <span className="eyebrow">LES MOTS QUI RESTENT</span>
          <h1>Vocabulaire</h1>
          <p className="muted">
            Découvrez, comprenez, utilisez et retenez les mots dans leur
            contexte authentique.
          </p>
        </div>
        <Link href="/flashcards" className="button">
          {due} à réviser →
        </Link>
      </div>

      {/* Modern 3-Mode Selector */}
      <ModeSelector
        basePath="/vocabulary"
        active={activeMode}
        modes={[
          {
            id: "dictionary",
            title: "Dictionnaire & Répertoire",
            text: "Recherche, collection et 5 000 mots fréquents",
            icon: LibraryBig,
            badge: "Essentiel",
          },
          {
            id: "daily",
            title: "Créer une série",
            text: "Des mots utiles, avec leur niveau individuel",
            icon: BrainCircuit,
          },
          {
            id: "shortcuts",
            title: "Expressions",
            text: "Phrases utiles et pratique en situation",
            icon: Lightbulb,
          },
          {
            id: "essentials",
            title: "Repères essentiels",
            text: "Nombres, espace et notions pratiques",
            icon: Compass,
          },
        ]}
      />

      {/* MODE 1: DAILY WORDS */}
      {activeMode === "daily" && (
        <DailyWords series={series} themeCounts={vocabularyThemeCounts} />
      )}
      {activeMode === "daily" && set && (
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
                  href="/vocabulary?mode=daily"
                  scroll={false}
                  className="vocabulary-series-back"
                >
                  <ArrowLeft size={14} /> Toutes les séries
                </Link>
                <span className="eyebrow">
                  SÉRIE ENREGISTRÉE · SÉRIE N°{selectedSeriesNumber || 1}
                </span>
                <h2 id="vocabulary-series-title">{set.theme}</h2>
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
                href="/vocabulary?mode=daily"
                scroll={false}
                className="vocabulary-series-close"
                aria-label="Fermer la série"
              >
                <X size={19} />
              </Link>
              <span className="vocabulary-series-count">
                <Layers size={16} />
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
          </section>
        </div>
      )}
      {activeMode === "daily" && pack && (
        <section className="vocabulary-selected-series" id="serie-active">
          <header>
            <div>
              <Link href="/lessons" className="vocabulary-series-back">
                <ArrowLeft size={14} /> Mes leçons
              </Link>
              <span className="eyebrow">PARCOURS ENREGISTRÉ</span>
              <h2>{pack.title}</h2>
              <p>
                {words.length} mots · {pack.cefrLevel} · Retrouvez les fiches et
                entraînez-vous à partir de ce parcours.
              </p>
            </div>
            <span className="vocabulary-series-count">
              <Layers size={16} />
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
          <section
            className="dictionary-hub-nav"
            aria-label="Dictionnaire et répertoire"
          >
            <div className="dictionary-hub-intro">
              <span className="eyebrow">VOTRE ESPACE DE VOCABULAIRE</span>
              <h2>
                {activeView === "collection"
                  ? "Vos mots enregistrés"
                  : "Le français fréquent"}
              </h2>
              <p>
                {activeView === "collection"
                  ? "Retrouvez vos fiches, explorez les mots par catégorie et reprenez votre apprentissage."
                  : "Explorez les mots les plus utiles et ajoutez ceux que vous souhaitez apprendre."}
              </p>
            </div>
            <div className="dictionary-hub-actions">
              <nav
                className="dictionary-hub-tabs"
                aria-label="Choisir une bibliothèque"
              >
                <Link
                  href="/vocabulary?mode=dictionary&view=collection"
                  className={activeView === "collection" ? "active" : ""}
                >
                  <Layers size={16} />
                  <span>Ma collection</span>
                  <b>{total}</b>
                </Link>
                <Link
                  href="/vocabulary?mode=dictionary&view=corpus"
                  className={activeView === "corpus" ? "active" : ""}
                >
                  <Compass size={16} />
                  <span>Répertoire fréquent</span>
                  <b>{FREQUENCY_WORDS.length.toLocaleString("fr-FR")}</b>
                </Link>
              </nav>
              {activeView === "collection" && (
                <a href="/api/anki" className="dictionary-export">
                  <Bookmark size={15} />
                  Exporter
                </a>
              )}
            </div>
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
              className="dictionary-collection"
              aria-labelledby="dictionary-collection-title"
            >
              <PronunciationModeProvider>
                <header className="dictionary-collection-heading">
                  <div>
                    <span className="eyebrow">MA COLLECTION</span>
                    <h2 id="dictionary-collection-title">
                      Vos fiches de vocabulaire
                    </h2>
                    <p>Chaque mot enregistré, classé et prêt à revoir.</p>
                  </div>
                  <span className="dictionary-result-count">
                    <BookOpen size={16} />
                    {matchingCount} {matchingCount === 1 ? "fiche" : "fiches"}
                  </span>
                </header>

                <div className="dictionary-collection-tools">
                  <div className="dictionary-filter-label">
                    <span>Par catégorie</span>
                    <small>Filtrez vos fiches sans quitter la page.</small>
                  </div>
                  <div
                    className="dictionary-category-chips"
                    role="group"
                    aria-label="Filtrer par catégorie"
                  >
                    {[
                      { id: "all", label: "Tous les mots", count: total },
                      { id: "verbe", label: "Verbes", count: verbCount },
                      { id: "nom", label: "Noms", count: nounCount },
                      { id: "adjectif", label: "Adjectifs", count: adjCount },
                      { id: "adverbe", label: "Adverbes", count: advCount },
                      {
                        id: "connecteur",
                        label: "Connecteurs",
                        count: connCount,
                      },
                      {
                        id: "locution",
                        label: "Locutions",
                        count: locutionCount,
                      },
                    ].map((cat) => {
                      const isActive =
                        (!search.pos && cat.id === "all") ||
                        search.pos === cat.id;
                      return (
                        <Link
                          key={cat.id}
                          href={collectionHref({
                            pos: cat.id === "all" ? null : cat.id,
                            page: null,
                          })}
                          className={`dictionary-category-chip ${isActive ? "active" : ""}`}
                          aria-current={isActive ? "page" : undefined}
                        >
                          <span>{cat.label}</span>
                          <b>{cat.count}</b>
                        </Link>
                      );
                    })}
                  </div>

                  <div className="dictionary-theme-filter">
                    <div className="dictionary-filter-label">
                      <span>Par thème</span>
                      <small>Retrouvez les mots par grands sujets.</small>
                    </div>
                    <nav
                      className="dictionary-theme-chips"
                      aria-label="Filtrer par thème"
                    >
                      <Link
                        href={collectionHref({ theme: null, page: null })}
                        className={`dictionary-theme-chip ${!selectedTheme ? "active" : ""}`}
                        aria-current={!selectedTheme ? "page" : undefined}
                      >
                        <span>Tous les thèmes</span>
                        <b>{total}</b>
                      </Link>
                      {VOCABULARY_THEMES.map(({ id, label }) => {
                        const isActive = search.theme === id;
                        return (
                          <Link
                            key={id}
                            href={collectionHref({ theme: id, page: null })}
                            className={`dictionary-theme-chip ${isActive ? "active" : ""}`}
                            aria-current={isActive ? "page" : undefined}
                          >
                            <span>{label}</span>
                            <b>{vocabularyThemeCounts[id] || 0}</b>
                          </Link>
                        );
                      })}
                    </nav>
                  </div>
                  {!!customLists.length && (
                    <div className="dictionary-theme-filter dictionary-list-filter">
                      <div className="dictionary-filter-label">
                        <span>Par liste personnelle</span>
                        <small>Affichez les mots d’une de vos listes.</small>
                      </div>
                      <nav
                        className="dictionary-theme-chips"
                        aria-label="Filtrer par liste personnelle"
                      >
                        <Link
                          href={collectionHref({ list: null, page: null })}
                          className={`dictionary-theme-chip ${!search.list ? "active" : ""}`}
                          aria-current={!search.list ? "page" : undefined}
                        >
                          <span>Toutes les fiches</span>
                          <b>{total}</b>
                        </Link>
                        {customLists.map((list) => (
                          <Link
                            key={list.id}
                            href={collectionHref({ list: list.id, page: null })}
                            className={`dictionary-theme-chip ${search.list === list.id ? "active" : ""}`}
                            aria-current={
                              search.list === list.id ? "page" : undefined
                            }
                          >
                            <span>{list.name}</span>
                            <b>{list._count.words}</b>
                          </Link>
                        ))}
                      </nav>
                    </div>
                  )}

                  <div
                    className="dictionary-status-row"
                    role="group"
                    aria-label="Filtrer par progression"
                  >
                    <span>Progression</span>
                    {[
                      { id: "all", label: "Tout" },
                      { id: "to_learn", label: "À apprendre" },
                      { id: "learning", label: "En cours" },
                      { id: "mastered", label: "Acquis" },
                      { id: "review", label: "À réviser" },
                    ].map((filter) => {
                      const value = filter.id === "all" ? null : filter.id;
                      const isActive = (search.status || "all") === filter.id;
                      return (
                        <Link
                          key={filter.id}
                          href={collectionHref({ status: value, page: null })}
                          className={isActive ? "active" : ""}
                          aria-current={isActive ? "page" : undefined}
                        >
                          {filter.label}
                        </Link>
                      );
                    })}
                    <PronunciationModeControl />
                    <details className="dictionary-more-filters">
                      <summary>
                        <Filter size={14} />
                        Plus de filtres
                      </summary>
                      <form
                        action="/vocabulary"
                        method="get"
                        className="dictionary-advanced-filters"
                      >
                        <input type="hidden" name="mode" value="dictionary" />
                        <input type="hidden" name="view" value="collection" />
                        <input type="hidden" name="sort" value={sort} />
                        {search.q && (
                          <input type="hidden" name="q" value={search.q} />
                        )}
                        {search.pos && (
                          <input type="hidden" name="pos" value={search.pos} />
                        )}
                        {search.theme && (
                          <input
                            type="hidden"
                            name="theme"
                            value={search.theme}
                          />
                        )}
                        <fieldset className="dictionary-filter-choice">
                          <legend>Niveau</legend>
                          <div>
                            {[
                              { value: "", label: "Tous" },
                              ...["A1", "A2", "B1", "B2", "C1", "C2"].map(
                                (level) => ({ value: level, label: level }),
                              ),
                            ].map((option) => (
                              <label
                                key={option.label}
                                className="dictionary-filter-toggle"
                              >
                                <input
                                  type="radio"
                                  name="level"
                                  value={option.value}
                                  defaultChecked={
                                    (search.level || "") === option.value
                                  }
                                />
                                <span>{option.label}</span>
                              </label>
                            ))}
                          </div>
                        </fieldset>
                        <fieldset className="dictionary-filter-choice">
                          <legend>Difficulté</legend>
                          <div>
                            {[
                              { value: "", label: "Toutes" },
                              { value: "easy", label: "Facile" },
                              { value: "medium", label: "Moyenne" },
                              { value: "hard", label: "Difficile" },
                            ].map((option) => (
                              <label
                                key={option.value || "all"}
                                className="dictionary-filter-toggle"
                              >
                                <input
                                  type="radio"
                                  name="diff"
                                  value={option.value}
                                  defaultChecked={
                                    (search.diff || "") === option.value
                                  }
                                />
                                <span>{option.label}</span>
                              </label>
                            ))}
                          </div>
                        </fieldset>
                        <fieldset className="dictionary-filter-choice">
                          <legend>Favoris</legend>
                          <div>
                            {[
                              { value: "", label: "Tous" },
                              { value: "1", label: "Favoris" },
                              { value: "0", label: "Sans favoris" },
                            ].map((option) => (
                              <label
                                key={option.value || "all"}
                                className="dictionary-filter-toggle"
                              >
                                <input
                                  type="radio"
                                  name="favorite"
                                  value={option.value}
                                  defaultChecked={
                                    (search.favorite || "") === option.value
                                  }
                                />
                                <span>{option.label}</span>
                              </label>
                            ))}
                          </div>
                        </fieldset>
                        {search.status && (
                          <input
                            type="hidden"
                            name="status"
                            value={search.status}
                          />
                        )}
                        {search.list && (
                          <input
                            type="hidden"
                            name="list"
                            value={search.list}
                          />
                        )}
                        <button className="button small" type="submit">
                          <Filter size={13} />
                          Appliquer
                        </button>
                      </form>
                    </details>
                  </div>
                  <nav
                    className="collection-sort"
                    aria-label="Trier les fiches"
                  >
                    <span className="collection-sort-label">
                      <ArrowDownUp size={14} /> TRIER PAR
                    </span>
                    <div>
                      {[
                        {
                          id: "newest",
                          label: "Plus récents",
                          icon: CalendarArrowDown,
                        },
                        {
                          id: "oldest",
                          label: "Plus anciens",
                          icon: CalendarArrowUp,
                        },
                        { id: "az", label: "A → Z", icon: ArrowDownAZ },
                        { id: "za", label: "Z → A", icon: ArrowUpAZ },
                        {
                          id: "favorites",
                          label: "Favoris d’abord",
                          icon: Star,
                        },
                      ].map(({ id, label, icon: Icon }) => (
                        <Link
                          key={id}
                          href={collectionHref({ sort: id, page: null })}
                          scroll={false}
                          className={sort === id ? "active" : ""}
                          aria-current={sort === id ? "true" : undefined}
                        >
                          <Icon size={16} />
                          <span>{label}</span>
                        </Link>
                      ))}
                    </div>
                  </nav>
                  {search.q && (
                    <div className="dictionary-live-query">
                      <Search size={15} />
                      <span>
                        Votre recherche filtre aussi cette collection :{" "}
                        <b>« {search.q} »</b>
                      </span>
                      <span className="dictionary-live-count">
                        {matchingCount} résultat{matchingCount === 1 ? "" : "s"}
                      </span>
                      <Link href={collectionHref({ q: null, page: null })}>
                        Effacer
                      </Link>
                    </div>
                  )}
                </div>

                {/* Search Suggestions */}
                {!!suggestions.length && (
                  <div className="search-suggestions">
                    <WandSparkles size={17} />
                    <span>
                      <b>Vouliez-vous dire…</b>
                      <small>
                        FrenchPrep a trouvé des mots proches dans votre
                        collection.
                      </small>
                    </span>
                    {suggestions.map((item) => (
                      <Link
                        key={item.french}
                        href={`/vocabulary?mode=dictionary&q=${encodeURIComponent(item.french)}`}
                      >
                        {item.french}
                        <small>{item.english}</small>
                      </Link>
                    ))}
                  </div>
                )}

                {/* Word Grid */}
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
                        initialOpen={search.open === w.id}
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

                {/* Pagination */}
                {matchingCount > pageSize && !ids && (
                  <div
                    className="row between align-center"
                    style={{
                      marginTop: 24,
                      padding: "12px 18px",
                      border: "1px solid var(--border, #e2e8f0)",
                      borderRadius: 12,
                      background: "white",
                    }}
                  >
                    <span className="small muted">
                      Page {page} sur {Math.ceil(matchingCount / pageSize)} ·{" "}
                      {matchingCount} mots
                    </span>
                    <div className="row gap-xs">
                      {page > 1 && (
                        <Link
                          href={collectionHref({ page: String(page - 1) })}
                          className="button small"
                        >
                          ← Précédent
                        </Link>
                      )}
                      {page * pageSize < matchingCount && (
                        <Link
                          href={collectionHref({ page: String(page + 1) })}
                          className="button small primary"
                        >
                          Suivant →
                        </Link>
                      )}
                    </div>
                  </div>
                )}

                {/* Empty state */}
                {!words.length && (
                  <div
                    className="empty"
                    style={{ textAlign: "center", padding: "2.5rem 1rem" }}
                  >
                    <Bookmark
                      size={32}
                      className="muted"
                      style={{ margin: "0 auto 0.75rem" }}
                    />
                    <h3>
                      {search.q
                        ? "Aucun mot de votre collection ne correspond à cette recherche."
                        : total
                          ? "Aucun mot ne correspond à ces filtres."
                          : "Votre collection attend ses premiers mots."}
                    </h3>
                    <p
                      className="muted small"
                      style={{ maxWidth: 450, margin: "0.25rem auto 1rem" }}
                    >
                      Explorez le répertoire de mots fréquents ci-dessus ou
                      générez une nouvelle série thématique du jour.
                    </p>
                    <div className="row gap-xs justify-center">
                      <Link
                        href="/vocabulary?mode=dictionary&view=corpus"
                        className="button primary"
                      >
                        Explorer le répertoire fréquent →
                      </Link>
                      <Link href="/vocabulary?mode=daily" className="button">
                        Créer les mots du jour
                      </Link>
                    </div>
                  </div>
                )}
              </PronunciationModeProvider>
            </section>
          )}
        </>
      )}
    </>
  );
}
