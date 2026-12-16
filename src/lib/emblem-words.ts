// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * The handwritten word in the writing emblem (SkillEmblem, 12.2), per language set: the logo's set,
 * which the flag colours follow through `data-flag-set` on the page (French when unset). Each word
 * is one pen stroke in the emblem's 240 × 150 box, with its baseline at y 100, plus the dots and
 * crosses written after (`marks`). A set with no path of its own uses the French one, so the app
 * never shows a word that isn't there; another language adds its word and path here.
 */
export type FlagSet = "french" | "english" | "spanish" | "german";

export type EmblemWord = {
  word: string;
  /** One cursive stroke, drawn with motion-draw. */
  path?: string;
  /** Small marks lifted from the line, such as the dot of a j: [x, y] centres. */
  marks?: Array<[number, number]>;
  /** Where the pen stops, for its dot. */
  end?: [number, number];
};

const french: Required<EmblemWord> = {
  word: "Bonjour",
  path: [
    // B: the stem up, the upper bowl, the lower bowl, then out along the baseline.
    "M14 102 C 20 88, 22 62, 25 42",
    "C 27 30, 54 32, 49 52 C 46 62, 36 67, 28 69",
    "C 48 66, 60 80, 52 93 C 46 103, 28 103, 24 96",
    "C 34 103, 52 98, 62 80",
    // o
    "C 54 80, 53 100, 63 100 C 73 100, 76 82, 66 78 C 70 82, 78 81, 84 78",
    // n
    "C 85 87, 85 94, 85 100 C 87 87, 92 77, 98 77 C 105 77, 106 86, 106 100",
    "C 108 92, 113 82, 120 79",
    // j, with its loop below the line, coming back up towards the o
    "C 121 92, 123 112, 120 126 C 117 138, 104 136, 108 125 C 112 114, 126 104, 136 97",
    // o
    "C 139 90, 143 81, 149 78 C 140 79, 137 100, 147 100 C 157 100, 160 82, 150 78 C 155 81, 161 81, 166 78",
    // u
    "C 164 89, 166 100, 174 100 C 182 100, 186 89, 186 78 C 186 89, 186 98, 192 100",
    // r: up to its point, a small step, down, and away
    "C 196 98, 198 86, 200 78 C 204 75, 208 82, 212 78 C 212 87, 212 95, 214 100 C 218 100, 223 95, 227 89",
  ].join(" "),
  marks: [[121, 66]],
  end: [227, 89],
};

export const emblemWords: Record<FlagSet, EmblemWord> = {
  french,
  english: { word: "Hello" },
  spanish: { word: "Hola" },
  german: { word: "Hallo" },
};

/** The word to draw for a language set; a set without its own path draws the French one. */
export function emblemWord(set: string | undefined): Required<EmblemWord> {
  const own = emblemWords[(set as FlagSet) ?? "french"];
  return own?.path ? (own as Required<EmblemWord>) : french;
}
