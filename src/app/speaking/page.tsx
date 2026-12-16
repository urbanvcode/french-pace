// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import Link from "next/link";
import SpeakingScriptMode from "@/components/speaking/SpeakingScriptMode";
import FreeFlowConversation from "@/components/speaking/FreeFlowConversation";
import SpeakingLessonSession from "@/components/speaking/SpeakingLessonSession";
import SpeakingAudioMenu from "@/components/speaking/SpeakingAudioMenu";
import SpeakingLanding from "@/components/speaking/SpeakingLanding";
import { Library } from "@/components/landing/SkillLanding";
import { ControlLink } from "@/components/ui/ControlButton";
import { AiIcon, BackIcon, iconSize } from "@/components/ui/icons";
import PageWash from "@/components/ui/PageWash";
import SkillMark from "@/components/ui/SkillMark";
import Surface from "@/components/ui/Surface";
import t from "@/components/ui/Type.module.css";
import { getSpeakingLibrary } from "@/lib/server/skill-landing";
import { NON_PRACTICE_SPEAKING_KINDS } from "@/lib/learning-evidence";
import s from "./SpeakingPage.module.css";

/** A speaking task read from a stored SpeakingPrompt row (moved here from GuidedSpeakingLesson in 14.2). */
interface OralTaskItem {
  id: string;
  type: string;
  level: string;
  title: string;
  scenario: string;
  prepMinutes: number;
  speakMinutes: number;
  tips: string[];
  continuationTopics?: string[];
  coachActions?: Array<{ label: string; intent: string }>;
  responseStructure?: Array<{ step: string; purpose: string }>;
  openingLine?: string;
  openingSuggestions?: Array<{
    french: string;
    english?: string;
    tags: string[];
  }>;
}

export const dynamic = "force-dynamic";

