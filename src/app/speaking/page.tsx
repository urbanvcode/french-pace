import { db } from "@/lib/db";
import SpeakingScriptMode from "@/components/speaking/SpeakingScriptMode";
import SkillLibrary from "@/components/SkillLibrary";
import type { CSSProperties } from "react";
import home from "./SpeakingHome.module.css";
import { CreateLessonButton } from "@/components/lesson-creator/LessonCreator";
import {
  Mic,
  MessageSquare,
  Award,
  Layers,
  Headphones,
  Flame,
  Clock,
} from "lucide-react";
import { AiIcon, BackIcon, ContinueIcon } from "@/components/ui/icons";
import Link from "next/link";
import FreeFlowConversation from "@/components/speaking/FreeFlowConversation";
import type { OralTaskItem } from "@/components/speaking/GuidedSpeakingLesson";
import SpeakingLessonSession from "@/components/speaking/SpeakingLessonSession";
import SpeakingAudioMenu from "@/components/speaking/SpeakingAudioMenu";
import { getExamLibraryItems, examSkillItems } from "@/lib/server/exam-library";
import { NON_PRACTICE_SPEAKING_KINDS } from "@/lib/learning-evidence";
import { skillColors } from "@/lib/skill-appearance";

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
  const examItems = await getExamLibraryItems("speaking");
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

  return (
    <div
      className="speaking-page-shell"
      style={{ maxWidth: 1480, margin: "0 auto", padding: "1.5rem 1.25rem" }}
    >
      {/* Top Breadcrumb & Return button if in a specific mode */}
      {activeMode ? (
        <div style={{ marginBottom: "1.25rem" }}>
          <Link
            href="/speaking"
            className="row align-center gap-xs small muted"
            style={{
              display: "inline-flex",
              textDecoration: "none",
              fontWeight: 500,
            }}
          >
            <BackIcon size={15} /> Retour à l&apos;accueil Expression Orale
          </Link>
          {activeMode !== "conversation" && <SpeakingAudioMenu />}
        </div>
      ) : (
        /* Hero */
        <section className={`${home.home} ${home.hero}`}>
          <div>
            <span className={home.eyebrow}>Expression orale</span>
            <h1>
              Parler, dialoguer, progresser<span>.</span>
            </h1>
            <p>
              Préparez ce que vous allez dire, conversez librement ou
              entraînez-vous aux épreuves TCF et TEF. Chaque séance garde ses
              expressions utiles à réemployer.
            </p>
            <div className={home.heroActions}>
              <CreateLessonButton skill="speaking" className="button primary" />
              <small>Préparation sans enregistrement · Conversation · Épreuves</small>
            </div>
          </div>
          <div className={home.stats}>
            <span className={home.eyebrow}>Votre activité orale</span>
            <div className={home.statRow}>
              <div className={home.stat}>
                <span>Séances</span>
                <strong>{totalSubmissions}</strong>
              </div>
              <div className={home.stat}>
                <span>Débit moyen</span>
                <strong>{avgWpm > 0 ? `${avgWpm} mots/min` : "—"}</strong>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Mode Render Switch */}
      {activeMode === "conversation" ? (
        <div className="stack" style={{ gap: "1rem" }}>
          <div
            className="row between align-center"
            style={{ marginBottom: "0.5rem" }}
          >
            <div>
              <span className="eyebrow">LE STUDIO ORAL · CONVERSATION</span>
              <h2
                style={{
                  margin: 0,
                  fontSize: "clamp(24px, 2.5vw, 34px)",
                  letterSpacing: "-1px",
                }}
              >
                Un échange, mille progrès.
              </h2>
              <p className="muted small" style={{ marginTop: 6 }}>
                Conversation libre en tête-à-tête · Écoutez, osez, recommencez.
              </p>
            </div>
            <span
              className="badge small"
              style={{ background: "var(--soft)", color: "var(--green)" }}
            >
              Pratique à votre rythme
            </span>
          </div>
          <FreeFlowConversation />
        </div>
      ) : activeMode === "lesson" ? (
        <div className="stack" style={{ gap: "1rem" }}>
          {search.promptId &&
          mappedTasks.some((task) => task.id === search.promptId) ? (
            <SpeakingLessonSession
              task={mappedTasks.find((task) => task.id === search.promptId)!}
            />
          ) : (
            <section className="speaking-exam-library">
              <header className="speaking-exam-library-heading">
                <div>
                  <span className="eyebrow">ATELIER D’EXPRESSION ORALE</span>
                  <h1>Vos leçons guidées</h1>
                  <p>
                    Créez une mise en situation TCF ou TEF adaptée à votre
                    niveau, puis retrouvez-la ici pour la reprendre quand vous
                    voulez.
                  </p>
                </div>
                <Link
                  href="/new?skill=speaking&exam=tcf&step=2"
                  className="button primary"
                >
                  <AiIcon size={16} /> Créer une leçon
                </Link>
              </header>
              <div className="speaking-exam-library-list">
                {mappedTasks.length ? (
                  mappedTasks.map((task) => (
                    <Link
                      href={`/speaking?mode=lesson&promptId=${encodeURIComponent(task.id)}`}
                      className="speaking-exam-library-item"
                      key={task.id}
                    >
                      <span className="speaking-exam-library-icon">
                        <Award size={20} />
                      </span>
                      <span className="speaking-exam-library-copy">
                        <span>
                          {task.type} <b>{task.level}</b>
                        </span>
                        <strong>{task.title}</strong>
                        <small>
                          {task.scenario.slice(0, 150)}
                          {task.scenario.length > 150 ? "…" : ""}
                        </small>
                      </span>
                      <span className="speaking-exam-library-arrow">
                        <ContinueIcon size={18} />
                      </span>
                    </Link>
                  ))
                ) : (
                  <div className="speaking-exam-empty">
                    <span>
                      <AiIcon size={20} />
                    </span>
                    <h2>Votre première leçon vous attend</h2>
                    <p>
                      Choisissez un niveau, un examen et un sujet. L’IA
                      préparera une consigne complète avec conseils et temps de
                      parole.
                    </p>
                    <Link
                      className="button primary"
                      href="/new?skill=speaking&exam=tcf&step=2"
                    >
                      Créer ma première leçon
                    </Link>
                  </div>
                )}
              </div>
              <p className="speaking-exam-library-footnote">
                Les leçons enregistrées apparaissent aussi dans{" "}
                <Link href="/lessons">Votre bibliothèque</Link>.
              </p>
            </section>
          )}
        </div>
      ) : (
        /* Landing overview: three ways to practise, then the library */
        <div className={home.home}>
          <div>
            <div className={home.sectionHead}>
              <span className={home.eyebrow}>Trois façons de pratiquer</span>
              <h2>Choisissez votre entraînement</h2>
            </div>
            <div className={home.modes}>
              {[
                {
                  href: "/speaking?mode=script",
                  icon: <Mic size={20} />,
                  color: skillColors.speaking,
                  tag: "Sans enregistrement",
                  title: "Préparer ce que je dis",
                  text: "Apprenez quoi dire et ce que cela veut dire, répétez à voix haute, jouez la scène puis simulez l’épreuve.",
                  action: "Choisir ma tâche",
                },
                {
                  href: "/speaking?mode=conversation",
                  icon: <MessageSquare size={20} />,
                  color: skillColors.speaking,
                  tag: "Libre",
                  title: "Conversation libre",
                  text: "Parlez de ce que vous voulez avec un interlocuteur naturel, avec un suivi de votre aisance et de vos connecteurs.",
                  action: "Lancer la conversation",
                },
                {
                  href: "/new?skill=speaking&exam=tcf&step=2",
                  icon: <Award size={20} />,
                  color: skillColors.speaking,
                  tag: "TCF · TEF",
                  title: "Leçons et épreuves",
                  text: "Mises en situation d’examen avec minuteur de préparation, consigne de l’examinateur et grille d’évaluation.",
                  action: "S’entraîner aux épreuves",
                },
              ].map((mode) => (
                <Link
                  key={mode.href}
                  href={mode.href}
                  className={home.mode}
                  style={{ "--mode": mode.color } as CSSProperties}
                >
                  <span className={home.modeTop}>
                    <span className={home.modeIcon}>{mode.icon}</span>
                    <span className={home.tag}>{mode.tag}</span>
                  </span>
                  <span>
                    <h3>{mode.title}</h3>
                    <p>{mode.text}</p>
                  </span>
                  <span className={home.modeFoot}>
                    {mode.action}
                    <ContinueIcon size={16} />
                  </span>
                </Link>
              ))}
            </div>
          </div>

          {/* Skill Library History */}
          <SkillLibrary
            skill="speaking"
            totalLabel="séances et épreuves"
            items={[
              ...examSkillItems(examItems),
              ...dbPrompts.map((prompt) => {
                const type = prompt.promptType.toLowerCase();
                const exam =
                  type.startsWith("tcf") || type.startsWith("task")
                    ? "TCF Canada"
                    : type.startsWith("tef") || type.startsWith("section")
                      ? "TEF Canada"
                      : "Français général";
                const task = type.includes("task1")
                  ? "Tâche 1"
                  : type.includes("task2")
                    ? "Tâche 2"
                    : type.includes("task3")
                      ? "Tâche 3"
                      : type.includes("sectiona")
                        ? "Section A"
                        : type.includes("sectionb")
                          ? "Section B"
                          : type.includes("opinion")
                            ? "Monologue d’opinion"
                            : "Dialogue naturel";
                return {
                  id: prompt.id,
                  title: prompt.title,
                  href: `/speaking?mode=lesson&promptId=${prompt.id}`,
                  label: exam,
                  exam,
                  task,
                  searchText: `${exam} ${task} ${
                    task === "Tâche 1"
                      ? "entretien interview se presenter questions personnelles"
                      : task === "Tâche 2"
                        ? "interaction renseignements poser des questions information telephone"
                        : task === "Tâche 3"
                          ? "opinion argumentation monologue point de vue"
                          : task === "Section A"
                            ? "telephone petite annonce demande renseignements information"
                            : task === "Section B"
                              ? "convaincre persuasion argumenter objection"
                              : task === "Monologue d’opinion"
                                ? "opinion argumentation point de vue"
                                : "dialogue conversation echange"
                  }`,
                  level: prompt.targetCefr,
                  detail: `${prompt.speakMinutes ?? 3} min de parole · ${prompt.scenario.slice(0, 42)}...`,
                  createdAt: prompt.createdAt,
                };
              }),
            ]}
          />
        </div>
      )}
    </div>
  );
}
