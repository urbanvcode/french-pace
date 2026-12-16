// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import Link from "next/link";
import PageWash from "@/components/ui/PageWash";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";

import GrammarLessonActions from "@/components/grammar/GrammarLessonActions";
import { generatedGrammarSchema } from "@/lib/generated-content";
import {
  CATEGORY_TYPES,
  GRAMMAR_CATEGORIES,
  GRAMMAR_TOPICS,
  GrammarCategory,
  getCategoryFromLessonType,
} from "@/lib/grammar-topics";
import {
  BookOpenCheck,
  Eye,
  GraduationCap,
  Layers,
  Search,
} from "lucide-react";
import { DurationIcon } from "@/components/ui/icons";
import SurfaceButton from "@/components/ui/SurfaceButton";

export const dynamic = "force-dynamic";

const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
const PAGE_SIZE = 20;

function parseTags(tagsJson: string) {
  try {
    const tags: unknown = JSON.parse(tagsJson);
    return Array.isArray(tags)
      ? tags.filter((tag): tag is string => typeof tag === "string")
      : [];
  } catch {
    return [];
  }
}

function questionCount(questionsJson: string, fallback: number) {
  try {
    const questions: unknown = JSON.parse(questionsJson);
    return Array.isArray(questions) ? questions.length : fallback;
  } catch {
    return fallback;
  }
}

function historyHref(
  level: string | undefined,
  category: string | undefined,
  query: string | undefined,
  page?: number,
) {
  const params = new URLSearchParams();
  if (level) params.set("level", level);
  if (category) params.set("category", category);
  if (query) params.set("q", query);
  if (page && page > 1) params.set("p", String(page));
  const suffix = params.toString();
  return suffix
    ? `/grammar/legacy?${suffix}#lecons-enregistrees`
    : "/grammar/legacy#lecons-enregistrees";
}

