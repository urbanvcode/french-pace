// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0

/** What the word card changed, told to every list that shows the word, wherever the list is. */
export type WordChange = { id: string; what: { status?: string; difficulty?: string; favorite?: boolean } | null };
const NAME = "frenchprep:word-changed";
export function tellWordChange({ id, what }: WordChange) {
  const clean = what && (Object.fromEntries(Object.entries(what).filter(([, value]) => value !== undefined)) as WordChange["what"]);
  window.dispatchEvent(new CustomEvent(NAME, { detail: { id, what: clean } }));
}
export function onWordChange(listen: (change: WordChange) => void) {
  const heard = (event: Event) => listen((event as CustomEvent<WordChange>).detail);
  window.addEventListener(NAME, heard);
  return () => window.removeEventListener(NAME, heard);
}

const STALE = "frenchprep:words-stale";
/**
 * Something was saved: what shows words reads them again. In Vocabulaire the screens do it themselves:
 * their address moves without the server, and a page refresh there would build the whole screen anew.
 */
export function refreshWords(router: { refresh: () => void }) {
  if (window.location.pathname === "/vocabulary") window.dispatchEvent(new Event(STALE));
  else router.refresh();
}
export function onWordsStale(listen: () => void) {
  window.addEventListener(STALE, listen);
  window.addEventListener("frenchprep:vocabulary-changed", listen);
  return () => { window.removeEventListener(STALE, listen); window.removeEventListener("frenchprep:vocabulary-changed", listen); };
}
