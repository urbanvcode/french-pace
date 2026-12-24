// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { Fragment, type ReactNode } from "react";
import { CorrectIcon, NotRecordedIcon, WrongIcon, iconSize } from "@/components/ui/icons";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { answerWordDiff } from "@/lib/answer-diff";
import type { AnalysisBody, AnalysisCompareRow, AnalysisOption } from "@/lib/quiz/answer-analysis";
import { answerSign } from "@/lib/quiz/truth";
import { splitAtRanges } from "@/lib/text-ranges";
import { MarkedField } from "./AnalysisEvidenceMarks";
import s from "./AnswerAnalysis.module.css";

type Tone = "right" | "wrong" | "plain";
const toneIcon = (tone: Tone) =>
  tone === "right" ? (
    <CorrectIcon size={iconSize.sm} aria-hidden="true" />
  ) : tone === "wrong" ? (
    <WrongIcon size={iconSize.sm} aria-hidden="true" />
  ) : null;

/** Small named tags, so colour never says alone which answer is which. */
function Tag({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={s.tag} data-tone={tone}>
      {toneIcon(tone)}
      {children}
    </span>
  );
}

/** What was chosen, then what was right, then the others, quieter. Each keeps the letter it was asked with. */
function AnswerMap({ options, answered }: { options: AnalysisOption[]; answered: boolean }) {
  const rank = (option: AnalysisOption) => (option.yours && answered ? 0 : option.correct ? 1 : 2);
  const order = options.map((_, index) => index).sort((a, b) => rank(options[a]) - rank(options[b]));
  return (
    <ul className={s.map} aria-label="Les réponses proposées">
      {order.map((index) => {
        const option = options[index];
        const tone: Tone = option.correct ? "right" : option.yours ? "wrong" : "plain";
        return (
          <li key={index} className={s.mapRow} data-tone={tone} data-yours={option.yours || undefined}>
            <span className={s.mapKey} aria-hidden="true">
              {answerSign(options.map(({ text }) => text), index)}
            </span>
            <div className={s.mapText}>
            {(option.yours || option.correct) && (
              <span className={s.mapTags}>
                {option.yours && answered && <Tag tone={option.correct ? "right" : "wrong"}>Votre choix</Tag>}
                {option.correct && <Tag tone="right">Bonne réponse</Tag>}
              </span>
            )}
              <MarkedField text={option.text} match={(location) => location.target === "option" && location.index === index} />
              {option.reason && (
                <p className={s.mapReason}>
                  <InteractiveText text={option.reason} />
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Gaps({ body }: { body: Extract<AnalysisBody, { kind: "gaps" }> }) {
  const gapState = (id: string) => {
    const gap = body.gaps.find((entry) => entry.id === id);
    if (!gap?.yours) return { number: gap ? body.gaps.indexOf(gap) + 1 : null, tone: "plain" as Tone, text: "…" };
    const right = gap.options.some((option) => option.yours && option.correct);
    return { number: body.gaps.indexOf(gap) + 1, tone: (right ? "right" : "wrong") as Tone, text: gap.yours };
  };
  return (
    <div className={s.stack}>
      <div className={s.passage}>
        {body.passage.map((turn, turnIndex) => (
          <p key={turnIndex} className={s.passageTurn}>
            {turn.speaker && <span className={s.speaker}>{turn.speaker}</span>}
            <span>
              {turn.parts.map((part, partIndex) => {
                if ("text" in part)
                  return (
                    <MarkedField
                      key={partIndex}
                      text={part.text}
                      match={(location) => location.target === "passage" && location.turn === turnIndex && location.part === partIndex}
                    />
                  );
                const state = gapState(part.gapId);
                return (
                  <span key={partIndex} className={s.gapSlot} data-tone={state.tone}>
                    {state.number !== null && <span className={s.gapNumber}>{state.number}</span>}
                    {state.text}
                  </span>
                );
              })}
            </span>
          </p>
        ))}
      </div>
      <ul className={s.gapList}>
        {body.gaps.map((gap) => (
          <li key={gap.id} className={s.gapRow}>
            <span className={s.fieldLabel}>{gap.label}</span>
            <ul className={s.gapOptions}>
              {gap.options.map((option, index) => {
                const tone: Tone = option.correct ? "right" : option.yours ? "wrong" : "plain";
                return (
                  <li key={index} className={s.gapOption} data-tone={tone} data-yours={option.yours || undefined}>
                    {toneIcon(tone)}
                    {option.text}
                    {option.yours && <span className={s.gapOptionNote}>votre choix</span>}
                  </li>
                );
              })}
            </ul>
            {!gap.yours && <span className={s.quiet}>Non enregistré</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function CompareRows({ rows, labelTitle }: { rows: AnalysisCompareRow[]; labelTitle: string }) {
  return (
    <ul className={s.compare} aria-label={labelTitle}>
      {rows.map((row) => {
        const tone: Tone = row.right === true ? "right" : row.right === false ? "wrong" : "plain";
        return (
          <li key={row.id} className={s.compareRow} data-tone={tone}>
            <div className={s.compareLabel}>
              <MarkedField text={row.label} match={(location) => location.target === "row" && location.rowId === row.id} />
            </div>
            <div className={s.compareCells} data-single={row.right === true || undefined}>
              <div className={s.compareCell} data-tone={tone}>
                <span className={s.fieldLabel}>Votre réponse</span>
                <span className={s.compareValue}>
                  {toneIcon(tone)}
                  {row.yours ? <InteractiveText text={row.yours} /> : <span className={s.quiet}>Non enregistré</span>}
                </span>
              </div>
              {row.right !== true && (
                <div className={s.compareCell} data-tone={row.correct ? "right" : "plain"}>
                  <span className={s.fieldLabel}>Bonne réponse</span>
                  <span className={s.compareValue}>
                    {row.correct ? <InteractiveText text={row.correct} /> : <span className={s.quiet}>Non enregistrée</span>}
                  </span>
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** A sentence with the words that differ marked: strokes for the learner's, underlines for the model's. */
function DiffText({ text, changes, tone }: { text: string; changes: { start: number; end: number }[]; tone: Tone }) {
  return (
    <>
      {splitAtRanges(text, changes).map((piece, index) =>
        piece.marked ? (
          <mark key={index} className={s.diffMark} data-tone={tone}>
            {piece.text}
          </mark>
        ) : (
          <Fragment key={index}>{piece.text}</Fragment>
        ),
      )}
    </>
  );
}

function SentenceCompare({ body }: { body: Extract<AnalysisBody, { kind: "sentence" }> }) {
  const diff =
    body.compared && body.yours && body.expected
      ? answerWordDiff(body.yours, body.expected)
      : { submitted: [], corrected: [] };
  return (
    <div className={s.sentence}>
      {body.yours && (
        <div className={s.sentenceLine}>
          <span className={s.fieldLabel}>Votre réponse</span>
          <p className={s.sentenceText}>
            <DiffText text={body.yours} changes={diff.submitted} tone="wrong" />
          </p>
        </div>
      )}
      <div className={s.sentenceLine}>
        <span className={s.fieldLabel}>Réponse attendue</span>
        {body.expected ? (
          <p className={s.sentenceText}>
            <DiffText text={body.expected} changes={diff.corrected} tone="right" />
          </p>
        ) : (
          <p className={s.quiet}>Aucune réponse modèle n’a été enregistrée.</p>
        )}
      </div>
      {body.others.length > 0 && (
        <div className={s.sentenceLine}>
          <span className={s.fieldLabel}>{body.others.length > 1 ? "Aussi acceptées" : "Aussi acceptée"}</span>
          {body.others.map((other) => (
            <p key={other} className={s.sentenceOther}>
              {other}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

function OrderCompare({ body }: { body: Extract<AnalysisBody, { kind: "order" }> }) {
  return (
    <div className={s.orderColumns}>
      {body.yours && (
        <div className={s.orderColumn}>
          <span className={s.fieldLabel}>Votre ordre</span>
          <ol className={s.orderList}>
            {body.yours.map((row, index) => (
              <li key={row.id} className={s.orderRow} data-tone={row.right ? "right" : "wrong"}>
                <span className={s.orderKey}>{index + 1}</span>
                <span className={s.orderText}>
                  <InteractiveText text={row.text} />
                </span>
                <span className={s.orderMark}>
                  {toneIcon(row.right ? "right" : "wrong")}
                  <span className={s.srOnly}>{row.right ? "Bien placé" : "Mal placé"}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
      <div className={s.orderColumn}>
        <span className={s.fieldLabel}>Le bon ordre</span>
        <ol className={s.orderList}>
          {body.correct.map((row, index) => (
            <li key={row.id} className={s.orderRow} data-tone="plain">
              <span className={s.orderKey}>{index + 1}</span>
              <span className={s.orderText}>
                <MarkedField text={row.text} match={(location) => location.target === "row" && location.rowId === row.id} />
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/** Says plainly what wasn't kept. Nothing here guesses at what the learner did. */
export function Notice({ children, icon, ...rest }: { children: ReactNode; icon?: ReactNode; [data: `data-${string}`]: unknown }) {
  return (
    <p {...rest} className={s.notice}>
      {icon ?? <NotRecordedIcon size={iconSize.md} aria-hidden="true" />}
      <span>{children}</span>
    </p>
  );
}

export default function AnalysisAnswers({ body, answered }: { body: AnalysisBody; answered: boolean }) {
  switch (body.kind) {
    case "choice":
      return (
        <div className={s.stack}>
          {body.otherAnswer && (
            <Notice>
              Réponse enregistrée : <strong>{body.otherAnswer}</strong>. Elle ne figure pas parmi ces options.
            </Notice>
          )}
          {body.keyMissing && <Notice>La bonne réponse n’a pas été enregistrée pour cette question.</Notice>}
          <AnswerMap options={body.options} answered={answered} />
        </div>
      );
    case "gaps":
      return <Gaps body={body} />;
    case "pairs":
      return <CompareRows rows={body.rows} labelTitle={body.labelTitle} />;
    case "classify":
      return <CompareRows rows={body.rows} labelTitle="Classement" />;
    case "sentence":
      return <SentenceCompare body={body} />;
    case "order":
      return <OrderCompare body={body} />;
    case "repeat":
      return (
        <div className={s.sentenceLine}>
          <span className={s.fieldLabel}>Phrase à répéter</span>
          <p className={s.sentenceText}>
            <InteractiveText text={body.text} />
          </p>
        </div>
      );
    case "unreadable":
      return null;
  }
}
