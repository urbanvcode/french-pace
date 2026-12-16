// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import entries from "./frequency-words.json";

export type FrequencyWord = { rank: number; french: string; english: string; categories: string[]; partOfSpeech: string };
export const FREQUENCY_WORDS = entries as FrequencyWord[];
function key(value: string) { return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("fr").replace(/^(?:le |la |les |un |une |des |l')/, "").trim(); }
const ranks = new Map(FREQUENCY_WORDS.map(item => [key(item.french), item.rank]));
export function frequencyRank(word: string): number | undefined { return ranks.get(key(word)); }
export function frequencyLabel(rank?: number): string {
  if (!rank) return "Non classé";
  if (rank <= 500) return "Très fréquent";
  if (rank <= 1500) return "Fréquent";
  if (rank <= 3000) return "Courant";
  return "Peu fréquent";
}
export function normalizeCatalogueWord(value: string) { return key(value); }