export default async function SpeakingPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; promptId?: string }>;
}) {
  const search = await searchParams;
  if (search.mode === "script") {
    const schedule = await db.studySchedule.findFirst({
      where: { active: true },
      orderBy: { createdAt: "desc" },
      select: { examType: true, track: true, currentLevel: true },
    });
    const exam =
      schedule?.track === "exam" &&
      (schedule.examType === "tcf" || schedule.examType === "tef")
        ? schedule.examType
        : "general";
    return (
      <SpeakingScriptMode exam={exam} level={schedule?.currentLevel || "B1"} />
    );
  }
  const requestedMode = search.mode || (search.promptId ? "lesson" : undefined);
  const activeMode =
    requestedMode === "conversation" || requestedMode === "lesson"
      ? requestedMode
      : undefined;

  // Keep activity totals accurate without loading every session into the page.
  const [dbPrompts, totalSubmissions, speakingActivity] = await Promise.all([
    db.speakingPrompt.findMany({
      where: { generated: true },
      orderBy: { createdAt: "desc" },
    }),
    db.speakingSubmission.count({
      where: { kind: { notIn: NON_PRACTICE_SPEAKING_KINDS } },
    }),
    db.speakingSubmission.aggregate({
      where: { wpm: { gt: 0 }, kind: { notIn: NON_PRACTICE_SPEAKING_KINDS } },
      _avg: { wpm: true },
    }),
  ]);

  // Merge DB prompts into task format
  const mappedTasks: OralTaskItem[] = dbPrompts.map((p) => {
    let tips: string[] = [];
    let continuationTopics: string[] = [];
    let coachActions: Array<{ label: string; intent: string }> = [];
    let responseStructure: Array<{ step: string; purpose: string }> = [];
    let openingSuggestions: Array<{
      french: string;
      english?: string;
      tags: string[];
    }> = [];
    let openingLine: string | undefined;
    try {
      const storedCoach = JSON.parse(p.tipsJson || "[]") as unknown;
      if (Array.isArray(storedCoach)) {
        tips = storedCoach.filter(
          (item): item is string => typeof item === "string",
        );
      } else if (storedCoach && typeof storedCoach === "object") {
        const pack = storedCoach as {
          tips?: unknown;
          continuationTopics?: unknown;
          coachActions?: unknown;
          responseStructure?: unknown;
          openingSuggestions?: unknown;
          openingLine?: unknown;
        };
        if (Array.isArray(pack.tips))
          tips = pack.tips.filter(
            (item): item is string => typeof item === "string",
          );
        if (Array.isArray(pack.continuationTopics))
          continuationTopics = pack.continuationTopics.filter(
            (item): item is string => typeof item === "string",
          );
        if (Array.isArray(pack.coachActions))
          coachActions = pack.coachActions.filter(
            (item): item is { label: string; intent: string } =>
              !!item &&
              typeof item === "object" &&
              "label" in item &&
              typeof item.label === "string" &&
              "intent" in item &&
              typeof item.intent === "string",
          );
        if (Array.isArray(pack.responseStructure))
          responseStructure = pack.responseStructure.filter(
            (item): item is { step: string; purpose: string } =>
              !!item &&
              typeof item === "object" &&
              "step" in item &&
              typeof item.step === "string" &&
              "purpose" in item &&
              typeof item.purpose === "string",
          );
        if (Array.isArray(pack.openingSuggestions))
          openingSuggestions = pack.openingSuggestions.filter(
            (
              item,
            ): item is { french: string; english?: string; tags: string[] } =>
              !!item &&
              typeof item === "object" &&
              "french" in item &&
              typeof item.french === "string" &&
              "tags" in item &&
              Array.isArray(item.tags) &&
              item.tags.every((tag: unknown) => typeof tag === "string") &&
              (!("english" in item) || typeof item.english === "string"),
          );
        if (typeof pack.openingLine === "string")
          openingLine = pack.openingLine;
      }
    } catch {
      tips = [
        "Structurez bien vos arguments",
        "Variez les connecteurs logiques",
      ];
    }

    return {
      id: p.id,
      type: p.promptType.includes("task2")
        ? "TCF Tâche 2"
        : p.promptType.includes("task1")
          ? "TCF Tâche 1"
          : p.promptType.includes("task3")
            ? "TCF Tâche 3"
            : p.promptType.includes("sectionA")
              ? "TEF Section A"
              : p.promptType.includes("sectionB")
                ? "TEF Section B"
                : p.promptType.includes("opinion")
                  ? "Expression libre · opinion"
                  : "Dialogue libre",
      level: p.targetCefr,
      title: p.title,
      scenario: p.scenario,
      prepMinutes: p.prepMinutes ?? 1,
      speakMinutes: p.speakMinutes ?? 3,
      tips,
      continuationTopics,
      coachActions,
      responseStructure,
      openingSuggestions,
      openingLine,
    };
  });

  // Calculate quick stats
  const avgWpm = Math.round(speakingActivity._avg.wpm || 0);

  if (!activeMode) {
    const items = await getSpeakingLibrary(NON_PRACTICE_SPEAKING_KINDS);
    return <SpeakingLanding items={items} sessions={totalSubmissions} pace={avgWpm} />;
  }

  const task = search.promptId ? mappedTasks.find((item) => item.id === search.promptId) : undefined;
  const lessons =
    activeMode === "lesson" && !task
      ? (await getSpeakingLibrary(NON_PRACTICE_SPEAKING_KINDS)).filter((item) => item.format === "lesson")
      : [];

  return (
    <div className={s.page} data-page="speaking-mode" data-mode={activeMode}>
      <PageWash skill="speaking" />
      <div className={s.bar}>
        <ControlLink href="/speaking" variant="quiet" size="row" icon={<BackIcon size={iconSize.md} />}>
          Expression orale
        </ControlLink>
        {activeMode !== "conversation" && <SpeakingAudioMenu />}
      </div>

      {activeMode === "conversation" ? (
        <>
          <header className={s.head}>
            <span className={s.titleRow}>
              <SkillMark skill="speaking" size="lg" />
              <span className={s.titles}>
                <h1 className={t.pageTitle}>Conversation libre</h1>
                <span className={t.meta}>En tête-à-tête, à votre rythme · Écoutez, osez, recommencez.</span>
              </span>
            </span>
          </header>
          <FreeFlowConversation />
        </>
      ) : task ? (
        <SpeakingLessonSession task={task} />
      ) : (
        <>
          <Surface as="header" material="panel" padding="none" tint="speaking" className={`${s.lessonsHead} motion-enter`}>
            <span className={s.titleRow}>
              <SkillMark skill="speaking" size="lg" />
              <span className={s.titles}>
                <h1 className={t.pageTitle}>Vos leçons guidées</h1>
                <span className={t.meta}>
                  Créez une mise en situation TCF ou TEF adaptée à votre niveau, puis reprenez-la quand vous voulez.
                </span>
              </span>
            </span>
            <ControlLink
              href="/new?skill=speaking&exam=tcf&step=2"
              variant={lessons.length ? "secondary" : "primary"}
              size="comfortable"
              icon={<AiIcon size={iconSize.md} />}
            >
              {lessons.length ? "Créer une leçon" : "Créer ma première leçon"}
            </ControlLink>
          </Surface>
          {lessons.length ? (
            <Library skill="speaking" items={lessons} />
          ) : (
            <p className={`${t.meta} ${s.onWash}`}>
              Choisissez un niveau, un examen et un sujet : l’IA préparera une consigne complète avec conseils et temps
              de parole.
            </p>
          )}
          <p className={`${t.meta} ${s.onWash}`}>
            Les leçons enregistrées apparaissent aussi dans <Link href="/lessons">votre bibliothèque</Link>.
          </p>
        </>
      )}
    </div>
  );
}
