// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import TextArea from "@/components/ui/TextArea";
import VisualSelect from "@/components/ui/VisualSelect";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  AiIcon,
  ConfirmIcon,
  CopyIcon,
  CopyTypingIcon,
  DisclosureIcon,
  EditIcon,
  PhrasesIcon,
  HintIcon,
  HistoryIcon,
  LessonIcon,
  LoadingIcon,
  ModelAnswerIcon,
  OptionsIcon,
  RefreshIcon,
  SelectedIcon,
  SequenceIcon,
  TaskIcon,
  WarningIcon,
  iconSize,
} from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import type { WritingPrompt } from "@prisma/client-frenchprep-v4";
import {
  assistResultSchema,
  assistCopyText,
  type AssistAction,
  type AssistVersion,
} from "@/lib/writing/assistance";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import g from "./WritingGuide.module.css";
import WritingIdeas from "./WritingIdeas";
import WritingPlan from "./WritingPlan";
import WritingExample from "./WritingExample";
import { HiddenModel } from "./WritingCopy";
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
// Each icon says its tool (12.5): the task, ideas, a plan's steps, a model text, set phrases.
const tabIcons = {
  brief: TaskIcon,
  ideas: HintIcon,
  outline: SequenceIcon,
  model_answer: ModelAnswerIcon,
  formulas: PhrasesIcon,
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

/** The round « Un autre exemple »: a new text for the same task, not the same one polished. */
const ANOTHER_EXAMPLE =
  "Écris un autre exemple pour la même consigne, au même niveau : d’autres idées, d’autres détails et d’autres tournures que dans le résultat précédent. N’en reprends aucune phrase, sauf les formules de politesse.";

export default function WritingAssistance({
  task,
  text,
  provider,
  ready,
  onUse,
  onCopy,
  hideModel = false,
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
  /** Writes the example again, word for word, apart from the draft. */
  onCopy: (text: string) => void;
  /** The example is being written from memory: it stays out of sight. */
  hideModel?: boolean;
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

  async function generate(refresh = false, ask = refinement.trim()) {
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
          refinement: refresh ? ask || undefined : undefined,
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

  const generateName = `Générer ${tab === "ideas" ? "des idées" : tab === "outline" ? "un plan" : tab === "formulas" ? "des formules" : "un exemple"}`;
  const TabIcon = tabIcons[tab];

  return (
    <Surface
      as="section"
      material="panel"
      padding="none"
      className={`${g.guide} ${activityMode ? g.inActivity : ""} motion-enter`}
      style={{ "--motion-order": 1 } as CSSProperties}
      aria-label="Consigne et aides de rédaction"
    >
      <div className={g.strip}>
        <Tabs
          label="Aides de rédaction"
          idPrefix="writing-assistance"
          fill
          size="row"
          value={tab}
          onChange={selectTab}
          items={visibleTabs.map((key) => {
            const Icon = tabIcons[key];
            return {
              id: key,
              label: labels[key],
              icon: <Icon size={iconSize.md} aria-hidden="true" />,
              tooltip:
                practice && key !== "brief"
                  ? `${labels[key]} · ${descriptions[key]}`
                  : labels[key],
              marked:
                key !== "brief" &&
                versions.some(
                  (item) =>
                    item.action === key &&
                    (!activityMode ||
                      item.result.activityContextVersion === ACTIVITY_AID_VERSION),
                ),
            };
          })}
        />
      </div>

      {activityMode && tab !== "brief" && !version && available.length > 0 && (
        <details className={g.fold}>
          <summary>
            <HistoryIcon size={iconSize.md} aria-hidden="true" />
            <span className={t.body}>Aides précédemment enregistrées</span>
            <DisclosureIcon size={iconSize.md} className={g.foldArrow} aria-hidden="true" />
          </summary>
          <ul className={`${g.foldBody} motion-unfold`}>
            {available.map((item) => (
              <li key={item.id} className={g.savedVersion}>
                <span className={t.meta}>
                  {item.result.title} · {formatDate(item.createdAt)}
                </span>
                <ControlButton
                  variant="icon"
                  size="row"
                  tooltip="Consulter cette aide enregistrée"
                  aria-label={`Consulter : ${item.result.title}`}
                  onClick={() => setVersionId(item.id)}
                >
                  <HistoryIcon size={iconSize.md} />
                </ControlButton>
              </li>
            ))}
          </ul>
        </details>
      )}
      <div
        className={g.panel}
        id={`writing-assistance-panel-${tab}`}
        role="tabpanel"
        aria-labelledby={tabIds[tab]}
        tabIndex={0}
        key={tab}
      >
        {tab === "brief" && briefContent ? (
          briefContent
        ) : tab === "brief" ? (
          <div className={`${g.brief} motion-fade-in`}>
            <header className={g.briefHead}>
              <div className={g.briefTitle}>
                <h2 className={t.panelTitle}>
                  <InteractiveText text="La consigne" />
                </h2>
                {task.englishInstructions && (
                  <WritingTranslation>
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
              <span className={`${t.meta} ${g.target}`}>
                <EditIcon size={iconSize.sm} aria-hidden="true" />
                {minWords}–{maxWords} mots
              </span>
            </header>
            <section className={g.part} aria-label="La situation">
              <h3 className={t.label}>
                <InteractiveText text="La situation" />
              </h3>
              <p lang="fr" className={t.body}>
                <InteractiveText text={scene} />
              </p>
            </section>
            {taskText && (
              <section className={g.part} aria-label="Votre tâche">
                <h3 className={t.label}>
                  <InteractiveText text="Votre tâche" />
                </h3>
                <p lang="fr" className={t.body}>
                  <InteractiveText text={taskText} />
                </p>
              </section>
            )}
            {sourceDocuments.length > 0 && (
              <section className={g.part} aria-label="Documents à lire">
                <h3 className={t.label}>
                  <InteractiveText
                    text={sourceDocuments.length > 1 ? "Les documents" : "Le document"}
                  />
                </h3>
                {sourceDocuments.map((document, index) => (
                  <article className={g.document} key={index}>
                    <header>
                      <span className={t.meta}>Document {index + 1}</span>
                      {document.title && (
                        <strong className={t.body}>
                          <InteractiveText text={document.title} />
                        </strong>
                      )}
                    </header>
                    {document.text.split(/\n+/).map((paragraph, line) => (
                      <p lang="fr" className={t.body} key={line}>
                        <InteractiveText text={paragraph} />
                      </p>
                    ))}
                  </article>
                ))}
              </section>
            )}
            {requirements.length > 0 && (
              <section className={g.part} aria-label="Les points à traiter">
                <h3 className={t.label}>
                  <InteractiveText text="Les points à traiter dans votre texte" />
                </h3>
                <ol className={g.points}>
                  {requirements.map((requirement, index) => (
                    <li
                      key={`${index}-${requirement.slice(0, 18)}`}
                      className="motion-enter"
                      style={{ "--motion-order": index } as CSSProperties}
                    >
                      <span className={g.pointNumber}>{index + 1}</span>
                      <p lang="fr" className={t.body}>
                        <InteractiveText text={requirement} />
                      </p>
                    </li>
                  ))}
                </ol>
              </section>
            )}
            {lengthNotes.length > 0 && (
              <p className={t.meta}>
                <InteractiveText text={lengthNotes.join(" ")} />
              </p>
            )}
            {visibleTabs.length > 1 && (
              <section className={g.part} aria-label="Vos aides">
                <h3 className={t.label}>Vos aides pour écrire</h3>
                <ul className={g.tiles}>
                  {visibleTabs
                    .filter((key): key is AssistAction => key !== "brief")
                    .map((key, index) => {
                      const Icon = tabIcons[key];
                      const saved = versions.some(
                        (item) =>
                          item.action === key &&
                          (!activityMode ||
                            item.result.activityContextVersion === ACTIVITY_AID_VERSION),
                      );
                      return (
                        <li
                          key={key}
                          className="motion-enter"
                          style={{ "--motion-order": index + 2 } as CSSProperties}
                        >
                          <SurfaceButton
                            className={`${g.tile} motion-lift`}
                            aria-label={`Ouvrir l’aide : ${labels[key]}`}
                            onClick={() => selectTab(key)}
                          >
                            <span className={g.tileMark} aria-hidden="true">
                              <Icon size={iconSize.md} />
                            </span>
                            <span className={g.tileText}>
                              <span className={`${t.body} ${g.tileName}`}>{labels[key]}</span>
                              <span className={t.meta}>{descriptions[key]}</span>
                            </span>
                            <span className={`${t.meta} ${g.tileState}`} data-saved={saved || undefined}>
                              {saved ? (
                                <>
                                  <SelectedIcon size={iconSize.sm} aria-hidden="true" />
                                  Prête
                                </>
                              ) : (
                                <>
                                  <AiIcon size={iconSize.sm} aria-hidden="true" />
                                  À préparer
                                </>
                              )}
                            </span>
                          </SurfaceButton>
                        </li>
                      );
                    })}
                </ul>
              </section>
            )}
            <div className={g.folds}>
              <details className={g.fold}>
                <summary>
                  <LessonIcon size={iconSize.md} aria-hidden="true" />
                  <span className={t.body}>Consigne complète</span>
                  <DisclosureIcon size={iconSize.md} className={g.foldArrow} aria-hidden="true" />
                </summary>
                <div className={`${g.foldBody} motion-unfold`}>
                  <p lang="fr" className={t.body}>
                    <InteractiveText text={task.instructions} />
                  </p>
                </div>
              </details>
              <details
                className={g.fold}
                open={checklistOpen}
                onToggle={(event) => setChecklistOpen(event.currentTarget.open)}
              >
                <summary>
                  <TaskIcon size={iconSize.md} aria-hidden="true" />
                  <span className={t.body}>Vérifier avant d’envoyer</span>
                  <DisclosureIcon size={iconSize.md} className={g.foldArrow} aria-hidden="true" />
                </summary>
                <ul className={`${g.foldBody} ${g.checklist} motion-unfold`} aria-label="À vérifier avant l’envoi">
                  {[
                    "Chaque point de la consigne est traité",
                    "Le ton correspond au destinataire",
                    "La longueur demandée est respectée",
                    "Les accords et l’orthographe sont relus",
                  ].map((item) => (
                    <li key={item}>
                      <SelectedIcon size={iconSize.md} aria-hidden="true" />
                      <span className={t.body}>
                        <InteractiveText text={item} />
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            </div>
          </div>
        ) : (
          <div className={`${g.aid} motion-fade-in`}>
            <header className={g.aidHead}>
              <h2 className={t.panelTitle}>
                <InteractiveText text={labels[tab]} />
              </h2>
              <p className={t.meta}>
                <InteractiveText text={descriptions[tab]} />
              </p>
            </header>
            {!loaded ? (
              <ControlButton
                size="row"
                icon={<RefreshIcon size={iconSize.md} />}
                onClick={() =>
                  void load().catch((cause) => setError(cause.message))
                }
              >
                Charger mes aides enregistrées
              </ControlButton>
            ) : !content ? (
              <div className={g.empty}>
                <span className={g.emptyMark}>
                  <TabIcon size={iconSize.lg} aria-hidden="true" />
                </span>
                <h3 className={t.body}>
                  {tab === "ideas"
                    ? "Commencez par quelques pistes"
                    : tab === "outline"
                      ? "Posez le fil de votre réponse"
                      : tab === "formulas"
                        ? "Retenez les bons réflexes"
                        : "Voyez un exemple abouti"}
                </h3>
                <span className={t.meta}>
                  Cette aide restera enregistrée pour cet exercice. Vous pourrez
                  la rouvrir sans lancer une nouvelle génération.
                </span>
                <ControlButton
                  variant="icon"
                  size="row"
                  className={g.generate}
                  tooltip={busy ? "Préparation en cours…" : generateName}
                  aria-label={busy ? "Préparation en cours…" : generateName}
                  disabled={busy || !ready}
                  onClick={() => void generate()}
                >
                  <AiIcon size={iconSize.md} />
                </ControlButton>
                {!ready && (
                  <span className={t.meta}>Choisissez un fournisseur IA pour commencer.</span>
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
                ) : hideModel ? (
                  <HiddenModel />
                ) : (
                  <WritingExample key={version?.id} content={content} />
                )}
                <ControlGroup className={g.toolbar} aria-label="Actions de l’aide">
                  {tab === "model_answer" && (
                    <ControlButton
                      variant="icon"
                      tooltip="Retravailler dans mon brouillon"
                      aria-label="Retravailler dans mon brouillon"
                      onClick={() => onUse(content.content)}
                    >
                      <EditIcon size={iconSize.md} />
                    </ControlButton>
                  )}
                  {tab === "model_answer" && (
                    <ControlButton
                      variant="icon"
                      tooltip="Recopier pour m’entraîner"
                      aria-label="Recopier pour m’entraîner"
                      onClick={() => onCopy(content.content)}
                    >
                      <CopyTypingIcon size={iconSize.md} />
                    </ControlButton>
                  )}
                  {tab === "model_answer" && (
                    <ControlButton
                      variant="icon"
                      tooltip={busy ? "Préparation en cours…" : "Un autre exemple"}
                      aria-label={busy ? "Préparation en cours…" : "Un autre exemple"}
                      disabled={busy || !ready}
                      onClick={() => void generate(true, ANOTHER_EXAMPLE)}
                    >
                      <RefreshIcon size={iconSize.md} />
                    </ControlButton>
                  )}
                  {content.tips.length > 0 && (
                    <ControlButton
                      variant="icon"
                      tooltip="Conseils du coach"
                      aria-label="Conseils du coach"
                      aria-expanded={utility === "tips"}
                      onClick={() =>
                        setUtility(utility === "tips" ? null : "tips")
                      }
                    >
                      <HintIcon size={iconSize.md} />
                    </ControlButton>
                  )}
                  <ControlButton
                    variant="icon"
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
                    {copied ? <ConfirmIcon size={iconSize.md} /> : <CopyIcon size={iconSize.md} />}
                  </ControlButton>
                  <ControlButton
                    variant="icon"
                    tooltip="Créer ou affiner une version"
                    aria-label="Créer ou affiner une version"
                    aria-expanded={utility === "refine"}
                    onClick={() =>
                      setUtility(utility === "refine" ? null : "refine")
                    }
                  >
                    <OptionsIcon size={iconSize.md} />
                  </ControlButton>
                  <ControlButton
                    variant="icon"
                    tooltip="Aide enregistrée"
                    aria-label="Aide enregistrée"
                    aria-expanded={utility === "saved"}
                    onClick={() =>
                      setUtility(utility === "saved" ? null : "saved")
                    }
                  >
                    <HistoryIcon size={iconSize.md} />
                  </ControlButton>
                </ControlGroup>
                {utility === "tips" && (
                  <section
                    className={`${g.utility} motion-unfold`}
                    aria-label="Conseils du coach"
                  >
                    <h3 className={t.body}>Conseils du coach</h3>
                    <ul>
                      {content.tips.map((tip, index) => (
                        <li key={index} className={t.body}>
                          <InteractiveText text={tip} />
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {utility === "refine" && (
                  <section
                    className={`${g.utility} motion-unfold`}
                    aria-label="Créer ou affiner une version"
                  >
                    <h3 className={t.body}>Créer ou affiner une version</h3>
                    <span className={t.meta}>Les versions précédentes restent conservées.</span>
                    <TextArea
                      label="Précisez votre demande (facultatif)"
                      rows={3}
                      maxLength={500}
                      value={refinement}
                      onChange={(event) => setRefinement(event.target.value)}
                      placeholder="Un ton plus formel, des idées plus simples…"
                    />
                    <ControlButton
                      size="row"
                      icon={<AiIcon size={iconSize.md} />}
                      disabled={busy || !ready}
                      onClick={() => void generate(true)}
                    >
                      {busy
                        ? "Préparation en cours…"
                        : refinement.trim()
                          ? "Affiner cette version"
                          : "Générer une autre version"}
                    </ControlButton>
                  </section>
                )}
                {utility === "saved" && (
                  <section
                    className={`${g.utility} motion-unfold`}
                    aria-label="Aide enregistrée"
                  >
                    <h3 className={t.body}>
                      {available.length > 1
                        ? `${available.length} versions enregistrées`
                        : "Aide enregistrée"}
                    </h3>
                    <span className={`${t.meta} ${g.savedLine}`}>
                      <SelectedIcon size={iconSize.sm} aria-hidden="true" /> Enregistré · sans nouvelle génération
                    </span>
                    {version.sourceText && version.sourceText !== text && (
                      <span className={t.meta}>
                        Créée à partir d’un brouillon précédent. Cette version
                        reste disponible telle quelle.
                      </span>
                    )}
                    {available.length > 1 && (
                      <label className={g.versionSelect}>
                        <span className={t.label}>Choisir une version</span>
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
          </div>
        )}
        {busy && (
          <p className={`${t.meta} ${g.busy}`} role="status">
            <LoadingIcon size={iconSize.md} aria-hidden="true" />
            Votre aide est en préparation. Vous pouvez continuer à écrire.
          </p>
        )}
        {error && (
          <div className={g.problem} role="alert">
            <p className={t.meta}>
              <WarningIcon size={iconSize.md} aria-hidden="true" />
              {error}
            </p>
            <ControlButton
              variant="quiet"
              size="row"
              icon={<RefreshIcon size={iconSize.md} />}
              onClick={() =>
                void load().catch((cause) => setError(cause.message))
              }
            >
              Actualiser mes aides enregistrées
            </ControlButton>
          </div>
        )}
      </div>
    </Surface>
  );
}
