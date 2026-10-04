import { notFound } from "next/navigation";
import Link from "next/link";
import { db } from "@/lib/db";
import StudyDesk from "@/components/study/StudyDesk";
import QuizPlayer from "@/components/quiz/QuizPlayer";
import AnalysisPanel from "@/components/AnalysisPanel";
export const dynamic = "force-dynamic";
export default async function Study({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string; mode?: string }>;
}) {
  const { id } = await params;
  const { notice, mode: requestedMode } = await searchParams;
  const [lesson, attempts] = await Promise.all([
    db.lesson.findUnique({
      where: { id },
      include: {
        sentences: { orderBy: { orderIndex: "asc" } },
        vocabularies: true,
        connectors: true,
        quizQuestions: {
          select: {
            id: true,
            questionFrench: true,
            optionA: true,
            optionB: true,
            optionC: true,
            optionD: true,
            targetSkill: true,
            cefrLevel: true,
          },
        },
      },
    }),
    db.quizAttempt.findMany({
      where: { lessonId: id },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  if (!lesson) notFound();
  const mode =
    requestedMode === "reading"
      ? "reading"
      : requestedMode === "listening"
        ? "listening"
        : lesson.audioUrl || lesson.sourceType === "youtube"
          ? "listening"
          : "reading";
  let videoId: string | undefined;
  if (lesson.sourceType === "youtube" && lesson.sourceUrl) {
    try {
      const url = new URL(lesson.sourceUrl);
      const id = url.searchParams.get("v");
      if (id && /^[\w-]{11}$/.test(id)) videoId = id;
    } catch {}
  }
  return (
    <>
      <Link
        href={mode === "listening" ? "/listening" : "/reading"}
        className="small muted"
      >
        ← {mode === "listening" ? "Écoute" : "Lecture"}
      </Link>
      <div className="page-heading" style={{ marginTop: 18 }}>
        <div className="row" style={{ marginBottom: 10 }}>
          <span className="eyebrow">{lesson.sourceType} · ESPACE D’ÉTUDE</span>
          <span className="badge">Niveau {lesson.cefrLevel}</span>
          <Link
            className="source-link"
            href={`/study/${id}?mode=${mode === "listening" ? "reading" : "listening"}`}
          >
            Passer en mode {mode === "listening" ? "lecture" : "écoute"}
          </Link>
          {lesson.sourceUrl && (
            <a
              href={lesson.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="source-link"
            >
              Source originale ↗
            </a>
          )}
        </div>
        <h1 style={{ fontSize: 30, maxWidth: 1000 }}>{lesson.title}</h1>
      </div>
      <div className="stack">
        {notice && <p className="notice">{notice}</p>}
        {lesson.analysisStatus !== "ready" && (
          <AnalysisPanel
            id={id}
            hasText={!!lesson.rawText}
            audio={!!lesson.audioUrl}
          />
        )}
        <StudyDesk
          key={mode}
          mode={mode}
          videoId={videoId}
          audioUrl={lesson.audioUrl}
          timingSource={lesson.timingSource}
          sentences={
            lesson.sentences.length
              ? lesson.sentences
              : lesson.rawText
                  .split(/\n\s*\n/)
                  .filter(Boolean)
                  .map((frenchText, i) => ({
                    id: String(i),
                    lessonId: id,
                    orderIndex: i,
                    frenchText,
                    englishText: "",
                    startTimeMs: null,
                    endTimeMs: null,
                  }))
          }
          words={lesson.vocabularies}
          connectors={lesson.connectors}
        />
        {lesson.quizQuestions.length > 0 && (
          <QuizPlayer
            lessonId={id}
            questions={lesson.quizQuestions}
            initialAttempts={attempts}
          />
        )}
      </div>
    </>
  );
}
