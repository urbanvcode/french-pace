import { db } from "@/lib/db";
import SpeakingScriptMode from "@/components/speaking/SpeakingScriptMode";
import SkillLibrary from "@/components/SkillLibrary";
import { CreateLessonButton } from "@/components/lesson-creator/LessonCreator";
import {
  Mic,
  MessageSquare,
  Sparkles,
  Award,
  Layers,
  ArrowRight,
  Headphones,
  Flame,
  Clock,
  ArrowLeft,
} from "lucide-react";
import Link from "next/link";
import FreeFlowConversation from "@/components/speaking/FreeFlowConversation";
import type { OralTaskItem } from "@/components/speaking/GuidedSpeakingLesson";
import SpeakingLessonSession from "@/components/speaking/SpeakingLessonSession";
import SpeechHardwareStatus from "@/components/speaking/SpeechHardwareStatus";
import SpeakingAudioMenu from "@/components/speaking/SpeakingAudioMenu";
import { getExamLibraryItems, examSkillItems } from "@/lib/server/exam-library";
import { NON_PRACTICE_SPEAKING_KINDS } from "@/lib/learning-evidence";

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
            <ArrowLeft size={15} /> Retour à l&apos;accueil Expression Orale
          </Link>
          {activeMode !== "conversation" && <SpeakingAudioMenu />}
        </div>
      ) : (
        /* Hero Banner */
        <section
          className="skill-landing-hero speaking-hero"
          style={{
            background: "linear-gradient(135deg, #eef7f1 0%, #f7f8ef 100%)",
            borderRadius: "16px",
            padding: "2.25rem 2rem",
            color: "var(--ink)",
            marginBottom: "2rem",
            display: "grid",
            gridTemplateColumns: "1.4fr 1fr",
            gap: "2rem",
            alignItems: "center",
          }}
        >
          <div className="skill-hero-copy stack" style={{ gap: "1rem" }}>
            <span
              className="eyebrow"
              style={{
                color: "var(--green)",
                letterSpacing: "0.08em",
                fontWeight: 700,
                fontSize: "0.8rem",
              }}
            >
              04 · EXPRESSION ORALE
            </span>
            <h1>Parler, dialoguer, perfectionner.</h1>
            <p>
              Prenez la parole dans une conversation naturelle ou préparez les
              épreuves TCF/TEF. Chaque séance conserve votre transcription,
              votre aisance et les expressions utiles à réemployer.
            </p>
            <div
              className="row align-center gap-md"
              style={{ marginTop: "0.5rem", flexWrap: "wrap" }}
            >
              <CreateLessonButton skill="speaking" className="button primary" />
              <span className="small" style={{ color: "var(--muted)" }}>
                Conversation guidée · Transcription locale · Progression
                mémorisée
              </span>
            </div>
          </div>

          {/* Visual telemetry card in hero */}
          <div className="speaking-hero-status">
            <span
              style={{
                fontSize: "0.8rem",
                fontWeight: 700,
                color: "#a5b4fc",
                letterSpacing: "0.06em",
              }}
            >
              VOTRE ACTIVITÉ ORALE
            </span>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "0.85rem",
              }}
            >
              <div
                style={{
                  background: "rgba(0,0,0,0.2)",
                  padding: "0.75rem",
                  borderRadius: "8px",
                }}
              >
                <span
                  style={{
                    fontSize: "0.75rem",
                    color: "#c7d2fe",
                    display: "block",
                  }}
                >
                  Séances enregistrées
                </span>
                <b style={{ fontSize: "1.4rem", color: "#fff" }}>
                  {totalSubmissions}
                </b>
              </div>

              <div
                style={{
                  background: "rgba(0,0,0,0.2)",
                  padding: "0.75rem",
                  borderRadius: "8px",
                }}
              >
                <span
                  style={{
                    fontSize: "0.75rem",
                    color: "#c7d2fe",
                    display: "block",
                  }}
                >
                  Débit moyen
                </span>
                <b style={{ fontSize: "1.4rem", color: "#fff" }}>
                  {avgWpm > 0 ? `${avgWpm} WPM` : "—"}
                </b>
              </div>
            </div>

            <SpeechHardwareStatus />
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
                  <Sparkles size={16} /> Créer une leçon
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
                        <ArrowRight size={18} />
                      </span>
                    </Link>
                  ))
                ) : (
                  <div className="speaking-exam-empty">
                    <span>
                      <Sparkles size={20} />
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
        /* Landing Overview: 2 Mode Cards + Skill Library */
        <div className="stack" style={{ gap: "2.5rem" }}>
          {/* 2 Main Modes Cards */}
          <div>
            <div
              className="row between align-center"
              style={{ marginBottom: "1rem" }}
            >
              <div>
                <span className="eyebrow">DEUX FAÇONS DE PRATIQUER</span>
                <h2 style={{ margin: "2px 0 0 0" }}>
                  Choisissez votre mode d&apos;entraînement
                </h2>
              </div>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(310px, 1fr))",
                gap: "1.25rem",
              }}
            >
              {/* Mode 0: prepare what to say, without AI judging speech */}
              <Link
                href="/speaking?mode=script"
                style={{
                  textDecoration: "none",
                  color: "inherit",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  padding: "1.5rem",
                  borderRadius: "14px",
                  background: "var(--surface, #fff)",
                  border: "1.5px solid var(--border, #e2e8f0)",
                  boxShadow: "0 2px 6px rgba(0,0,0,0.03)",
                  transition: "all 0.2s ease",
                }}
                className="speaking-mode-card"
              >
                <div className="stack" style={{ gap: "0.75rem" }}>
                  <div
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: "10px",
                      background: "#f3e8f6",
                      color: "#8f5a9d",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Mic size={22} />
                  </div>
                  <div>
                    <span className="badge small" style={{ marginBottom: 4 }}>
                      Sans enregistrement
                    </span>
                    <h3 style={{ margin: "2px 0 6px 0", fontSize: "1.15rem" }}>
                      Préparer ce que je dis
                    </h3>
                    <p
                      style={{
                        margin: 0,
                        fontSize: "0.88rem",
                        color: "var(--text-muted, #64748b)",
                        lineHeight: 1.5,
                      }}
                    >
                      Apprenez quoi dire et ce que cela veut dire, répétez à
                      voix haute, jouez la scène puis simulez l’épreuve.
                    </p>
                  </div>
                </div>
                <div
                  className="row between align-center"
                  style={{
                    marginTop: "1.25rem",
                    paddingTop: "0.75rem",
                    borderTop: "1px solid var(--border, #f1f5f9)",
                  }}
                >
                  <span
                    style={{
                      fontSize: "0.85rem",
                      fontWeight: 600,
                      color: "var(--accent, #6366f1)",
                    }}
                  >
                    Choisir ma tâche
                  </span>
                  <ArrowRight size={16} className="accent" />
                </div>
              </Link>
              {/* Mode 1: Free Flow */}
              <Link
                href="/speaking?mode=conversation"
                style={{
                  textDecoration: "none",
                  color: "inherit",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  padding: "1.5rem",
                  borderRadius: "14px",
                  background: "var(--surface, #fff)",
                  border: "1.5px solid var(--border, #e2e8f0)",
                  boxShadow: "0 2px 6px rgba(0,0,0,0.03)",
                  transition: "all 0.2s ease",
                }}
                className="speaking-mode-card"
              >
                <div className="stack" style={{ gap: "0.75rem" }}>
                  <div
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: "10px",
                      background: "#e0e7ff",
                      color: "#4338ca",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <MessageSquare size={22} />
                  </div>
                  <div>
                    <span className="badge small" style={{ marginBottom: 4 }}>
                      1-on-1 Sans contrainte
                    </span>
                    <h3 style={{ margin: "2px 0 6px 0", fontSize: "1.15rem" }}>
                      Conversation Libre 1-on-1
                    </h3>
                    <p
                      style={{
                        margin: 0,
                        fontSize: "0.88rem",
                        color: "var(--text-muted, #64748b)",
                        lineHeight: 1.5,
                      }}
                    >
                      Parlez de tout ce que vous voulez avec un interlocuteur
                      français naturel. Réponse vocale instantanée et télémétrie
                      d&apos;aisance (WPM, connecteurs, tics).
                    </p>
                  </div>
                </div>

                <div
                  className="row between align-center"
                  style={{
                    marginTop: "1.25rem",
                    paddingTop: "0.75rem",
                    borderTop: "1px solid var(--border, #f1f5f9)",
                  }}
                >
                  <span
                    style={{
                      fontSize: "0.85rem",
                      fontWeight: 600,
                      color: "var(--accent, #6366f1)",
                    }}
                  >
                    Lancer la conversation
                  </span>
                  <ArrowRight size={16} className="accent" />
                </div>
              </Link>

              {/* Mode 2: Guided Lessons */}
              <Link
                href="/new?skill=speaking&exam=tcf&step=2"
                style={{
                  textDecoration: "none",
                  color: "inherit",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  padding: "1.5rem",
                  borderRadius: "14px",
                  background: "var(--surface, #fff)",
                  border: "1.5px solid var(--border, #e2e8f0)",
                  boxShadow: "0 2px 6px rgba(0,0,0,0.03)",
                  transition: "all 0.2s ease",
                }}
                className="speaking-mode-card"
              >
                <div className="stack" style={{ gap: "0.75rem" }}>
                  <div
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: "10px",
                      background: "#fef3c7",
                      color: "#b45309",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Award size={22} />
                  </div>
                  <div>
                    <span className="badge small" style={{ marginBottom: 4 }}>
                      Examens Officiels
                    </span>
                    <h3 style={{ margin: "2px 0 6px 0", fontSize: "1.15rem" }}>
                      Leçons Guidées & Épreuves TCF/TEF
                    </h3>
                    <p
                      style={{
                        margin: 0,
                        fontSize: "0.88rem",
                        color: "var(--text-muted, #64748b)",
                        lineHeight: 1.5,
                      }}
                    >
                      Mises en situation officielles (TCF Tâche 2 & 3, TEF
                      Section A & B). Minuteur de préparation, consigne de
                      l&apos;examinateur et grille d&apos;évaluation officielle.
                    </p>
                  </div>
                </div>

                <div
                  className="row between align-center"
                  style={{
                    marginTop: "1.25rem",
                    paddingTop: "0.75rem",
                    borderTop: "1px solid var(--border, #f1f5f9)",
                  }}
                >
                  <span
                    style={{
                      fontSize: "0.85rem",
                      fontWeight: 600,
                      color: "#b45309",
                    }}
                  >
                    S&apos;entraîner aux épreuves
                  </span>
                  <ArrowRight size={16} style={{ color: "#b45309" }} />
                </div>
              </Link>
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
