import { notFound } from "next/navigation";
import Badge from "@/components/ui/Badge";
import { ControlLink } from "@/components/ui/ControlButton";
import PageWash from "@/components/ui/PageWash";
import SkillMark from "@/components/ui/SkillMark";
import t from "@/components/ui/Type.module.css";
import { BackIcon, GoIcon, LessonIcon, ListenIcon, iconSize } from "@/components/ui/icons";
import { skills, type SkillId } from "@/lib/skill-appearance";
import h from "./study-head.module.css";
import { db } from "@/lib/db";
import StudyDesk from "@/components/study/StudyDesk";
import QuizPlayer from "@/components/quiz/QuizPlayer";
import AnalysisPanel from "@/components/AnalysisPanel";
import LessonBuildStatus from "@/components/study/LessonBuildStatus";
import { engineFor } from "@/lib/generation/flags";
import { readLessonBuild } from "@/lib/lesson-build";
import { stagesToDo } from "@/lib/lesson-build-view";
import ReadingExamPlayer from "@/components/reading/ReadingExamPlayer";
import Surface from "@/components/ui/Surface";
import { isTooShortForQuestions, missingLessonParts, partialLessonNote, QUESTIONS_TOO_SHORT_NOTE } from "@/lib/lesson-parts";
import {
  examConfigSchema,
  publicExam,
  type ExamUnit,
} from "@/lib/reading-exam";
export const dynamic = "force-dynamic";
export default async function Study({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    notice?: string;
    mode?: string;
    attempt?: string;
    view?: string;
    desk?: string;
  }>;
}) {
  const { id } = await params;
  const {
    notice,
    mode: requestedMode,
    attempt: initialAttemptId,
    view,
    desk,
  } = await searchParams;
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
  if (lesson.sourceType === "generated-reading-exam") {
    const set = await db.practiceSession.findFirst({
      where: { kind: "reading_exam_set", reference: id, status: "completed" },
    });
    if (!set) notFound();
    const config = examConfigSchema.parse(JSON.parse(set.metaJson!).config);
    const units: ExamUnit[] = JSON.parse(set.questionsJson);
    return (
      <>
        <ReadingExamPlayer
          key={view === "overview" ? "overview" : initialAttemptId || "resume"}
          forceOverview={view === "overview"}
          lessonId={id}
          initialAttemptId={initialAttemptId}
          exam={publicExam(lesson.title, config, units)}
        />
      </>
    );
  }
  // With link-lesson on v2 a lesson that isn't ready fills in on this page, and its state is read live.
  const filling = engineFor("link-lesson") === "v2" && lesson.analysisStatus !== "ready";
  const build = filling ? await readLessonBuild(id) : null;
  const buildShown = !!build && (build.building || stagesToDo(build).length > 0);
  // Only a partial lesson has parts to read; ready and pending lessons load exactly as before.
  const missingParts =
    lesson.analysisStatus === "partial" || filling
      ? missingLessonParts(await db.lessonPart.findMany({ where: { lessonId: id } }))
      : [];
  // A finished lesson's questions are never missing unless its source was too short for any.
  const questionsTooShort =
    (lesson.analysisStatus === "partial" || lesson.analysisStatus === "ready") &&
    !lesson.quizQuestions.length &&
    isTooShortForQuestions(lesson.rawText);
  const mode =
    requestedMode === "reading"
      ? "reading"
      : requestedMode === "listening"
        ? "listening"
        : lesson.audioUrl || lesson.sourceType === "youtube"
          ? "listening"
          : "reading";
  const skill: SkillId = mode === "listening" ? "listening" : "reading";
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
      <PageWash skill={skill} />
      <div className={h.head} data-lesson-head>
        <nav className={h.back} aria-label="Navigation de la leçon">
          <ControlLink
            href={mode === "listening" ? "/listening" : "/reading"}
            icon={<BackIcon size={iconSize.md} />}
          >
            {mode === "listening" ? "Écoute" : "Lecture"}
          </ControlLink>
          <ControlLink
            href={`/study/${id}?mode=${mode === "listening" ? "reading" : "listening"}`}
            icon={mode === "listening" ? <LessonIcon size={iconSize.md} /> : <ListenIcon size={iconSize.md} />}
          >
            Passer en mode {mode === "listening" ? "lecture" : "écoute"}
          </ControlLink>
          {lesson.sourceUrl && (
            <a
              href={lesson.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className={h.source}
            >
              <GoIcon size={iconSize.sm} aria-hidden="true" /> Source originale
            </a>
          )}
        </nav>
        <span className={h.kicker}>
          <SkillMark skill={skill} size="md" />
          <span className={t.label}>
            {skills[skill].label} · Espace d’étude
          </span>
          <Badge>Niveau {lesson.cefrLevel}</Badge>
        </span>
        <h1 className={t.pageTitle}>{lesson.title}</h1>
      </div>
      <div className="stack">
        {notice && <p className="notice">{notice}</p>}
        {buildShown && build && (
          <LessonBuildStatus
            initial={build}
            canRetrySource={!!lesson.audioUrl || (!!lesson.sourceUrl && lesson.sourceType !== "upload")}
          />
        )}
        {!filling && missingParts.length > 0 && (
          <Surface as="p" material="sunken" padding="compact" className="small">
            {partialLessonNote(missingParts)}
          </Surface>
        )}
        {questionsTooShort && (
          <Surface as="p" material="sunken" padding="compact" className="small">
            {QUESTIONS_TOO_SHORT_NOTE}
          </Surface>
        )}
        {!filling && lesson.analysisStatus !== "ready" && lesson.analysisStatus !== "partial" && (
          <AnalysisPanel
            id={id}
            hasText={!!lesson.rawText}
            audio={!!lesson.audioUrl}
          />
        )}
        {(!filling || lesson.rawText.trim()) && (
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
          missingParts={missingParts}
          layout={mode === "reading" && desk !== "classic" ? "focus" : "desk"}
        />
        )}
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