export default async function Grammar({
  searchParams,
}: {
  searchParams: Promise<{
    level?: string;
    category?: string;
    q?: string;
    topic?: string;
    practiceFocus?: string;
    stage?: string;
    p?: string;
    new?: string;
    focus?: string;
  }>;
}) {
  const search = await searchParams;
  const activeLevel = LEVELS.includes(search.level || "")
    ? search.level
    : undefined;
  const activeCategory = GRAMMAR_CATEGORIES.some(
    (c) => c.id === search.category,
  )
    ? (search.category as GrammarCategory)
    : undefined;
  const query = search.q?.trim() || undefined;

  // Build combined filter conditions (Level + Category + Query)
  const andConditions: any[] = [];
  if (activeLevel) {
    andConditions.push({ level: activeLevel });
  }
  if (query) {
    andConditions.push({
      OR: [
        { titleFrench: { contains: query } },
        { concept: { contains: query } },
      ],
    });
  }
  if (activeCategory) {
    const types = CATEGORY_TYPES[activeCategory] || [];
    const catMeta = GRAMMAR_CATEGORIES.find((c) => c.id === activeCategory);
    andConditions.push({
      OR: [
        ...types.map((t) => ({
          lessonJson: { contains: `"lessonType":"${t}"` },
        })),
        { lessonJson: { contains: `"category":"${activeCategory}"` } },
        ...(catMeta
          ? [{ lessonJson: { contains: `"category":"${catMeta.title}"` } }]
          : []),
      ],
    });
  }

  const lessonWhere = andConditions.length > 0 ? { AND: andConditions } : {};

  const [filteredCount, totalLessons, totalSessions, topicLessons] =
    await Promise.all([
      db.grammarLesson.count({ where: lessonWhere }),
      db.grammarLesson.count(),
      db.practiceSession.count({
        where: { kind: "grammar", answers: { some: {} } },
      }),
      db.grammarLesson.findMany({
        select: { id: true, concept: true, titleFrench: true, level: true },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      }),
    ]);

  if (search.topic && search.stage && !search.new) {
    const topic = GRAMMAR_TOPICS.find((item) => item.id === search.topic);
    const key = (value: string) =>
      value
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .toLocaleLowerCase("fr")
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim();
    const existing =
      topic &&
      topicLessons.find((lesson) =>
        [topic.title, topic.concept].some((value) =>
          [lesson.concept, lesson.titleFrench].some(
            (text) => key(value) === key(text),
          ),
        ),
      );
    if (existing) {
      if (search.stage === "discovery")
        redirect(`/grammar/${encodeURIComponent(existing.id)}`);
      redirect(
        `/flashcards?${new URLSearchParams({ mode: "grammar", topic: topic!.id, focus: search.practiceFocus || "" })}`,
      );
    }
  }
  const pageCount = Math.max(1, Math.ceil(filteredCount / PAGE_SIZE));
  const requestedPage = Number.parseInt(search.p || "1", 10);
  const currentPage = Number.isFinite(requestedPage)
    ? Math.max(1, Math.min(pageCount, requestedPage))
    : 1;

  const pageLessons = await db.grammarLesson.findMany({
    where: lessonWhere,
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    skip: (currentPage - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  });
  const focusedLesson = search.focus
    ? await db.grammarLesson.findUnique({ where: { id: search.focus } })
    : null;
  const lessons =
    focusedLesson &&
    !pageLessons.some((lesson) => lesson.id === focusedLesson.id)
      ? [focusedLesson, ...pageLessons]
      : pageLessons;

  const latestSessions = await Promise.all(
    lessons.map(async (lesson) => {
      const session = await db.practiceSession.findFirst({
        where: { kind: "grammar", reference: lesson.id, answers: { some: {} } },
        include: { answers: true },
        orderBy: { createdAt: "desc" },
      });
      return { lessonId: lesson.id, session };
    }),
  );
  const latestSession = new Map(
    latestSessions.flatMap(({ lessonId, session }) =>
      session ? [[lessonId, session] as const] : [],
    ),
  );

  const preparedLessons = lessons.map((lesson) => {
    try {
      return {
        lesson,
        parsed: generatedGrammarSchema.safeParse(JSON.parse(lesson.lessonJson)),
      };
    } catch {
      return {
        lesson,
        parsed: {
          success: false as const,
          error: new Error("Invalid lesson JSON"),
        },
      };
    }
  });

  return (
    <>
      <PageWash skill="grammar" />
      <div className="grammar-home">
        <header className="grammar-home-heading">
          <div className="grammar-home-title">
            <span className="eyebrow">VOTRE ESPACE GRAMMAIRE</span>
            <h1>Anciennes leçons</h1>
            <p>
              Des leçons ciblées, générées par l’IA et classées selon votre
              niveau de français.
            </p>
          </div>
          <div className="grammar-home-stats">
            <span>
              <BookOpenCheck size={16} />
              <b>{totalLessons}</b> {totalLessons === 1 ? "leçon" : "leçons"}
            </span>
            <span>
              <DurationIcon size={16} />
              <b>{totalSessions}</b>{" "}
              {totalSessions === 1 ? "séance" : "séances"}
            </span>
          </div>
        </header>

        <Link href="/grammar?create=1" className="button">
          Créer une leçon avec le nouveau format
        </Link>

        <section className="grammar-history" id="lecons-enregistrees">
          <div className="grammar-history-heading">
            <div>
              <span className="eyebrow">VOTRE PROGRESSION</span>
              <h2>Leçons enregistrées</h2>
              <p>
                Retrouvez vos leçons, leur dernière consultation et vos essais.
              </p>
            </div>
            <span className="grammar-history-count">
              <GraduationCap size={16} />
              {filteredCount === 0
                ? "0 leçon"
                : `${(currentPage - 1) * PAGE_SIZE + 1}–${Math.min(
                    currentPage * PAGE_SIZE,
                    filteredCount,
                  )} sur ${filteredCount}`}
            </span>
          </div>

          {/* Category Filter Toolbar */}
          <div
            className="grammar-history-categories"
            aria-label="Filtrer par catégorie"
          >
            <span className="grammar-history-cat-label">
              <Layers size={13} />
              <span>Catégories :</span>
            </span>
            <div className="grammar-history-cat-tabs">
              <Link
                href={historyHref(activeLevel, undefined, query)}
                className={`grammar-history-cat-tab ${!activeCategory ? "active" : ""}`}
                aria-current={!activeCategory ? "page" : undefined}
              >
                Toutes
              </Link>
              {GRAMMAR_CATEGORIES.map((cat) => (
                <Link
                  key={cat.id}
                  href={historyHref(activeLevel, cat.id, query)}
                  className={`grammar-history-cat-tab ${activeCategory === cat.id ? "active" : ""}`}
                  aria-current={activeCategory === cat.id ? "page" : undefined}
                  title={cat.description}
                >
                  {cat.shortTitle}
                </Link>
              ))}
            </div>
          </div>

          {/* Level and Search Toolbar */}
          <div className="grammar-history-toolbar">
            <form
              className="grammar-history-search-form"
              action="/grammar/legacy#lecons-enregistrees"
            >
              {activeLevel && (
                <input type="hidden" name="level" value={activeLevel} />
              )}
              {activeCategory && (
                <input type="hidden" name="category" value={activeCategory} />
              )}
              <label className="grammar-history-search">
                <Search size={17} aria-hidden="true" />
                <span className="sr-only">Rechercher dans vos leçons</span>
                <input
                  name="q"
                  defaultValue={query}
                  placeholder="Titre ou notion à retrouver…"
                />
              </label>
              <SurfaceButton
                className="sr-only"
                type="submit"
                aria-label="Rechercher dans les leçons"
              >
                Rechercher
              </SurfaceButton>
            </form>
            <nav
              className="grammar-history-levels"
              aria-label="Filtrer les leçons par niveau"
            >
              <span>NIVEAU</span>
              <Link
                href={historyHref(undefined, activeCategory, query)}
                className={!activeLevel ? "active" : ""}
                aria-current={!activeLevel ? "page" : undefined}
              >
                Tous
              </Link>
              {LEVELS.map((level) => (
                <Link
                  key={level}
                  href={historyHref(level, activeCategory, query)}
                  className={activeLevel === level ? "active" : ""}
                  aria-current={activeLevel === level ? "page" : undefined}
                >
                  {level}
                </Link>
              ))}
            </nav>
          </div>

          {preparedLessons.length > 0 ? (
            <div className="grammar-library-list">
              {preparedLessons.map(({ lesson, parsed }) => {
                const questionTotal = parsed.success
                  ? parsed.data.questions.length
                  : 0;
                const session = latestSession.get(lesson.id);
                const sessionTotal = session
                  ? questionCount(session.questionsJson, questionTotal)
                  : questionTotal;
                const tags = parsed.success
                  ? parsed.data.tags
                  : parseTags(lesson.tagsJson);
                const justGenerated = search.new === lesson.id;

                // Resolve human-friendly category badge
                let categoryLabel = "Grammaire";
                if (parsed.success) {
                  const catFound = GRAMMAR_CATEGORIES.find(
                    (c) => c.title === parsed.data.category,
                  );
                  if (catFound) {
                    categoryLabel = catFound.shortTitle;
                  } else {
                    const inferred = getCategoryFromLessonType(
                      parsed.data.lessonType,
                    );
                    categoryLabel =
                      GRAMMAR_CATEGORIES.find((c) => c.id === inferred)
                        ?.shortTitle ||
                      parsed.data.category ||
                      "Grammaire";
                  }
                }

                return (
                  <article
                    className={`grammar-library-row ${justGenerated ? "is-new" : ""}`}
                    id={`grammar-lesson-${lesson.id}`}
                    key={lesson.id}
                  >
                    <a
                      className="grammar-library-card-hit"
                      href={`/grammar/${lesson.id}`}
                      aria-label={`Ouvrir la leçon ${lesson.titleFrench}`}
                    />
                    <div className="grammar-library-row-main">
                      <div className="grammar-library-topline">
                        <span className="grammar-library-level">
                          {lesson.level}
                        </span>
                        <span className="grammar-library-cat-badge">
                          {categoryLabel}
                        </span>
                        <span>
                          {parsed.success
                            ? `${parsed.data.questions.length} exercices`
                            : "Leçon"}
                        </span>
                        {justGenerated && (
                          <span className="grammar-library-new-badge">
                            Nouvelle leçon
                          </span>
                        )}
                      </div>
                      <h3 className="grammar-library-title">
                        {lesson.titleFrench}
                      </h3>
                      <p className="grammar-library-summary">
                        {lesson.summaryFrench}
                      </p>
                      {tags.length > 0 && (
                        <div
                          className="grammar-library-tags"
                          aria-label="Mots-clés"
                        >
                          {tags.map((tag: string) => (
                            <span key={tag}>{tag}</span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="grammar-library-row-meta">
                      <div className="grammar-library-viewed">
                        <Eye size={14} />
                        <span>
                          {lesson.lastViewedAt ? (
                            <>
                              Consultée le{" "}
                              <time
                                dateTime={lesson.lastViewedAt.toISOString()}
                              >
                                {lesson.lastViewedAt.toLocaleString("fr-FR", {
                                  dateStyle: "medium",
                                  timeStyle: "short",
                                })}
                              </time>
                            </>
                          ) : (
                            "Pas encore consultée"
                          )}
                        </span>
                      </div>
                      <div className="grammar-library-practice">
                        {session
                          ? `${
                              session.answers.filter((answer) => answer.correct)
                                .length
                            }/${sessionTotal} bonnes réponses au dernier essai`
                          : "Pas encore pratiquée"}
                      </div>
                      <div className="grammar-library-created">
                        Créée le {lesson.createdAt.toLocaleDateString("fr-FR")}
                      </div>
                      <Link
                        style={{ position: "relative", zIndex: 2 }}
                        href={`/grammar?create=1&topic=${encodeURIComponent(lesson.titleFrench)}&level=${lesson.level}`}
                      >
                        Recréer au nouveau format
                      </Link>
                      <GrammarLessonActions
                        id={lesson.id}
                        title={lesson.titleFrench}
                      />
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="grammar-history-empty">
              <span className="grammar-empty-icon">
                <BookOpenCheck size={21} />
              </span>
              <h3>
                {query || activeLevel || activeCategory
                  ? "Aucune leçon ne correspond à ces critères."
                  : "Vos leçons apparaîtront ici."}
              </h3>
              <p>
                {query || activeLevel || activeCategory
                  ? "Essayez d'élargir votre recherche ou de réinitialiser certains filtres."
                  : "Recherchez une notion ou saisissez un sujet pour créer votre première leçon."}
              </p>
            </div>
          )}

          {pageCount > 1 && (
            <nav
              className="grammar-history-pagination"
              aria-label="Pages des leçons"
            >
              {currentPage > 1 ? (
                <Link
                  href={historyHref(
                    activeLevel,
                    activeCategory,
                    query,
                    currentPage - 1,
                  )}
                >
                  ← Précédent
                </Link>
              ) : (
                <span className="disabled">← Précédent</span>
              )}
              <span>
                Page {currentPage} sur {pageCount}
              </span>
              {currentPage < pageCount ? (
                <Link
                  href={historyHref(
                    activeLevel,
                    activeCategory,
                    query,
                    currentPage + 1,
                  )}
                >
                  Suivant →
                </Link>
              ) : (
                <span className="disabled">Suivant →</span>
              )}
            </nav>
          )}
        </section>
      </div>
    </>
  );
}
