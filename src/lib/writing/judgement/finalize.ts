// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// The pure part of the judgement: checks a reply and makes it a judgement. Safe in the browser.
import { expressionAnchors, officialNclc } from "@/lib/exams/scoring";
import { findSpan, spanCount } from "./quotes";
import {
  judgementCriterionKeys,
  judgementReplySchema,
  taskCriterionKeys,
  type JudgementReply,
} from "./schema";
import type {
  Cefr,
  Judgement,
  JudgementCorrection,
  JudgementExtension,
  JudgementInput,
} from "./types";
import { judgementVersion } from "./version";

export const cefrLevels: readonly Cefr[] = ["A1", "A2", "B1", "B2", "C1", "C2"];
/** The most a criterion can show when the text answers another task: the scale's « largement non satisfait ». */
export const offTopicCriterionCap = 4;
/** Rounds in which a quote that isn't in the text is sent back for repair. After them it is dropped. */
export const quoteRepairRounds = 1;
export const maxRounds = 3;

/** The NCLC a level gives: the level's TCF writing anchor, read through the official table. */
export function nclcForLevel(level: Cefr) {
  const anchor = expressionAnchors("tcf", "writing")[cefrLevels.indexOf(level)];
  const nclc = officialNclc("tcf", "writing", anchor);
  const below = /^<(\d+)$/.exec(nclc);
  return below ? Math.max(1, Number(below[1]) - 1) : Number.parseInt(nclc, 10);
}

export function offTopicNote(languageLevel: Cefr) {
  return `Ce texte ne répond pas à la consigne : il reçoit donc une note basse, comme à l'examen. Sa langue, elle, montre un niveau ${languageLevel}.`;
}

export class JudgementIssue extends Error {}

/**
 * Checks a reply against the text and makes it a judgement. On the `final` round, quotes that still aren't
 * in the text are dropped: nothing else in the reply depends on them.
 */
export function finalizeJudgement(
  raw: unknown,
  input: JudgementInput,
  final: boolean,
): Judgement {
  const reply: JudgementReply = judgementReplySchema.parse(raw);
  const withTask = input.task !== null;
  if (withTask) {
    for (const key of taskCriterionKeys)
      if (!reply.criteria[key])
        throw new JudgementIssue(
          `le critère ${key} manque ; il en faut cinq quand il y a une consigne.`,
        );
    if (!reply.requirements.length)
      throw new JudgementIssue(
        "requirements est vide ; vérifie chaque exigence de la consigne.",
      );
    if (reply.onTopic.verdict === "no_task")
      throw new JudgementIssue(
        "onTopic.verdict ne peut pas être no_task : il y a une consigne.",
      );
  }
  const missing: string[] = [];
  const ambiguous: string[] = [];
  const corrections: JudgementCorrection[] = [];
  reply.corrections.forEach((correction, index) => {
    const span = findSpan(input.text, correction.original);
    if (!span) {
      missing.push(
        `corrections[${index}].original «${correction.original.slice(0, 120)}»`,
      );
      return;
    }
    if (spanCount(input.text, correction.original) > 1)
      ambiguous.push(
        `corrections[${index}].original «${correction.original.slice(0, 120)}»`,
      );
    corrections.push({
      ...correction,
      // v2: punctuation is a matter of style here; it is never counted as a mistake.
      kind:
        correction.category === "punctuation" ? "suggestion" : correction.kind,
      original: input.text.slice(span.start, span.end),
      span,
    });
  });
  if (missing.length && !final)
    throw new JudgementIssue(
      `${missing.join(", ")} : passage absent de la copie. Copie les mots exacts ou retire la correction.`,
    );
  // A quote found in several places can't say which one is wrong: one more round to quote the whole group.
  if (ambiguous.length && !final)
    throw new JudgementIssue(
      `${ambiguous.join(", ")} : ce passage apparaît plusieurs fois dans la copie. Cite le groupe de mots entier de la faute, assez pour qu'il soit unique.`,
    );

  const offTopic = withTask && reply.onTopic.verdict === "off_topic";
  const criteria: Judgement["criteria"] = {
    coherence: reply.criteria.coherence,
    vocabulary: reply.criteria.vocabulary,
    accuracy: reply.criteria.accuracy,
  };
  for (const key of judgementCriterionKeys) {
    const value = reply.criteria[key];
    if (
      !value ||
      (!withTask && (taskCriterionKeys as readonly string[]).includes(key))
    )
      continue;
    criteria[key] = offTopic
      ? {
          ...value,
          score: Math.min(value.score, offTopicCriterionCap),
          band: "A1",
        }
      : value;
  }
  const level: Cefr = offTopic ? "A1" : reply.level.cefr;
  return {
    judgementVersion,
    onTopic: withTask
      ? reply.onTopic
      : { verdict: "no_task", reason: reply.onTopic.reason },
    languageLevel: reply.level,
    level,
    nclc: nclcForLevel(level),
    criteria,
    requirements: withTask ? reply.requirements : [],
    corrections,
    connectorAudit: reply.connectorAudit,
    taskAchievement: reply.taskAchievement,
    summary: reply.summary,
    nextSteps: reply.nextSteps,
    rewrite: reply.rewrite,
    offTopicNote: offTopic ? offTopicNote(reply.level.cefr) : null,
    droppedQuotes: missing.length,
  };
}

export type Judged<T> = { judgement: Judgement; extension: T | undefined };

/** Finalizes one reply with its extension. A manual reply pasted by the learner goes through this too. */
export function finalizeReply<T>(
  raw: unknown,
  input: JudgementInput,
  extension: JudgementExtension<T> | undefined,
  final: boolean,
): Judged<T> {
  const judgement = finalizeJudgement(raw, input, final);
  if (!extension) return { judgement, extension: undefined };
  const value = extension.schema.parse(
    (raw as Record<string, unknown> | null)?.[extension.key],
  );
  return {
    judgement,
    extension: extension.check
      ? extension.check(value, input.text, final)
      : value,
  };
}
