import { db } from "@/lib/db";
import SkillLibrary from "@/components/SkillLibrary";
import { CreateLessonButton } from "@/components/lesson-creator/LessonCreator";
import { BrainCircuit, FileAudio, Headphones, Radio } from "lucide-react";
import { examFormatFromTags } from "@/lib/library-search";
import { getExamLibraryItems, examSkillItems } from "@/lib/server/exam-library";
export const dynamic = "force-dynamic";
export default async function Listening() {
  const lessons = await db.lesson.findMany({
    where: { primarySkill: "listening" },
    orderBy: { createdAt: "desc" },
  });
  const examItems = await getExamLibraryItems("listening");
  return (
    <>
      <section className="skill-landing-hero listening-hero">
        <div className="skill-hero-copy">
          <span className="eyebrow">01 · COMPRÉHENSION ORALE</span>
          <h1>Écouter, comprendre, progresser.</h1>
          <p>
            Transformez un article RFI, une vidéo ou votre propre audio en
            séance structurée avec transcription, quiz et correction.
          </p>
          <div className="row">
            <CreateLessonButton skill="listening" />
            <span className="small muted">RFI · YouTube · MP3 · WAV · M4A</span>
          </div>
        </div>
        <div className="skill-hero-visual">
          <span>
            <Radio size={18} /> SOURCE
          </span>
          <div className="audio-wave" aria-hidden="true">
            {[18, 32, 46, 25, 58, 38, 68, 31, 51, 24, 42, 20].map(
              (height, index) => (
                <i key={index} style={{ height }} />
              ),
            )}
          </div>
          <div className="hero-flow">
            <b>1. Écoutez</b>
            <b>2. Répondez</b>
            <b>3. Analysez</b>
          </div>
        </div>
      </section>
      {lessons.length || examItems.length ? (
        <SkillLibrary
          skill="listening"
          totalLabel="séances et épreuves"
          items={[
            ...examSkillItems(examItems),
            ...lessons.map((lesson) => ({
              id: lesson.id,
              title: lesson.title,
              href: `/study/${lesson.id}?mode=listening`,
              label:
                lesson.sourceType === "rfi"
                  ? "RFI · Journal en français facile"
                  : lesson.sourceType,
              exam: examFormatFromTags(lesson.tagsJson) || "Format non indiqué",
              level: lesson.cefrLevel,
              detail:
                lesson.analysisStatus === "ready"
                  ? "Prête à étudier"
                  : lesson.analysisStatus === "partial"
                    ? "Prête en partie"
                    : "Prête pour l’analyse",
              createdAt: lesson.createdAt,
            })),
          ]}
        />
      ) : (
        <section className="skill-library" style={{ marginTop: 28 }}>
          <div className="empty">
            <h3>Ajoutez votre première source audio</h3>
            <p>
              Importez un lien RFI, une vidéo YouTube ou un fichier audio.
              FrenchPrep créera la transcription et le quiz.
            </p>
            <CreateLessonButton skill="listening" className="button" />
          </div>
        </section>
      )}
      <section className="skill-feature-strip">
        <div>
          <Headphones />
          <span>
            <b>Découpage utile</b>
            <small>
              Les paragraphes de la source restent séparés pour réécouter un
              passage.
            </small>
          </span>
        </div>
        <div>
          <FileAudio />
          <span>
            <b>Une seule lecture audio</b>
            <small>
              Lancer un passage arrête automatiquement le précédent.
            </small>
          </span>
        </div>
        <div>
          <BrainCircuit />
          <span>
            <b>Correction expliquée</b>
            <small>Chaque réponse renvoie à une preuve précise.</small>
          </span>
        </div>
      </section>
    </>
  );
}
