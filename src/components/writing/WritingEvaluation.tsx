"use client";
import { useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import {
  applySafeCorrection,
  criterionKeys,
  criterionLabels,
  evaluationScore,
  type Evaluation,
} from "@/lib/writing/evaluation";
import AccentKeyboard from "@/components/AccentKeyboard";
import ControlButton from "@/components/ui/ControlButton";
import Badge from "@/components/ui/Badge";
import RingMeter from "@/components/ui/RingMeter";
import Tabs from "@/components/ui/Tabs";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { ProgressBar } from "@/components/ui/Progress";
import {
  AiIcon,
  BackIcon,
  CompareIcon,
  ConfirmIcon,
  ContinueIcon,
  CopyIcon,
  EditIcon,
  HintIcon,
  ModelAnswerIcon,
  NextIcon,
  PreviousIcon,
  ReportIcon,
  SelectedIcon,
  SequenceIcon,
  TaskIcon,
  iconSize,
} from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import CorrectionHighlight from "./CorrectionHighlight";
import e from "./WritingEvaluation.module.css";

/**
 * « Mon évaluation » (12.5). Three takes for the user to compare live, behind a review switch that
 * goes once one is chosen: a marked copy with a side column, guided steps, and before / after.
 * The marking is unchanged; only how it is shown.
 */
export type EvaluationTake = "copy" | "steps" | "compare";
const takeNames: Record<EvaluationTake, string> = {
  copy: "A · Copie annotée",
  steps: "B · Étapes guidées",
  compare: "C · Avant / après",
};
function initialTake(): EvaluationTake {
  if (typeof window === "undefined") return "copy";
  try {
    const value = new URLSearchParams(window.location.search).get("take") || localStorage.getItem("frenchprep:12.5-take");
    if (value === "steps" || value === "compare" || value === "copy") return value;
  } catch {}
  return "copy";
}

export default function WritingEvaluation({
  result,
  sourceText,
  onUse,
  onEvaluate,
  busy = false,
  freeWriting = false,
}: {
  result: Evaluation;
  sourceText: string;
  onUse: (text: string) => void;
  onEvaluate?: (text: string) => void;
  busy?: boolean;
  freeWriting?: boolean;
}) {
  const rewriteScope = useRef<HTMLElement>(null);
  const own = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [take, setTakeState] = useState<EvaluationTake>(initialTake);
  const setTake = (next: EvaluationTake) => {
    setTakeState(next);
    try {
      localStorage.setItem("frenchprep:12.5-take", next);
    } catch {}
  };
  const [selected, setSelected] = useState<number | null>(null),
    [criterion, setCriterion] = useState<string | null>(null),
    [revision, setRevision] = useState(sourceText),
    [copied, setCopied] = useState(false),
    [copyView, setCopyView] = useState<"copy" | "model" | "practice">("copy"),
    [step, setStep] = useState<"report" | "corrections" | "rewrite">("report"),
    [card, setCard] = useState(0),
    [applied, setApplied] = useState<number[]>([]);
  const score = evaluationScore(result);
  const errors = result.corrections.filter((item) => item.kind !== "suggestion");
  const suggestions = result.corrections.filter((item) => item.kind === "suggestion");
  const kindName = (kind?: string) =>
    kind === "suggestion"
      ? "Suggestion facultative"
      : kind === "error"
        ? "Erreur à corriger"
        : "Point à revoir · ancien bilan";
  const canApply = (index: number) => {
    const item = result.corrections[index];
    return !busy && applySafeCorrection(revision, item.original, item.corrected) !== revision;
  };
  const apply = (index: number, thenRewrite = true) => {
    const item = result.corrections[index];
    setRevision((value) => applySafeCorrection(value, item.original, item.corrected));
    setApplied((list) => (list.includes(index) ? list : [...list, index]));
    if (thenRewrite) {
      if (take === "steps") setStep("rewrite");
      else if (take === "copy") setCopyView("practice");
    }
  };

  // The copy with its corrections marked in place.
  const annotations: Array<{ start: number; end: number; index: number }> = [];
  result.corrections.forEach((item, index) => {
    const start = sourceText.indexOf(item.original);
    if (start >= 0 && sourceText.indexOf(item.original, start + 1) < 0)
      annotations.push({ start, end: start + item.original.length, index });
  });
  annotations.sort((a, b) => a.start - b.start);
  const parts: ReactNode[] = [];
  let cursor = 0;
  for (const item of annotations) {
    if (item.start < cursor) continue;
    parts.push(
      <InteractiveText key={`text-${cursor}`} text={sourceText.slice(cursor, item.start)} contextText={sourceText} />,
    );
    parts.push(
      <CorrectionHighlight
        key={item.index}
        index={item.index}
        correction={result.corrections[item.index]}
        onSelect={() => setSelected(item.index)}
      />,
    );
    cursor = item.end;
  }
  parts.push(<InteractiveText key={`text-${cursor}`} text={sourceText.slice(cursor)} contextText={sourceText} />);

  const criteria = result.criteria
    ? criterionKeys.map((key) => ({
        key,
        label: criterionLabels[key],
        score: result.criteria![key].score,
        max: 20,
        explanation: result.criteria![key].explanation,
        evidence: result.criteria![key].evidence,
      }))
    : (
        [
          ["Grammaire", result.scoreGrammar],
          ["Vocabulaire", result.scoreVocabulary],
          ["Cohérence", result.scoreCoherence],
        ] as const
      ).map(([label, value]) => ({
        key: label,
        label,
        score: value,
        max: 100,
        explanation: freeWriting
          ? "Dimension de votre écriture"
          : "Évaluation enregistrée avec l’ancien barème",
        evidence: "",
      }));
  const scaleName =
    result.schemaVersion === 2
      ? "5 critères évalués"
      : freeWriting
        ? "Moyenne des 3 dimensions"
        : "Ancien barème";
  const gapLine =
    result.judgement?.offTopicNote ??
    result.targetGap?.line ??
    "Une évaluation pédagogique pour préparer votre prochaine version.";
  const lengthLine = result.length && (
    <p className={`${t.meta} ${e.length}`} data-out={result.length.status !== "within" || undefined}>
      <EditIcon size={iconSize.sm} aria-hidden="true" />
      {result.length.count} mots ·{" "}
      {result.length.min
        ? `${result.length.min}${result.length.max ? `–${result.length.max}` : "+"} mots attendus`
        : "Longueur libre"}{" "}
      ·{" "}
      {result.length.status === "short"
        ? "Texte trop court"
        : result.length.status === "long"
          ? "Limite dépassée"
          : "Longueur respectée"}
    </p>
  );

  /* Pieces every take uses. */
  const ring = (size: "large" | "small" = "large") => (
    <RingMeter share={score / 100} tone="writing" className={size === "large" ? e.scoreRing : e.scoreRingSmall}>
      <span className={e.score} data-size={size}>
        <strong>{score}</strong>
        <span>/100</span>
      </span>
    </RingMeter>
  );
  const levelHead = (
    <div className={e.levelHead}>
      <h2 className={t.panelTitle}>Niveau estimé {result.estimatedCefr}</h2>
      <span className={t.meta}>
        {scaleName} · {gapLine}
      </span>
    </div>
  );
  const requirementsPart = (
    <section className={e.part} aria-label={freeWriting ? "Clarté de votre intention" : "Respect de la consigne"}>
      <h3 className={e.partTitle}>
        <TaskIcon size={iconSize.md} aria-hidden="true" />
        {freeWriting ? "Clarté de votre intention" : "Respect de la consigne"}
      </h3>
      {result.requirements ? (
        <ul className={e.requirements}>
          {result.requirements.map((item, index) => (
            <li key={index}>
              <Badge
                tone={item.status === "met" ? "correct" : item.status === "partial" ? "partial" : "incorrect"}
                className={e.requirementState}
              >
                {item.status === "met" ? "Respecté" : item.status === "partial" ? "À compléter" : "Manquant"}
              </Badge>
              <div className={e.requirementText}>
                <strong className={t.body}>
                  <InteractiveText text={item.requirement} />
                </strong>
                <span className={t.meta}>
                  <InteractiveText text={item.evidence} contextText={sourceText} />
                </span>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className={t.body}>
          <InteractiveText text={result.taskAchievement} />
        </p>
      )}
    </section>
  );
  const copyPart = (title = "Votre texte, annoté") => (
    <section className={e.part} aria-label={title}>
      <div className={e.partHead}>
        <h3 className={e.partTitle}>{title}</h3>
        <span className={t.meta}>
          {errors.length} erreur{errors.length !== 1 ? "s" : ""} · {suggestions.length} suggestion
          {suggestions.length !== 1 ? "s" : ""}
        </span>
      </div>
      <div className={`${t.body} ${e.paper}`} lang="fr">
        {parts}
      </div>
      <span className={t.meta}>
        Survolez ou sélectionnez un passage surligné pour voir la correction et son explication. Les
        suggestions sont facultatives.
      </span>
    </section>
  );
  const connectorsPart = (
    <section className={e.part} aria-label="Organisation et connecteurs">
      <h3 className={e.partTitle}>
        <SequenceIcon size={iconSize.md} aria-hidden="true" />
        Organisation et connecteurs
      </h3>
      <p className={t.body}>
        <InteractiveText text={result.connectorAudit} />
      </p>
    </section>
  );
  const prioritiesPart = (
    <section className={e.part} aria-label="Vos prochaines priorités">
      <h3 className={e.partTitle}>
        <HintIcon size={iconSize.md} aria-hidden="true" />
        Vos prochaines priorités
      </h3>
      <ol className={e.priorities}>
        {result.nextSteps.slice(0, 3).map((item, index) => (
          <li key={index} className="motion-enter" style={{ "--motion-order": index } as CSSProperties}>
            <span className={e.number}>{index + 1}</span>
            <span className={t.body}>
              <InteractiveText text={item} />
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
  const correctionChange = (index: number) => {
    const item = result.corrections[index];
    return (
      <span className={`${t.body} ${e.change}`} lang="fr">
        <del>
          <InteractiveText text={item.original} contextText={sourceText} />
        </del>
        <ContinueIcon size={iconSize.sm} aria-hidden="true" />
        <ins>
          <InteractiveText text={item.corrected} />
        </ins>
      </span>
    );
  };
  const applyButton = (index: number, thenRewrite = true) => (
    <ControlButton
      variant="quiet"
      size="row"
      icon={applied.includes(index) ? <SelectedIcon size={iconSize.md} /> : <EditIcon size={iconSize.md} />}
      disabled={!canApply(index)}
      onClick={() => apply(index, thenRewrite)}
    >
      {applied.includes(index) ? "Appliquée" : "Appliquer dans l’atelier"}
    </ControlButton>
  );
  const repeatedNote = (index: number) => {
    const item = result.corrections[index];
    return sourceText.indexOf(item.original, sourceText.indexOf(item.original) + 1) >= 0 ? (
      <span className={t.meta}>Passage répété : modifiez l’occurrence souhaitée dans l’atelier.</span>
    ) : null;
  };
  const noCorrections = !result.corrections.length && (
    <p className={`${t.body} ${e.clean}`}>
      <SelectedIcon size={iconSize.md} aria-hidden="true" /> Aucune erreur précise relevée. Consultez les
      priorités pour aller plus loin.
    </p>
  );
  const modelPart = (
    <section className={e.part} aria-label="Une version améliorée de votre texte">
      <div className={e.titles}>
        <h3 className={e.partTitle}>Une version améliorée de votre texte</h3>
        <span className={t.meta}>Un exemple à étudier et à retravailler avec vos propres mots.</span>
      </div>
      <div className={`${t.body} ${e.paper}`} lang="fr">
        <InteractiveText text={result.rewrite} />
      </div>
      <div className={e.actions}>
        <ControlButton
          variant="primary"
          size="row"
          className={e.lead}
          icon={<EditIcon size={iconSize.md} />}
          disabled={busy}
          onClick={() => onUse(result.rewrite)}
        >
          Retravailler cette version
        </ControlButton>
        <ControlButton
          size="row"
          icon={copied ? <ConfirmIcon size={iconSize.md} /> : <CopyIcon size={iconSize.md} />}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(result.rewrite);
              setCopied(true);
            } catch {
              setCopied(false);
            }
          }}
        >
          {copied ? "Copié" : "Copier"}
        </ControlButton>
      </div>
    </section>
  );
  const practicePart = (
    <section ref={rewriteScope} className={e.part} aria-label="Votre atelier de réécriture">
      <div className={e.titles}>
        <h3 className={e.partTitle}>Votre atelier de réécriture</h3>
        <span className={t.meta}>
          L’essai évalué reste intact. Votre nouvelle version sera enregistrée séparément.
        </span>
      </div>
      <div className={e.rewrite}>
        <textarea
          className={`${t.body} ${e.rewriteText}`}
          aria-label="Réécrire cette version"
          lang="fr"
          maxLength={20000}
          value={revision}
          onChange={(event) => setRevision(event.target.value)}
        />
        <div className={e.rewriteKeys}>
          <AccentKeyboard
            scope={rewriteScope}
            look="workshop"
            suggestionsKey={freeWriting ? "free-writing-rewrite" : "writing-rewrite"}
            disabled={busy}
            onInsert={(value) => setRevision(value)}
          />
        </div>
      </div>
      <div className={e.actions}>
        {onEvaluate && (
          <ControlButton
            variant="primary"
            size="row"
            className={e.lead}
            icon={<AiIcon size={iconSize.md} />}
            disabled={busy || revision.trim().length < 20}
            onClick={() => onEvaluate(revision)}
          >
            Évaluer cette version
          </ControlButton>
        )}
        <ControlButton size="row" icon={<EditIcon size={iconSize.md} />} disabled={busy} onClick={() => onUse(revision)}>
          Continuer dans l’éditeur
        </ControlButton>
      </div>
    </section>
  );

  /* A · Copie annotée: the copy leads, a column beside it holds the marks and the correction in view. */
  const takeCopy = () => {
    const open = criteria.find((item) => item.key === criterion);
    return (
      <div className={e.copyTake}>
        <div className={e.copyMain}>
          <Tabs
            label="Détails de l’évaluation"
            idPrefix={`evaluation-${own}`}
            size="row"
            value={copyView}
            onChange={setCopyView}
            items={[
              { id: "copy", label: "Ma copie & corrections", icon: <ReportIcon size={iconSize.md} /> },
              { id: "model", label: "Version améliorée", icon: <ModelAnswerIcon size={iconSize.md} /> },
              { id: "practice", label: "Réécrire", icon: <EditIcon size={iconSize.md} /> },
            ]}
          />
          <div
            role="tabpanel"
            id={`evaluation-${own}-panel-${copyView}`}
            aria-labelledby={`evaluation-${own}-tab-${copyView}`}
            className={`${e.stack} motion-fade-in`}
            key={copyView}
          >
            {copyView === "copy" ? (
              <>
                {copyPart()}
                {noCorrections}
                {requirementsPart}
                {connectorsPart}
              </>
            ) : copyView === "model" ? (
              modelPart
            ) : (
              practicePart
            )}
          </div>
        </div>
        <aside className={e.copySide} aria-label="Votre bilan">
          <div className={e.sideHead}>
            {ring("small")}
            {levelHead}
          </div>
          <p className={`${t.body} ${e.summary}`}>
            <InteractiveText text={result.summary} />
          </p>
          <ul className={e.sideCriteria}>
            {criteria.map((item) => {
              const isOpen = criterion === item.key;
              return (
                <li key={item.key}>
                  <SurfaceButton
                    className={e.sideCriterion}
                    aria-expanded={isOpen}
                    aria-label={`${item.label} : ${item.score} sur ${item.max}. Voir la justification`}
                    onClick={() => setCriterion(isOpen ? null : item.key)}
                    data-open={isOpen || undefined}
                  >
                    <span className={e.criterionHead}>
                      <span className={t.body}>{item.label}</span>
                      <strong className={e.criterionScore}>
                        {item.score}
                        <span className={t.meta}>/{item.max}</span>
                      </strong>
                    </span>
                    <ProgressBar value={item.score} max={item.max} label={item.label} colour="var(--skill-writing)" arrive />
                  </SurfaceButton>
                  {isOpen && open && (
                    <div className={`${e.sideDetail} motion-unfold`}>
                      <p className={t.body}>
                        <InteractiveText text={open.explanation} />
                      </p>
                      {open.evidence && (
                        <blockquote className={`${t.body} ${e.evidence}`} lang="fr">
                          <InteractiveText text={open.evidence} contextText={sourceText} />
                        </blockquote>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {lengthLine}
          {result.corrections.length > 0 && (
            <section className={e.sideCorrection} aria-label="Correction choisie" aria-live="polite">
              {selected === null ? (
                <>
                  <span className={t.label}>Les corrections</span>
                  <ol className={e.sideList}>
                    {result.corrections.map((item, index) => (
                      <li key={index}>
                        <SurfaceButton
                          className={e.sideListRow}
                          aria-label={`Voir la correction ${index + 1}`}
                          onClick={() => setSelected(index)}
                        >
                          <span className={e.number}>{index + 1}</span>
                          <span className={t.meta}>{kindName(item.kind)}</span>
                        </SurfaceButton>
                      </li>
                    ))}
                  </ol>
                </>
              ) : (
                <div key={selected} className={`${e.sideDetail} motion-step-forward`}>
                  <div className={e.partHead}>
                    <span className={t.label}>
                      {kindName(result.corrections[selected].kind)} · {selected + 1} sur {result.corrections.length}
                    </span>
                    <ControlButton
                      variant="icon"
                      size="row"
                      tooltip="Toutes les corrections"
                      aria-label="Toutes les corrections"
                      onClick={() => setSelected(null)}
                    >
                      <BackIcon size={iconSize.md} />
                    </ControlButton>
                  </div>
                  {correctionChange(selected)}
                  <p className={t.body}>
                    <InteractiveText text={result.corrections[selected].explanation} />
                  </p>
                  {applyButton(selected)}
                  {repeatedNote(selected)}
                </div>
              )}
            </section>
          )}
          {prioritiesPart}
        </aside>
      </div>
    );
  };

  /* B · Étapes guidées: the report, then each correction in turn, then rewriting. */
  const takeSteps = () => {
    const steps = [
      { id: "report" as const, label: "1 · Bilan", icon: <ReportIcon size={iconSize.md} /> },
      {
        id: "corrections" as const,
        label: `2 · Corrections${result.corrections.length ? ` (${result.corrections.length})` : ""}`,
        icon: <EditIcon size={iconSize.md} />,
      },
      { id: "rewrite" as const, label: "3 · Réécrire", icon: <ModelAnswerIcon size={iconSize.md} /> },
    ];
    const current = result.corrections[card];
    return (
      <div className={e.stepsTake}>
        <Tabs
          label="Détails de l’évaluation"
          idPrefix={`evaluation-${own}`}
          size="row"
          fill
          value={step}
          onChange={setStep}
          items={steps}
        />
        <div
          role="tabpanel"
          id={`evaluation-${own}-panel-${step}`}
          aria-labelledby={`evaluation-${own}-tab-${step}`}
          className={`${e.stack} motion-step-forward`}
          key={step}
        >
          {step === "report" ? (
            <>
              <header className={e.hero}>
                {ring()}
                <div className={e.heroText}>
                  {levelHead}
                  <p className={`${t.body} ${e.summary}`}>
                    <InteractiveText text={result.summary} />
                  </p>
                  {lengthLine}
                </div>
              </header>
              <ul className={e.reportCriteria}>
                {criteria.map((item, index) => (
                  <li key={item.key} className="motion-enter" style={{ "--motion-order": index } as CSSProperties}>
                    <div className={e.reportCriterionHead}>
                      <span className={`${t.body} ${e.reportLabel}`}>{item.label}</span>
                      <ProgressBar value={item.score} max={item.max} label={item.label} colour="var(--skill-writing)" arrive />
                      <strong className={e.criterionScore}>
                        {item.score}
                        <span className={t.meta}>/{item.max}</span>
                      </strong>
                    </div>
                    <p className={t.meta}>
                      <InteractiveText text={item.explanation} />
                    </p>
                  </li>
                ))}
              </ul>
              {requirementsPart}
              {connectorsPart}
              {prioritiesPart}
              <div className={e.actions}>
                <ControlButton
                  variant="primary"
                  size="row"
                  className={e.lead}
                  icon={<ContinueIcon size={iconSize.md} />}
                  onClick={() => setStep(result.corrections.length ? "corrections" : "rewrite")}
                >
                  {result.corrections.length ? "Voir les corrections" : "Passer à la réécriture"}
                </ControlButton>
              </div>
            </>
          ) : step === "corrections" ? (
            <>
              {noCorrections}
              {current && (
                <section className={e.focusCard} aria-label={`Correction ${card + 1}`} key={card}>
                  <div className={e.partHead}>
                    <span className={t.label}>
                      {kindName(current.kind)} · {card + 1} sur {result.corrections.length}
                    </span>
                    <span className={e.dots} aria-hidden="true">
                      {result.corrections.map((_, index) => (
                        <i key={index} data-on={index === card || undefined} data-done={applied.includes(index) || undefined} />
                      ))}
                    </span>
                  </div>
                  <div className={e.focusChange}>{correctionChange(card)}</div>
                  <p className={t.body}>
                    <InteractiveText text={current.explanation} />
                  </p>
                  {repeatedNote(card)}
                  <div className={e.focusActions}>
                    {applyButton(card, false)}
                    <span className={e.focusNav}>
                      <ControlButton
                        variant="icon"
                        size="row"
                        tooltip="Correction précédente"
                        aria-label="Correction précédente"
                        disabled={card === 0}
                        onClick={() => setCard(card - 1)}
                      >
                        <PreviousIcon size={iconSize.md} />
                      </ControlButton>
                      <ControlButton
                        variant="icon"
                        size="row"
                        tooltip={card === result.corrections.length - 1 ? "Passer à la réécriture" : "Correction suivante"}
                        aria-label={card === result.corrections.length - 1 ? "Passer à la réécriture" : "Correction suivante"}
                        onClick={() => (card === result.corrections.length - 1 ? setStep("rewrite") : setCard(card + 1))}
                      >
                        <NextIcon size={iconSize.md} />
                      </ControlButton>
                    </span>
                  </div>
                </section>
              )}
              {copyPart()}
            </>
          ) : (
            <div className={e.twoColumns}>
              {modelPart}
              {practicePart}
            </div>
          )}
        </div>
      </div>
    );
  };

  /* C · Avant / après: a strip of marks, then the copy beside the improved version. */
  const takeCompare = () => (
    <div className={e.compareTake}>
      <header className={e.strip}>
        {ring("small")}
        {levelHead}
        <ul className={e.stripCriteria}>
          {criteria.map((item) => (
            <li key={item.key} title={item.explanation}>
              <span className={t.meta}>{item.label}</span>
              <strong className={e.criterionScore}>
                {item.score}
                <span className={t.meta}>/{item.max}</span>
              </strong>
              <ProgressBar value={item.score} max={item.max} label={item.label} colour="var(--skill-writing)" arrive />
            </li>
          ))}
        </ul>
      </header>
      <p className={`${t.body} ${e.summary}`}>
        <InteractiveText text={result.summary} />
      </p>
      {lengthLine}
      <div className={e.twoColumns}>
        {copyPart("Votre texte, annoté")}
        <section className={e.part} aria-label="Version améliorée">
          <div className={e.partHead}>
            <h3 className={e.partTitle}>
              <CompareIcon size={iconSize.md} aria-hidden="true" />
              Version améliorée
            </h3>
            <ControlButton
              variant="icon"
              size="row"
              tooltip="Retravailler cette version"
              aria-label="Retravailler cette version"
              disabled={busy}
              onClick={() => onUse(result.rewrite)}
            >
              <EditIcon size={iconSize.md} />
            </ControlButton>
          </div>
          <div className={`${t.body} ${e.paper} ${e.paperBetter}`} lang="fr">
            <InteractiveText text={result.rewrite} />
          </div>
        </section>
      </div>
      <section className={e.part} aria-label="Comprendre les changements">
        <h3 className={e.partTitle}>Comprendre les changements</h3>
        {noCorrections}
        <ol className={e.corrections}>
          {result.corrections.map((item, index) => (
            <li key={index} className={e.correction} data-kind={item.kind}>
              <span className={e.number}>{index + 1}</span>
              <div className={e.correctionMain}>
                <span className={t.label}>{kindName(item.kind)}</span>
                {correctionChange(index)}
                <p className={t.meta}>
                  <InteractiveText text={item.explanation} />
                </p>
                {repeatedNote(index)}
              </div>
              {applyButton(index)}
            </li>
          ))}
        </ol>
      </section>
      <div className={e.twoColumns}>
        {requirementsPart}
        {prioritiesPart}
      </div>
      {connectorsPart}
      <details className={e.rewriteFold}>
        <summary className={t.body}>
          <EditIcon size={iconSize.md} aria-hidden="true" /> Réécrire ma copie
        </summary>
        {practicePart}
      </details>
    </div>
  );

  return (
    <div className={e.evaluation} data-take={take}>
      <div className={e.reviewSwitch} role="group" aria-label="Essai de mise en page (à choisir)">
        <span className={t.meta}>Mise en page à comparer</span>
        <Tabs<EvaluationTake>
          label="Essai de mise en page"
          size="row"
          value={take}
          onChange={setTake}
          items={(Object.keys(takeNames) as EvaluationTake[]).map((id) => ({ id, label: takeNames[id] }))}
        />
      </div>
      {take === "copy" ? takeCopy() : take === "steps" ? takeSteps() : takeCompare()}
    </div>
  );
}
