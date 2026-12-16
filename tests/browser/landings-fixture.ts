// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "../../src/lib/db";
import type { Page } from "./fixtures";

/**
 * Library content for the skill landings (12.2): listening and reading lessons in several states,
 * writing exercises with a draft and corrections, exam sets, and quiz attempts, so every part of a
 * landing (what to resume, what is new, what is done) has something real to show.
 */
const ago = (days: number) => new Date(Date.now() - days * 86_400_000 - 3_600_000);

export async function clearLandings() {
  await db.quizAttempt.deleteMany({});
  await db.writingSubmission.deleteMany({});
  await db.writingDraft.deleteMany({});
  await db.writingPrompt.deleteMany({});
  await db.lessonPart.deleteMany({});
  await db.practiceSession.deleteMany({
    where: { kind: { in: ["competency_exam_set", "competency_exam_attempt", "reading_exam_set", "reading_exam_attempt"] } },
  });
  await db.lesson.deleteMany({});
}

const listening: Array<[string, string, string, string, string, number]> = [
  // title, sourceType, level, status, tags, days ago
  ["Journal en français facile : la rentrée des classes", "rfi", "B1", "ready", '["TCF Canada"]', 0],
  ["Entretien : changer de métier à quarante ans", "youtube", "B2", "ready", '["TEF Canada"]', 1],
  ["Message vocal : un rendez-vous déplacé", "generated", "A2", "ready", '["TCF Canada"]', 2],
  ["Reportage : le marché du logement à Montréal", "rfi", "B2", "partial", "[]", 4],
  ["Chronique : pourquoi dort-on moins bien en ville ?", "upload", "C1", "ready", "[]", 6],
  ["Annonce en gare : un train supprimé", "generated", "A2", "pending", '["TCF Canada"]', 9],
  ["Débat : faut-il interdire les voitures au centre-ville ?", "youtube", "B2", "ready", '["TEF Canada"]', 15],
];
const reading: Array<[string, string, string, string, string, number]> = [
  ["Le télétravail, trois ans après", "text", "B2", "ready", '["TCF Canada"]', 0],
  ["Lettre d’un propriétaire à ses locataires", "text", "B1", "ready", '["TEF Canada"]', 2],
  ["Série TCF : documents de la vie quotidienne", "generated-reading-exam", "B1", "ready", '["TCF Canada"]', 3],
  ["Les bibliothèques, nouveaux lieux de vie", "url", "B2", "partial", "[]", 5],
  ["Petites annonces : trouver une colocation", "text", "A2", "ready", "[]", 8],
  ["Éditorial : le prix de la gratuité", "text", "C1", "pending", "[]", 12],
];
const writing: Array<[string, string, string, string, number, number | null, number]> = [
  // title, promptType, examType, level, minWords, maxWords, days ago
  ["Inviter un ami à un événement", "tcf_task1", "tcf", "B1", 60, 120, 0],
  ["Raconter une expérience de bénévolat", "tcf_task2", "tcf", "B1", 120, 150, 1],
  ["Pour ou contre le télétravail ?", "tcf_task3", "tcf", "B2", 120, 180, 3],
  ["Fait divers : la suite de l’article", "tef_sectionA", "tef", "B1", 80, null, 5],
  ["Lettre au journal : les transports", "tef_sectionB", "tef", "B2", 200, null, 7],
  ["Courriel à un collègue", "general_email", "general", "A2", 50, 90, 10],
];

