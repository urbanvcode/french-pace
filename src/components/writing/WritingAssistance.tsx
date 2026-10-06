"use client";


import VisualSelect from "@/components/ui/VisualSelect";
import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Languages,
  Lightbulb,
  ListTree,
  Pencil,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import type { WritingPrompt } from "@prisma/client";
import {
  assistResultSchema,
  type AssistAction,
  type AssistVersion,
} from "@/lib/writing/assistance";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import s from "./WritingAssistance.module.css";

type Tab = "brief" | AssistAction;
const tabOrder: Tab[] = ["brief", "ideas", "outline", "model_answer"];
const tabLabels: Record<Tab, string> = {
  brief: "Consigne",
  ideas: "Idées",
  outline: "Plan",
  model_answer: "Exemple",
};
const tabDescriptions: Record<AssistAction, string> = {
  ideas: "Des pistes pour trouver vos propres arguments.",
  outline: "Une structure claire pour organiser votre réponse.",
  model_answer: "Un exemple à comprendre, puis à reformuler.",
};
const tabIcons = {
  brief: BookOpen,
  ideas: Lightbulb,
  outline: ListTree,
  model_answer: Sparkles,
};
const tabIds: Record<Tab, string> = {
  brief: "writing-assistance-tab-brief",
  ideas: "writing-assistance-tab-ideas",
  outline: "writing-assistance-tab-outline",
  model_answer: "writing-assistance-tab-model_answer",
};

