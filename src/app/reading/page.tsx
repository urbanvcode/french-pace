import { db } from "@/lib/db";
import SkillLibrary from "@/components/SkillLibrary";
import { CreateLessonButton } from "@/components/lesson-creator/LessonCreator";
import { BookMarked, BrainCircuit, Quote, ScanText } from "lucide-react";
import { examFormatFromTags } from "@/lib/library-search";
import { getExamLibraryItems, examSkillItems } from "@/lib/server/exam-library";
export const dynamic = "force-dynamic";
export default async function Reading() {
  const lessons = await db.lesson.findMany({
    where: { rawText: { not: "" }, primarySkill: "reading" },
    orderBy: { createdAt: "desc" },
  });
  const examItems = await getExamLibraryItems("reading");
  const ordinaryLessons = lessons.filter(
    (lesson) => !examItems.some((item) => item.id === lesson.id),
  );
  return (
    <>
      <section className="skill-landing-hero reading-hero">
        <div className="skill-hero-copy">
          <span className="eyebrow">02 · COMPRÉHENSION ÉCRITE</span>
          <h1>Lire avec une méthode.</h1>
          <p>
            Explorez un texte en profondeur ou entraînez-vous au format TCF/TEF
            avec des documents variés, des tâches ciblées et des examens
            complets.
          </p>
          <div className="row">
            <CreateLessonButton skill="reading" />
            <span className="small muted">
              Lecture approfondie · Format examen · Article importé
            </span>
          </div>
        </div>
        <div className="skill-hero-visual reading-preview">
          <span>
            <Quote size={18} /> PREUVE DANS LE TEXTE
          </span>
          <p>
            « Chaque réponse doit pouvoir être justifiée par une phrase précise.
            »
          </p>
          <div className="hero-flow">
            <b>Idée</b>
            <b>Détail</b>
            <b>Inférence</b>
            <b>Intention</b>
          </div>
        </div>
      </section>
      {lessons.length || examItems.length ? (
        <SkillLibrary
          skill="reading"
          totalLabel="textes et épreuves"
          items={[
            ...examSkillItems(examItems),
            ...ordinaryLessons.map((lesson) => ({
              id: lesson.id,
              title: lesson.title,
              href: `/study/${lesson.id}?mode=reading`,
              label:
                lesson.sourceType === "generated-reading-exam"
                  ? "Format examen"
                  : lesson.sourceType === "text"
                    ? "Texte original"
                    : lesson.sourceType.toUpperCase(),
              exam: examFormatFromTags(lesson.tagsJson) || "Format non indiqué",
              level: lesson.cefrLevel,
              detail:
                lesson.analysisStatus === "ready"
                  ? "Prêt à étudier"
                  : lesson.analysisStatus === "partial"
                    ? "Prêt en partie"
                    : "Prêt pour l’analyse",
              createdAt: lesson.createdAt,
            })),
          ]}
        />
      ) : (
        <section className="skill-library" style={{ marginTop: 28 }}>
          <div className="empty">
            <h3>Votre bibliothèque commence ici</h3>
            <p>
              Créez une lecture approfondie, une série TCF/TEF ou importez un
              article français.
            </p>
            <CreateLessonButton skill="reading" className="button" />
          </div>
        </section>
      )}
      <section className="skill-feature-strip">
        <div>
          <ScanText />
          <span>
            <b>Lecture guidée</b>
            <small>Explorez le texte paragraphe par paragraphe.</small>
          </span>
        </div>
        <div>
          <BrainCircuit />
          <span>
            <b>Quiz fiable</b>
            <small>
              Les réponses incomplètes sont réparées avant l’enregistrement.
            </small>
          </span>
        </div>
        <div>
          <BookMarked />
          <span>
            <b>Vocabulaire en contexte</b>
            <small>Ouvrez une fiche sans quitter votre lecture.</small>
          </span>
        </div>
      </section>
    </>
  );
}
