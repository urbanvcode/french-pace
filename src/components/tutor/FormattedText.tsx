"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  Award,
  BookPlus,
  BookOpenText,
  Copy,
  Check,
  CheckCircle2,
  CornerDownRight,
  ExternalLink,
  HelpCircle,
  Lightbulb,
  Loader2,
  MessageCircleQuestion,
  Quote,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from "lucide-react";
import { playFrenchAudio } from "@/lib/audioSettings";
import Link from "next/link";
import WordCollectionAction from "@/components/vocabulary/WordCollectionAction";
import WordCard, {
  type CollectionWord,
} from "@/components/vocabulary/WordCard";
import WordFrequencyIndicator from "@/components/vocabulary/WordFrequencyIndicator";
import { frequencyRank } from "@/lib/frequency";
import { cleanPronunciation, simplifyIpa } from "@/lib/simple-pronunciation";
import { ErrorMessage } from "@/components/ui";
import { wordDetailsSchema, type WordDetails } from "@/lib/vocabulary";

type Props = {
  content: string;
  messageIndex?: number;
  loadingKey?: string | null;
  playingKey?: string | null;
  onPlayAudio?: (text: string, audioKey: string) => void;
  onAskWord?: (word: string, intent?: "explain" | "examples") => void;
  onSaveWord?: (word: string) => Promise<void>;
  onSelectQuizOption?: (optionText: string) => void;
};

type WordMenu = {
  word: string;
  x: number;
  y: number;
};

type LocalMeaning = {
  id: string;
  french: string;
  english: string;
  definitionFrench?: string | null;
  grammarFrench?: string | null;
  notes?: string | null;
  contextSentence?: string | null;
  partOfSpeech?: string | null;
  cefrLevel?: string | null;
  learned?: boolean;
  status?: string | null;
  difficulty?: string | null;
  favorite?: boolean | null;
  repetitions?: number;
  detailsJson?: string | null;
} | null;

type LexicalBlock = {
  type: "lexical";
  index?: string;
  term: string;
  pos?: string;
  meaning?: string;
  usage?: string;
  grammarNote?: string;
  example?: string;
  extraFields?: { label: string; value: string }[];
};

type ExampleBlock = {
  type: "example";
  text: string;
};

type SuggestionBlock = {
  type: "suggestion";
  label: string;
  text: string;
};

type TipBlock = {
  type: "tip";
  label: string;
  text: string;
};

type HeadingBlock = {
  type: "heading";
  text: string;
};

type ListBlock = {
  type: "list";
  items: string[];
};

type ParagraphBlock = {
  type: "paragraph";
  text: string;
};

export type TransformationItem = {
  index?: string;
  sourceLabel: string;
  sourceText: string;
  targetLabel: string;
  targetText: string;
  tenseNote?: string;
};

type TransformationBlock = {
  type: "transformation";
  items: TransformationItem[];
};

type FormulaBlock = {
  type: "formula";
  label: string;
  formula: string;
};

type TrapBlock = {
  type: "trap";
  label: string;
  text: string;
};

export type QuizOption = {
  letter: string;
  text: string;
};

export type QuizQuestionItem = {
  id: string;
  question: string;
  options: QuizOption[];
};

type QuizBlock = {
  type: "quiz";
  items: QuizQuestionItem[];
};

export type QuizEvalItem = {
  questionNumber: string;
  status: "correct" | "incorrect";
  userChoice?: string;
  correctChoice?: string;
  explanation?: string;
};

export type QuizEvaluationBlock = {
  type: "quiz_eval";
  scoreText: string;
  appreciation?: string;
  items: QuizEvalItem[];
  keyRule?: string;
};

type ParsedBlock =
  | LexicalBlock
  | ExampleBlock
  | SuggestionBlock
  | TipBlock
  | HeadingBlock
  | ListBlock
  | ParagraphBlock
  | TransformationBlock
  | FormulaBlock
  | TrapBlock
  | QuizBlock
  | QuizEvaluationBlock;