export async function seedLandings(amount: "many" | "few" | "none" = "many") {
  await clearLandings();
  if (amount === "none") return;
  const take = amount === "few" ? 2 : 99;
  const lessons = [];
  for (const [skill, rows] of [["listening", listening], ["reading", reading]] as const)
    for (const [title, sourceType, cefrLevel, analysisStatus, tagsJson, days] of rows.slice(0, take))
      lessons.push(
        await db.lesson.create({
          data: {
            title, sourceType, primarySkill: skill, cefrLevel, analysisStatus, tagsJson,
            rawText: "Un texte court pour la bibliothèque.", durationSeconds: skill === "listening" ? 95 + days * 20 : null,
            createdAt: ago(days),
          },
        }),
      );
  // Done once or twice: the second listening lesson, the last listening one, the second reading one.
  const done = lessons.filter((_, index) => [1, 6, 8, 11].includes(index));
  for (const [index, lesson] of done.entries())
    await db.quizAttempt.create({
      data: { lessonId: lesson.id, answersJson: "{}", score: 6 + index, total: 10, createdAt: ago(index) },
    });
  const prompts = [];
  for (const [title, promptType, examType, targetCefr, minWords, maxWords, days] of writing.slice(0, take))
    prompts.push(
      await db.writingPrompt.create({
        data: {
          title, promptType, examType, targetCefr, minWords, maxWords, generated: true,
          instructions: "Rédigez un texte clair et organisé.", createdAt: ago(days),
        },
      }),
    );
  // One draft in progress, and one exercise corrected twice.
  await db.writingDraft.create({
    data: { promptId: prompts[0].id, text: "Salut Camille, je t’écris pour t’inviter au concert de samedi. " },
  });
  if (prompts[1])
    for (const days of [1, 3])
      await db.writingSubmission.create({
        data: {
          promptId: prompts[1].id, userText: "L’an dernier, j’ai aidé dans une association.", wordCount: 132,
          estimatedCefr: "B1", estimatedNclc: 6, scoreGrammar: 68 + days, scoreVocabulary: 72, scoreCoherence: 70,
          feedbackJson: "{}", submittedAt: ago(days),
        },
      });
  if (amount === "few") return;
  // Lessons made through the build (7.6): one stopped before its questions (it can't be studied),
  // one with its questions but stopped before the rest (ready in part), and a reading lesson with
  // no text and no build, which the reading landing has always hidden.
  const stopped = await db.lesson.create({
    data: {
      title: "Podcast : les métiers de demain", sourceType: "youtube", primarySkill: "listening", cefrLevel: "B2",
      rawText: "Un texte.", analysisStatus: "pending", sourceUrl: "https://www.youtube.com/watch?v=x", createdAt: ago(1),
    },
  });
  await db.lessonPart.createMany({
    data: [
      { lessonId: stopped.id, part: "source", status: "done" },
      { lessonId: stopped.id, part: "questions", status: "failed", error: "test" },
      { lessonId: stopped.id, part: "translations", status: "pending" },
    ],
  });
  const partial = await db.lesson.create({
    data: {
      title: "Article : la ville à vélo", sourceType: "url", primarySkill: "reading", cefrLevel: "B1",
      rawText: "Un texte assez long pour être lu.", analysisStatus: "ready", createdAt: ago(1),
    },
  });
  await db.lessonPart.createMany({
    data: [
      { lessonId: partial.id, part: "source", status: "done" },
      { lessonId: partial.id, part: "questions", status: "done" },
      { lessonId: partial.id, part: "vocabulary", status: "failed", error: "test" },
    ],
  });
  await db.lesson.create({
    data: { title: "Brouillon vide", sourceType: "text", primarySkill: "reading", rawText: "", createdAt: ago(0) },
  });
  for (const [skill, exam, scope, level, count] of [
    ["listening", "tcf", "full", "", 39],
    ["listening", "tef", "series", "B1", 10],
    ["reading", "tcf", "targeted", "B2", 8],
    ["writing", "tcf", "full", "", 0],
  ] as const)
    await db.practiceSession.create({
      data: {
        kind: "competency_exam_set", status: "completed", questionsJson: "[]", questionCount: count,
        durationSeconds: count * 55,
        metaJson: JSON.stringify({
          title: `${exam.toUpperCase()} Canada · ${scope === "full" ? "examen complet" : "série d’entraînement"}`,
          config: { skill, exam, scope, level },
        }),
        createdAt: ago(4),
      },
    });
}

export async function openLanding(page: Page, path: string, theme: "light" | "dark", width: number) {
  await page.setViewportSize({ width, height: width > 500 ? 1000 : 844 });
  await page.addInitScript(
    (value) => localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value, accent: "green" })),
    theme,
  );
  await page.goto(path);
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: "[data-tutor-launcher], nextjs-portal { display: none !important; }" });
  await page.mouse.move(0, 0);
  await page.waitForTimeout(700);
}
