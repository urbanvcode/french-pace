"use client";
import { useRef, useState } from "react";
import {
  Check,
  ArrowRight,
  Copy,
  Pencil,
  Sparkles,
  Target,
  FilePenLine,
} from "lucide-react";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import {
  applySafeCorrection,
  criterionKeys,
  criterionLabels,
  evaluationScore,
  type Evaluation,
} from "@/lib/writing/evaluation";
import s from "./WritingWorkspace.module.css";
import AccentKeyboard from "@/components/AccentKeyboard";
import CorrectionHighlight from "./CorrectionHighlight";
import ControlButton from "@/components/ui/ControlButton";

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
  const [tab, setTab] = useState("review"),
    [selected, setSelected] = useState<number | null>(null),
    [revision, setRevision] = useState(sourceText),
    [copied, setCopied] = useState(false);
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
  return (
    <div className={`${s.evaluation} ${freeWriting ? s.freeEvaluation : ""}`}>
      <header className={s.resultHeader}>
        <div>
          <span className={s.eyebrow}>Votre bilan de rédaction</span>
          <h2>Niveau estimé {result.estimatedCefr}</h2>
          <p>
            {result.judgement?.offTopicNote ??
              result.targetGap?.line ??
              "Une évaluation pédagogique pour préparer votre prochaine version."}
          </p>
        </div>
        <div className={s.total}>
          <strong>{evaluationScore(result)}</strong>
          <span>/100</span>
          <small>
            {result.schemaVersion === 2
              ? "5 critères évalués"
              : freeWriting
                ? "Moyenne des 3 dimensions"
                : "Ancien barème"}
          </small>
        </div>
      </header>
      <p className={s.diagnosis}>
        <InteractiveText text={result.summary} />
      </p>
      <div className={s.scores}>
        {result.criteria
          ? criterionKeys.map((key) => (
              <details key={key}>
                <summary>
                  <span>{criterionLabels[key]}</span>
                  <strong>
                    {result.criteria![key].score}
                    <small>/20</small>
                  </strong>
                  <i
                    style={
                      {
                        "--score": `${result.criteria![key].score * 5}%`,
                      } as React.CSSProperties
                    }
                  />
                  <small>Voir la justification</small>
                </summary>
                <p>
                  <InteractiveText text={result.criteria![key].explanation} />
                </p>
                <blockquote>
                  <InteractiveText
                    text={result.criteria![key].evidence}
                    contextText={sourceText}
                  />
                </blockquote>
              </details>
            ))
          : [
              ["Grammaire", result.scoreGrammar],
              ["Vocabulaire", result.scoreVocabulary],
              ["Cohérence", result.scoreCoherence],
            ].map(([label, score]) => (
              <div key={label}>
                <span>{label}</span>
                <strong>
                  {score}
                  <small>/100</small>
                </strong>
                <small>
                  {freeWriting
                    ? "Dimension de votre écriture"
                    : "Évaluation enregistrée avec l’ancien barème"}
                </small>
              </div>
            ))}
      </div>
      {result.length && (
        <p
          className={`${s.lengthNote} ${result.length.status !== "within" ? s.warning : ""}`}
        >
          <Target size={17} />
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
      )}
      <div
        className={s.tabs}
        role="tablist"
        aria-label="Détails de l’évaluation"
      >
        {[
          ["review", "Ma copie & corrections"],
          ["model", "Version améliorée"],
          ["practice", "Réécrire"],
        ].map(([value, label]) => (
          <button
            key={value}
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
            onKeyDown={(event) => {
              if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
                event.preventDefault();
                const buttons = Array.from(
                  event.currentTarget.parentElement!.querySelectorAll<HTMLButtonElement>(
                    "button",
                  ),
                );
                buttons[
                  (buttons.indexOf(event.currentTarget) +
                    (event.key === "ArrowRight" ? 1 : buttons.length - 1)) %
                    buttons.length
                ].focus();
              }
            }}
          >
            {freeWriting &&
              (value === "review" ? (
                <FilePenLine size={15} />
              ) : value === "model" ? (
                <Sparkles size={15} />
              ) : (
                <Pencil size={15} />
              ))}
            {label}
          </button>
        ))}
      </div>
      {tab === "review" ? (
        <div className={s.reviewBody} data-view="review">
          <section>
            <h3>
              {freeWriting
                ? "Clarté de votre intention"
                : "Respect de la consigne"}
            </h3>
            {result.requirements ? (
              <ul className={s.requirements}>
                {result.requirements.map((item, index) => (
                  <li key={index}>
                    <span className={item.status === "met" ? s.met : s.partial}>
                      {item.status === "met"
                        ? "Respecté"
                        : item.status === "partial"
                          ? "À compléter"
                          : "Manquant"}
                    </span>
                    <div>
                      <strong>
                        <InteractiveText text={item.requirement} />
                      </strong>
                      <p>
                        <InteractiveText
                          text={item.evidence}
                          contextText={sourceText}
                        />
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p>
                <InteractiveText text={result.taskAchievement} />
              </p>
            )}
          </section>
          <section>
            <div className={s.sectionHeading}>
              <h3>Votre texte, annoté</h3>
              <span>
                {errors.length} erreur{errors.length !== 1 ? "s" : ""} ·{" "}
                {suggestions.length} suggestion
                {suggestions.length !== 1 ? "s" : ""}
              </span>
            </div>
            <p className={s.helpText}>
              Survolez ou sélectionnez un passage surligné pour voir la
              correction et son explication. Les suggestions sont facultatives.
            </p>
            <div className={s.annotatedText} lang="fr">
              {parts}
            </div>
          </section>
          <section className={s.corrections}>
            <h3>Comprendre les changements</h3>
            {!result.corrections.length && (
              <p className={s.success}>
                <Check size={18} /> Aucune erreur précise relevée. Consultez les
                priorités pour aller plus loin.
              </p>
            )}
            {result.corrections.map((item, index) => (
              <article
                key={index}
                className={selected === index ? s.selectedCorrection : ""}
              >
                <button
                  className={s.correctionTitle}
                  aria-expanded={selected === index}
                  onClick={() => setSelected(selected === index ? null : index)}
                >
                  <span className={s.number}>{index + 1}</span>
                  <strong>
                    {item.kind === "suggestion"
                      ? "Suggestion facultative"
                      : item.kind === "error"
                        ? "Erreur à corriger"
                        : "Point à revoir · ancien bilan"}
                  </strong>
                  <span>{selected === index ? "−" : "+"}</span>
                </button>
                <div className={s.beforeAfter}>
                  <del>
                    <InteractiveText
                      text={item.original}
                      contextText={sourceText}
                    />
                  </del>
                  <ArrowRight size={16} />
                  <ins>
                    <InteractiveText text={item.corrected} />
                  </ins>
                </div>
                {(selected === index || result.corrections.length <= 3) && (
                  <p>
                    <InteractiveText text={item.explanation} />
                  </p>
                )}
                <ControlButton
                  variant="quiet"
                  className={s.textButton}
                  disabled={
                    busy ||
                    applySafeCorrection(
                      revision,
                      item.original,
                      item.corrected,
                    ) === revision
                  }
                  onClick={() => apply(index)}
                >
                  <Pencil size={16} /> Appliquer dans l’atelier
                </ControlButton>
                {sourceText.indexOf(
                  item.original,
                  sourceText.indexOf(item.original) + 1,
                ) >= 0 && (
                  <small>
                    Passage répété : modifiez l’occurrence souhaitée dans
                    l’atelier.
                  </small>
                )}
              </article>
            ))}
          </section>
          <section>
            <h3>Organisation et connecteurs</h3>
            <p>
              <InteractiveText text={result.connectorAudit} />
            </p>
          </section>
          <section className={s.priorities}>
            <h3>Vos prochaines priorités</h3>
            <ol>
              {result.nextSteps.slice(0, 3).map((step, index) => (
                <li key={index}>
                  <span className={s.number}>{index + 1}</span>
                  <InteractiveText text={step} />
                </li>
              ))}
            </ol>
          </section>
        </div>
      ) : tab === "model" ? (
        <section className={s.reviewBody}>
          <div>
            <h3>Une version améliorée de votre texte</h3>
            <p className={s.helpText}>
              Un exemple à étudier et à retravailler avec vos propres mots.
            </p>
          </div>
          <div className={s.modelText}>
            <InteractiveText text={result.rewrite} />
          </div>
          <div className={s.actions}>
            <ControlButton
              variant="primary"
              className={s.primary}
              disabled={busy}
              onClick={() => onUse(result.rewrite)}
            >
              <Pencil size={18} /> Retravailler cette version
            </ControlButton>
            <ControlButton
              variant="secondary"
              className={s.secondary}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(result.rewrite);
                  setCopied(true);
                } catch {
                  setCopied(false);
                }
              }}
            >
              <Copy size={18} />
              {copied ? "Copié" : "Copier"}
            </ControlButton>
          </div>
        </section>
      ) : (
        <section ref={rewriteScope} className={s.reviewBody}>
          <h3>Votre atelier de réécriture</h3>
          <p className={s.helpText}>
            L’essai évalué reste intact. Votre nouvelle version sera enregistrée
            séparément.
          </p>
          <textarea
            className={s.editor}
            aria-label="Réécrire cette version"
            lang="fr"
            maxLength={20000}
            value={revision}
            onChange={(event) => setRevision(event.target.value)}
          />
          <AccentKeyboard
            scope={rewriteScope}
            suggestionsKey={
              freeWriting ? "free-writing-rewrite" : "writing-rewrite"
            }
            disabled={busy}
            onInsert={(value) => setRevision(value)}
          />
          <div className={s.actions}>
            <ControlButton
              variant="secondary"
              className={s.secondary}
              disabled={busy}
              onClick={() => onUse(revision)}
            >
              <Pencil size={18} /> Continuer dans l’éditeur
            </ControlButton>
            {onEvaluate && (
              <ControlButton
                variant="primary"
                className={s.primary}
                disabled={busy || revision.trim().length < 20}
                onClick={() => onEvaluate(revision)}
              >
                <Sparkles size={18} /> Évaluer cette version
              </ControlButton>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
