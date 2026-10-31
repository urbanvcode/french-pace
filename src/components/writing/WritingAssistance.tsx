"use client";

import TooltipButton from "@/components/ui/TooltipButton";
import VisualSelect from "@/components/ui/VisualSelect";
import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Brain,
  Check,
  CheckCircle2,
  Copy,
  Lightbulb,
  SlidersHorizontal,
  History,
  ListTree,
  Pencil,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import type { WritingPrompt } from "@prisma/client-frenchprep-v4";
import {
  assistResultSchema,
  assistCopyText,
  type AssistAction,
  type AssistVersion,
} from "@/lib/writing/assistance";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import s from "./WritingAssistance.module.css";
import WritingIdeas from "./WritingIdeas";
import WritingPlan from "./WritingPlan";
import WritingExample from "./WritingExample";
import WritingTranslation from "./WritingTranslation";
import { parseWritingBrief } from "@/lib/writing/presentation";
import {
  splitWritingDocuments,
  type WritingDocument,
} from "@/lib/writing/documents";
import WritingFormulas from "./WritingFormulas";
import { ACTIVITY_AID_VERSION } from "@/lib/writing/activity-assistance";

type Tab = "brief" | AssistAction;
const tabOrder: Tab[] = [
  "brief",
  "ideas",
  "outline",
  "model_answer",
  "formulas",
];
const tabLabels: Record<Tab, string> = {
  brief: "Consigne",
  ideas: "Idées",
  outline: "Plan",
  model_answer: "Exemple",
  formulas: "Formules",
};
const tabDescriptions: Record<AssistAction, string> = {
  ideas: "Des pistes pour trouver vos propres arguments.",
  outline: "Une structure claire pour organiser votre réponse.",
  model_answer: "Un exemple à comprendre, puis à reformuler.",
  formulas:
    "Des expressions et des structures à retenir, adaptées à cette consigne.",
};
const tabIcons = {
  brief: BookOpen,
  ideas: Lightbulb,
  outline: ListTree,
  model_answer: Sparkles,
  formulas: Brain,
};
const tabIds: Record<Tab, string> = {
  brief: "writing-assistance-tab-brief",
  ideas: "writing-assistance-tab-ideas",
  outline: "writing-assistance-tab-outline",
  model_answer: "writing-assistance-tab-model_answer",
  formulas: "writing-assistance-tab-formulas",
};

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
  activityMode = false,
  briefContent,
  hideHelp = false,
  examTask = false,
  documents,
}: {
  task: WritingPrompt;
  text: string;
  provider: string;
  ready: boolean;
  onUse: (text: string) => void;
  activityMode?: boolean;
  briefContent?: import("react").ReactNode;
  hideHelp?: boolean;
  /** An écrit activity: a full exam-format task with the studio's help. */
  examTask?: boolean;
  documents?: WritingDocument[];
}) {
  const visibleTabs: Tab[] = activityMode && hideHelp ? ["brief"] : tabOrder;
  const practice = activityMode && !examTask;
  const labels: Record<Tab, string> = practice
    ? { ...tabLabels, ideas: "Pistes", outline: "Étapes" }
    : tabLabels;
  const descriptions = practice
    ? {
        ideas:
          "Des situations et des formulations pour réemployer la notion ciblée.",
        outline:
          "Les étapes adaptées au dialogue, à la reformulation ou à la tâche demandée.",
        model_answer:
          "Une réponse commentée qui montre comment atteindre l’objectif de cette pratique.",
        formulas:
          "Des constructions et des combinaisons de mots à réutiliser, avec leurs limites.",
      }
    : tabDescriptions;
  const [tab, setTab] = useState<Tab>("brief");
  const [versions, setVersions] = useState<AssistVersion[]>([]);
  const [versionId, setVersionId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [refinement, setRefinement] = useState("");
  const [utility, setUtility] = useState<"tips" | "refine" | "saved" | null>(
    null,
  );
  const [copied, setCopied] = useState(false);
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
    available.find((item) => item.id === versionId) ||
    (activityMode
      ? available.find(
          (item) => item.result.activityContextVersion === ACTIVITY_AID_VERSION,
        )
      : available[0]);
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
    setUtility(null);
    setTab(next);
    setVersionId("");
    setRefinement("");
    setError("");
    setCopied(false);
  }

  const split = splitWritingDocuments(task.instructions);
  const sourceDocuments = documents?.length ? documents : split.documents;
  const {
    scene,
    task: taskText,
    requirements,
    lengthNotes,
  } = parseWritingBrief(split.instructions);
  const englishBrief = task.englishInstructions
    ? formatEnglishInstructions(task.englishInstructions)
    : null;
  const minWords = task.minWords ?? task.suggestedWords;
  const maxWords = task.maxWords ?? task.suggestedWords;

  return (
    <section className={s.guide} aria-label="Consigne et aides de rédaction">
      {!activityMode && (
        <header className={s.guideHeader}>
          <div className={s.kicker}>
            <span>ATELIER D’ÉCRITURE</span>
            <span className={s.level}>{task.targetCefr}</span>
          </div>
          <p className={s.taskTitle}>
            <InteractiveText text={task.title} />
          </p>
        </header>
      )}

      <div className={s.tabs} role="tablist" aria-label="Aides de rédaction">
        {visibleTabs.map((key, index) => {
          const Icon = tabIcons[key];
          const isSaved =
            key !== "brief" &&
            versions.some(
              (item) =>
                item.action === key &&
                (!activityMode ||
                  item.result.activityContextVersion === ACTIVITY_AID_VERSION),
            );
          return (
            <TooltipButton
              key={key}
              ref={(element) => {
                tabRefs.current[index] = element;
              }}
              className={s.tab}
              tooltip={
                practice && key !== "brief"
                  ? `${labels[key]} · ${descriptions[key]}`
                  : labels[key]
              }
              id={tabIds[key]}
              type="button"
              role="tab"
              aria-label={labels[key]}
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
                const current = visibleTabs.indexOf(key);
                const nextIndex =
                  event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? visibleTabs.length - 1
                      : (current +
                          (event.key === "ArrowRight"
                            ? 1
                            : visibleTabs.length - 1)) %
                        visibleTabs.length;
                const next = visibleTabs[nextIndex];
                tabRefs.current[nextIndex]?.focus();
                selectTab(next);
              }}
            >
              <Icon size={19} aria-hidden="true" />
              {isSaved && (
                <span className={s.savedDot} title="Version enregistrée" />
              )}
            </TooltipButton>
          );
        })}
      </div>

      {activityMode && tab !== "brief" && !version && available.length > 0 && (
        <details className={s.originalBrief}>
          <summary>Aides précédemment enregistrées</summary>
          {available.map((item) => (
            <div key={item.id} className={s.savedVersion}>
              <span>
                {item.result.title} · {formatDate(item.createdAt)}
              </span>
              <TooltipButton
                className={s.aidTool}
                tooltip="Consulter cette aide enregistrée"
                aria-label={`Consulter : ${item.result.title}`}
                onClick={() => setVersionId(item.id)}
              >
                <History size={17} />
              </TooltipButton>
            </div>
          ))}
        </details>
      )}
      <div
        className={s.panel}
        id="writing-assistance-panel"
        role="tabpanel"
        aria-labelledby={tabIds[tab]}
        tabIndex={0}
      >
        {tab === "brief" && briefContent ? (
          briefContent
        ) : tab === "brief" ? (
          <>
            <div className={s.briefHeading}>
              <div>
                <span className={s.sectionLabel}>
                  <InteractiveText text="VOTRE MISSION" />
                </span>
                <div className={s.briefTitle}>
                  <h2>
                    <InteractiveText text="La consigne" />
                  </h2>
                  {task.englishInstructions && (
                    <WritingTranslation className={s.languageButton}>
                      {englishBrief?.context.map((paragraph, index) => (
                        <p key={index}>{paragraph}</p>
                      ))}
                      {englishBrief?.heading && (
                        <strong>{englishBrief.heading}</strong>
                      )}
                      {!!englishBrief?.requirements.length && (
                        <ul>
                          {englishBrief.requirements.map((item, index) => (
                            <li key={index}>{item}</li>
                          ))}
                        </ul>
                      )}
                    </WritingTranslation>
                  )}
                </div>
              </div>
              <span className={s.wordTarget}>
                {minWords}–{maxWords} mots
              </span>
            </div>
            <section className={s.scenario}>
              <span className={s.sectionLabel}>
                <InteractiveText text="LA SITUATION" />
              </span>
              <p lang="fr">
                <InteractiveText text={scene} />
              </p>
            </section>
            {taskText && (
              <section className={s.briefTask}>
                <strong className={s.fieldLabel}>
                  <InteractiveText text="Votre tâche" />
                </strong>
                <p>
                  <InteractiveText text={taskText} />
                </p>
              </section>
            )}
            {sourceDocuments.length > 0 && (
              <section className={s.documents} aria-label="Documents à lire">
                <span className={s.sectionLabel}>
                  <InteractiveText
                    text={sourceDocuments.length > 1 ? "LES DOCUMENTS" : "LE DOCUMENT"}
                  />
                </span>
                {sourceDocuments.map((document, index) => (
                  <article className={s.documentCard} key={index}>
                    <header>
                      <span className={s.documentNumber}>
                        Document {index + 1}
                      </span>
                      {document.title && (
                        <strong>
                          <InteractiveText text={document.title} />
                        </strong>
                      )}
                    </header>
                    {document.text.split(/\n+/).map((paragraph, line) => (
                      <p lang="fr" key={line}>
                        <InteractiveText text={paragraph} />
                      </p>
                    ))}
                  </article>
                ))}
              </section>
            )}
            {requirements.length > 0 && (
              <section className={s.requirements}>
                <header className={s.requirementsHeader}>
                  <div>
                    <span className={s.sectionLabel}>
                      <InteractiveText text="VOTRE RÉPONSE" />
                    </span>
                    <p>
                      <InteractiveText text="Les points à traiter dans votre texte" />
                    </p>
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
            {lengthNotes.length > 0 && (
              <p className={s.learningHint}>
                <InteractiveText text={lengthNotes.join(" ")} />
              </p>
            )}
            <details className={s.originalBrief}>
              <summary>Consigne complète</summary>
              <p>
                <InteractiveText text={task.instructions} />
              </p>
            </details>
            <TooltipButton
              className={s.aidTool}
              tooltip="Vérifier avant d’envoyer"
              aria-label="Vérifier avant d’envoyer"
              aria-expanded={checklistOpen}
              onClick={() => setChecklistOpen(!checklistOpen)}
            >
              <CheckCircle2 size={19} />
            </TooltipButton>
            {checklistOpen && (
              <aside className={s.checklist}>
                <p>
                  <InteractiveText text="À vérifier avant l’envoi" />
                </p>
                <ul>
                  <li>
                    <Check size={15} aria-hidden="true" />
                    <span>
                      <InteractiveText text="Chaque point de la consigne est traité" />
                    </span>
                  </li>
                  <li>
                    <Check size={15} aria-hidden="true" />
                    <span>
                      <InteractiveText text="Le ton correspond au destinataire" />
                    </span>
                  </li>
                  <li>
                    <Check size={15} aria-hidden="true" />
                    <span>
                      <InteractiveText text="La longueur demandée est respectée" />
                    </span>
                  </li>
                  <li>
                    <Check size={15} aria-hidden="true" />
                    <span>
                      <InteractiveText text="Les accords et l’orthographe sont relus" />
                    </span>
                  </li>
                </ul>
              </aside>
            )}
          </>
        ) : (
          <>
            <header className={s.assistHeading}>
              <div>
                <span className={s.sectionLabel}>
                  {practice ? "AIDE À LA PRATIQUE" : "AIDE À LA RÉDACTION"}
                </span>
                <h2>
                  <InteractiveText text={labels[tab]} />
                </h2>
                <p>
                  <InteractiveText text={descriptions[tab]} />
                </p>
              </div>
            </header>
            {!loaded ? (
              <TooltipButton
                className={s.aidTool}
                tooltip="Charger mes aides enregistrées"
                aria-label="Charger mes aides enregistrées"
                onClick={() =>
                  void load().catch((cause) => setError(cause.message))
                }
              >
                <RefreshCw size={18} />
              </TooltipButton>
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
                      : tab === "formulas"
                        ? "Retenez les bons réflexes"
                        : "Voyez un exemple abouti"}
                </h3>
                <p>
                  Cette aide restera enregistrée pour cet exercice. Vous pourrez
                  la rouvrir sans lancer une nouvelle génération.
                </p>
                <TooltipButton
                  className={`${s.aidTool} ${s.generateIcon}`}
                  tooltip={
                    busy
                      ? "Préparation en cours…"
                      : `Générer ${tab === "ideas" ? "des idées" : tab === "outline" ? "un plan" : tab === "formulas" ? "des formules" : "un exemple"}`
                  }
                  aria-label={
                    busy
                      ? "Préparation en cours…"
                      : `Générer ${tab === "ideas" ? "des idées" : tab === "outline" ? "un plan" : tab === "formulas" ? "des formules" : "un exemple"}`
                  }
                  disabled={busy || !ready}
                  onClick={() => void generate()}
                >
                  <Sparkles size={21} />
                </TooltipButton>
                {!ready && (
                  <small>Choisissez un fournisseur IA pour commencer.</small>
                )}
              </div>
            ) : (
              <>
                {tab === "formulas" ? (
                  <WritingFormulas key={version?.id} content={content} />
                ) : tab === "ideas" ? (
                  <WritingIdeas key={version?.id} content={content} />
                ) : tab === "outline" ? (
                  <WritingPlan key={version?.id} content={content} />
                ) : (
                  <WritingExample key={version?.id} content={content} />
                )}
                <div
                  className={s.aidToolbar}
                  role="group"
                  aria-label="Actions de l’aide"
                >
                  {tab === "model_answer" && (
                    <TooltipButton
                      className={s.aidTool}
                      tooltip="Retravailler dans mon brouillon"
                      aria-label="Retravailler dans mon brouillon"
                      onClick={() => onUse(content.content)}
                    >
                      <Pencil size={19} />
                    </TooltipButton>
                  )}
                  {content.tips.length > 0 && (
                    <TooltipButton
                      type="button"
                      className={s.aidTool}
                      tooltip="Conseils du coach"
                      aria-label="Conseils du coach"
                      aria-expanded={utility === "tips"}
                      onClick={() =>
                        setUtility(utility === "tips" ? null : "tips")
                      }
                    >
                      <Lightbulb size={18} />
                    </TooltipButton>
                  )}
                  <TooltipButton
                    type="button"
                    className={s.aidTool}
                    tooltip={copied ? "Copié" : "Copier le texte"}
                    aria-label={copied ? "Copié" : "Copier le texte"}
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(
                          assistCopyText(content),
                        );
                        setCopied(true);
                      } catch {
                        setError(
                          "Copie impossible. Sélectionnez le texte pour le copier.",
                        );
                      }
                    }}
                  >
                    {copied ? <Check size={18} /> : <Copy size={18} />}
                  </TooltipButton>
                  <TooltipButton
                    type="button"
                    className={s.aidTool}
                    tooltip="Créer ou affiner une version"
                    aria-label="Créer ou affiner une version"
                    aria-expanded={utility === "refine"}
                    onClick={() =>
                      setUtility(utility === "refine" ? null : "refine")
                    }
                  >
                    <SlidersHorizontal size={18} />
                  </TooltipButton>
                  <TooltipButton
                    type="button"
                    className={s.aidTool}
                    tooltip="Aide enregistrée"
                    aria-label="Aide enregistrée"
                    aria-expanded={utility === "saved"}
                    onClick={() =>
                      setUtility(utility === "saved" ? null : "saved")
                    }
                  >
                    <History size={18} />
                  </TooltipButton>
                </div>
                {utility === "tips" && (
                  <section
                    className={s.utilityPanel}
                    aria-label="Conseils du coach"
                  >
                    <h3>Conseils du coach</h3>
                    <ul>
                      {content.tips.map((tip, index) => (
                        <li key={index}>
                          <InteractiveText text={tip} />
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {utility === "refine" && (
                  <section
                    className={s.utilityPanel}
                    aria-label="Créer ou affiner une version"
                  >
                    <h3>Créer ou affiner une version</h3>
                    <p>Les versions précédentes restent conservées.</p>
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
                    <TooltipButton
                      className={s.aidTool}
                      tooltip={
                        busy
                          ? "Préparation en cours…"
                          : refinement.trim()
                            ? "Affiner cette version"
                            : "Générer une autre version"
                      }
                      aria-label={
                        busy
                          ? "Préparation en cours…"
                          : refinement.trim()
                            ? "Affiner cette version"
                            : "Générer une autre version"
                      }
                      disabled={busy || !ready}
                      onClick={() => void generate(true)}
                    >
                      <RefreshCw size={18} />
                    </TooltipButton>
                  </section>
                )}
                {utility === "saved" && (
                  <section
                    className={s.utilityPanel}
                    aria-label="Aide enregistrée"
                  >
                    <h3>
                      {available.length > 1
                        ? `${available.length} versions enregistrées`
                        : "Aide enregistrée"}
                    </h3>
                    <p className={s.savedLine}>
                      <Check size={15} /> Enregistré · sans nouvelle génération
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
                          onChange={(event) => {
                            setVersionId(event.target.value);
                            setCopied(false);
                          }}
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
                  </section>
                )}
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