function splitInstructions(instructions: string) {
  const paragraphs = instructions
    .split(/\n+/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const scene = paragraphs.shift() || instructions;
  const requirements = paragraphs.filter(
    (paragraph) =>
      !(
        /^dans votre (?:message|texte|réponse)\b/i.test(paragraph) &&
        /:\s*$/.test(paragraph)
      ),
  );
  return { scene, requirements };
}

function formatEnglishInstructions(instructions: string) {
  const normalized = instructions.replace(/\r\n?/g, "\n").trim();
  const heading = /\bIn your (?:message|text|response)\b[^:\n]*:/i.exec(
    normalized,
  );

  if (!heading) {
    const paragraphs: string[] = [];
    const requirements: string[] = [];
    for (const line of normalized.split(/\n+/)) {
      const item = line.trim().match(/^[-•*]\s+(.+)/);
      if (item) requirements.push(item[1].trim());
      else if (line.trim()) paragraphs.push(line.trim());
    }
    return {
      context: paragraphs,
      heading: "",
      requirements,
    };
  }

  const context = normalized
    .slice(0, heading.index)
    .split(/\n{2,}|(?<=[.!?])\s+(?=[A-Z])/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const tail = normalized.slice(heading.index + heading[0].length).trim();
  const requirements = tail
    .split(/\n+/)
    .flatMap((line) => line.split(/\s+[-•*]\s+(?=[A-Z])/))
    .map((item) => item.trim().replace(/^[-•*]\s*/, ""))
    .filter(Boolean);

  return { context, heading: heading[0].trim(), requirements };
}

function formatDate(value: string) {
  return new Date(value).toLocaleString("fr-FR", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function WritingAssistance({
  task,
  text,
  provider,
  ready,
  onUse,
}: {
  task: WritingPrompt;
  text: string;
  provider: string;
  ready: boolean;
  onUse: (text: string) => void;
}) {
  const [tab, setTab] = useState<Tab>("brief");
  const [versions, setVersions] = useState<AssistVersion[]>([]);
  const [versionId, setVersionId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [refinement, setRefinement] = useState("");
  const [annotated, setAnnotated] = useState(false);
  const [copied, setCopied] = useState(false);
  const [englishOpen, setEnglishOpen] = useState(false);
  const [checklistOpen, setChecklistOpen] = useState(false);
  const inFlight = useRef(false);
  const live = useRef(true);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  async function load() {
    const response = await fetch(
      `/api/writing/assist?promptId=${encodeURIComponent(task.id)}`,
    );
    if (!response.ok)
      throw new Error("Les aides enregistrées n’ont pas pu être chargées.");
    const data = await response.json();
    if (live.current) {
      setVersions(data.versions);
      setLoaded(true);
    }
    return data.versions as AssistVersion[];
  }

  useEffect(() => {
    live.current = true;
    void load()
      .then(async (saved) => {
        for (const action of ["ideas", "outline", "model_answer"] as const) {
          if (saved.some((item) => item.action === action)) continue;
          let raw: unknown = null;
          try {
            raw = JSON.parse(
              sessionStorage.getItem(
                `frenchprep:ai-session:v1:writing:${task.id}:${action}`,
              ) ||
                (action === "model_answer"
                  ? localStorage.getItem(`frenchprep:writing-model:${task.id}`)
                  : null) ||
                "null",
            );
          } catch {}
          const parsed = assistResultSchema.safeParse(raw);
          if (!parsed.success) continue;
          const response = await fetch("/api/writing/assist", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              promptId: task.id,
              action,
              provider: "manual",
              mode: "import",
              imported: parsed.data,
            }),
          });
          if (response.ok) {
            const version = await response.json();
            if (live.current)
              setVersions((current) =>
                current.some((item) => item.id === version.id)
                  ? current
                  : [version, ...current],
              );
          }
        }
      })
      .catch((cause) => {
        if (live.current)
          setError(
            cause instanceof Error
              ? cause.message
              : "Les aides enregistrées n’ont pas pu être chargées.",
          );
      });
    return () => {
      live.current = false;
    };
    // The exercise ID is the scope of saved material.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task.id]);

  const available = versions.filter((item) => item.action === tab);
  const version =
    available.find((item) => item.id === versionId) || available[0];
  const content = version?.result;

  async function generate(refresh = false) {
    if (tab === "brief" || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/writing/assist", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          promptId: task.id,
          action: tab,
          userText: text,
          provider,
          mode: refresh ? "refresh" : "generate",
          requestId: crypto.randomUUID(),
          refinement: refresh ? refinement.trim() || undefined : undefined,
          previousResult:
            refresh && content ? JSON.stringify(content) : undefined,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Génération impossible.");
      if (live.current) {
        setVersions((current) => [
          data,
          ...current.filter((item) => item.id !== data.id),
        ]);
        setVersionId(data.id);
        setRefinement("");
      }
    } catch (cause) {
      if (live.current)
        setError(
          cause instanceof Error ? cause.message : "Génération impossible.",
        );
    } finally {
      inFlight.current = false;
      if (live.current) setBusy(false);
    }
  }

  function selectTab(next: Tab) {
    setTab(next);
    setVersionId("");
    setRefinement("");
    setError("");
    setCopied(false);
  }

  const { scene, requirements } = splitInstructions(task.instructions);
  const englishBrief = task.englishInstructions
    ? formatEnglishInstructions(task.englishInstructions)
    : null;
  const minWords = task.minWords ?? task.suggestedWords;
  const maxWords = task.maxWords ?? task.suggestedWords;

  return (
    <section className={s.guide} aria-label="Consigne et aides de rédaction">
      <header className={s.guideHeader}>
        <div className={s.kicker}>
          <span>ATELIER D’ÉCRITURE</span>
          <span className={s.level}>{task.targetCefr}</span>
        </div>
        <p className={s.taskTitle}>{task.title}</p>
      </header>

      <div className={s.tabs} role="tablist" aria-label="Aides de rédaction">
        {tabOrder.map((key, index) => {
          const Icon = tabIcons[key];
          const isSaved =
            key !== "brief" && versions.some((item) => item.action === key);
          return (
            <button
              key={key}
              ref={(element) => {
                tabRefs.current[index] = element;
              }}
              className={s.tab}
              id={tabIds[key]}
              type="button"
              role="tab"
              aria-label={tabLabels[key]}
              aria-selected={tab === key}
              aria-controls="writing-assistance-panel"
              onClick={() => selectTab(key)}
              onKeyDown={(event) => {
                if (
                  !["ArrowRight", "ArrowLeft", "Home", "End"].includes(
                    event.key,
                  )
                )
                  return;
                event.preventDefault();
                const current = tabOrder.indexOf(key);
                const nextIndex =
                  event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? tabOrder.length - 1
                      : (current +
                          (event.key === "ArrowRight"
                            ? 1
                            : tabOrder.length - 1)) %
                        tabOrder.length;
                const next = tabOrder[nextIndex];
                tabRefs.current[nextIndex]?.focus();
                selectTab(next);
              }}
            >
              <Icon size={17} aria-hidden="true" />
              <span>{tabLabels[key]}</span>
              {isSaved && (
                <span className={s.savedDot} title="Version enregistrée" />
              )}
            </button>
          );
        })}
      </div>

      <div
        className={s.panel}
        id="writing-assistance-panel"
        role="tabpanel"
        aria-labelledby={tabIds[tab]}
        tabIndex={0}
      >
        {tab === "brief" ? (
          <>
            <div className={s.briefHeading}>
              <div>
                <span className={s.sectionLabel}>VOTRE MISSION</span>
                <div className={s.briefTitle}>
                  <h2>La consigne</h2>
                  {task.englishInstructions && (
                    <button
                      className={s.languageButton}
                      type="button"
                      aria-label={
                        englishOpen
                          ? "Masquer la traduction anglaise"
                          : "Afficher la traduction anglaise"
                      }
                      title={
                        englishOpen
                          ? "Masquer la traduction anglaise"
                          : "Traduction anglaise"
                      }
                      aria-expanded={englishOpen}
                      onClick={() => setEnglishOpen((value) => !value)}
                    >
                      <Languages size={18} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
              <span className={s.wordTarget}>
                {minWords}–{maxWords} mots
              </span>
            </div>
            <section className={s.scenario}>
              <span className={s.sectionLabel}>LA SITUATION</span>
              <p lang="fr">
                <InteractiveText text={scene} />
              </p>
            </section>
            {requirements.length > 0 && (
              <section className={s.requirements}>
                <header className={s.requirementsHeader}>
                  <div>
                    <span className={s.sectionLabel}>VOTRE RÉPONSE</span>
                    <p>Les points à traiter dans votre texte</p>
                  </div>
                  <span className={s.requirementCount}>
                    {requirements.length}
                  </span>
                </header>
                <ol>
                  {requirements.map((requirement, index) => (
                    <li key={`${index}-${requirement.slice(0, 18)}`}>
                      <span className={s.stepNumber}>{index + 1}</span>
                      <p lang="fr">
                        <InteractiveText text={requirement} />
                      </p>
                    </li>
                  ))}
                </ol>
              </section>
            )}
            {englishOpen && task.englishInstructions && (
              <aside className={s.translation} lang="en">
                <span>English translation</span>
                {englishBrief?.context.map((paragraph, index) => (
                  <p key={index}>{paragraph}</p>
                ))}
                {englishBrief &&
                  (englishBrief.heading ||
                    englishBrief.requirements.length > 0) && (
                    <section>
                      {englishBrief.heading && (
                        <strong>{englishBrief.heading}</strong>
                      )}
                      {englishBrief.requirements.length > 0 && (
                        <ul>
                          {englishBrief.requirements.map((item, index) => (
                            <li key={index}>{item}</li>
                          ))}
                        </ul>
                      )}
                    </section>
                  )}
              </aside>
            )}
            <button
              className={s.checklistButton}
              type="button"
              aria-expanded={checklistOpen}
              onClick={() => setChecklistOpen((value) => !value)}
            >
              <CheckCircle2 size={18} aria-hidden="true" />
              <span>
                <strong>Vérifier avant d’envoyer</strong>
                <small>Longueur, consigne et relecture</small>
              </span>
              <ChevronDown
                className={checklistOpen ? s.chevronOpen : ""}
                size={17}
                aria-hidden="true"
              />
            </button>
            {checklistOpen && (
              <aside className={s.checklist}>
                <p>À vérifier avant l’envoi</p>
                <ul>
                  <li>
                    <Check size={15} aria-hidden="true" />
                    <span>Chaque point de la consigne est traité</span>
                  </li>
                  <li>
                    <Check size={15} aria-hidden="true" />
                    <span>Le ton correspond au destinataire</span>
                  </li>
                  <li>
                    <Check size={15} aria-hidden="true" />
                    <span>La longueur demandée est respectée</span>
                  </li>
                  <li>
                    <Check size={15} aria-hidden="true" />
                    <span>Les accords et l’orthographe sont relus</span>
                  </li>
                </ul>
              </aside>
            )}
          </>
        ) : (
          <>
            <header className={s.assistHeading}>
              <div>
                <span className={s.sectionLabel}>AIDE À LA RÉDACTION</span>
                <h2>{tabLabels[tab]}</h2>
                <p>{tabDescriptions[tab]}</p>
              </div>
            </header>
            {!loaded ? (
              <button
                className={s.secondaryButton}
                onClick={() =>
                  void load().catch((cause) => setError(cause.message))
                }
              >
                <RefreshCw size={16} /> Charger mes aides enregistrées
              </button>
            ) : !content ? (
              <div className={s.emptyState}>
                <span className={s.emptyIcon}>
                  {tab === "ideas" ? (
                    <Lightbulb size={20} />
                  ) : tab === "outline" ? (
                    <ListTree size={20} />
                  ) : (
                    <Sparkles size={20} />
                  )}
                </span>
                <h3>
                  {tab === "ideas"
                    ? "Commencez par quelques pistes"
                    : tab === "outline"
                      ? "Posez le fil de votre réponse"
                      : "Voyez un exemple abouti"}
                </h3>
                <p>
                  Cette aide restera enregistrée pour cet exercice. Vous pourrez
                  la rouvrir sans lancer une nouvelle génération.
                </p>
                <button
                  className={s.primaryButton}
                  disabled={busy || !ready}
                  onClick={() => void generate()}
                >
                  <Sparkles size={16} />
                  {busy
                    ? "Préparation en cours…"
                    : `Générer ${tab === "ideas" ? "des idées" : tab === "outline" ? "un plan" : "un exemple"}`}
                </button>
                {!ready && (
                  <small>Choisissez un fournisseur IA pour commencer.</small>
                )}
              </div>
            ) : (
              <>
                {tab === "model_answer" ? (
                  <div className={s.resultHeader}>
                    <h3 className={s.resultTitle}>{tabLabels[tab]}</h3>
                    <button
                      type="button"
                      className={s.annotationToggle}
                      aria-label={
                        annotated
                          ? "Masquer les repères linguistiques"
                          : "Afficher les repères linguistiques"
                      }
                      title={
                        annotated
                          ? "Masquer les repères linguistiques"
                          : "Afficher les repères linguistiques"
                      }
                      aria-pressed={annotated}
                      onClick={() => setAnnotated((value) => !value)}
                    >
                      <BookOpen size={17} aria-hidden="true" />
                    </button>
                  </div>
                ) : tab === "outline" ? (
                  <h3 className={s.resultTitle}>{content.title}</h3>
                ) : null}
                {tab === "ideas" ? (
                  <ol className={s.ideaList}>
                    {content.content
                      .split(/\n+/)
                      .filter(Boolean)
                      .map((idea, index) => (
                        <li key={index}>
                          <span className={s.ideaNumber}>{index + 1}</span>
                          <p>
                            <InteractiveText
                              text={idea.replace(/^\s*\d+[.)]\s*/, "")}
                            />
                          </p>
                        </li>
                      ))}
                  </ol>
                ) : tab === "outline" ? (
                  content.plan.length > 0 ? (
                    <ol className={s.planList}>
                      {content.plan.map((step, index) => (
                        <li key={index}>
                          <span className={s.planNumber}>{index + 1}</span>
                          <div className={s.planStep}>
                            <h3>{step.title.replace(/^\d+[.)]\s*/, "")}</h3>
                            <p className={s.planPurpose}>{step.purpose}</p>
                            <p className={s.planGuidance}>{step.guidance}</p>
                            {(step.example || step.connectors.length > 0) && (
                              <details className={s.inlineDetails}>
                                <summary>Formulation et connecteurs</summary>
                                {step.example && (
                                  <blockquote>
                                    <InteractiveText text={step.example} />
                                  </blockquote>
                                )}
                                {step.connectors.length > 0 && (
                                  <div className={s.connectorList}>
                                    {step.connectors.map((item) => (
                                      <span key={item}>{item}</span>
                                    ))}
                                  </div>
                                )}
                              </details>
                            )}
                          </div>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <div className={s.modelText}>
                      <InteractiveText text={content.content} />
                    </div>
                  )
                ) : (
                  <>
                    <div
                      className={`${s.sampleLetter} ${annotated ? s.annotatedLetter : ""}`}
                    >
                      {content.content
                        .split(/\n\s*\n/)
                        .filter(Boolean)
                        .map((paragraph, index) => (
                          <section key={index}>
                            {annotated && content.analysis.sections[index] && (
                              <header>
                                <span>
                                  {String(index + 1).padStart(2, "0")}
                                </span>
                                <div>
                                  <strong>
                                    {content.analysis.sections[index].label}
                                  </strong>
                                  <p>
                                    {content.analysis.sections[index].purpose}
                                  </p>
                                </div>
                              </header>
                            )}
                            <p>
                              <InteractiveText
                                explanationCards
                                text={paragraph}
                                connectors={content.analysis.connectors.map(
                                  (item) => ({
                                    connector: item.term,
                                    explanation: item.role,
                                  }),
                                )}
                                highlightConnectors={annotated}
                                keyWords={content.analysis.importantWords.map(
                                  (item) => ({
                                    french: item.term,
                                    definitionFrench: item.reason,
                                  }),
                                )}
                                highlightKeyWords={annotated}
                                showKeywordLevelBadge={false}
                              />
                            </p>
                          </section>
                        ))}
                    </div>
                    {annotated && (
                      <p className={s.annotationHint}>
                        Sélectionnez un mot repéré pour comprendre son rôle,
                        puis ouvrez sa fiche de dictionnaire.
                      </p>
                    )}
                    <button
                      type="button"
                      className={s.draftAction}
                      onClick={() => onUse(content.content)}
                    >
                      <span className={s.draftActionIcon}>
                        <Pencil size={16} aria-hidden="true" />
                      </span>
                      <span className={s.draftActionCopy}>
                        <strong>Retravailler dans mon brouillon</strong>
                        <small>Partir de cet exemple et le personnaliser</small>
                      </span>
                      <ArrowRight size={17} aria-hidden="true" />
                    </button>
                  </>
                )}
                {content.tips.length > 0 && (
                  <details className={s.coachTips}>
                    <summary>
                      <span>
                        <Sparkles size={17} aria-hidden="true" />
                        Conseils du coach
                      </span>
                      <small>{content.tips.length} conseils</small>
                    </summary>
                    <ul>
                      {content.tips.map((tip, index) => (
                        <li key={index}>
                          <Check size={15} aria-hidden="true" />
                          <span>{tip}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                <div className={s.footerActions}>
                  <button
                    className={s.copyButton}
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(content.content);
                        setCopied(true);
                      } catch {
                        setError(
                          "Copie impossible. Sélectionnez le texte pour le copier.",
                        );
                      }
                    }}
                  >
                    <Copy size={17} />
                    <span>
                      <strong>{copied ? "Copié" : "Copier le texte"}</strong>
                    </span>
                  </button>
                  <details className={s.refine}>
                    <summary>
                      <Sparkles size={17} aria-hidden="true" />
                      <span>
                        <strong>Créer ou affiner une version</strong>
                      </span>
                      <ChevronDown size={16} aria-hidden="true" />
                    </summary>
                    <p>
                      Une nouvelle version est générée à votre demande. Les
                      précédentes restent conservées.
                    </p>
                    <label>
                      Précisez votre demande (facultatif)
                      <textarea
                        rows={3}
                        maxLength={500}
                        value={refinement}
                        onChange={(event) => setRefinement(event.target.value)}
                        placeholder="Un ton plus formel, des idées plus simples…"
                      />
                    </label>
                    <button
                      className={s.actionLink}
                      disabled={busy || !ready}
                      onClick={() => void generate(true)}
                    >
                      <RefreshCw size={16} />
                      {busy
                        ? "Préparation en cours…"
                        : refinement.trim()
                          ? "Affiner cette version"
                          : "Générer une autre version"}
                    </button>
                  </details>
                </div>
                <details className={s.savedDetails}>
                  <summary>
                    <span>
                      {available.length > 1
                        ? `${available.length} versions enregistrées`
                        : "Aide enregistrée"}
                    </span>
                    <ChevronDown size={16} aria-hidden="true" />
                  </summary>
                  <div>
                    <p className={s.savedLine}>
                      <Check size={15} aria-hidden="true" />
                      Enregistré · sans nouvelle génération
                    </p>
                    {version.sourceText && version.sourceText !== text && (
                      <p className={s.staleNote}>
                        Créée à partir d’un brouillon précédent. Cette version
                        reste disponible telle quelle.
                      </p>
                    )}
                    {available.length > 1 && (
                      <label className={s.versionSelect}>
                        <span>Choisir une version</span>
                        <VisualSelect
                          aria-label="Choisir une version enregistrée"
                          value={version.id}
                          onChange={(event) => setVersionId(event.target.value)}
                        >
                          {available.map((item, index) => (
                            <option key={item.id} value={item.id}>
                              Version {available.length - index} ·{" "}
                              {formatDate(item.createdAt)}
                            </option>
                          ))}
                        </VisualSelect>
                      </label>
                    )}
                  </div>
                </details>
              </>
            )}
          </>
        )}
        {busy && (
          <p className={s.busyMessage} role="status">
            Votre aide est en préparation. Vous pouvez continuer à écrire.
          </p>
        )}
        {error && (
          <div className={s.error} role="alert">
            <p>{error}</p>
            <button
              className={s.textButton}
              onClick={() =>
                void load().catch((cause) => setError(cause.message))
              }
            >
              Actualiser mes aides enregistrées
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
