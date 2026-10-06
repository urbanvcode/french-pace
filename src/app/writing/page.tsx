import { db } from "@/lib/db";
import WritingEditor from "@/components/writing/WritingEditor";
import SkillLibrary from "@/components/SkillLibrary";
import { CreateLessonButton } from "@/components/lesson-creator/LessonCreator";
import { Check, FilePenLine, PenLine, RotateCcw } from "lucide-react";
import Link from "next/link";
import { getExamLibraryItems, examSkillItems } from "@/lib/server/exam-library";

export const dynamic = "force-dynamic";

export default async function Writing({
  searchParams,
}: {
  searchParams: Promise<{ lesson?: string; prompt?: string; mode?: string }>;
}) {
  const search = await searchParams;
  const examItems = await getExamLibraryItems("writing");
  const [prompts, history, total] = await Promise.all([
    db.writingPrompt.findMany({
      where: {
        generated: true,
        ...(search.lesson ? { lessonId: search.lesson } : {}),
      },
      orderBy: { createdAt: "desc" },
    }),
    db.writingSubmission.findMany({
      where: { promptId: search.prompt || "", prompt: { generated: true } },
      take: 20,
      orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
    }),
    db.writingSubmission.count({
      where: { promptId: search.prompt || "", prompt: { generated: true } },
    }),
  ]);
  const showExercise = Boolean(
    search.prompt && prompts.some((prompt) => prompt.id === search.prompt),
  );
  return (
    <>
      {!showExercise && (
        <section className="skill-landing-hero writing-hero">
          <div className="skill-hero-copy">
            <span className="eyebrow">03 · EXPRESSION ÉCRITE</span>
            <h1>Écrire, corriger, réécrire.</h1>
            <p>
              Créez une consigne TCF, TEF ou générale, rédigez dans un espace
              guidé et transformez la correction en plan d’amélioration.
            </p>
            <div className="row">
              <CreateLessonButton skill="writing" />
              <span className="small muted">
                Consignes originales · Brouillon automatique · Correction
                détaillée
              </span>
            </div>
          </div>
          <div className="skill-hero-visual writing-preview">
            <span>
              <FilePenLine size={18} /> UNE MÉTHODE EN TROIS TEMPS
            </span>
            <div className="writing-process-step">
              <span>
                <PenLine size={15} />
              </span>
              <div>
                <b>Rédigez librement</b>
                <small>Votre brouillon est sauvegardé automatiquement.</small>
              </div>
            </div>
            <div className="writing-process-step">
              <span>
                <Check size={15} />
              </span>
              <div>
                <b>Comprenez vos corrections</b>
                <small>
                  Chaque conseil explique quoi améliorer et pourquoi.
                </small>
              </div>
            </div>
            <div className="writing-process-step">
              <span>
                <RotateCcw size={15} />
              </span>
              <div>
                <b>Réécrivez avec méthode</b>
                <small>Gardez chaque essai pour suivre vos progrès.</small>
              </div>
            </div>
          </div>
        </section>
      )}
      {!showExercise && (
        <SkillLibrary
          skill="writing"
          totalLabel="exercices et épreuves"
          items={[
            ...examSkillItems(examItems),
            ...prompts.map((prompt) => ({
              id: prompt.id,
              title: prompt.title,
              href: `/writing?prompt=${prompt.id}`,
              label:
                prompt.examType === "general"
                  ? "Français général"
                  : `${prompt.examType.toUpperCase()} Canada`,
              exam:
                prompt.examType === "general"
                  ? "Français général"
                  : `${prompt.examType.toUpperCase()} Canada`,
              task: prompt.promptType.includes("task1")
                ? "Tâche 1"
                : prompt.promptType.includes("task2")
                  ? "Tâche 2"
                  : prompt.promptType.includes("task3")
                    ? "Tâche 3"
                    : prompt.promptType.includes("sectionA")
                      ? "Section A"
                      : prompt.promptType.includes("sectionB")
                        ? "Section B"
                        : prompt.promptType.includes("email")
                          ? "Courriel"
                          : prompt.promptType.includes("summary")
                            ? "Synthèse"
                            : "Opinion",
              searchText: `${prompt.examType} ${prompt.promptType.replaceAll("_", " ")}`,
              level: prompt.targetCefr,
              detail: `${prompt.minWords ?? prompt.suggestedWords}${prompt.maxWords ? `–${prompt.maxWords}` : "+"} mots`,
              createdAt: prompt.createdAt,
            })),
          ]}
        />
      )}

      {showExercise ? (
        <div style={{ marginTop: 25 }}>
          <WritingEditor
            key={search.prompt}
            prompts={prompts}
            initialId={search.prompt!}
            history={history.map((item) => ({
              ...item,
              submittedAt: item.submittedAt.toISOString(),
            }))}
            total={total}
          />
        </div>
      ) : (
        !prompts.length && (
          <div className="empty" style={{ marginTop: 25 }}>
            <h3>Créez votre premier exercice.</h3>
            <p>
              Il sera enregistré ici avec vos corrections et votre progression.
            </p>
            <CreateLessonButton skill="writing" className="button" />
          </div>
        )
      )}
    </>
  );
}
