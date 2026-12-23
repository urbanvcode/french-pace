// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { parseWritingBrief } from "./presentation";

/** A consigne read into its parts, by rule and without AI: who it is for, the situation, what to do, the words to reuse. */
export type Brief = { to: string; scene: string; points: string[]; words: string[] };
const ORDER = /^(?:puis |enfin |ensuite |et |aussi )?((?!vous\b)\p{L}+ez|dites|faites)(?=[\s-])/iu;
const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function readBrief(instructions: string): Brief {
  // A consigne that lists its points already says them: they are kept as they stand.
  const listed = parseWritingBrief(instructions.split(/\n+\s*Document\s+\d/i)[0]);
  if (listed.requirements.length) return { ...readSentences(listed.scene), scene: [listed.scene, listed.task].filter(Boolean).join(" "), points: listed.requirements, words: readSentences(listed.scene).words };
  return readSentences(instructions);
}
function readSentences(instructions: string): Brief {
  const main = instructions.split(/\n+\s*Document\s+\d/i)[0].replace(/\s+/g, " ").trim();
  const sentences = main.match(/[^.!?]+[.!?]+(?:\s*»)?|[^.!?]+$/g) ?? [];
  const words: string[] = [], scene: string[] = [], points: string[] = [];
  for (const raw of sentences) {
    const sentence = raw.trim().replace(/[.!?]+$/, "");
    if (/^(?:réemploy|réutilis)/i.test(sentence)) {
      const quoted = [...sentence.matchAll(/«\s*([^»]+?)\s*»/g)].map((found) => found[1]);
      words.push(...(quoted.length ? quoted : (sentence.split(/:|comme|parmi/).pop() ?? "").split(/,|\bet\b|\bou\b/)).map((word) => word.trim()).filter(Boolean));
      continue;
    }
    if (/^(?:vous pouvez|rédigez|écrivez de \d)/i.test(sentence)) continue;
    if (/^vous /i.test(sentence)) {
      scene.push(sentence);
      continue;
    }
    // One order per point: « expliquez…, racontez…, puis dites… et donnez… ».
    const pieces = sentence.split(/\s*[:;]\s*|,\s*(?=(?:puis |enfin |et )?(?:\p{L}+ez|dites|faites)[\s-])|\s+(?:puis|et)\s+(?=(?!vous\b)(?:\p{L}+ez|dites|faites)[\s-])/iu);
    for (const piece of pieces) {
      const order = piece.match(ORDER);
      if (!order) scene.push(piece);
      else if (/^écri/i.test(order[1]) && pieces.length > 1) scene.push(piece);
      else if (/^écri/i.test(order[1])) scene.push(piece);
      else points.push(upper(piece.replace(/^(?:puis|enfin|ensuite|et|aussi)\s+/i, "")));
    }
  }
  const polite = main.match(/\b(M\.|Mme|Mlle|Monsieur|Madame)\s+((?:\p{Lu}[\p{Ll}-]+\s*){1,3})/u);
  if (polite) return { to: `${polite[1]} ${polite[2].trim().split(/\s+/).pop()}`, scene: scene.map((line) => `${upper(line)}.`).join(" "), points, words };
  const to = main.match(/(?:amie?|collègue|voisine?|responsable|professeure?|cousine?)\s+(\p{Lu}\p{Ll}+)|(?:à|pour)\s+(\p{Lu}\p{Ll}+)|^(\p{Lu}\p{Ll}+)(?=\s+(?:hésite|cherche|prépare|veut|vous))/u);
  return { to: to?.[1] ?? to?.[2] ?? to?.[3] ?? "", scene: scene.map((line) => `${upper(line)}.`).join(" "), points, words };
}
const plain = (text: string) => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
/** The word, in any of its forms: « recruter » is there in « recruté ». */
export function uses(text: string, word: string) {
  const core = plain(word).replace(/^(?:(?:une?|des?|les?|la|du)\s+|[ld]['’]\s*)/, "").split(" ")[0];
  const stem = core.slice(0, Math.max(4, core.length - 2));
  return plain(text).split(/[^a-z]+/).some((one) => one.startsWith(stem));
}