const WORD_REGEX = /([A-Za-zÀ-ÖØ-öø-ÿŒœ'-]{2,})/g;

/**
 * Strips markdown and stray symbols from individual field values.
 * Removes leading/trailing bullets, asterisks, dashes, and unneeded quotes.
 */
function cleanFieldValue(text: string): string {
  if (!text) return "";
  return (
    text
      // Strip leading bullets/asterisks/dashes: "* text", "• text", "- text"
      .replace(/^[\s*•\-–—]+\s*/, "")
      // Strip trailing lone asterisks/dashes
      .replace(/\s*[*•\-–—]+$/, "")
      // Strip leading asterisk inside quotes: "« * text" -> "« text"
      .replace(/^[«"']\s*[*•\-–—]+\s*/, "")
      // If the entire text was wrapped in italics or quotes, unwrap cleanly
      .replace(/^\*([^*]+)\*$/, "$1")
      .replace(/^"([^"]+)"$/, "$1")
      .replace(/^«\s*([^»]+)\s*»$/, "$1")
      .replace(/^[\s*•\-–—]+\s*/, "")
      .trim()
  );
}

function cleanString(val: string): string {
  return cleanFieldValue(
    val
      .replace(/^#{1,6}\s*/, "")
      .replace(/\*{4,}/g, "")
      .replace(/_{4,}/g, "")
      .replace(/^[-–—]{2,}\s*$/, "")
      .replace(/`/g, ""),
  );
}

function parseSingleLineTransformation(
  line: string,
): TransformationItem | null {
  const match = line.match(
    /^(?:(\d+)[.)]\s*)?(?:[•*-]\s*)?(?:\*{1,2}|_{1,2})?(Direct|Avant)(?:\*{1,2}|_{1,2})?\s*:\s*(.+?)\s*(?:->|→|=>|—|-)?\s*(?:\*{1,2}|_{1,2})?(Indirect|Après)(?:\*{1,2}|_{1,2})?\s*:\s*(.+)$/i,
  );
  if (!match) return null;
  const index = match[1];
  const sourceLabel = match[2];
  const sourceRaw = match[3];
  const targetLabel = match[4];
  const targetRaw = match[5];

  let targetText = targetRaw;
  let tenseNote: string | undefined;
  const noteMatch = targetRaw.match(/^(.*?)\s*([([][^)\]]{2,60}[)\]])$/);
  if (noteMatch && noteMatch[1].length > 3) {
    targetText = noteMatch[1].trim();
    tenseNote = noteMatch[2].trim();
  }

  return {
    index,
    sourceLabel,
    sourceText: cleanFieldValue(sourceRaw),
    targetLabel,
    targetText: cleanFieldValue(targetText),
    tenseNote: tenseNote ? cleanFieldValue(tenseNote) : undefined,
  };
}

function parseTwoLineTransformation(
  line1: string,
  line2: string,
): TransformationItem | null {
  const m1 = line1.match(
    /^(?:(\d+)[.)]\s*)?(?:[•*-]\s*)?(?:\*{1,2}|_{1,2})?(Direct|Avant)(?:\*{1,2}|_{1,2})?\s*:\s*(.+)$/i,
  );
  if (!m1) return null;
  const m2 = line2.match(
    /^(?:[•*-]\s*)?(?:\*{1,2}|_{1,2})?(Indirect|Après)(?:\*{1,2}|_{1,2})?\s*:\s*(.+)$/i,
  );
  if (!m2) return null;

  const targetRaw = m2[2];
  let targetText = targetRaw;
  let tenseNote: string | undefined;
  const noteMatch = targetRaw.match(/^(.*?)\s*([([][^)\]]{2,60}[)\]])$/);
  if (noteMatch && noteMatch[1].length > 3) {
    targetText = noteMatch[1].trim();
    tenseNote = noteMatch[2].trim();
  }

  return {
    index: m1[1],
    sourceLabel: m1[2],
    sourceText: cleanFieldValue(m1[3]),
    targetLabel: m2[1],
    targetText: cleanFieldValue(targetText),
    tenseNote: tenseNote ? cleanFieldValue(tenseNote) : undefined,
  };
}

function parseQuizOption(line: string): QuizOption | null {
  const match = line.match(/^(?:[•*-]\s*)?\(?([A-D])\)?\s*[\).-:]\s*(.+)$/i);
  if (!match) return null;
  return {
    letter: match[1].toUpperCase(),
    text: cleanFieldValue(match[2]),
  };
}

function isQuizQuestionLine(line: string): boolean {
  const cleaned = cleanFieldValue(line);
  return (
    /^(?:Question(?:\s*\d+)?\s*:|Quiz(?:\s*\d+)?\s*:|Défi(?:\s*d'application)?\s*:)/i.test(
      cleaned,
    ) ||
    /^(?:\d+[.)]\s+).*\?$/i.test(cleaned) ||
    (cleaned.endsWith("?") && cleaned.length > 10)
  );
}

function isQuizEvalStart(line: string): boolean {
  const cleaned = cleanFieldValue(line);
  return (
    /^(?:#{1,4}\s*)?Évaluation(?:\s+du\s+quiz|\s+des\s+réponses)?\s*:?/i.test(
      cleaned,
    ) || /^(?:Score|Résultat)\s*:\s*\d+\s*\/\s*\d+/i.test(cleaned)
  );
}

function parseBlocks(rawText: string): ParsedBlock[] {
  const normalized = rawText
    .replace(/\r\n/g, "\n")
    .replace(/\*{4,}/g, "**")
    .replace(/_{4,}/g, "__")
    .trim();

  const lines = normalized.split("\n");
  const blocks: ParsedBlock[] = [];
  let i = 0;

  function isCardHeader(line: string) {
    const cleaned = line
      .replace(/^[•*-]\s*/, "")
      .replace(/^[*_]+|[*_]+$/g, "")
      .trim();
    return cleaned.match(
      /^(?:(\d+)[.)]\s*)?(?:\*\*)?([A-Za-zÀ-ÖØ-öø-ÿŒœ'’ -]{2,35})(?:\*\*)?(?:\s*\(([^)]+)\))?$/,
    );
  }

  function parseFieldLabel(line: string) {
    const cleaned = line
      .replace(/^[•*-]\s*/, "")
      .replace(/^[*_]+|[*_]+$/g, "")
      .trim();
    const match = cleaned.match(
      /^(sens(?:\s*(?:&|et)\s*traduction)?|traduction|english meaning|meaning|définition|definition|usage(?:\s*(?:&|et)\s*précision)?|précision|nuance|remarque|note(?:\s*grammaticale)?|grammar note|attention|piège|exemple(?:\s*en contexte)?|exemples?|ex)\s*:?\s*(.*)$/i,
    );
    if (!match) return null;
    return {
      label: match[1].trim(),
      inlineValue: match[2]?.trim() || "",
    };
  }

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i++;
      continue;
    }

    // 1. Skip divider lines (---, ***, ___) completely so they never become paragraphs or audio buttons
    if (/^[-*_]{3,}\s*$/.test(line)) {
      i++;
      continue;
    }

    // 1b. Transformation comparison card (single line or two lines)
    const singleTrans = parseSingleLineTransformation(line);
    const twoLineTrans =
      !singleTrans && i + 1 < lines.length
        ? parseTwoLineTransformation(line, lines[i + 1].trim())
        : null;

    if (singleTrans || twoLineTrans) {
      const items: TransformationItem[] = [];
      if (singleTrans) {
        items.push(singleTrans);
        i++;
      } else if (twoLineTrans) {
        items.push(twoLineTrans);
        i += 2;
      }

      while (i < lines.length) {
        const cLine = lines[i].trim();
        if (!cLine) {
          const nextIdx = i + 1;
          if (nextIdx < lines.length) {
            const nextLine = lines[nextIdx].trim();
            if (
              parseSingleLineTransformation(nextLine) ||
              (nextIdx + 1 < lines.length &&
                parseTwoLineTransformation(nextLine, lines[nextIdx + 1].trim()))
            ) {
              i++;
              continue;
            }
          }
          break;
        }
        const nextSingle = parseSingleLineTransformation(cLine);
        if (nextSingle) {
          items.push(nextSingle);
          i++;
          continue;
        }
        if (i + 1 < lines.length) {
          const nextTwo = parseTwoLineTransformation(
            cLine,
            lines[i + 1].trim(),
          );
          if (nextTwo) {
            items.push(nextTwo);
            i += 2;
            continue;
          }
        }
        break;
      }

      blocks.push({
        type: "transformation",
        items,
      });
      continue;
    }

    // 1c-1. Quiz Evaluation Results Card (when tutor grades user's submitted quiz answers)
    if (isQuizEvalStart(line)) {
      let scoreText = "";
      let appreciation = "";
      const evalItems: QuizEvalItem[] = [];
      let keyRule = "";

      const immediateScore = line.match(/^(?:Score|Résultat)\s*:\s*(.+)$/i);
      if (immediateScore) {
        const rawScore = cleanFieldValue(immediateScore[1]);
        const dashSplit = rawScore.split(/\s+[-–—]\s+/);
        scoreText = dashSplit[0]?.trim() || rawScore;
        if (dashSplit[1]) {
          appreciation = dashSplit[1].trim();
        }
      }
      i++;

      while (i < lines.length) {
        const cLine = lines[i].trim();
        if (!cLine) {
          i++;
          continue;
        }

        if (/^[-*_]{3,}\s*$/.test(cLine) || /^#{1,4}\s+/.test(cLine)) {
          break;
        }

        const scoreMatch = cLine.match(/^(?:Score|Résultat)\s*:\s*(.+)$/i);
        if (scoreMatch && !scoreText) {
          const rawScore = cleanFieldValue(scoreMatch[1]);
          const dashSplit = rawScore.split(/\s+[-–—]\s+/);
          scoreText = dashSplit[0]?.trim() || rawScore;
          if (dashSplit[1]) {
            appreciation = dashSplit[1].trim();
          }
          i++;
          continue;
        }

        const ruleMatch = cLine.match(
          /^(?:[•*-]\s*)?(?:\*{1,2}|_{1,2})?Règle\s*d'or(?:\s*à\s*retenir)?(?:\*{1,2}|_{1,2})?\s*:\s*(.+)$/i,
        );
        if (ruleMatch) {
          keyRule = cleanFieldValue(ruleMatch[1]);
          i++;
          continue;
        }

        const qHeaderMatch = cLine.match(
          /^(?:[•*-]\s*)?(?:\*{1,2}|_{1,2})?Question\s*(\d+)\s*:\s*(.+)$/i,
        );
        if (qHeaderMatch) {
          const qNum = qHeaderMatch[1];
          const statusRaw = qHeaderMatch[2].toLowerCase();
          const isCorrect =
            statusRaw.includes("correct") ||
            statusRaw.includes("bravo") ||
            statusRaw.includes("juste");
          i++;

          let userChoice = "";
          let correctChoice = "";
          let explanation = "";

          while (i < lines.length) {
            const dLine = lines[i].trim();
            if (!dLine) {
              i++;
              continue;
            }
            if (
              /^(?:[•*-]\s*)?(?:\*{1,2}|_{1,2})?Question\s*\d+\s*:/i.test(
                dLine,
              ) ||
              /^(?:[•*-]\s*)?(?:\*{1,2}|_{1,2})?Règle\s*d'or/i.test(dLine) ||
              /^#{1,4}\s+/.test(dLine) ||
              isQuizEvalStart(dLine)
            ) {
              break;
            }

            const userMatch = dLine.match(
              /^(?:[•*-]\s*)?(?:\*{1,2}|_{1,2})?(?:Votre\s*choix|Votre\s*réponse)(?:\*{1,2}|_{1,2})?\s*:\s*(.+)$/i,
            );
            if (userMatch) {
              userChoice = cleanFieldValue(userMatch[1]);
              i++;
              continue;
            }

            const correctMatch = dLine.match(
              /^(?:[•*-]\s*)?(?:\*{1,2}|_{1,2})?(?:Bonne\s*réponse|Réponse\s*attendue)(?:\*{1,2}|_{1,2})?\s*:\s*(.+)$/i,
            );
            if (correctMatch) {
              correctChoice = cleanFieldValue(correctMatch[1]);
              i++;
              continue;
            }

            const explMatch = dLine.match(
              /^(?:[•*-]\s*)?(?:\*{1,2}|_{1,2})?(?:Explication|Règle|Remarque)(?:\*{1,2}|_{1,2})?\s*:\s*(.+)$/i,
            );
            if (explMatch) {
              explanation = cleanFieldValue(explMatch[1]);
              i++;
              continue;
            }

            if (explanation) {
              explanation += " " + cleanFieldValue(dLine);
            }
            i++;
          }

          evalItems.push({
            questionNumber: qNum,
            status: isCorrect ? "correct" : "incorrect",
            userChoice: userChoice || undefined,
            correctChoice: correctChoice || undefined,
            explanation: explanation || undefined,
          });
          continue;
        }

        if (
          !appreciation &&
          evalItems.length === 0 &&
          cLine.length < 120 &&
          !cLine.endsWith(":")
        ) {
          appreciation = cleanFieldValue(cLine);
        }
        i++;
      }

      if (evalItems.length > 0 || scoreText) {
        blocks.push({
          type: "quiz_eval",
          scoreText: scoreText || "Résultats",
          appreciation: appreciation || undefined,
          items: evalItems,
          keyRule: keyRule || undefined,
        });
        continue;
      }
    }

    // 1c-2. Interactive Quiz Block (grouped questions with interactive option buttons)
    const quizOptNext =
      i + 1 < lines.length ? parseQuizOption(lines[i + 1].trim()) : null;
    if (
      quizOptNext &&
      (isQuizQuestionLine(line) || line.endsWith("?") || line.endsWith(":"))
    ) {
      const items: QuizQuestionItem[] = [];

      const consumeQuestion = () => {
        const qLine = lines[i].trim();
        const qCleaned = cleanFieldValue(
          qLine.replace(
            /^(?:Question(?:\s*\d+)?\s*:|Quiz(?:\s*\d+)?\s*:|Défi(?:\s*d'application)?\s*:)\s*/i,
            "",
          ),
        );
        i++;
        const options: QuizOption[] = [];
        while (i < lines.length) {
          const cLine = lines[i].trim();
          if (!cLine) {
            i++;
            continue;
          }
          const opt = parseQuizOption(cLine);
          if (opt) {
            options.push(opt);
            i++;
            continue;
          }
          break;
        }
        return {
          id: `q-${items.length + 1}`,
          question: qCleaned || qLine,
          options,
        };
      };

      items.push(consumeQuestion());

      // Collect any subsequent questions in this quiz
      while (i < lines.length) {
        const cLine = lines[i].trim();
        if (!cLine) {
          const nextIdx = i + 1;
          if (
            nextIdx + 1 < lines.length &&
            (isQuizQuestionLine(lines[nextIdx].trim()) ||
              lines[nextIdx].trim().endsWith("?") ||
              lines[nextIdx].trim().endsWith(":")) &&
            Boolean(parseQuizOption(lines[nextIdx + 1].trim()))
          ) {
            i++;
            continue;
          }
          break;
        }
        if (
          i + 1 < lines.length &&
          (isQuizQuestionLine(cLine) ||
            cLine.endsWith("?") ||
            cLine.endsWith(":")) &&
          Boolean(parseQuizOption(lines[i + 1].trim()))
        ) {
          items.push(consumeQuestion());
          continue;
        }
        break;
      }

      blocks.push({
        type: "quiz",
        items,
      });
      continue;
    }

    // 1d. Syntax Formula Box (e.g. "Formule : Sujet + verbe introducteur...")
    const formulaMatch = line.match(
      /^(?:[•*-]\s*)?(?:\*{1,2}|_{1,2})?(Formule(?:\s*syntaxique)?|Structure(?:\s*syntaxique)?|Règle(?:\s*syntaxique)?)(?:\*{1,2}|_{1,2})?\s*:\s*(.+)$/i,
    );
    if (formulaMatch) {
      blocks.push({
        type: "formula",
        label: formulaMatch[1].trim(),
        formula: cleanFieldValue(formulaMatch[2]),
      });
      i++;
      continue;
    }

    // 1e. Trap / Common Error Warning (e.g. "Piège fréquent : ne pas inverser...")
    const trapMatch = line.match(
      /^(?:>|[•*-]\s*)?(?:\*{1,2}|_{1,2})?(Piège(?:\s*fréquent)?|Attention\s*au\s*piège|Erreur\s*courante)(?:\*{1,2}|_{1,2})?\s*:\s*(.+)$/i,
    );
    if (trapMatch) {
      blocks.push({
        type: "trap",
        label: trapMatch[1].trim(),
        text: cleanFieldValue(trapMatch[2]),
      });
      i++;
      continue;
    }

    // 2. Lexical Card Header (Word + POS + Index)
    const headerMatch = isCardHeader(line);
    const peekNext =
      lines
        .slice(i + 1, i + 4)
        .map((l) => l.trim())
        .filter(Boolean)[0] || "";
    const isFollowedByField =
      Boolean(parseFieldLabel(peekNext)) || /^[*•-]\s+/.test(peekNext);

    if (headerMatch && headerMatch[2] && isFollowedByField) {
      const index = headerMatch[1];
      const term = headerMatch[2].trim();
      const pos = headerMatch[3]?.trim();
      i++;

      let meaning = "";
      let usage = "";
      let grammarNote = "";
      let example = "";
      const extraFields: { label: string; value: string }[] = [];

      // Consume all properties of this word until the next card header or section divider
      while (i < lines.length) {
        const cLine = lines[i].trim();
        if (!cLine) {
          const nextNonEmpty = lines
            .slice(i + 1)
            .map((l) => l.trim())
            .filter(Boolean)[0];
          if (
            !nextNonEmpty ||
            isCardHeader(nextNonEmpty) ||
            /^[-*_]{3,}\s*$/.test(nextNonEmpty) ||
            /^#{1,4}\s+/.test(nextNonEmpty)
          ) {
            break;
          }
          i++;
          continue;
        }

        // Check if next line is already a new card
        if (
          isCardHeader(cLine) &&
          lines.slice(i + 1, i + 3).some((l) => parseFieldLabel(l.trim()))
        ) {
          break;
        }
        if (/^[-*_]{3,}\s*$/.test(cLine) || /^#{1,4}\s+/.test(cLine)) {
          break;
        }

        // Field label match
        const fieldInfo = parseFieldLabel(cLine);
        if (fieldInfo) {
          let value = fieldInfo.inlineValue;
          // If label was on its own line (e.g. "SENS & TRADUCTION"), take next line as value
          if (!value && i + 1 < lines.length) {
            const nextVal = lines[i + 1].trim();
            if (
              nextVal &&
              !parseFieldLabel(nextVal) &&
              !isCardHeader(nextVal)
            ) {
              value = nextVal;
              i++;
            }
          }

          const cleanedVal = cleanFieldValue(value);
          const lowerLabel = fieldInfo.label.toLowerCase();

          if (
            /sens|traduction|meaning|définition|definition/.test(lowerLabel)
          ) {
            meaning = meaning ? `${meaning} · ${cleanedVal}` : cleanedVal;
          } else if (/grammar|grammaire/.test(lowerLabel)) {
            grammarNote = grammarNote
              ? `${grammarNote} ${cleanedVal}`
              : cleanedVal;
          } else if (
            /usage|précision|nuance|remarque|attention|piège/.test(lowerLabel)
          ) {
            usage = usage ? `${usage} ${cleanedVal}` : cleanedVal;
          } else if (/exemple|ex/.test(lowerLabel)) {
            example = example ? `${example} ${cleanedVal}` : cleanedVal;
          } else {
            extraFields.push({ label: fieldInfo.label, value: cleanedVal });
          }
          i++;
          continue;
        }

        // Stray bullet belonging to this card
        const cleanedBullet = cleanFieldValue(cLine);
        if (cleanedBullet) {
          if (!meaning) {
            meaning = cleanedBullet;
          } else if (!usage) {
            usage = cleanedBullet;
          } else if (!example) {
            example = cleanedBullet;
          }
        }
        i++;
      }

      blocks.push({
        type: "lexical",
        index,
        term,
        pos,
        meaning: meaning || undefined,
        usage: usage || undefined,
        grammarNote: grammarNote || undefined,
        example: example || undefined,
        extraFields: extraFields.length ? extraFields : undefined,
      });
      continue;
    }

    // 3. Suggested Phrase Callout (e.g. "Phrase suggérée : Pourriez-vous...")
    const suggestionMatch = line.match(
      /^(?:[•*-]\s*)?(?:\*{1,2}|_{1,2})?(Phrase suggérée|Suggestion|Formulation recommandée)(?:\*{1,2}|_{1,2})?\s*:\s*(.+)$/i,
    );
    if (suggestionMatch) {
      blocks.push({
        type: "suggestion",
        label: suggestionMatch[1].trim(),
        text: cleanFieldValue(suggestionMatch[2]),
      });
      i++;
      continue;
    }

    // 4. Standalone Example Callout
    const exampleMatch = line.match(
      /^(?:[•*-]\s*)?(?:\*{1,2}|_{1,2})?(?:Exemple|Ex)(?:\*{1,2}|_{1,2})?\s*:\s*(.+)$/i,
    );
    if (exampleMatch) {
      blocks.push({
        type: "example",
        text: cleanFieldValue(exampleMatch[1]),
      });
      i++;
      continue;
    }

    // 5. Tip / Note / Rule Callout
    const tipMatch = line.match(
      /^(?:>|[•*-]\s*)?(?:\*{1,2}|_{1,2})?(Note|Attention|Astuce|Règle|Important|À retenir)(?:\s+importante)?(?:\*{1,2}|_{1,2})?\s*:\s*(.+)$/i,
    );
    if (tipMatch) {
      blocks.push({
        type: "tip",
        label: tipMatch[1].trim(),
        text: cleanFieldValue(tipMatch[2]),
      });
      i++;
      continue;
    }

    // 6. Section Heading
    const headingMatch =
      line.match(/^#{1,6}\s*(.+)$/) ||
      (line.endsWith(":") && line.length < 50 && !line.includes("http")
        ? [null, line.slice(0, -1)]
        : null);
    if (headingMatch && headingMatch[1]) {
      blocks.push({
        type: "heading",
        text: headingMatch[1].trim(),
      });
      i++;
      continue;
    }

    // 7. Bullet List
    if (/^[•*-]\s+/.test(line)) {
      const listItems: string[] = [];
      while (i < lines.length && /^[•*-]\s+/.test(lines[i].trim())) {
        listItems.push(cleanFieldValue(lines[i].trim()));
        i++;
      }
      blocks.push({
        type: "list",
        items: listItems,
      });
      continue;
    }

    // 8. Conversational Paragraph
    const pLines = [line];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^[-*_]{3,}\s*$/.test(lines[i].trim()) &&
      !/^[•*-]\s+/.test(lines[i].trim()) &&
      !/^#{1,6}\s*/.test(lines[i].trim()) &&
      !isCardHeader(lines[i].trim()) &&
      !parseSingleLineTransformation(lines[i].trim()) &&
      !parseTwoLineTransformation(
        lines[i].trim(),
        lines.slice(i + 1, i + 2)[0]?.trim() || "",
      ) &&
      !parseQuizOption(lines[i].trim()) &&
      !isQuizEvalStart(lines[i].trim()) &&
      !(
        (isQuizQuestionLine(lines[i].trim()) ||
          lines[i].trim().endsWith("?")) &&
        Boolean(parseQuizOption(lines.slice(i + 1, i + 2)[0]?.trim() || ""))
      ) &&
      !/^(?:>|[•*-]\s*)?(?:\*{1,2}|_{1,2})?(?:Exemple|Ex|Note|Attention|Astuce|Règle|Important|À retenir|Phrase suggérée|Formule|Structure|Piège|Erreur courante)\s*:/i.test(
        lines[i].trim(),
      )
    ) {
      pLines.push(lines[i].trim());
      i++;
    }

    const fullPText = cleanFieldValue(pLines.join(" "));
    // Only accept genuine paragraphs, not raw symbols
    if (fullPText && !/^[-*_.~=]{2,}$/.test(fullPText)) {
      blocks.push({
        type: "paragraph",
        text: fullPText,
      });
    }
  }

  return blocks;
}

export default function FormattedText({
  content,
  messageIndex = 0,
  loadingKey,
  playingKey,
  onPlayAudio,
  onAskWord,
  onSaveWord,
  onSelectQuizOption,
}: Props) {
  const instanceId = useId();
  const menuRef = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<WordMenu | null>(null);
  const lookupVersion = useRef(0);
  const [meaning, setMeaning] = useState<LocalMeaning>(null);
  const [matches, setMatches] = useState<NonNullable<LocalMeaning>[]>([]);
  const [checking, setChecking] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [isAddingWord, setIsAddingWord] = useState(false);
  const [addWordError, setAddWordError] = useState("");

  // Stateful Quiz management: selection across questions before submitting
  const [quizAnswers, setQuizAnswers] = useState<
    Record<string, { letter: string; text: string }>
  >({});
  const [submittedQuizzes, setSubmittedQuizzes] = useState<
    Record<string, boolean>
  >({});

  const handleValidateQuiz = (blockIdx: number, items: QuizQuestionItem[]) => {
    const answered = items
      .map((item, itemIdx) => {
        const qKey = `${messageIndex}-${blockIdx}-${itemIdx}`;
        const ans = quizAnswers[qKey];
        if (!ans) return null;
        return {
          number: itemIdx + 1,
          question: item.question,
          letter: ans.letter,
          text: ans.text,
        };
      })
      .filter(Boolean);

    if (answered.length === 0) return;

    setSubmittedQuizzes((prev) => ({
      ...prev,
      [`${messageIndex}-${blockIdx}`]: true,
    }));

    let prompt = "Voici mes réponses au quiz :\n";
    answered.forEach((a) => {
      prompt += `• Question ${a!.number} : ${a!.letter}) ${a!.text}\n`;
    });
    prompt +=
      "\nPeux-tu corriger mes réponses, m'indiquer mon score, et m'expliquer chaque choix ?";

    if (onSelectQuizOption) {
      onSelectQuizOption(prompt);
    }
  };

  useEffect(() => {
    const close = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== instanceId) {
        setSelected(null);
      }
    };
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        menuRef.current?.contains(target) ||
        (target as Element)?.closest?.(".tutor-word")
      ) {
        return;
      }
      setSelected(null);
    };
    window.addEventListener("frenchprep:close-word-menus", close);
    document.addEventListener("pointerdown", outside);
    return () => {
      window.removeEventListener("frenchprep:close-word-menus", close);
      document.removeEventListener("pointerdown", outside);
    };
  }, [instanceId]);

  if (!content) return null;

  const openWord = (
    event: React.MouseEvent<HTMLButtonElement>,
    word: string,
  ) => {
    event.stopPropagation();
    window.dispatchEvent(
      new CustomEvent("frenchprep:close-word-menus", { detail: instanceId }),
    );
    const rect = event.currentTarget.getBoundingClientRect();
    const width = 316;
    const x =
      rect.right + 10 + width < window.innerWidth
        ? rect.right + 8
        : Math.max(10, rect.left - width - 8);
    const y = Math.min(window.innerHeight - 340, Math.max(10, rect.top - 12));
    const version = ++lookupVersion.current;
    setMeaning(null);
    setMatches([]);
    setIsAddingWord(false);
    setAddWordError("");
    setSelected({ word, x, y });
    setChecking(true);
    fetch(`/api/vocabulary/search?${new URLSearchParams({ query: word, context: content.slice(0, 1200) })}`)
      .then((response) => response.json())
      .then((result) => {
        if (version === lookupVersion.current) {
          setMeaning(result.word || null);
          setMatches(result.matches || []);
        }
      })
      .catch(() => {
        if (version === lookupVersion.current) setMeaning(null);
      })
      .finally(() => {
        if (version === lookupVersion.current) setChecking(false);
      });
  };

  const renderWords = (text: string) =>
    text.split(WORD_REGEX).map((part, index) =>
      /^[A-Za-zÀ-ÖØ-öø-ÿŒœ'-]{2,}$/.test(part) ? (
        <button
          type="button"
          key={index}
          className="tutor-word"
          onClick={(event) => openWord(event, part)}
          title={`Explorer ${part}`}
        >
          {part}
        </button>
      ) : (
        <React.Fragment key={index}>{part}</React.Fragment>
      ),
    );

  const renderInline = (text: string): React.ReactNode => {
    const parts = text
      .split(
        /(«[^«»]+»|<<[^<>]+>>|`[^`]+`|\*\*[^*]+\*\*|(?<!\*)\*[^*]+\*(?!\*)|__[^_]+__|(?<!_)_[^_]+_(?!_))/g,
      )
      .filter(Boolean);

    return parts.map((part, index) => {
      if (
        (part.startsWith("«") && part.endsWith("»")) ||
        (part.startsWith("<<") && part.endsWith(">>"))
      )
        return (
          <strong key={index}>
            {renderInline(part.replace(/^(?:«|<<)\s*|\s*(?:»|>>)$/g, ""))}
          </strong>
        );
      if (part.startsWith("**") && part.endsWith("**")) {
        return (
          <strong key={index}>
            {renderWords(cleanString(part.slice(2, -2)))}
          </strong>
        );
      }
      if (part.startsWith("__") && part.endsWith("__")) {
        return (
          <strong key={index}>
            {renderWords(cleanString(part.slice(2, -2)))}
          </strong>
        );
      }
      if (part.startsWith("*") && part.endsWith("*")) {
        return (
          <em key={index}>{renderWords(cleanString(part.slice(1, -1)))}</em>
        );
      }
      if (part.startsWith("_") && part.endsWith("_")) {
        return (
          <em key={index}>{renderWords(cleanString(part.slice(1, -1)))}</em>
        );
      }
      if (part.startsWith("`") && part.endsWith("`")) {
        return (
          <code key={index} className="tutor-inline-code">
            {part.slice(1, -1)}
          </code>
        );
      }
      return <React.Fragment key={index}>{renderWords(part)}</React.Fragment>;
    });
  };

  const blocks = parseBlocks(content);

  const word = selected?.word || "";
  const cardWord: CollectionWord | undefined = meaning
    ? {
        id: meaning.id,
        french: meaning.french,
        english: meaning.english,
        definitionFrench: meaning.definitionFrench || null,
        grammarFrench: meaning.grammarFrench || null,
        partOfSpeech: meaning.partOfSpeech || null,
        cefrLevel: meaning.cefrLevel || "B1",
        notes: meaning.notes || null,
        contextSentence: meaning.contextSentence || null,
        learned: Boolean(meaning.learned),
        status: meaning.status || null,
        difficulty: meaning.difficulty || null,
        favorite: Boolean(meaning.favorite),
        repetitions: meaning.repetitions || 0,
        details: meaning.detailsJson
          ? (() => {
              try {
                return JSON.parse(meaning.detailsJson);
              } catch {
                return null;
              }
            })()
          : null,
      }
    : undefined;

  return (
    <div className="tutor-markdown-content">
      {blocks.map((block, idx) => {
        if (block.type === "lexical") {
          const wordAudioKey = `word-${messageIndex}-${block.term}`;
          const exampleAudioKey = `example-${messageIndex}-${idx}`;
          const isWordPlaying = playingKey === wordAudioKey;
          const isWordLoading = loadingKey === wordAudioKey;
          const isExamplePlaying = playingKey === exampleAudioKey;
          const isExampleLoading = loadingKey === exampleAudioKey;

          return (
            <section
              className="tutor-lexical-card"
              key={`lexical-${idx}`}
              aria-label={`Fiche de vocabulaire : ${block.term}`}
            >
              <header className="tutor-lexical-header">
                <div className="tutor-lexical-title-group">
                  {block.index && (
                    <span className="tutor-lexical-badge">{block.index}</span>
                  )}
                  <h4 className="tutor-lexical-word">
                    <button
                      type="button"
                      className="tutor-word-title-btn"
                      onClick={(e) => openWord(e, block.term)}
                      title={`Consulter ${block.term} dans le lexique`}
                    >
                      {block.term}
                    </button>
                  </h4>
                  {block.pos && (
                    <span className="tutor-lexical-pos">{block.pos}</span>
                  )}
                </div>

                <div className="tutor-lexical-actions">
                  <button
                    type="button"
                    className={`tutor-card-action-btn ${
                      isWordPlaying ? "active" : ""
                    }`}
                    onClick={() => {
                      if (onPlayAudio) {
                        onPlayAudio(block.term, wordAudioKey);
                      } else {
                        void playFrenchAudio(block.term);
                      }
                    }}
                    title="Prononciation du mot"
                  >
                    {isWordLoading ? (
                      <Loader2 size={13} className="spin" />
                    ) : isWordPlaying ? (
                      <VolumeX size={13} />
                    ) : (
                      <Volume2 size={13} />
                    )}
                    <span>{isWordPlaying ? "Arrêter" : "Écouter"}</span>
                  </button>

                  {onSaveWord && (
                    <button
                      type="button"
                      className="tutor-card-action-btn"
                      onClick={() => void onSaveWord(block.term)}
                      title="Ajouter ce mot à mon lexique"
                    >
                      <BookPlus size={13} />
                      <span>Ajouter</span>
                    </button>
                  )}
                </div>
              </header>

              <div className="tutor-lexical-body">
                {block.meaning && (
                  <div className="tutor-lexical-row">
                    <span className="tutor-lexical-field-label">
                      Sens & Traduction
                    </span>
                    <div className="tutor-lexical-field-value">
                      {renderInline(block.meaning)}
                    </div>
                  </div>
                )}

                {block.grammarNote && (
                  <div className="tutor-lexical-row grammar">
                    <span className="tutor-lexical-field-label">
                      Note grammaticale & Nuance
                    </span>
                    <div className="tutor-lexical-field-value">
                      {renderInline(block.grammarNote)}
                    </div>
                  </div>
                )}

                {block.usage && (
                  <div className="tutor-lexical-row">
                    <span className="tutor-lexical-field-label">
                      Usage & Précision
                    </span>
                    <div className="tutor-lexical-field-value">
                      {renderInline(block.usage)}
                    </div>
                  </div>
                )}

                {block.extraFields &&
                  block.extraFields.map((field, fIdx) => (
                    <div className="tutor-lexical-row" key={fIdx}>
                      <span className="tutor-lexical-field-label">
                        {field.label}
                      </span>
                      <div className="tutor-lexical-field-value">
                        {renderInline(field.value)}
                      </div>
                    </div>
                  ))}

                {block.example && (
                  <div className="tutor-example-callout">
                    <div className="tutor-example-header">
                      <div className="tutor-example-title">
                        <Quote size={13} />
                        <span>Exemple en contexte</span>
                      </div>
                      <button
                        type="button"
                        className={`tutor-example-audio-btn ${
                          isExamplePlaying ? "active" : ""
                        }`}
                        onClick={() => {
                          if (onPlayAudio) {
                            onPlayAudio(block.example!, exampleAudioKey);
                          } else {
                            void playFrenchAudio(block.example!);
                          }
                        }}
                        title="Écouter la phrase d'exemple"
                      >
                        {isExampleLoading ? (
                          <Loader2 size={12} className="spin" />
                        ) : isExamplePlaying ? (
                          <VolumeX size={12} />
                        ) : (
                          <Volume2 size={12} />
                        )}
                        <span>{isExamplePlaying ? "Arrêter" : "Écouter"}</span>
                      </button>
                    </div>
                    <blockquote className="tutor-example-text">
                      {renderInline(block.example)}
                    </blockquote>
                  </div>
                )}
              </div>
            </section>
          );
        }

        if (block.type === "suggestion") {
          return (
            <div className="tutor-suggestion-card" key={`sugg-${idx}`}>
              <div className="tutor-suggestion-header">
                <Sparkles size={14} />
                <span>{block.label}</span>
              </div>
              <div className="tutor-suggestion-text">
                {renderInline(block.text)}
              </div>
            </div>
          );
        }

        if (block.type === "example") {
          const exampleAudioKey = `example-${messageIndex}-${idx}`;
          const isExamplePlaying = playingKey === exampleAudioKey;
          const isExampleLoading = loadingKey === exampleAudioKey;

          return (
            <div
              className="tutor-example-callout standalone"
              key={`example-${idx}`}
            >
              <div className="tutor-example-header">
                <div className="tutor-example-title">
                  <Quote size={13} />
                  <span>Exemple</span>
                </div>
                <button
                  type="button"
                  className={`tutor-example-audio-btn ${
                    isExamplePlaying ? "active" : ""
                  }`}
                  onClick={() => {
                    if (onPlayAudio) {
                      onPlayAudio(block.text, exampleAudioKey);
                    } else {
                      void playFrenchAudio(block.text);
                    }
                  }}
                  title="Écouter cet exemple"
                >
                  {isExampleLoading ? (
                    <Loader2 size={12} className="spin" />
                  ) : isExamplePlaying ? (
                    <VolumeX size={12} />
                  ) : (
                    <Volume2 size={12} />
                  )}
                  <span>{isExamplePlaying ? "Arrêter" : "Écouter"}</span>
                </button>
              </div>
              <blockquote className="tutor-example-text">
                {renderInline(block.text)}
              </blockquote>
            </div>
          );
        }

        if (block.type === "tip") {
          return (
            <div className="tutor-tip-callout" key={`tip-${idx}`}>
              <div className="tutor-tip-header">
                <Lightbulb size={15} />
                <span>{block.label}</span>
              </div>
              <div className="tutor-tip-content">
                {renderInline(block.text)}
              </div>
            </div>
          );
        }

        if (block.type === "heading") {
          return (
            <h4 className="tutor-section-subheading" key={`h-${idx}`}>
              {renderInline(block.text)}
            </h4>
          );
        }

        if (block.type === "list") {
          return (
            <ul className="tutor-rich-list" key={`list-${idx}`}>
              {block.items.map((item, i) => (
                <li key={i}>{renderInline(item)}</li>
              ))}
            </ul>
          );
        }

        if (block.type === "transformation") {
          const isComparison = block.items.some(
            (it) =>
              it.sourceLabel.toLowerCase().includes("avant") ||
              it.targetLabel.toLowerCase().includes("après"),
          );

          return (
            <section
              className="tutor-transformation-card"
              key={`trans-${idx}`}
              aria-label="Tableau de transformations"
            >
              <header className="tutor-transformation-header">
                <ArrowRightLeft size={14} />
                <span>
                  {isComparison
                    ? "Comparaison Avant / Après"
                    : "Transformations Direct / Indirect"}
                </span>
              </header>
              <div className="tutor-transformation-list">
                {block.items.map((item, itIdx) => {
                  const transAudioKey = `trans-${messageIndex}-${idx}-${itIdx}`;
                  const isAudioPlaying = playingKey === transAudioKey;
                  const isAudioLoading = loadingKey === transAudioKey;

                  return (
                    <div className="tutor-transformation-item" key={itIdx}>
                      {/* 1. Source Sentence */}
                      <div className="tutor-trans-step source">
                        <div className="tutor-trans-meta">
                          {item.index && (
                            <span className="tutor-trans-badge">
                              {item.index}
                            </span>
                          )}
                          <span className="tutor-trans-label source">
                            {item.sourceLabel}
                          </span>
                        </div>
                        <div className="tutor-trans-text source-text">
                          {renderInline(item.sourceText)}
                        </div>
                      </div>

                      {/* 2. Transformed Sentence */}
                      <div className="tutor-trans-step target">
                        <div className="tutor-trans-meta">
                          <span className="tutor-trans-icon-prefix">
                            <CornerDownRight size={13} />
                          </span>
                          <span className="tutor-trans-label target">
                            {item.targetLabel}
                          </span>
                          {item.tenseNote && (
                            <span className="tutor-trans-tense-note">
                              {item.tenseNote}
                            </span>
                          )}
                          <button
                            type="button"
                            className={`tutor-trans-audio-btn ${
                              isAudioPlaying ? "active" : ""
                            }`}
                            onClick={() => {
                              if (onPlayAudio) {
                                onPlayAudio(item.targetText, transAudioKey);
                              } else {
                                void playFrenchAudio(item.targetText);
                              }
                            }}
                            title="Écouter la forme transformée"
                          >
                            {isAudioLoading ? (
                              <Loader2 size={11} className="spin" />
                            ) : isAudioPlaying ? (
                              <VolumeX size={11} />
                            ) : (
                              <Volume2 size={11} />
                            )}
                            <span>
                              {isAudioPlaying ? "Arrêter" : "Écouter"}
                            </span>
                          </button>
                        </div>
                        <div className="tutor-trans-text target-text">
                          {renderInline(item.targetText)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        }

        if (block.type === "formula") {
          return (
            <div className="tutor-formula-box" key={`formula-${idx}`}>
              <div className="tutor-formula-header">
                <Sparkles size={14} />
                <span>{block.label}</span>
              </div>
              <div className="tutor-formula-content">
                <code>{renderInline(block.formula)}</code>
              </div>
            </div>
          );
        }

        if (block.type === "trap") {
          return (
            <div className="tutor-trap-box" key={`trap-${idx}`}>
              <div className="tutor-trap-header">
                <AlertTriangle size={15} />
                <span>{block.label}</span>
              </div>
              <div className="tutor-trap-content">
                {renderInline(block.text)}
              </div>
            </div>
          );
        }

        if (block.type === "quiz") {
          const isSubmitted = Boolean(
            submittedQuizzes[`${messageIndex}-${idx}`],
          );
          const answeredCount = block.items.filter((item, itemIdx) => {
            const qKey = `${messageIndex}-${idx}-${itemIdx}`;
            return Boolean(quizAnswers[qKey]);
          }).length;
          const totalCount = block.items.length;

          return (
            <div className="tutor-quiz-card" key={`quiz-${idx}`}>
              <div className="tutor-quiz-header">
                <div className="tutor-quiz-title-group">
                  <HelpCircle size={15} />
                  <span>Quiz & Exercice interactif</span>
                </div>
                <span className="tutor-quiz-counter">
                  {totalCount > 1
                    ? `${answeredCount}/${totalCount} répondues`
                    : answeredCount === 1
                      ? "Réponse prête"
                      : "Choisissez votre réponse"}
                </span>
              </div>

              <div className="tutor-quiz-questions-list">
                {block.items.map((item, itemIdx) => {
                  const qKey = `${messageIndex}-${idx}-${itemIdx}`;
                  const currentSelected = quizAnswers[qKey];

                  return (
                    <div
                      className="tutor-quiz-single-question"
                      key={item.id || itemIdx}
                    >
                      {totalCount > 1 && (
                        <div className="tutor-quiz-question-num">
                          Question {itemIdx + 1}
                        </div>
                      )}
                      <div className="tutor-quiz-question-title">
                        {renderInline(item.question)}
                      </div>

                      <div className="tutor-quiz-options">
                        {item.options.map((opt) => {
                          const isSelected =
                            currentSelected?.letter === opt.letter;
                          return (
                            <button
                              key={opt.letter}
                              type="button"
                              className={`tutor-quiz-option-btn ${
                                isSelected ? "selected" : ""
                              }`}
                              disabled={isSubmitted}
                              onClick={() => {
                                setQuizAnswers((prev) => ({
                                  ...prev,
                                  [qKey]: {
                                    letter: opt.letter,
                                    text: opt.text,
                                  },
                                }));
                              }}
                              title={`Sélectionner l'option ${opt.letter}`}
                            >
                              <span className="tutor-quiz-letter">
                                {isSelected ? <Check size={12} /> : opt.letter}
                              </span>
                              <span className="tutor-quiz-text">
                                {renderInline(opt.text)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Submission Action Bar */}
              <div className="tutor-quiz-footer-actions">
                {isSubmitted ? (
                  <div className="tutor-quiz-submitted-badge">
                    <CheckCircle2 size={14} color="#747474" />
                    <span>
                      Réponses envoyées au Tuteur IA. Analyse et correction en
                      cours...
                    </span>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="tutor-quiz-submit-btn"
                    disabled={answeredCount === 0}
                    onClick={() => handleValidateQuiz(idx, block.items)}
                    title={
                      answeredCount === 0
                        ? "Veuillez d'abord sélectionner une réponse"
                        : "Envoyer vos réponses pour évaluation et correction"
                    }
                  >
                    <Send size={13} />
                    <span>
                      {totalCount > 1
                        ? `Valider mes réponses (${answeredCount}/${totalCount})`
                        : "Valider ma réponse et voir la correction"}
                    </span>
                  </button>
                )}
              </div>
            </div>
          );
        }

        if (block.type === "quiz_eval") {
          const isPerfect =
            block.scoreText.includes("100%") ||
            /^(?:5\/5|4\/4|3\/3|2\/2|1\/1)/.test(block.scoreText);

          return (
            <div className="tutor-quiz-eval-card" key={`quiz-eval-${idx}`}>
              <header className="tutor-quiz-eval-header">
                <div className="tutor-quiz-eval-badge-group">
                  <Award
                    size={18}
                    className={
                      isPerfect ? "quiz-award-gold" : "quiz-award-teal"
                    }
                  />
                  <span className="tutor-quiz-eval-title">
                    Évaluation du Quiz
                  </span>
                </div>
                <div className="tutor-quiz-eval-score-pill">
                  {block.scoreText}
                </div>
              </header>

              {block.appreciation && (
                <div className="tutor-quiz-eval-appreciation">
                  {renderInline(block.appreciation)}
                </div>
              )}

              <div className="tutor-quiz-eval-list">
                {block.items.map((item, itIdx) => (
                  <div
                    className={`tutor-quiz-eval-item ${item.status}`}
                    key={itIdx}
                  >
                    <div className="tutor-quiz-eval-item-header">
                      <span className="tutor-quiz-eval-qnum">
                        Question {item.questionNumber}
                      </span>
                      <span
                        className={`tutor-quiz-eval-status-tag ${item.status}`}
                      >
                        {item.status === "correct" ? (
                          <>
                            <CheckCircle2 size={13} />
                            <span>Correct !</span>
                          </>
                        ) : (
                          <>
                            <XCircle size={13} />
                            <span>À revoir</span>
                          </>
                        )}
                      </span>
                    </div>

                    <div className="tutor-quiz-eval-choices">
                      {item.userChoice && (
                        <div className="tutor-quiz-eval-choice-row user-choice">
                          <span className="choice-label">Votre choix :</span>
                          <span className="choice-val">
                            {renderInline(item.userChoice)}
                          </span>
                        </div>
                      )}
                      {item.correctChoice && (
                        <div className="tutor-quiz-eval-choice-row correct-target">
                          <span className="choice-label">Bonne réponse :</span>
                          <span className="choice-val">
                            {renderInline(item.correctChoice)}
                          </span>
                        </div>
                      )}
                    </div>

                    {item.explanation && (
                      <div className="tutor-quiz-eval-explanation">
                        <strong>Règle & Explication :</strong>{" "}
                        {renderInline(item.explanation)}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {block.keyRule && (
                <div className="tutor-quiz-eval-keyrule">
                  <Sparkles size={14} />
                  <div>
                    <strong>Règle d&apos;or :</strong>{" "}
                    {renderInline(block.keyRule)}
                  </div>
                </div>
              )}
            </div>
          );
        }

        // Paragraph
        const pKey = `paragraph-${messageIndex}-${idx}`;
        const isPlaying = playingKey === pKey;
        const isLoading = loadingKey === pKey;

        // Only show audio button for substantive paragraphs (not single-word lines or symbols)
        const hasAudioText =
          block.text.length > 15 && /[a-zA-ZÀ-ÿ]{3,}/.test(block.text);

        return (
          <div className="tutor-paragraph-block" key={`p-${idx}`}>
            <p className="tutor-paragraph-text">{renderInline(block.text)}</p>
            {onPlayAudio && hasAudioText && (
              <div className="tutor-paragraph-toolbar">
                <button
                  type="button"
                  className={`tutor-paragraph-audio-pill ${
                    isPlaying ? "active" : ""
                  }`}
                  onClick={() => onPlayAudio(block.text, pKey)}
                  title="Écouter ce passage uniquement"
                >
                  {isLoading ? (
                    <Loader2 size={12} className="spin" />
                  ) : isPlaying ? (
                    <VolumeX size={12} />
                  ) : (
                    <Volume2 size={12} />
                  )}
                  <span>{isPlaying ? "Arrêter" : "Écouter ce passage"}</span>
                </button>
              </div>
            )}
          </div>
        );
      })}

      {/* Floating Word Popover */}
      {selected &&
        (() => {
          let wordDetails: WordDetails | null = null;
          if (meaning?.detailsJson) {
            try {
              wordDetails = JSON.parse(meaning.detailsJson);
            } catch {}
          }

          const pronunciationText = (() => {
            if (wordDetails?.pronunciationSimple?.trim()) {
              return cleanPronunciation(
                wordDetails.pronunciationSimple,
              ).toUpperCase();
            }
            if (wordDetails?.pronunciation?.trim()) {
              const simplified = simplifyIpa(wordDetails.pronunciation);
              if (simplified) return simplified.toUpperCase();
              return cleanPronunciation(
                wordDetails.pronunciation,
              ).toUpperCase();
            }
            return "";
          })();

          const wordLevel = meaning?.cefrLevel || wordDetails?.cefrLevel;
          const wordRank = frequencyRank(meaning?.french || word || "");

          return (
            <div
              ref={menuRef}
              className="tutor-word-menu global-word-menu"
              style={{ left: selected.x, top: selected.y }}
              role="dialog"
              aria-label={`Actions pour ${word}`}
            >
              <div className="word-popover-header">
                <div className="word-popover-top-bar">
                  <div className="word-popover-badges">
                    {wordLevel && (
                      <span className="word-popover-badge-cefr">
                        {wordLevel}
                      </span>
                    )}
                    <WordFrequencyIndicator
                      rank={wordRank}
                      estimate={wordDetails?.usageFrequency}
                    />
                    {meaning?.partOfSpeech && (
                      <span className="word-popover-pos">
                        {meaning.partOfSpeech}
                      </span>
                    )}
                    {wordDetails?.register && (
                      <span className="word-popover-register">
                        {wordDetails.register}
                      </span>
                    )}
                    {!meaning && !checking && (
                      <span className="word-popover-status-tag">Nouveau</span>
                    )}
                  </div>
                  <button
                    type="button"
                    className="word-popover-close"
                    onClick={() => setSelected(null)}
                    aria-label="Fermer"
                  >
                    <X size={15} />
                  </button>
                </div>

                <div className="word-popover-body">
                  <h3 className="word-popover-title" lang="fr">
                    {meaning?.french || word}
                  </h3>

                  {pronunciationText ? (
                    <div
                      className="word-popover-pronunciation"
                      aria-label="Prononciation"
                    >
                      {pronunciationText}
                    </div>
                  ) : null}

                  {checking ? (
                    <div className="word-popover-checking" role="status">
                      <Loader2 size={13} className="spin" />
                      <span>Recherche dans votre collection…</span>
                    </div>
                  ) : meaning?.english ? (
                    <div className="word-popover-translation" lang="en">
                      {meaning.english}
                    </div>
                  ) : !meaning && !checking ? (
                    <div className="word-popover-empty-card">
                      <p className="word-popover-empty-lead">
                        {matches.length
                          ? "Plusieurs sens dans votre collection"
                          : "Pas encore dans votre dictionnaire"}
                      </p>
                      <p className="word-popover-empty-sub">
                        {matches.length
                          ? "Sélectionnez le sens adéquat ci-dessous."
                          : "Cliquez sur Ajouter pour préparer la fiche complète."}
                      </p>
                    </div>
                  ) : null}

                  {meaning?.definitionFrench && (
                    <div className="word-popover-definition">
                      <p>{meaning.definitionFrench}</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="tutor-word-actions">
                {matches.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="word-menu-match-button"
                    onClick={() => {
                      setMeaning(item);
                      setMatches([]);
                    }}
                  >
                    <BookOpenText size={13} />
                    <span>
                      {item.french} · {item.partOfSpeech} · {item.english}
                    </span>
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => void playFrenchAudio(word)}
                >
                  <Volume2 size={14} />
                  Écouter
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(word);
                    setCopiedText(true);
                    setTimeout(() => setCopiedText(false), 1500);
                  }}
                >
                  {copiedText ? (
                    <>
                      <Check size={14} color="var(--green)" />
                      Copié
                    </>
                  ) : (
                    <>
                      <Copy size={14} />
                      Copier
                    </>
                  )}
                </button>

                {onAskWord && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onAskWord(word, "explain");
                        setSelected(null);
                      }}
                    >
                      <MessageCircleQuestion size={14} />
                      Expliquer
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onAskWord(word, "examples");
                        setSelected(null);
                      }}
                    >
                      <Sparkles size={14} />
                      Exemples
                    </button>
                  </>
                )}

                {meaning ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setCardOpen(true);
                        setSelected(null);
                      }}
                    >
                      <BookOpenText size={14} />
                      Ouvrir la fiche
                    </button>
                    <Link
                      href={`/vocabulary?mode=dictionary&view=collection&open=${encodeURIComponent(
                        meaning.id,
                      )}`}
                    >
                      <ExternalLink size={14} />
                      Consulter la fiche
                    </Link>
                  </>
                ) : (
                  matches.length === 0 && (
                    <WordCollectionAction
                      key={word}
                      word={word}
                      context={content}
                      disabled={checking}
                      onAdd={onSaveWord}
                      onBusyChange={setIsAddingWord}
                      onErrorChange={setAddWordError}
                      onQueued={() => setSelected(null)}
                      onSaved={(savedWord) => {
                        setMeaning(savedWord);
                        setCardOpen(true);
                        setSelected(null);
                      }}
                    />
                  )
                )}
              </div>

              {isAddingWord && (
                <div className="word-collection-feedback-banner" role="status">
                  <Loader2 size={13} className="spin" />
                  <span>
                    Préparation du sens, des exemples et de la grammaire…
                  </span>
                </div>
              )}
              {addWordError && (
                <div className="word-collection-error-banner" role="alert">
                  <ErrorMessage message={addWordError} />
                </div>
              )}
            </div>
          );
        })()}

      {/* Word Card Modal if opened */}
      {cardOpen && cardWord && (
        <WordCard
          key={cardWord.id}
          word={cardWord}
          modalOnly
          initialOpen
          onClose={() => setCardOpen(false)}
        />
      )}
    </div>
  );
}
