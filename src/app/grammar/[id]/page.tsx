// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import GrammarCorrectionCard from "@/components/grammar/GrammarCorrectionCard";
import GrammarSequence from "@/components/grammar/GrammarSequence";
import GrammarLessonView from "@/components/grammar/GrammarLessonView";
import studio from "@/components/grammar/GrammarLessonStudio.module.css";
import TranslationPopover from "@/components/grammar/TranslationPopover";
import GrammarReadableText from "@/components/grammar/GrammarReadableText";
import GrammarUsageText from "@/components/grammar/GrammarUsageText";
import GrammarConjugationTable from "@/components/grammar/GrammarConjugationTable";
import GrammarLessonText from "@/components/grammar/GrammarLessonText";
import Link from "next/link";
import PageWash from "@/components/ui/PageWash";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { generatedGrammarSchema } from "@/lib/generated-content";
import GrammarInteractiveText from "@/components/grammar/GrammarInteractiveText";
import GrammarViewTracker from "@/components/grammar/GrammarViewTracker";
import OldLessonNotice from "@/components/grammar/OldLessonNotice";
import GrammarPracticeStudio, {
  type GrammarExerciseHistoryItem,
} from "@/components/grammar/GrammarPracticeStudio";
import GrammarSectionAsk from "@/components/grammar/GrammarSectionAsk";
import GrammarExamplesSection from "@/components/grammar/GrammarExamplesSection";
import {
  grammarHighlightFallback,
  lessonExampleHighlights,
} from "@/lib/grammar-highlights";
import {
  ArrowLeftRight,
  CircleHelp,
  ListChecks,
  Table2,
  Target,
} from "lucide-react";
import {
  AiIcon,
  BackIcon,
  CorrectIcon,
  DurationIcon,
  RuleIcon,
  WarningIcon,
} from "@/components/ui/icons";

export const dynamic = "force-dynamic";

const EXERCISES_PER_PAGE = 8;

