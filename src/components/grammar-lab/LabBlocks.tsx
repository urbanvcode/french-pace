// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useState, type CSSProperties } from "react";
import { ArrowDown, ArrowRight, ArrowRightLeft, BookOpen, GitBranch, Layers3, Link2, ListOrdered, MessageCircleQuestion, Send, Table2 } from "lucide-react";
import { CloseIcon, RefreshIcon } from "@/components/ui/icons";
import type { LabBlock, LabPlan } from "@/lib/grammar-lab/schema";
import { hasRenewableExamples } from "@/lib/grammar-lab/schema";
import Sentence, { LabText, ConceptTag, conceptColour } from "./LabSentence";
import TooltipButton from "@/components/ui/TooltipButton";
import QuotedText from "@/components/ui/QuotedText";
import { post } from "@/components/ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import s from "./GrammarLab.module.css";
import SurfaceButton from "@/components/ui/SurfaceButton";

const icons = {
  explanation: BookOpen,
  comparison: ArrowRightLeft,
  construction: Layers3,
  transformation: ListOrdered,
  replacement: ArrowRightLeft,
  agreement: Link2,
  timeline: GitBranch,
  table: Table2,
};
export default function LabBlockView({
  block,
  plan,
  highlight,
  lessonId,
  revisionId,
  onRenew,
}: {
  block: LabBlock;
  plan: LabPlan;
  highlight: boolean;
  lessonId: string;
  revisionId: string;
  onRenew?: (blockId: string) => void;
}) {
  const Icon = icons[block.type],
    concepts = plan.concepts;
  const [asking, setAsking] = useState(false),
    [question, setQuestion] = useState(""),
    [reply, setReply] = useState<{
      answerFrench: string;
      example: string;
      english: string;
    } | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const { provider, ready } = useAIProvider();
  const sentence = (
    value: Parameters<typeof Sentence>[0]["sentence"],
    key?: number,
  ) => (
    <Sentence
      key={key}
      sentence={value}
      concepts={concepts}
      highlight={highlight}
    />
  );
  return (
    <article
      className={s.block}
      data-block-type={block.type}
      data-block-id={block.id}
    >
      <header className={s.blockHeader}>
        <span className={s.blockIcon} data-kind={block.type}>
          <Icon size={19} />
        </span>
        <h3>
          <QuotedText text={block.title} />
        </h3>
        <div className={s.blockTools}>
          <TooltipButton
            tooltip={asking ? "Fermer l’aide" : "Une question sur ce point ?"}
            aria-label={
              asking ? "Fermer l’aide" : "Une question sur ce point ?"
            }
            aria-expanded={asking}
            onClick={() => setAsking(!asking)}
          >
            {asking ? <CloseIcon size={16} /> : <MessageCircleQuestion size={16} />}
          </TooltipButton>
          {onRenew && hasRenewableExamples(block) && (
            <TooltipButton
              tooltip="Renouveler ces exemples"
              aria-label="Renouveler ces exemples"
              onClick={() => onRenew(block.id)}
            >
              <RefreshIcon size={15} />
            </TooltipButton>
          )}
        </div>
      </header>
      {block.type === "explanation" && (
        <div className={s.prose}>
          {block.paragraphs.map((p, i) => (
            <p key={i}>
              <LabText sentence={p} concepts={concepts} highlight={highlight} />
            </p>
          ))}
          {block.examples.map(sentence)}
        </div>
      )}
      {block.type === "comparison" && (
        <>
          <div className={s.comparisonGrid}>
            {block.sides.map((side, i) => (
              <section key={i} className={s.comparisonSide}>
                <ConceptTag id={side.conceptId} concepts={concepts} />
                <h4>
                  <QuotedText text={side.title} />
                </h4>
                <p>
                  <QuotedText text={side.meaning} />
                </p>
                {sentence(side.example)}
              </section>
            ))}
          </div>
          <p className={s.takeaway}>
            <QuotedText text={block.takeaway} />
          </p>
        </>
      )}
      {block.type === "construction" && (
        <div className={s.patterns}>
          {block.patterns.map((pattern, i) => (
            <section key={i} className={s.pattern}>
              <div className={s.patternTitle}>
                <ConceptTag id={pattern.conceptId} concepts={concepts} />
                <h4>
                  <QuotedText text={pattern.label} />
                </h4>
              </div>
              <div className={s.formula} aria-label={pattern.label}>
                {pattern.parts.map((part, j) => (
                  <div className={s.formulaPart} key={j} data-role={part.role}>
                    <span>{part.text}</span>
                    <small>
                      <QuotedText text={part.label} />
                    </small>
                  </div>
                ))}
              </div>
              {sentence(pattern.example)}
              <p className={s.note}>
                <QuotedText text={pattern.note} />
              </p>
            </section>
          ))}
        </div>
      )}
      {block.type === "transformation" && (
        <ol className={s.workedSteps}>
          {block.steps.map((step, i) => (
            <li key={i}>
              <div className={s.workedInstruction}>
                <span>{String(i + 1).padStart(2, "0")}</span>
                <p>
                  <QuotedText text={step.instruction} />
                </p>
              </div>
              <div className={s.beforeAfter}>
                <div>
                  <small>Départ</small>
                  {sentence(step.before)}
                </div>
                <ArrowRight
                  className={s.changeArrow}
                  size={20}
                  aria-label="devient"
                />
                <div>
                  <small>
                    {block.relation === "correction"
                      ? "Correction"
                      : "Résultat"}
                  </small>
                  {sentence(step.after)}
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
      {block.type === "transformation" && (
        <p className={s.note}>
          <span>
            {block.relation === "equivalent"
              ? "Même sens de base"
              : block.relation === "meaning-change"
                ? "Un effet différent"
                : "Une erreur corrigée"}
          </span>
          <QuotedText text={block.note} />
        </p>
      )}
      {block.type === "replacement" && (
        <div className={s.replacements}>
          {block.mappings.map((mapping, i) => (
            <section key={i} className={s.replacement}>
              <div className={s.beforeAfter}>
                <div>
                  <small>Le complément exprimé</small>
                  {sentence(mapping.before)}
                </div>
                <ArrowRight
                  className={s.changeArrow}
                  size={20}
                  aria-label="devient"
                />
                <div>
                  <small>Le complément repris</small>
                  {sentence(mapping.after)}
                </div>
              </div>
              <div
                className={s.mapping}
                style={
                  {
                    "--concept": conceptColour(concepts, mapping.conceptId),
                  } as CSSProperties
                }
              >
                <span>{mapping.from}</span>
                <ArrowRight size={16} />
                <strong>{mapping.to}</strong>
              </div>
              <p>
                <QuotedText text={mapping.explanation} />
              </p>
              {mapping.retained.length > 0 && (
                <p className={s.retained}>
                  À conserver : <strong>{mapping.retained.join(", ")}</strong>
                </p>
              )}
            </section>
          ))}
        </div>
      )}
      {block.type === "agreement" && (
        <div className={s.agreement}>
          <div className={s.agreementLink}>
            <div>
              <small>Donneur de l’accord</small>
              <strong>{block.controller}</strong>
            </div>
            <Link2 size={22} />
            <div>
              <small>Forme qui s’accorde</small>
              <strong>{block.target}</strong>
            </div>
          </div>
          <span className={s.feature}>{block.features}</span>
          {sentence(block.example)}
          <p>
            <QuotedText text={block.explanation} />
          </p>
        </div>
      )}
      {block.type === "timeline" && (
        <>
          <div className={s.timeline} aria-label="Chronologie de la scène">
            {block.events.map((event) => (
              <section
                key={event.id}
                data-position={event.position}
                style={
                  {
                    "--concept": conceptColour(concepts, event.conceptId),
                  } as CSSProperties
                }
              >
                <span className={s.timelinePoint} aria-hidden="true" />
                <ConceptTag id={event.conceptId} concepts={concepts} />
                <h4>
                  <QuotedText text={event.label} />
                </h4>
                <small>
                  {
                    {
                      earlier: "Avant le repère",
                      ongoing: "En cours au repère",
                      reference: "Événement repère",
                      later: "Après le repère",
                    }[event.position]
                  }
                </small>
                {sentence(event.example)}
              </section>
            ))}
          </div>
          <p className={s.note}>
            <QuotedText text={block.explanation} />
          </p>
        </>
      )}
      {block.type === "table" && (
        <>
          <div
            className={s.tableScroll}
            tabIndex={0}
            role="region"
            aria-label={block.title}
          >
            <table>
              <caption>
                {block.paradigm
                  ? `${block.paradigm.lemma} · ${block.paradigm.mood} ${block.paradigm.tense}`
                  : block.purpose === "inventory"
                    ? "Répertoire de formes"
                    : "Repères à consulter"}
              </caption>
              <thead>
                <tr>
                  <th scope="col">
                    {block.purpose === "paradigm" ? "Personne" : "Repère"}
                  </th>
                  {block.columns.map((c, i) => (
                    <th scope="col" key={i}>
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row) => (
                  <tr key={row.key}>
                    <th scope="row">{row.label}</th>
                    {row.cells.map((cell, i) => (
                      <td key={i}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={s.note}>
            <QuotedText text={block.note} />
          </p>
        </>
      )}
      {asking && (
        <form
          className={s.askPanel}
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              setReply(
                await post(`/api/grammar-lab/${lessonId}/ask`, {
                  revisionId,
                  blockId: block.id,
                  question,
                  provider,
                }),
              );
            } catch (e) {
              setError(
                e instanceof Error ? e.message : "Impossible de répondre.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          <label htmlFor={`ask-${block.id}`}>
            Qu’est-ce qui vous pose question ?
          </label>
          <div className={s.askInput}>
            <input
              id={`ask-${block.id}`}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              maxLength={800}
              placeholder="Par exemple : pourquoi cette forme ici ?"
              required
            />
            <SurfaceButton
              type="submit"
              className={s.primary}
              disabled={!ready || busy || question.trim().length < 2}
            >
              <Send size={16} />
              {busy ? "Réflexion…" : "Demander"}
            </SurfaceButton>
          </div>
          {error && (
            <p role="alert" className={s.error}>
              {error}
            </p>
          )}
          {reply && (
            <div className={s.reply}>
              <p>
                <QuotedText text={reply.answerFrench} />
              </p>
              {reply.example &&
                sentence({
                  text: reply.example,
                  english: reply.english,
                  annotations: [],
                })}
              {!reply.example && reply.english && (
                <details>
                  <summary>English</summary>
                  <p lang="en">{reply.english}</p>
                </details>
              )}
            </div>
          )}
        </form>
      )}
    </article>
  );
}
