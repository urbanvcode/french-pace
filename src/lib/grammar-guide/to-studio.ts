// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { PracticeQuestion } from "../grammar";
import { LAB_CATEGORY_FAMILIES } from "../grammar-lab/catalogue";
import type { LabSentence } from "../grammar-lab/schema";
import type { StudioLesson } from "../grammar-lab/studio-fixtures";
import type { GrammarCategory } from "../grammar-topics";
import { bare, joined, type Guide, type Two } from "./format";

export type GuideLesson = StudioLesson & { guide: Guide };
export const hasGuide = (lesson: StudioLesson): lesson is GuideLesson => !!(lesson as { guide?: Guide }).guide;

/** The notion's first idea stands for the whole of it; each rule is a point one can look up in the Index. */
const POINT = "point";
function sentence({ fr, en }: Two, conceptId = POINT): LabSentence {
  const text = bare(fr), annotations: LabSentence["annotations"] = [];
  let at = 0;
  fr.split("*").forEach((part, index) => {
    const plain = part.replace(/~/g, "");
    if (index % 2 && plain.trim()) annotations.push({ text: plain, conceptId, occurrence: text.slice(0, at).split(plain).length - 1 });
    at += plain.length;
  });
  return { text, english: bare(en), annotations };
}

/**
 * The same lesson as the rest of the app reads one: the shelf and its index, the activities of the programme, a series
 * of one's own, the correction of a text. The page itself is drawn from `guide`.
 */
export function guideLesson(guide: Guide, { id, level, category }: { id: string; level: string; category: GrammarCategory }): GuideLesson {
  const family = LAB_CATEGORY_FAMILIES[category][0] as StudioLesson["concepts"][number]["family"], say = (text: Two) => bare(text.fr);
  const concepts: StudioLesson["concepts"] = [{ id: POINT, label: guide.title, description: say(guide.oneLine), family }, ...guide.rules.map((rule, at) => ({ id: `rule-${at + 1}`, label: say(rule.name), description: say(rule.rule), family }))];
  const base = { matchLeftLanguage: "fr", matchRightLanguage: "fr", gradingPolicy: "grammar_strict", learningObjective: say(guide.oneLine), grammarTargets: [guide.title] } as const;
  // The first series: ten or so, a choice then a sentence to build. The whole stock stays with the lesson's own tests.
  const questions = [
    ...guide.bank.filter((_, at) => at % 2 === 0).slice(0, 8).map((one, at) => ({ ...base, id: `choice-${at + 1}`, instruction: "Choisissez la bonne forme.", sourceText: one.context, answerMode: "selection", responseType: "choice", practiceFormat: "choice", question: one.context, options: one.options, correctIndex: one.answer, explanation: bare(one.why.fr), explanationEnglish: bare(one.why.en) })),
    ...guide.build.map((one, at) => ({ ...base, id: `order-${at + 1}`, instruction: "Remettez les mots dans l’ordre.", sourceText: "", answerMode: "sequence", responseType: "tiles", practiceFormat: "sentence_builder", questionType: "order", question: bare(one.goal.fr), options: [], correctIndex: 0, expectedAnswer: bare(one.answer), tokens: one.pieces.map(bare), explanation: say(guide.oneLine) })),
  ] as unknown as PracticeQuestion[];
  const [first] = guide.bank, trap = guide.traps[0];
  return {
    id, title: guide.title, category, level, minutes: 20, objective: say(guide.oneLine), concepts, guide,
    introduction: { title: guide.title, definition: say(guide.oneLine), pointers: guide.uses.slice(0, 3).map((use) => say(use.when)), focus: [POINT] },
    situation: { title: say(guide.scene.place), description: say(guide.scene.place), dialogue: guide.scene.lines.map((line) => ({ speaker: line.who, sentence: sentence(line) })), observations: guide.uses.map((use) => ({ concept: POINT, text: say(use.when) })) },
    construction: {
      title: "Formation", lead: guide.formation.map((part) => say(part.say)).join(" "),
      formulas: guide.sentences.map((one) => ({ label: one.name, concept: POINT, parts: one.shapes[0].pieces.map((piece) => bare(piece).replace(/^\+/, "")), example: { text: joined(one.shapes[0].pieces), english: bare(one.shapes[0].en), annotations: [] } })),
      detail: guide.formation.flatMap((part) => part.moves.map((move) => `${move.from.replace(/~/g, "")} → ${bare(move.to)}`)).join(" ; "),
      ...(guide.conjugation ? { conjugation: { paradigm: guide.conjugation.paradigm as never, note: say(guide.conjugation.look), tables: guide.conjugation.tables, source: "LEFFF" as const } } : {}),
    },
    signals: { title: "Règles", lead: say(guide.oneLine), items: guide.rules.map((rule, at) => ({ label: say(rule.name), kind: "Usage", explanation: say(rule.rule), example: sentence(rule.examples[0], `rule-${at + 1}`) })), caution: guide.notWhen.map((one) => `${say(one.when)} : ${one.use}.`).join(" ") },
    contrast: { title: "Comparer", lead: say(guide.oneLine), items: guide.compare.flatMap((one) => [{ label: say(one.aSays), concept: POINT, sentence: sentence(one.a), meaning: say(one.aSays) }, { label: say(one.bSays), concept: POINT, sentence: sentence(one.b), meaning: say(one.bSays) }]) },
    traps: { title: "Pièges", items: guide.traps.map((one) => ({ before: bare(one.wrong), after: sentence({ fr: one.right, en: "" }), why: say(one.why) })) },
    usage: { title: "En situation", lead: say(guide.oneLine), items: guide.uses.map((use) => ({ label: say(use.when), sentence: sentence(use.example), note: say(use.when) })), takeaway: say(guide.oneLine) },
    practice: {
      questions,
      question: first.context, options: first.options.map((text, at) => ({ text, correct: at === first.answer, feedback: bare(first.why.fr) })),
      manipulation: { prompt: "Corrigez la phrase.", before: bare(trap.wrong), answers: [bare(trap.right)], explanation: say(trap.why) },
      production: guide.situations.map((one) => say(one.task)).join(" Ou : "), checklist: guide.rules.slice(0, 4).map((rule) => say(rule.rule)),
    },
  };
}
