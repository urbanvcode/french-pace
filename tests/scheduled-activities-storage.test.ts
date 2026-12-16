// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import type { Activity } from "../src/lib/schedule/planner";
import { tmpdir } from "node:os";

test("scheduled practice persists fresh attempts, AI feedback, retries, resources and moved tasks", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "frenchprep-activity-test-"));
  const schema = path.join(dir, "schema.prisma"),
    url = `file:${path.join(dir, "isolated.db").replaceAll("\\", "/")}`;
  writeFileSync(path.join(dir, "isolated.db"), "");
  writeFileSync(
    schema,
    readFileSync("prisma/schema.prisma", "utf8").replace("file:./dev.db", url),
  );
  execFileSync(
    process.execPath,
    [
      "node_modules/prisma/build/index.js",
      "db",
      "push",
      "--schema",
      schema,
      "--skip-generate",
    ],
    { stdio: "pipe" },
  );
  process.env.FRENCHPREP_TEST_DATABASE_URL = url;
  const { db } = await import("../src/lib/db");
  const actualService = await import("../src/lib/server/scheduled-activities");
  // Storage scenarios supply authoring fixtures; the independent reviewer has
  // its own response contract, covered separately by activity-generation tests.
  const service = {
    ...actualService,
    generateActivityAttempt(
      input: Parameters<typeof actualService.generateActivityAttempt>[0],
      generate?: Parameters<typeof actualService.generateActivityAttempt>[1],
    ) {
      return actualService.generateActivityAttempt(
        input,
        generate
          ? async (prompt) =>
              prompt.startsWith("REVUE RÉDACTIONNELLE INDÉPENDANTE")
                ? JSON.stringify({ approved: true, issues: [] })
                : generate(prompt)
          : undefined,
      );
    },
  };
  try {
    const activity: Activity = {
      id: "mission1",
      skill: "vocabulary",
      title: "Reformuler sans répétition",
      minutes: 12,
      learningStage: "application",
      cefrLevel: "B1",
      guidance:
        "Organisez un projet de tri des déchets sans répétition lexicale.",
      focusItems: ["renouvelable", "les déchets", "la biodiversité"],
      vocabularyDraft: {
        theme: "Mobilité et environnement",
        focus: "balanced",
        count: 5,
      },
    };
    const schedule = await db.studySchedule.create({
      data: {
        title: "Programme",
        track: "learning",
        currentLevel: "B1",
        targetLevel: "B2",
        planMode: "pace",
        hoursPerDay: 1,
        startDate: "2026-10-13",
        endDate: "2026-11-13",
        profileJson: "{}",
        summaryJson: "{}",
        days: {
          create: {
            dateKey: "2026-10-13",
            weekNumber: 1,
            dayLabel: "Mardi",
            totalMinutes: 12,
            activitiesJson: JSON.stringify([activity]),
          },
        },
      },
      include: { days: true },
    });
    const input = {
      scheduleId: schedule.id,
      activityId: activity.id,
      requestId: crypto.randomUUID(),
      provider: "gemini" as const,
    };
    const unrelated = await db.practiceSession.create({
      data: {
        kind: "grammar",
        reference: "revision",
        status: "in_progress",
        questionsJson: "[]",
      },
    });
    const writing = {
      format: "writing",
      title: "Un projet de tri au bureau",
      instructions:
        "Rédigez un plan pour trier les déchets sans répétitions lexicales.",
      suggestedWords: 80,
      hints: ["Variez les synonymes."],
    };
    const corruptData = {
      scheduleId: schedule.id, activityId: activity.id, activityJson: JSON.stringify(activity),
      provider: "manual", status: "in_progress", generatedJson: "{ broken",
    };
    const brokenPrior = await db.scheduledActivityAttempt.create({ data: { ...corruptData, requestId: crypto.randomUUID() } });
    const brokenCurrent = await db.scheduledActivityAttempt.create({ data: { ...corruptData, requestId: input.requestId } });
    assert.equal((await service.activityAttemptView(brokenCurrent.id)).unreadable, true);
    assert.equal((await service.activityGenerationProgress(input.requestId)).stage, "failed");
    assert.ok((await service.activityHistory(schedule.id, activity.id)).some(row => row.title === "Activité à recréer"));
    await assert.rejects(service.repeatActivityAttempt({ sourceId: brokenPrior.id, requestId: crypto.randomUUID() }), /Recréez/);
    let calls = 0;
    const first = await service.generateActivityAttempt(
      input,
      async (prompt) => {
        calls++;
        assert.match(prompt, /biodiversité/);
        return JSON.stringify(writing);
      },
    );
    assert.equal(first.attempt.unreadable, false);
    assert.equal((await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { id: first.attempt.id } })).schemaVersion, 1);
    assert.equal((await service.activityAttemptView(first.attempt.id)).exercise?.title, writing.title);
    assert.equal(first.attempt.writingPrompt?.promptType, "scheduled_activity");
    assert.equal(first.attempt.writingPrompt?.generated, false);
    await db.writingDraft.create({
      data: {
        promptId: first.attempt.writingPrompt!.id,
        text: "Notre projet protège la biodiversité.",
      },
    });
    const repeatRequestId = crypto.randomUUID();
    const repeated = await service.repeatActivityAttempt({
      sourceId: first.attempt.id,
      requestId: repeatRequestId,
    });
    assert.notEqual(repeated.attempt.id, first.attempt.id);
    assert.deepEqual(repeated.attempt.exercise, first.attempt.exercise);
    assert.notEqual(
      repeated.attempt.writingPrompt?.id,
      first.attempt.writingPrompt?.id,
    );
    assert.equal(repeated.attempt.submissions.length, 0);
    assert.equal(repeated.attempt.status, "in_progress");
    assert.equal(
      await db.writingDraft.findUnique({
        where: { promptId: repeated.attempt.writingPrompt!.id },
      }),
      null,
    );
    assert.equal(
      (
        await service.repeatActivityAttempt({
          sourceId: first.attempt.id,
          requestId: repeatRequestId,
        })
      ).attempt.id,
      repeated.attempt.id,
    );
    const same = await service.generateActivityAttempt(input, async () => {
      throw new Error("Do not regenerate");
    });
    assert.equal(same.attempt.id, first.attempt.id);
    assert.equal(
      (await service.listScheduledActivities(schedule.id))[0].resumeAttemptId,
      repeated.attempt.id,
    );
    assert.equal(calls, 1);
    // 14.2c: a failed request from before the page made this activity, retried from the queue,
    // opens the newest version instead of paying for another one.
    const stale = await db.scheduledActivityAttempt.create({
      data: {
        requestId: crypto.randomUUID(), scheduleId: schedule.id, activityId: activity.id,
        activityJson: JSON.stringify(activity), provider: "codex-cli", status: "failed",
        error: "Codex could not finish the request: workspace routing discovery failed",
        createdAt: new Date(Date.now() - 60 * 60_000),
      },
    });
    const replayed = await service.generateActivityAttempt(
      { ...input, requestId: stale.requestId },
      async () => {
        throw new Error("A stale retry must not generate");
      },
    );
    assert.equal(replayed.attempt.id, repeated.attempt.id);
    await db.scheduledActivityAttempt.delete({ where: { id: stale.id } });
    const next = await service.generateActivityAttempt(
      { ...input, requestId: crypto.randomUUID() },
      async (prompt) => {
        assert.match(prompt, /Un projet de tri au bureau/);
        return JSON.stringify({
          ...writing,
          title: "Un projet de tri à l’école",
          instructions:
            "Rédigez un plan de tri des déchets pour votre école sans répétitions lexicales.",
        });
      },
    );
    assert.notEqual(next.attempt.id, first.attempt.id);
    await db.scheduledActivityAttempt.delete({ where: { id: brokenPrior.id } });
    const { POST: evaluateWriting } =
      await import("../src/app/api/writing/route");
    const userText =
      "Notre projet protège la biodiversité avec une énergie renouvelable.";
    const evaluationInput = {
      promptId: next.attempt.writingPrompt!.id,
      userText,
      provider: "manual",
    };
    const exported = await (
      await evaluateWriting(
        new Request("http://localhost/api/writing", {
          method: "POST",
          body: JSON.stringify(evaluationInput),
        }),
      )
    ).json();
    assert.match(exported.prompt, /variété lexicale/);
    const evaluation = {
      schemaVersion: 3,
      estimatedCefr: "B1",
      estimatedNclc: 5,
      scoreGrammar: 85,
      scoreVocabulary: 90,
      scoreCoherence: 85,
      taskAchievement: "Le vocabulaire cible est réemployé correctement.",
      summary: "Les mots sont employés dans leur sens attendu.",
      corrections: [],
      connectorAudit: "Aucun connecteur imposé.",
      nextSteps: ["Développez votre plan de projet."],
      rewrite: userText,
      activityAssessment: {
        skill: "vocabulary",
        goal: "Réemployer le vocabulaire du développement durable.",
        overall: "developing",
        targets: [
          {
            target: "la biodiversité",
            status: "met",
            evidence: "la biodiversité",
            explanation: "Le terme est employé dans son sens environnemental.",
          },
        ],
        nextPractice: "Ajoutez deux étapes au projet en variant les verbes.",
      },
    };
    const correctedResponse = await evaluateWriting(
      new Request("http://localhost/api/writing", {
        method: "POST",
        body: JSON.stringify({
          ...evaluationInput,
          response: JSON.stringify(evaluation),
        }),
      }),
    );
    assert.equal(correctedResponse.status, 200);
    const corrected = await correctedResponse.json();
    assert.equal(corrected.result.activityAssessment.skill, "vocabulary");
    assert.equal(
      (await service.activityAttemptView(next.attempt.id)).status,
      "completed",
    );
    const reused = await (
      await evaluateWriting(
        new Request("http://localhost/api/writing", {
          method: "POST",
          body: JSON.stringify(evaluationInput),
        }),
      )
    ).json();
    assert.equal(reused.id, corrected.id);
    // Chunk M.2: Activity on the one judgement. The mission's level (B1) is never in the prompt, and the
    // level stored is the text's (C1 here), not the mission's. Before M.2 the prompt named « niveau B1 »
    // and a reply in the judgement's shape was refused.
    const judgedText =
      "Notre projet, ambitieux mais réaliste, préserve la biodiversité tout en favorisant une énergie renouvelable.";
    const judgedInput = { ...evaluationInput, userText: judgedText };
    const judgedPrompt = (
      await (
        await evaluateWriting(
          new Request("http://localhost/api/writing", { method: "POST", body: JSON.stringify(judgedInput) }),
        )
      ).json()
    ).prompt as string;
    assert.doesNotMatch(judgedPrompt, /cefrLevel|niveau B1/);
    const crit = { score: 17, band: "C1", explanation: "Maîtrise constante.", evidence: "ambitieux mais réaliste" };
    const judgedResponse = await evaluateWriting(
      new Request("http://localhost/api/writing", {
        method: "POST",
        body: JSON.stringify({
          ...judgedInput,
          response: JSON.stringify({
            onTopic: { verdict: "on_topic", reason: "Le plan répond à la consigne." },
            level: { cefr: "C1", evidence: "Structures nuancées et vocabulaire précis." },
            criteria: { task: crit, register: crit, coherence: crit, vocabulary: crit, accuracy: crit },
            requirements: [{ requirement: "Réemployer le vocabulaire", status: "met", evidence: "la biodiversité" }],
            corrections: [],
            connectorAudit: "« tout en » est juste.",
            taskAchievement: "Réussi.",
            summary: "Très bon réemploi.",
            nextSteps: ["Ajoutez une étape."],
            rewrite: judgedText,
            activityAssessment: evaluation.activityAssessment,
          }),
        }),
      }),
    );
    assert.equal(judgedResponse.status, 200);
    const judged = await judgedResponse.json();
    assert.equal(judged.result.estimatedCefr, "C1");
    assert.equal(
      (await db.writingSubmission.findUniqueOrThrow({ where: { id: judged.id } })).estimatedCefr,
      "C1",
    );
    const taskWithReport = (
      await service.listScheduledActivities(schedule.id)
    )[0];
    assert.equal(taskWithReport.reportAttemptId, next.attempt.id);
    assert.ok(taskWithReport.lastAttemptedAt);
    assert.ok(taskWithReport.lastCorrectedAt);
    assert.equal(
      (await service.listScheduledActivities(schedule.id))[0].resumeAttemptId,
      repeated.attempt.id,
    );
    assert.notEqual(
      next.attempt.writingPrompt!.id,
      first.attempt.writingPrompt!.id,
    );
    assert.equal(
      (
        await db.writingDraft.findUniqueOrThrow({
          where: { promptId: first.attempt.writingPrompt!.id },
        })
      ).text,
      "Notre projet protège la biodiversité.",
    );
    const questions = ["renouvelable", "déchets", "biodiversité"].map(
      (word, i) => ({
        id: `q${i}`,
        question: `Quelle phrase reformule le mieux celle qui parle de ${word} ?`,
        practiceFormat: "choice",
        responseType: "choice",
        options: [`Nous protégeons ${word}.`, `Nous oublions ${word}.`, `Nous vendons ${word}.`, `Nous cachons ${word}.`],
        correctIndex: 0,
        explanation:
          "Cette formulation conserve le sens et évite les répétitions.",
      }),
    );
    const interactive = await service.generateActivityAttempt(
      { ...input, requestId: crypto.randomUUID() },
      async () =>
        JSON.stringify({
          format: "interactive",
          title: "Varier son vocabulaire",
          instructions: "Reformulez chacune des trois phrases.",
          questions,
        }),
    );
    assert.equal(interactive.attempt.exercise?.format, "interactive");
    assert.equal(
      JSON.stringify(interactive.attempt.exercise).includes("expectedAnswer"),
      false,
    );
    assert.equal(
      JSON.stringify(interactive.attempt.exercise).includes("correctIndex"),
      false,
    );
    const responses = {
      q0: "Nous protégeons renouvelable.",
      q1: "Nous protégeons déchets.",
      q2: "Nous protégeons biodiversité.",
    };
    await service.saveActivityResponses(interactive.attempt.id, responses, 0);
    await assert.rejects(
      service.saveActivityResponses(interactive.attempt.id, responses, 0),
      /autre onglet/,
    );
    const manual = await service.evaluateActivityAttempt(
      interactive.attempt.id,
      "manual",
    );
    assert.ok(manual.prompt);
    const feedback = {
      summary:
        "Vos formulations respectent la consigne et varient le vocabulaire.",
      nextStep: "Réutilisez ces mots dans un autre contexte.",
      answers: questions.map((q) => ({
        questionId: q.id,
        verdict: "correct",
        correction: responses[q.id as keyof typeof responses],
        explanation:
          "Cette alternative est grammaticale et respecte l’objectif de la reformulation.",
        alternatives: [],
      })),
    };
    const evaluated = await service.evaluateActivityAttempt(
      interactive.attempt.id,
      "gemini",
      undefined,
      async () => JSON.stringify(feedback),
    );
    assert.equal(evaluated.attempt.status, "completed");
    assert.deepEqual(evaluated.attempt.responses, responses);
    // Keys and the review arrive with the correction, and only then.
    assert.equal(interactive.attempt.results, null);
    assert.equal(evaluated.attempt.results?.review.length, 3);
    assert.equal(evaluated.attempt.results?.review[0].verdict, "correct");
    assert.equal(typeof (evaluated.attempt.results?.grades.q0 as { correctIndex?: number }).correctIndex, "number");

    await service.evaluateActivityAttempt(
      interactive.attempt.id,
      "gemini",
      undefined,
      async () => {
        throw new Error("Saved feedback must be reused");
      },
    );
    assert.equal(
      await db.practiceAnswer.count({
        where: {
          sessionId: (
            await db.scheduledActivityAttempt.findUniqueOrThrow({
              where: { id: interactive.attempt.id },
            })
          ).practiceSessionId!,
        },
      }),
      3,
    );
    assert.equal(
      (
        await db.scheduleDay.findUniqueOrThrow({
          where: { id: schedule.days[0].id },
        })
      ).completed,
      false,
    );
    const pending = await service.generateActivityAttempt({
      ...input,
      requestId: crypto.randomUUID(),
      provider: "manual",
    });
    assert.ok(pending.prompt);
    assert.equal(pending.attempt.status, "pending");
    const failedInput = { ...input, requestId: crypto.randomUUID() };
    await assert.rejects(
      service.generateActivityAttempt(failedInput, async () => "{}"),
    );
    assert.equal(
      (
        await db.scheduledActivityAttempt.findUniqueOrThrow({
          where: { requestId: failedInput.requestId },
        })
      ).status,
      "failed",
    );
    await service.generateActivityAttempt(failedInput, async () =>
      JSON.stringify({
        ...writing,
        instructions:
          "Proposez un plan de tri des déchets dans votre quartier sans répétitions lexicales.",
      }),
    );
    const concurrentInput = { ...input, requestId: crypto.randomUUID() };
    let release!: (s: string) => void, signal!: () => void;
    const started = new Promise<void>((resolve) => {
      signal = resolve;
    });
    const job = service.generateActivityAttempt(concurrentInput, () => {
      signal();
      return new Promise((resolve) => {
        release = resolve;
      });
    });
    await started;
    await assert.rejects(
      service.generateActivityAttempt(concurrentInput, async () =>
        JSON.stringify(writing),
      ),
      /déjà en préparation/,
    );
    release(
      JSON.stringify({
        ...writing,
        instructions:
          "Proposez un plan de tri des déchets à la bibliothèque sans répétitions lexicales.",
      }),
    );
    const concurrent = await job;
    let duplicateCalls = 0;
    await assert.rejects(
      service.generateActivityAttempt(
        { ...input, requestId: crypto.randomUUID() },
        async () => {
          duplicateCalls++;
          return JSON.stringify(writing);
        },
      ),
      /répète une pratique récente/,
    );
    assert.equal(
      duplicateCalls,
      6,
      "Invalid repeated variants exhaust the bounded automatic repair budget",
    );
    await db.scheduledActivityAttempt.updateMany({
      where: { scheduleId: schedule.id },
      data: { status: "completed" },
    });
    await db.scheduledActivityAttempt.deleteMany({
      where: { scheduleId: schedule.id, generatedJson: "" },
    });
    const { GET } = await import("../src/app/api/scheduled-activities/route");
    const reopened = await (
      await GET(
        new Request(
          `http://localhost/api/scheduled-activities?schedule=${schedule.id}&activity=${activity.id}`,
        ),
      )
    ).json();
    assert.equal(reopened.attempt.status, "completed");
    assert.equal(reopened.attempt.id, concurrent.attempt.id);
    assert.equal(
      (await service.listScheduledActivities(schedule.id))[0].resumeAttemptId,
      null,
    );
    assert.equal(
      (
        await db.practiceSession.findUniqueOrThrow({
          where: { id: unrelated.id },
        })
      ).status,
      "in_progress",
    );
    const studioLesson = await db.grammarLabLesson.create({
      data: { id: "studio:g-test-plus-que-parfait", title: "Le plus-que-parfait : raconter un fait antérieur", topic: "g-test-plus-que-parfait", level: "B2" },
    });
    const studioRevision = await db.grammarLabRevision.create({
      data: { lessonId: studioLesson.id, number: 1, contentJson: "{}", metadataJson: JSON.stringify({ plan: { topic: "Le plus-que-parfait" } }) },
    });
    await db.grammarLabLesson.update({
      where: { id: studioLesson.id }, data: { activeRevisionId: studioRevision.id },
    });
    const grammarResources = await service.activityResources(schedule.id, {
      id: "grammar-recall", skill: "grammar", title: "Rappel sans notes : le plus-que-parfait",
      grammarTopicId: "plus-que-parfait", minutes: 10,
    });
    assert.equal(grammarResources.selected?.id, studioLesson.id);
    assert.equal(grammarResources.selected?.href, "/grammar?lesson=g-test-plus-que-parfait");
    assert.ok(grammarResources.createHref.startsWith("/grammar?"));
    await db.grammarLabLesson.delete({ where: { id: studioLesson.id } });
    const activityWord = await db.vocabularyItem.create({
      data: { french: activity.focusItems![0], english: "renewable" },
    });
    const series1 = await db.dailyWordSet.create({
      data: {
        dateKey: "2026-10-13",
        cefrLevel: "B1",
        theme: "Mobilité et environnement",
        wordIdsJson: JSON.stringify([activityWord.id]),
      },
    });
    const series2 = await db.dailyWordSet.create({
      data: {
        dateKey: "2026-10-14",
        cefrLevel: "B1",
        theme: "Mobilité et environnement",
        wordIdsJson: JSON.stringify([activityWord.id]),
      },
    });
    assert.equal(
      (await service.activityResources(schedule.id, activity)).selected,
      null,
    );
    await service.chooseActivityResource(schedule.id, activity.id, series1.id);
    assert.equal(
      (
        await service.activityResources(schedule.id, {
          ...activity,
          id: "review",
        })
      ).selected?.id,
      series1.id,
    );
    await db.dailyWordSet.delete({ where: { id: series1.id } });
    assert.equal(
      (await service.activityResources(schedule.id, activity)).selected?.id,
      series2.id,
    );
    await db.scheduleDay.update({
      where: { id: schedule.days[0].id },
      data: { dateKey: "2026-10-15" },
    });
    assert.equal(
      (await service.findScheduledActivity(schedule.id, activity.id))?.day
        .dateKey,
      "2026-10-15",
    );
    await db.scheduleDay.update({
      where: { id: schedule.days[0].id },
      data: { activitiesJson: "[]" },
    });
    assert.equal(
      await service.findScheduledActivity(schedule.id, activity.id),
      null,
    );
    assert.equal(
      (await service.activityAttemptView(first.attempt.id)).writingPrompt
        ?.title,
      writing.title,
    );
    assert.ok(
      (await service.activityHistory(schedule.id, activity.id)).length >= 5,
    );
    const { DELETE: deletePractice } =
      await import("../src/app/api/scheduled-activities/route");
    const removed = await deletePractice(
      new Request("http://localhost/api/scheduled-activities", {
        method: "DELETE",
        body: JSON.stringify({
          attemptId: next.attempt.id,
          scheduleId: schedule.id,
          activityId: activity.id,
        }),
      }),
    );
    assert.equal(removed.status, 200);
    assert.equal(
      await db.scheduledActivityAttempt.findUnique({
        where: { id: next.attempt.id },
      }),
      null,
    );
    assert.equal(
      await db.writingPrompt.findUnique({
        where: { id: next.attempt.writingPrompt!.id },
      }),
      null,
    );
    assert.equal(
      await db.writingSubmission.findUnique({ where: { id: corrected.id } }),
      null,
    );
    assert.ok(
      await db.writingPrompt.findUnique({
        where: { id: first.attempt.writingPrompt!.id },
      }),
    );
    const interactiveSessionId = (
      await db.scheduledActivityAttempt.findUniqueOrThrow({
        where: { id: interactive.attempt.id },
      })
    ).practiceSessionId!;
    const removedInteractive = await deletePractice(
      new Request("http://localhost/api/scheduled-activities", {
        method: "DELETE",
        body: JSON.stringify({
          attemptId: interactive.attempt.id,
          scheduleId: schedule.id,
          activityId: activity.id,
        }),
      }),
    );
    assert.equal(removedInteractive.status, 200);
    assert.equal(
      await db.practiceSession.findUnique({
        where: { id: interactiveSessionId },
      }),
      null,
    );
    assert.ok(
      await db.practiceSession.findUnique({ where: { id: unrelated.id } }),
    );
  } finally {
    await db.$disconnect();
    delete process.env.FRENCHPREP_TEST_DATABASE_URL;
    if (
      path.resolve(dir).startsWith(path.resolve(tmpdir()) + path.sep) &&
      path.basename(dir).startsWith("frenchprep-activity-test-")
    )
      rmSync(dir, { recursive: true, force: true });
  }
});
