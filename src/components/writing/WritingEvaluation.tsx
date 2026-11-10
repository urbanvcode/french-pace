"use client";
import { useId, useRef, useState, type CSSProperties } from "react";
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
  ConfirmIcon,
  ContinueIcon,
  CopyIcon,
  DisclosureIcon,
  EditIcon,
  HintIcon,
  ModelAnswerIcon,
  ReportIcon,
  SelectedIcon,
  iconSize,
} from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import CorrectionHighlight from "./CorrectionHighlight";
import e from "./WritingEvaluation.module.css";

type View = "review" | "model" | "practice";

/**
 * « Mon évaluation » (12.5): the score leads as a ring in the competence's colour beside the level
 * and the summary; the five criteria are rows that open on their justification; then the copy with
 * its corrections, the improved version and a rewriting space, as tabs. The marking is unchanged.
 */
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
  const [tab, setTab] = useState<View>("review"),
    [selected, setSelected] = useState<number | null>(null),
    [criterion, setCriterion] = useState<string | null>(null),
    [revision, setRevision] = useState(sourceText),
    [copied, setCopied] = useState(false);
  const score = evaluationScore(result);
  const errors = result.corrections.filter(
    (item) => item.kind !== "suggestion",
  );
  const suggestions = result.corrections.filter(
    (item) => item.kind === "suggestion",
  );
  const apply = (index: number) => {
    const item = result.corrections[index];
    setRevision((value) =>
      applySafeCorrection(value, item.original, item.corrected),
    );
    setTab("practice");
  };
  const annotations: Array<{ start: number; end: number; index: number }> = [];
  result.corrections.forEach((item, index) => {
    const start = sourceText.indexOf(item.original);
    if (start >= 0 && sourceText.indexOf(item.original, start + 1) < 0)
      annotations.push({ start, end: start + item.original.length, index });
  });
  annotations.sort((a, b) => a.start - b.start);
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  for (const item of annotations) {
    if (item.start < cursor) continue;
    parts.push(
      <InteractiveText
        key={`text-${cursor}`}
        text={sourceText.slice(cursor, item.start)}
        contextText={sourceText}
      />,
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
  parts.push(
    <InteractiveText
      key={`text-${cursor}`}
      text={sourceText.slice(cursor)}
      contextText={sourceText}
    />,
  );
  const lengthStatus = result.length?.status;
  return (
    <div className={e.evaluation}>
      <header className={e.hero}>
        <RingMeter share={score / 100} tone="writing" className={e.scoreRing}>
          <span className={e.score}>
            <strong>{score}</strong>
            <span>/100</span>
          </span>
        </RingMeter>
        <div className={e.heroText}>
          <h2 className={t.panelTitle}>Niveau estimé {result.estimatedCefr}</h2>
          <span className={t.meta}>
            {result.schemaVersion === 2
              ? "5 critères évalués"
              : freeWriting
                ? "Moyenne des 3 dimensions"
                : "Ancien barème"}
            {" · "}
            {result.judgement?.offTopicNote ??
              result.targetGap?.line ??
              "Une évaluation pédagogique pour préparer votre prochaine version."}
          </span>
          <p className={`${t.body} ${e.summary}`}>
            <InteractiveText text={result.summary} />
          </p>
        </div>
      </header>

      <ul className={e.criteria}>
        {result.criteria
          ? criterionKeys.map((key, index) => {
              const item = result.criteria![key];
              const open = criterion === key;
              return (
                <li
                  key={key}
                  className={`${e.criterion} motion-enter`}
                  style={{ "--motion-order": index } as CSSProperties}
                  data-open={open || undefined}
                >
                  <SurfaceButton
                    className={e.criterionRow}
                    aria-expanded={open}
                    aria-label={`${criterionLabels[key]} : ${item.score} sur 20. Voir la justification`}
                    onClick={() => setCriterion(open ? null : key)}
                  >
                    <span className={e.criterionHead}>
                      <span className={t.body}>{criterionLabels[key]}</span>
                      <span className={e.criterionScore}>
                        <strong>{item.score}</strong>
                        <span className={t.meta}>/20</span>
                      </span>
                    </span>
                    <ProgressBar
                      value={item.score}
                      max={20}
                      label={criterionLabels[key]}
                      colour="var(--skill-writing)"
                      arrive
                    />
                    <span className={`${t.meta} ${e.criterionMore}`}>
                      {open ? "Masquer la justification" : "Voir la justification"}
                      <DisclosureIcon size={iconSize.sm} className={e.arrow} aria-hidden="true" />
                    </span>
                  </SurfaceButton>
                </li>
              );
            })
          : (
              [
                ["Grammaire", result.scoreGrammar],
                ["Vocabulaire", result.scoreVocabulary],
                ["Cohérence", result.scoreCoherence],
              ] as const
            ).map(([label, value], index) => (
              <li
                key={label}
                className={`${e.criterion} motion-enter`}
                style={{ "--motion-order": index } as CSSProperties}
              >
                <div className={e.criterionRow}>
                  <span className={e.criterionHead}>
                    <span className={t.body}>{label}</span>
                    <span className={e.criterionScore}>
                      <strong>{value}</strong>
                      <span className={t.meta}>/100</span>
                    </span>
                  </span>
                  <ProgressBar value={value} max={100} label={label} colour="var(--skill-writing)" arrive />
                  <span className={t.meta}>
                    {freeWriting
                      ? "Dimension de votre écriture"
                      : "Évaluation enregistrée avec l’ancien barème"}
                  </span>
                </div>
              </li>
            ))}
      </ul>

      {criterion && result.criteria && (
        <div
          key={criterion}
          className={`${e.criterionBody} motion-unfold`}
          role="region"
          aria-label={`Justification : ${criterionLabels[criterion as keyof typeof criterionLabels]}`}
        >
          <span className={t.label}>
            {criterionLabels[criterion as keyof typeof criterionLabels]} ·{" "}
            {result.criteria[criterion as keyof typeof result.criteria].score}/20
          </span>
          <p className={t.body}>
            <InteractiveText
              text={result.criteria[criterion as keyof typeof result.criteria].explanation}
            />
          </p>
          <blockquote className={`${t.body} ${e.evidence}`} lang="fr">
            <InteractiveText
              text={result.criteria[criterion as keyof typeof result.criteria].evidence}
              contextText={sourceText}
            />
          </blockquote>
        </div>
      )}

      {result.length && (
        <p className={`${t.meta} ${e.length}`} data-out={lengthStatus !== "within" || undefined}>
          <EditIcon size={iconSize.sm} aria-hidden="true" />
          {result.length.count} mots ·{" "}
          {result.length.min
            ? `${result.length.min}${result.length.max ? `–${result.length.max}` : "+"} mots attendus`
            : "Longueur libre"}{" "}
          ·{" "}
          {lengthStatus === "short"
            ? "Texte trop court"
            : lengthStatus === "long"
              ? "Limite dépassée"
              : "Longueur respectée"}
        </p>
      )}

      <Tabs
        label="Détails de l’évaluation"
        idPrefix={`evaluation-${own}`}
        size="row"
        value={tab}
        onChange={setTab}
        items={[
          { id: "review", label: "Ma copie & corrections", icon: <ReportIcon size={iconSize.md} /> },
          { id: "model", label: "Version améliorée", icon: <ModelAnswerIcon size={iconSize.md} /> },
          { id: "practice", label: "Réécrire", icon: <EditIcon size={iconSize.md} /> },
        ]}
      />

      <div
        className={e.view}
        role="tabpanel"
        id={`evaluation-${own}-panel-${tab}`}
        aria-labelledby={`evaluation-${own}-tab-${tab}`}
        key={tab}
      >
        {tab === "review" ? (
          <div className={`${e.review} motion-fade-in`}>
            <section className={e.part}>
              <h3 className={e.partTitle}>
                {freeWriting ? "Clarté de votre intention" : "Respect de la consigne"}
              </h3>
              {result.requirements ? (
                <ul className={e.requirements}>
                  {result.requirements.map((item, index) => (
                    <li key={index}>
                      <Badge
                        tone={
                          item.status === "met"
                            ? "correct"
                            : item.status === "partial"
                              ? "partial"
                              : "incorrect"
                        }
                        className={e.requirementState}
                      >
                        {item.status === "met"
                          ? "Respecté"
                          : item.status === "partial"
                            ? "À compléter"
                            : "Manquant"}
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

            <section className={e.part}>
              <div className={e.partHead}>
                <h3 className={e.partTitle}>Votre texte, annoté</h3>
                <span className={t.meta}>
                  {errors.length} erreur{errors.length !== 1 ? "s" : ""} ·{" "}
                  {suggestions.length} suggestion
                  {suggestions.length !== 1 ? "s" : ""}
                </span>
              </div>
              <span className={t.meta}>
                Survolez ou sélectionnez un passage surligné pour voir la
                correction et son explication. Les suggestions sont facultatives.
              </span>
              <div className={`${t.body} ${e.paper}`} lang="fr">
                {parts}
              </div>
            </section>

            <section className={e.part}>
              <h3 className={e.partTitle}>Comprendre les changements</h3>
              {!result.corrections.length && (
                <p className={`${t.body} ${e.clean}`}>
                  <SelectedIcon size={iconSize.md} aria-hidden="true" /> Aucune
                  erreur précise relevée. Consultez les priorités pour aller plus loin.
                </p>
              )}
              <ol className={e.corrections}>
                {result.corrections.map((item, index) => {
                  const open = selected === index || result.corrections.length <= 3;
                  const repeated =
                    sourceText.indexOf(item.original, sourceText.indexOf(item.original) + 1) >= 0;
                  return (
                    <li
                      key={index}
                      className={e.correction}
                      data-kind={item.kind}
                      data-selected={selected === index || undefined}
                    >
                      <SurfaceButton
                        className={e.correctionRow}
                        aria-expanded={selected === index}
                        onClick={() => setSelected(selected === index ? null : index)}
                      >
                        <span className={e.correctionNumber}>{index + 1}</span>
                        <span className={e.correctionMain}>
                          <span className={t.label}>
                            {item.kind === "suggestion"
                              ? "Suggestion facultative"
                              : item.kind === "error"
                                ? "Erreur à corriger"
                                : "Point à revoir · ancien bilan"}
                          </span>
                          <span className={`${t.body} ${e.change}`} lang="fr">
                            <del>
                              <InteractiveText text={item.original} contextText={sourceText} />
                            </del>
                            <ContinueIcon size={iconSize.sm} aria-hidden="true" />
                            <ins>
                              <InteractiveText text={item.corrected} />
                            </ins>
                          </span>
                        </span>
                        <DisclosureIcon size={iconSize.md} className={e.arrow} aria-hidden="true" />
                      </SurfaceButton>
                      {open && (
                        <div className={`${e.correctionBody} motion-unfold`}>
                          <p className={t.body}>
                            <InteractiveText text={item.explanation} />
                          </p>
                          <div className={e.correctionActions}>
                            <ControlButton
                              variant="quiet"
                              size="row"
                              icon={<EditIcon size={iconSize.md} />}
                              disabled={
                                busy ||
                                applySafeCorrection(revision, item.original, item.corrected) ===
                                  revision
                              }
                              onClick={() => apply(index)}
                            >
                              Appliquer dans l’atelier
                            </ControlButton>
                            {repeated && (
                              <span className={t.meta}>
                                Passage répété : modifiez l’occurrence souhaitée dans
                                l’atelier.
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </section>

            <section className={e.part}>
              <h3 className={e.partTitle}>Organisation et connecteurs</h3>
              <p className={t.body}>
                <InteractiveText text={result.connectorAudit} />
              </p>
            </section>

            <section className={e.part}>
              <h3 className={e.partTitle}>
                <HintIcon size={iconSize.md} aria-hidden="true" /> Vos prochaines priorités
              </h3>
              <ol className={e.priorities}>
                {result.nextSteps.slice(0, 3).map((step, index) => (
                  <li
                    key={index}
                    className="motion-enter"
                    style={{ "--motion-order": index } as CSSProperties}
                  >
                    <span className={e.correctionNumber}>{index + 1}</span>
                    <span className={t.body}>
                      <InteractiveText text={step} />
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        ) : tab === "model" ? (
          <section className={`${e.part} motion-fade-in`}>
            <div className={e.partHead}>
              <div className={e.titles}>
                <h3 className={e.partTitle}>Une version améliorée de votre texte</h3>
                <span className={t.meta}>
                  Un exemple à étudier et à retravailler avec vos propres mots.
                </span>
              </div>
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
                icon={
                  copied ? <ConfirmIcon size={iconSize.md} /> : <CopyIcon size={iconSize.md} />
                }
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
        ) : (
          <section ref={rewriteScope} className={`${e.part} motion-fade-in`}>
            <div className={e.titles}>
              <h3 className={e.partTitle}>Votre atelier de réécriture</h3>
              <span className={t.meta}>
                L’essai évalué reste intact. Votre nouvelle version sera enregistrée
                séparément.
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
              <ControlButton
                size="row"
                icon={<EditIcon size={iconSize.md} />}
                disabled={busy}
                onClick={() => onUse(revision)}
              >
                Continuer dans l’éditeur
              </ControlButton>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
