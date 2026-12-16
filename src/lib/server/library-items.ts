// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import "server-only";
import { isStarterItem } from "@/lib/starter-pack";
import { db } from "@/lib/db";
import { getExamLibraryItems } from "@/lib/server/exam-library";
import { listScheduledActivities } from "@/lib/server/scheduled-activities";
import { canonicalExamFormat, examFormatFromTags } from "@/lib/library-search";
import { scheduledActivityLink } from "@/lib/schedule/activity-launch";
import { studentActivityCopy } from "@/lib/schedule/student-copy";
import type { LibraryItem } from "@/lib/library-items";
import type { ActivityTask } from "@/components/flashcards/ActivityCard";

function parseArray(value: string | null | undefined): string[] {
  try {
    const parsed: unknown = JSON.parse(value || "[]");
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function excerpt(value: string, limit = 180) {
  const text = value.replace(/\s+/g, " ").trim();
  return text.length > limit ? `${text.slice(0, limit).trimEnd()}…` : text;
}

const activityKinds = new Set([
  "listening",
  "reading",
  "writing",
  "grammar",
  "vocabulary",
  "speaking",
]);

/**
 * The activities the library keeps: the ones the learner made on demand, and planned ones they have
 * started or had corrected. Planned ones only ticked, or not yet touched (even if prepared ahead),
 * stay in Activités and the Planifier (12.22's default; the user can widen it).
 */
export function libraryActivityItems(tasks: ActivityTask[]): LibraryItem[] {
  return tasks
    .filter(
      (task) => task.custom || task.resumeAttemptId || task.reportAttemptId,
    )
    .map((task) => {
      const a = task.activity;
      const copy = studentActivityCopy(a);
      const kind = (
        activityKinds.has(a.skill) ? a.skill : "reading"
      ) as LibraryItem["kind"];
      const date =
        task.lastAttemptedAt ||
        task.checkedAt ||
        `${task.dateKey}T12:00:00.000Z`;
      return {
        id: `${task.scheduleId}:${a.id}`,
        kind,
        entity: "scheduledActivity",
        title: copy.heading,
        typeLabel: a.demo ? "Pack de démo" : task.custom ? "Activité à la demande" : "Activité du plan",
        level: a.cefrLevel || "Niveaux variés",
        date,
        href:
          scheduledActivityLink(a, task.scheduleId) ||
          "/flashcards?tab=activities",
        tags: [
          a.demo ? "Démo" : task.custom ? "À la demande" : task.scheduleTitle || "Planifier",
          ...(a.focusItems ?? []),
        ].slice(0, 4),
        summary: copy.objective || copy.context || a.guidance || "",
        activity: a.checked
          ? "Validée"
          : task.resumeAttemptId
            ? "En cours"
            : task.reportAttemptId
              ? "Corrigée"
              : "À commencer",
        activityCount: task.reportAttemptId || task.lastAttemptedAt ? 1 : 0,
        task,
      } satisfies LibraryItem;
    });
}

/** Every item of « Mes leçons », newest first, read from where each one lives. */
export async function getLibraryItems(): Promise<LibraryItem[]> {
  const [
    media,
    attempts,
    writing,
    grammar,
    sessions,
    vocabularySessions,
    sets,
    packs,
    speaking,
    conversations,
    examItems,
    tasks,
  ] = await Promise.all([
    db.lesson.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        sourceType: true,
        primarySkill: true,
        cefrLevel: true,
        tagsJson: true,
        createdAt: true,
        analysisStatus: true,
        _count: { select: { quizQuestions: true } },
      },
    }),
    db.quizAttempt.findMany({
      orderBy: { createdAt: "desc" },
      select: { lessonId: true, score: true, total: true },
    }),
    db.writingPrompt.findMany({
      where: { generated: true },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        instructions: true,
        examType: true,
        promptType: true,
        targetCefr: true,
        tagsJson: true,
        createdAt: true,
        minWords: true,
        maxWords: true,
        suggestedWords: true,
        _count: { select: { submissions: true } },
        submissions: {
          orderBy: { submittedAt: "desc" },
          take: 1,
          select: {
            scoreGrammar: true,
            scoreVocabulary: true,
            scoreCoherence: true,
          },
        },
      },
    }),
    db.grammarLesson.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        concept: true,
        titleFrench: true,
        level: true,
        summaryFrench: true,
        tagsJson: true,
        createdAt: true,
      },
    }),
    db.practiceSession.findMany({
      where: { kind: "grammar", answers: { some: {} } },
      orderBy: { createdAt: "desc" },
      select: { reference: true, answers: { select: { correct: true } } },
    }),
    db.practiceSession.findMany({
      where: { kind: "vocabulary", answers: { some: {} } },
      orderBy: { createdAt: "desc" },
      select: { reference: true, answers: { select: { correct: true } } },
    }),
    db.dailyWordSet.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        theme: true,
        cefrLevel: true,
        wordIdsJson: true,
        createdAt: true,
      },
    }),
    db.vocabularyPack.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        cefrLevel: true,
        focus: true,
        wordIdsJson: true,
        createdAt: true,
      },
    }),
    db.speakingPrompt.findMany({
      where: { generated: true },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        scenario: true,
        promptType: true,
        targetCefr: true,
        createdAt: true,
        speakMinutes: true,
        _count: { select: { submissions: true } },
      },
    }),
    db.dailyConversation.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        topic: true,
        category: true,
        level: true,
        titleFrench: true,
        objectiveFrench: true,
        version: true,
        createdAt: true,
        _count: { select: { attempts: true } },
      },
    }),
    getExamLibraryItems(),
    listScheduledActivities(),
  ]);

  const items: LibraryItem[] = [];
  const attemptsByLesson = new Map<string, { best: number; count: number }>();
  for (const attempt of attempts) {
    const prior = attemptsByLesson.get(attempt.lessonId);
    const score = attempt.total
      ? Math.round((100 * attempt.score) / attempt.total)
      : 0;
    attemptsByLesson.set(attempt.lessonId, {
      best: Math.max(prior?.best ?? 0, score),
      count: (prior?.count ?? 0) + 1,
    });
  }
  const grammarPractice = new Map<
    string,
    { correct: number; total: number; sessions: number }
  >();
  for (const session of sessions) {
    if (!session.reference) continue;
    const progress = grammarPractice.get(session.reference) ?? {
      correct: 0,
      total: 0,
      sessions: 0,
    };
    progress.correct += session.answers.filter(
      (answer) => answer.correct,
    ).length;
    progress.total += session.answers.length;
    progress.sessions++;
    grammarPractice.set(session.reference, progress);
  }
  const vocabularyPractice = new Map<
    string,
    { correct: number; total: number; sessions: number }
  >();
  for (const session of vocabularySessions) {
    if (!session.reference) continue;
    const progress = vocabularyPractice.get(session.reference) ?? {
      correct: 0,
      total: 0,
      sessions: 0,
    };
    progress.correct += session.answers.filter(
      (answer) => answer.correct,
    ).length;
    progress.total += session.answers.length;
    progress.sessions++;
    vocabularyPractice.set(session.reference, progress);
  }

  for (const lesson of media) {
    if (
      examItems.some(
        (item) => item.entity === "lesson" && item.id === lesson.id,
      )
    )
      continue;
    const kind = ["listening", "reading", "writing"].includes(
      lesson.primarySkill,
    )
      ? (lesson.primarySkill as LibraryItem["kind"])
      : "reading";
    const attemptsForLesson = attemptsByLesson.get(lesson.id);
    const generated = lesson.sourceType.startsWith("generated-");
    const title = lesson.title.trim() || "Leçon sans titre";
    items.push({
      id: lesson.id,
      kind,
      entity: "lesson",
      title,
      typeLabel: isStarterItem("lessons", lesson.id) ? "Pack de démo" : generated ? "Leçon générée" : "Document de cours",
      exam: examFormatFromTags(lesson.tagsJson),
      level: lesson.cefrLevel,
      date: lesson.createdAt.toISOString(),
      href:
        kind === "writing"
          ? `/writing?lesson=${encodeURIComponent(lesson.id)}`
          : `/study/${encodeURIComponent(lesson.id)}?mode=${kind}`,
      tags: [
        generated ? "Créée avec l’IA" : lesson.sourceType,
        ...parseArray(lesson.tagsJson),
      ].slice(0, 4),
      summary: `${kind === "listening" ? "Support audio" : kind === "writing" ? "Support d’expression écrite" : "Texte de compréhension écrite"}${lesson.analysisStatus === "partial" ? " · Prête en partie" : lesson.analysisStatus !== "ready" ? " · Analyse en préparation" : ""}`,
      activity: attemptsForLesson
        ? `${attemptsForLesson.count} quiz · meilleur résultat ${attemptsForLesson.best} %`
        : lesson._count.quizQuestions
          ? `${lesson._count.quizQuestions} questions · à pratiquer`
          : "À découvrir",
      activityCount: attemptsForLesson?.count ?? 0,
    });
  }

  for (const prompt of writing) {
    const latest = prompt.submissions[0];
    const score = latest
      ? Math.round(
          (latest.scoreGrammar +
            latest.scoreVocabulary +
            latest.scoreCoherence) /
            3,
        )
      : null;
    items.push({
      id: prompt.id,
      kind: "writing",
      entity: "writingPrompt",
      title: prompt.title,
      typeLabel: "Consigne d’écriture",
      exam: canonicalExamFormat(prompt.examType),
      level: prompt.targetCefr,
      date: prompt.createdAt.toISOString(),
      href: `/writing?prompt=${encodeURIComponent(prompt.id)}`,
      tags: [
        prompt.examType === "general"
          ? "Français général"
          : prompt.examType.toUpperCase(),
        prompt.promptType.replaceAll("_", " "),
        ...parseArray(prompt.tagsJson),
      ].slice(0, 4),
      summary: excerpt(prompt.instructions),
      activity: prompt._count.submissions
        ? `${prompt._count.submissions} texte${prompt._count.submissions > 1 ? "s" : ""} · dernière note ${score ?? "—"} %`
        : `${prompt.minWords ?? prompt.suggestedWords}${prompt.maxWords ? `–${prompt.maxWords}` : "+"} mots · à rédiger`,
      activityCount: prompt._count.submissions,
    });
  }

  for (const lesson of grammar) {
    const progress = grammarPractice.get(lesson.id);
    items.push({
      id: lesson.id,
      kind: "grammar",
      entity: "grammarLesson",
      title: lesson.titleFrench || lesson.concept,
      typeLabel: "Leçon de grammaire",
      level: lesson.level,
      date: lesson.createdAt.toISOString(),
      href: `/grammar/${encodeURIComponent(lesson.id)}`,
      tags: parseArray(lesson.tagsJson).slice(0, 4),
      summary: excerpt(lesson.summaryFrench),
      activity: progress?.total
        ? `${progress.sessions} séance${progress.sessions > 1 ? "s" : ""} · ${progress.correct}/${progress.total} bonnes réponses`
        : "Leçon prête · quiz à faire",
      activityCount: progress?.sessions ?? 0,
    });
  }

  for (const prompt of speaking) {
    const exam =
      prompt.promptType.startsWith("tcf") ||
      ["task1", "task2", "task3"].includes(prompt.promptType)
        ? "TCF Canada"
        : prompt.promptType.startsWith("tef") ||
            ["sectionA", "sectionB"].includes(prompt.promptType)
          ? "TEF Canada"
          : "Français général";
    const taskLabel = prompt.promptType.includes("task1")
      ? "TCF · Tâche 1 · Entretien"
      : prompt.promptType.includes("task2")
        ? "TCF · Tâche 2 · Interaction"
        : prompt.promptType.includes("task3")
          ? "TCF · Tâche 3 · Opinion argumentée"
          : prompt.promptType.includes("sectionA")
            ? "TEF · Section A · Renseignements"
            : prompt.promptType.includes("sectionB")
              ? "TEF · Section B · Convaincre"
              : prompt.promptType.includes("opinion")
                ? "Français général · Monologue d’opinion"
                : prompt.promptType.includes("dialogue")
                  ? "Français général · Dialogue"
                  : "Expression orale";
    items.push({
      id: prompt.id,
      kind: "speaking",
      entity: "speakingPrompt",
      title: prompt.title,
      typeLabel: "Leçon orale",
      exam,
      level: prompt.targetCefr,
      date: prompt.createdAt.toISOString(),
      href: `/speaking?mode=lesson&promptId=${encodeURIComponent(prompt.id)}`,
      tags: [exam, taskLabel],
      summary: excerpt(prompt.scenario),
      activity: prompt._count.submissions
        ? `${prompt._count.submissions} prise${prompt._count.submissions > 1 ? "s" : ""} de parole`
        : `${prompt.speakMinutes ?? 3} min · à pratiquer`,
      activityCount: prompt._count.submissions,
    });
  }

  for (const conversation of conversations) {
    items.push({
      id: conversation.id,
      kind: "daily-french",
      entity: "dailyConversation",
      title: conversation.titleFrench,
      typeLabel: isStarterItem("dailyConversations", conversation.id) ? "Pack de démo" : "Conversation guidée",
      level: conversation.level,
      date: conversation.createdAt.toISOString(),
      href: `/daily-french/${encodeURIComponent(conversation.id)}`,
      tags: [conversation.category, `Version ${conversation.version}`],
      summary: excerpt(conversation.objectiveFrench || conversation.topic),
      activity: conversation._count.attempts
        ? `${conversation._count.attempts} reprise${conversation._count.attempts > 1 ? "s" : ""}`
        : "Conversation · à commencer",
      activityCount: conversation._count.attempts,
    });
  }

  for (const set of sets) {
    const wordCount = parseArray(set.wordIdsJson).length;
    const progress = vocabularyPractice.get(set.id);
    items.push({
      id: set.id,
      kind: "vocabulary",
      entity: "dailyWordSet",
      title: set.theme,
      typeLabel: "Série de vocabulaire",
      level: set.cefrLevel,
      date: set.createdAt.toISOString(),
      href: `/vocabulary?mode=daily&set=${encodeURIComponent(set.id)}#serie-active`,
      tags: ["Série quotidienne", "Révision"],
      summary: `${wordCount} mots enregistrés dans cette série.`,
      activity: progress
        ? `${progress.sessions} séance${progress.sessions > 1 ? "s" : ""} · ${progress.correct}/${progress.total} bonnes réponses`
        : `${wordCount} mots · prêts à réviser`,
      activityCount: progress?.sessions ?? 0,
    });
  }

  for (const pack of packs) {
    const wordCount = parseArray(pack.wordIdsJson).length;
    const progress = vocabularyPractice.get(pack.id);
    items.push({
      id: pack.id,
      kind: "vocabulary",
      entity: "vocabularyPack",
      title: pack.title,
      typeLabel: "Parcours de vocabulaire",
      level: pack.cefrLevel,
      date: pack.createdAt.toISOString(),
      href: `/vocabulary?pack=${encodeURIComponent(pack.id)}#serie-active`,
      tags: [
        pack.focus === "theme"
          ? "Par thème"
          : pack.focus === "verbs"
            ? "Verbes"
            : pack.focus === "connectors"
              ? "Connecteurs"
              : "Mots essentiels",
        "Série générée",
      ],
      summary: `${wordCount} fiches de vocabulaire créées pour ce parcours.`,
      activity: progress
        ? `${progress.sessions} séance${progress.sessions > 1 ? "s" : ""} · ${progress.correct}/${progress.total} bonnes réponses`
        : `${wordCount} mots · prêts à réviser`,
      activityCount: progress?.sessions ?? 0,
    });
  }

  items.push(...examItems);
  items.push(...libraryActivityItems(tasks as ActivityTask[]));
  return items.sort((a, b) => +new Date(b.date) - +new Date(a.date));
}
