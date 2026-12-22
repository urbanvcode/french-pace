// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * How a question card gives way to the next (the user's choice on 21 Dec 2026, from three moving
 * samples): "off", the default, slides the top card off the deck and the one below comes forward;
 * "under" lifts it and tucks it back under the deck; "still" keeps the card and changes its text.
 * Saved with the theme in `frenchprep:appearance`; ui/DeckCard reads it each time a card moves.
 */
export const DECK_MOVES = ["off", "under", "still"] as const;
export type DeckMove = (typeof DECK_MOVES)[number];
const APPEARANCE_KEY = "frenchprep:appearance";

export const normalizeDeckMove = (value: unknown): DeckMove => (DECK_MOVES.includes(value as DeckMove) ? (value as DeckMove) : "off");

function readAppearance(): Record<string, unknown> {
  try {
    const parsed = JSON.parse(localStorage.getItem(APPEARANCE_KEY) || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}
export const readDeckMove = () => normalizeDeckMove(readAppearance().deckMove);
export function saveDeckMove(move: DeckMove) {
  try {
    localStorage.setItem(APPEARANCE_KEY, JSON.stringify({ ...readAppearance(), deckMove: move }));
  } catch {
    // Private windows can refuse storage; the default then stays.
  }
}