function questionCount(value: string) {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

function SectionHeading({
  icon,
  eyebrow,
  title,
  lessonId,
  level,
  context,
  translation,
}: {
  icon: ReactNode;
  eyebrow: string;
  title: string;
  lessonId: string;
  level: string;
  context: string;
  translation?: ReactNode;
}) {
  return (
    <header className="grammar-v3-section-heading">
      <span className="grammar-v3-section-icon">{icon}</span>
      <div className="grammar-v3-section-heading-copy">
        <span className="grammar-v3-eyebrow">
          <GrammarInteractiveText
            text={eyebrow}
            className="grammar-heading-text"
          />
        </span>
        <h2>
          <GrammarInteractiveText
            text={title}
            className="grammar-heading-text"
          />
        </h2>
      </div>
      <div className="grammar-v3-heading-actions">
        {translation && <TranslationPopover>{translation}</TranslationPopover>}
        <GrammarSectionAsk
          lessonId={lessonId}
          level={level}
          sectionTitle={title}
          sectionContext={context}
        />
      </div>
    </header>
  );
}

export default async function GrammarLesson({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    exercisePage?: string;
    practiceFocus?: string;
    stage?: string;
    exerciseSearch?: string;
    exerciseFormat?: string;
    exerciseSort?: string;
  }>;
}) {
  const [{ id }, search] = await Promise.all([params, searchParams]);
  const lesson = await db.grammarLesson.findUnique({ where: { id } });
  if (!lesson) notFound();
  let parsedLesson;
  try {
    parsedLesson = generatedGrammarSchema.safeParse(
      JSON.parse(lesson.lessonJson),
    );
  } catch {
    notFound();
  }
  if (!parsedLesson.success) notFound();
  const unit = parsedLesson.data;

  const exerciseSearch = (search.exerciseSearch || "").trim().slice(0, 80);
  const exerciseFormat = [
    "mixed",
    "fill_blank",
    "correction",
    "transformation",
  ].includes(search.exerciseFormat || "")
    ? search.exerciseFormat!
    : "";
  const exerciseSort = ["recent", "oldest", "attempts"].includes(
    search.exerciseSort || "",
  )
    ? search.exerciseSort!
    : "recent";
  const exerciseWhere = {
    lessonId: id,
    ...(exerciseFormat ? { format: exerciseFormat } : {}),
    ...(exerciseSearch
      ? {
          OR: [
            { titleFrench: { contains: exerciseSearch } },
            { focus: { contains: exerciseSearch } },
            { instructionsFrench: { contains: exerciseSearch } },
          ],
        }
      : {}),
  };
  const setCount = await db.grammarExerciseSet.count({ where: exerciseWhere });
  const pageCount = Math.max(1, Math.ceil(setCount / EXERCISES_PER_PAGE));
  const requestedPage = Number.parseInt(search.exercisePage || "1", 10);
  const currentPage = Number.isFinite(requestedPage)
    ? Math.max(1, Math.min(pageCount, requestedPage))
    : 1;
  const exerciseOrderBy =
    exerciseSort === "attempts"
      ? [
          { sessions: { _count: "desc" as const } },
          { createdAt: "desc" as const },
          { id: "asc" as const },
        ]
      : [
          {
            createdAt:
              exerciseSort === "oldest" ? ("asc" as const) : ("desc" as const),
          },
          { id: "asc" as const },
        ];
  const [exerciseRows, legacyAttempts] = await Promise.all([
    db.grammarExerciseSet.findMany({
      where: exerciseWhere,
      orderBy: exerciseOrderBy,
      skip: (currentPage - 1) * EXERCISES_PER_PAGE,
      take: EXERCISES_PER_PAGE,
      include: {
        _count: { select: { sessions: true } },
        sessions: {
          where: { answers: { some: {} } },
          orderBy: { createdAt: "desc" },
          take: 1,
          include: { answers: true },
        },
      },
    }),
    db.practiceSession.findMany({
      where: {
        kind: "grammar",
        reference: id,
        grammarExerciseSetId: null,
        answers: { some: {} },
      },
      orderBy: { createdAt: "desc" },
      take: 4,
      include: { answers: true },
    }),
  ]);
  const exerciseHistory: GrammarExerciseHistoryItem[] = exerciseRows.map(
    (row) => {
      const latest = row.sessions[0];
      return {
        id: row.id,
        titleFrench: row.titleFrench,
        instructionsFrench: row.instructionsFrench,
        format: row.format as GrammarExerciseHistoryItem["format"],
        focus: row.focus,
        questionCount: questionCount(row.questionsJson),
        createdAt: row.createdAt.toISOString(),
        attemptCount: row._count.sessions,
        latestAttempt: latest
          ? {
              score: latest.answers.filter((answer) => answer.correct).length,
              total: questionCount(latest.questionsJson),
              createdAt: latest.createdAt.toISOString(),
            }
          : null,
      };
    },
  );

  return (
    <>
      <PageWash skill="grammar" />
      <div
        className={`grammar-v3-page ${studio.studio}`}
        data-lesson-type={unit.lessonType}
      >
        <GrammarViewTracker lessonId={id} />
        <OldLessonNotice id={id} title={unit.titleFrench} level={unit.level} />
        <Link
          href="/grammar"
          className="grammar-v3-back app-tooltip-trigger"
          aria-label="Toutes les leçons"
          data-tooltip="Toutes les leçons"
        >
          <BackIcon size={19} />
        </Link>

        <header className="grammar-v3-hero">
          <div className="grammar-v3-hero-topline">
            <span className="grammar-v3-level-pill">{unit.level}</span>
            <span className="grammar-v3-ai-pill">
              <span className="grammar-ai-icon">
                <AiIcon size={13} />
              </span>
              Leçon générée par l’IA
            </span>
            {unit.tags
              .filter((tag) => tag.toLowerCase() !== unit.level.toLowerCase())
              .map((tag) => (
                <span className="grammar-v3-tag" key={tag}>
                  {tag}
                </span>
              ))}
          </div>
          <h1>
            <GrammarInteractiveText
              text={unit.titleFrench}
              className="grammar-heading-text"
            />
          </h1>
          <p className="grammar-v3-summary">
            <GrammarInteractiveText
              text={unit.summaryFrench}
              className="grammar-heading-text"
            />
          </p>
          <div className="grammar-v3-objective-strip">
            <span>
              <Target size={17} />
            </span>
            <div>
              <small>OBJECTIF DE LA LEÇON</small>
              <GrammarInteractiveText text={unit.objectiveFrench} />
            </div>
          </div>
          <TranslationPopover>
            <p lang="en">{unit.summaryEnglish}</p>
          </TranslationPopover>
        </header>

        <GrammarLessonView
          available={[
            "regle",
            ...(unit.formationSteps.length || unit.constructionSteps.length
              ? ["construction"]
              : []),
            ...(unit.conjugationTables.length || unit.conjugation.length
              ? ["formes"]
              : []),
            ...(unit.uses.length ? ["usages"] : []),
            ...(unit.contrast.length ? ["comparaisons"] : []),
            "exemples",
            ...(unit.commonMistakes.length || unit.pitfalls.length
              ? ["erreurs"]
              : []),
            ...(unit.signalWords.length || unit.memoryTips.length
              ? ["reperes"]
              : []),
            "exercices",
          ]}
        >
          <section className="grammar-v3-card grammar-v3-rule" id="regle">
            <SectionHeading
              icon={<RuleIcon size={18} />}
              eyebrow="COMPRENDRE"
              title="La règle"
              lessonId={id}
              level={unit.level}
              context={JSON.stringify({
                règle: unit.ruleFrench,
                formule: unit.formula,
              })}
              translation={
                <GrammarLessonText text={unit.ruleEnglish} english />
              }
            />
            <div className="grammar-v3-rule-copy">
              <GrammarLessonText text={unit.ruleFrench} />
            </div>
            {(unit.formula || unit.formulaPatterns.length > 0) && (
              <div className="grammar-v3-formula grammar-lesson-formula">
                <div>
                  {unit.formulaPatterns.length ? (
                    <>
                      <div className={studio.contentLabel}>
                        La phrase et ses composants
                      </div>
                      <GrammarLessonText
                        text={unit.formula}
                        formula
                        patterns={unit.formulaPatterns}
                      />
                    </>
                  ) : (
                    <GrammarLessonText text={unit.formula} formula />
                  )}
                </div>
              </div>
            )}
          </section>

          {(unit.formationSteps.length > 0 ||
            unit.constructionSteps.length > 0) && (
            <section className="grammar-v3-card" id="construction">
              <SectionHeading
                icon={<ListChecks size={18} />}
                eyebrow="CONSTRUIRE"
                title="Former la structure pas à pas"
                lessonId={id}
                level={unit.level}
                context={JSON.stringify(
                  unit.constructionSteps.length
                    ? unit.constructionSteps
                    : unit.formationSteps,
                )}
              />
              <ol
                className={studio.constructionList}
                aria-label="Les étapes de construction"
              >
                {(unit.constructionSteps.length
                  ? unit.constructionSteps
                  : unit.formationSteps.map((instruction) => ({
                      title: "",
                      instruction,
                      example: "",
                      highlights: [],
                    }))
                ).map((step, index) => (
                  <li className={studio.constructionStep} key={index}>
                    <span className={studio.stepNumber} aria-hidden="true">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <div className="grammar-v3-step-copy">
                      {step.title && (
                        <h3>
                          <GrammarInteractiveText
                            text={step.title}
                            className="grammar-heading-text"
                          />
                        </h3>
                      )}
                      <GrammarReadableText text={step.instruction} />
                      {step.example && (
                        <blockquote>
                          <span className="grammar-example-caption">
                            Exemple
                          </span>
                          <GrammarUsageText
                            text={step.example}
                            highlights={lessonExampleHighlights(
                              unit,
                              step.example,
                              step.highlights,
                            )}
                          />
                        </blockquote>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {unit.conjugationTables.length > 0 && (
            <section className="grammar-v3-card" id="formes">
              <SectionHeading
                icon={<Table2 size={18} />}
                eyebrow="OBSERVER LES FORMES"
                title="Conjugaison"
                lessonId={id}
                level={unit.level}
                context={JSON.stringify(unit.conjugationTables)}
              />
              <div className="grammar-v3-tables">
                {unit.conjugationTables.map((table, index) => (
                  <GrammarConjugationTable
                    table={table}
                    key={`${table.title}-${index}`}
                  />
                ))}
              </div>
            </section>
          )}
          {unit.conjugationTables.length === 0 &&
            unit.conjugation.length > 0 && (
              <section className="grammar-v3-card" id="formes">
                <SectionHeading
                  icon={<Table2 size={18} />}
                  eyebrow="OBSERVER LES FORMES"
                  title="Les formes à connaître"
                  lessonId={id}
                  level={unit.level}
                  context={JSON.stringify(unit.conjugation)}
                />
                <div className="grammar-v3-conjugation-table">
                  <div className={studio.formsLabels}>
                    <span>Repère</span>
                    <span>Forme à retenir</span>
                  </div>
                  {unit.conjugation.map((row, index) => (
                    <div key={`${row.subject}-${index}`}>
                      <span>{row.subject}</span>
                      <strong>{row.form}</strong>
                    </div>
                  ))}
                </div>
              </section>
            )}

          {unit.uses.length > 0 && (
            <section className="grammar-v3-card" id="usages">
              <SectionHeading
                icon={<CircleHelp size={18} />}
                eyebrow="CHOISIR LE BON USAGE"
                title="Quand employer cette structure"
                lessonId={id}
                level={unit.level}
                context={JSON.stringify(unit.uses)}
              />
              <div className={studio.usageGuide}>
                {unit.uses.map((use, index) => (
                  <article className={studio.usageRow} key={index}>
                    <h3>
                      <GrammarInteractiveText
                        text={use.label}
                        className="grammar-heading-text"
                      />
                    </h3>
                    <div className={studio.usageBody}>
                      <GrammarReadableText
                        text={use.explanation}
                        highlights={[
                          ...lessonExampleHighlights(unit, use.example),
                          ...use.highlights,
                        ]}
                      />
                      {use.example && (
                        <blockquote className={studio.usageExample}>
                          <span className={studio.usageExampleLabel}>
                            Exemple
                          </span>
                          <GrammarUsageText
                            text={use.example}
                            highlights={[
                              ...lessonExampleHighlights(unit, use.example),
                              ...use.highlights,
                            ]}
                          />
                        </blockquote>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {unit.contrast.length > 0 && (
            <section className="grammar-v3-card" id="comparaisons">
              <SectionHeading
                icon={<ArrowLeftRight size={18} />}
                eyebrow="FAIRE LA DIFFÉRENCE"
                title="À ne pas confondre"
                lessonId={id}
                level={unit.level}
                context={JSON.stringify(unit.contrast)}
              />
              <div className="grammar-v3-contrast-grid">
                {unit.contrast.map((item, index) => (
                  <article
                    key={`${index}-${item.label}`}
                    className={studio.comparisonCard}
                  >
                    <h3>
                      <GrammarInteractiveText
                        text={item.label}
                        className="grammar-heading-text"
                      />
                    </h3>
                    <GrammarReadableText text={item.explanation} />
                    <div className="grammar-comparison-examples">
                      {item.example
                        .split(/\s+(?:vs\.?|\/)\s+/i)
                        .map((phrase, n) => (
                          <blockquote key={n}>
                            <span className="grammar-example-caption">
                              <ArrowLeftRight size={13} />
                              {item.label.split(/\s+(?:vs\.?|ou|\/)\s+/i)[n] ||
                                `Exemple ${n + 1}`}
                            </span>
                            <GrammarUsageText
                              text={phrase}
                              highlights={lessonExampleHighlights(
                                unit,
                                phrase,
                                item.highlights,
                              )}
                            />
                          </blockquote>
                        ))}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          <GrammarExamplesSection
            lessonId={id}
            level={unit.level}
            examples={unit.examples}
            fallbackHighlights={grammarHighlightFallback(unit)}
            lessonTitle={unit.titleFrench}
          />

          {(unit.commonMistakes.length > 0 || unit.pitfalls.length > 0) && (
            <section className="grammar-v3-card grammar-v3-errors" id="erreurs">
              <SectionHeading
                icon={<WarningIcon size={18} />}
                eyebrow="ÉVITER LES PIÈGES"
                title="Erreurs fréquentes et corrections"
                lessonId={id}
                level={unit.level}
                context={JSON.stringify({
                  erreurs: unit.commonMistakes,
                  pièges: unit.pitfalls,
                })}
              />
              <div className="grammar-v3-error-list">
                <GrammarSequence
                  label="Correction"
                  items={[
                    ...unit.commonMistakes.map((mistake, index) => ({
                      label: `Correction ${index + 1}`,
                      content: (
                        <GrammarCorrectionCard
                          key={`mistake-${index}`}
                          index={index}
                          incorrect={mistake.incorrect}
                          correct={mistake.correct}
                          explanation={mistake.explanationFrench}
                          english={mistake.explanationEnglish}
                        />
                      ),
                    })),
                    ...unit.pitfalls.map((pitfall, index) => ({
                      label: `Correction ${unit.commonMistakes.length + index + 1}`,
                      content: (
                        <GrammarCorrectionCard
                          key={`pitfall-${index}`}
                          index={unit.commonMistakes.length + index}
                          incorrect={pitfall.french}
                          correct={pitfall.correctionFrench}
                          explanation={pitfall.reasonFrench}
                          english={pitfall.english}
                        />
                      ),
                    })),
                  ]}
                />
              </div>
            </section>
          )}

          {(unit.signalWords.length > 0 || unit.memoryTips.length > 0) && (
            <div className="grammar-v3-memory-grid" id="reperes">
              {unit.signalWords.length > 0 && (
                <section className="grammar-v3-card">
                  <SectionHeading
                    icon={<Target size={18} />}
                    eyebrow="REPÈRES"
                    title="Mots indicateurs"
                    lessonId={id}
                    level={unit.level}
                    context={JSON.stringify(unit.signalWords)}
                  />
                  <div className="grammar-v3-signal-list">
                    {unit.signalWords.map((word) => (
                      <span key={word}>
                        <GrammarInteractiveText text={word} />
                      </span>
                    ))}
                  </div>
                </section>
              )}
              {unit.memoryTips.length > 0 && (
                <section className="grammar-v3-card">
                  <SectionHeading
                    icon={<RuleIcon size={18} />}
                    eyebrow="MÉMORISER"
                    title="Astuces pratiques"
                    lessonId={id}
                    level={unit.level}
                    context={JSON.stringify(unit.memoryTips)}
                  />
                  <ul className="grammar-v3-tip-list">
                    {unit.memoryTips.map((tip, index) => (
                      <li key={index}>
                        <CorrectIcon size={15} />
                        <GrammarReadableText text={tip} />
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}

          <GrammarPracticeStudio
            key={`${id}-${search.practiceFocus || ""}-${search.stage || ""}`}
            initialFocus={search.practiceFocus?.slice(0, 600)}
            initialStage={search.stage}
            lessonId={id}
            level={unit.level}
            history={exerciseHistory}
            historyPage={currentPage}
            historyPageCount={pageCount}
            historyTotalCount={setCount}
            historySearch={exerciseSearch}
            historyFormat={exerciseFormat}
            historySort={exerciseSort}
          />

          {legacyAttempts.length > 0 && (
            <section className="grammar-v3-card grammar-v3-legacy-history">
              <SectionHeading
                icon={<DurationIcon size={18} />}
                eyebrow="HISTORIQUE ANTÉRIEUR"
                title="Essais du quiz précédent"
                lessonId={id}
                level={unit.level}
                context="Cette section résume les résultats des anciens quiz de grammaire de la leçon."
              />
              <p className="grammar-v3-legacy-note">
                Ces essais ont été réalisés avec la première version des
                exercices de la leçon.
              </p>
              <div className="grammar-v3-legacy-list">
                {legacyAttempts.map((attempt) => {
                  const total = questionCount(attempt.questionsJson);
                  const score = attempt.answers.filter(
                    (answer) => answer.correct,
                  ).length;
                  return (
                    <div key={attempt.id}>
                      <span>
                        {attempt.createdAt.toLocaleString("fr-FR", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </span>
                      <b>
                        {score}/{total}
                      </b>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </GrammarLessonView>
      </div>
    </>
  );
}
