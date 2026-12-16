// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * The one field of a link lesson (7.6): the learner pastes a link or some text, or attaches a
 * file, and the app works out which it is. No database and no network, so the creator screen
 * and the route share the same answer.
 */
export type SourceGuess =
  | { kind: "empty" }
  | { kind: "link"; source: "rfi" | "youtube" | "article"; url: string }
  | { kind: "text"; text: string; words: number; ready: boolean };

/** Same floor the creator always had for a pasted text. */
export const MIN_PASTED_CHARACTERS = 20;

const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;

function asUrl(value: string): URL | null {
  if (/\s/.test(value)) return null;
  const withScheme = /^https?:\/\//i.test(value) ? value : /^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:[/?#]\S*)?$/i.test(value) ? `https://${value}` : null;
  if (!withScheme) return null;
  try {
    const url = new URL(withScheme);
    return url.hostname.includes(".") ? url : null;
  } catch {
    return null;
  }
}

export function classifySourceInput(value: string): SourceGuess {
  const trimmed = value.trim();
  if (!trimmed) return { kind: "empty" };
  const url = asUrl(trimmed);
  if (url) {
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    const source =
      host === "rfi.fr" || host.endsWith(".rfi.fr")
        ? "rfi"
        : host === "youtu.be" || host === "youtube.com" || host.endsWith(".youtube.com")
          ? "youtube"
          : "article";
    return { kind: "link", source, url: url.toString() };
  }
  return { kind: "text", text: trimmed, words: wordCount(trimmed), ready: trimmed.length > MIN_PASTED_CHARACTERS };
}

/** What the lesson stores as its `sourceType` for each kind of link. */
export const lessonSourceType = { rfi: "rfi", youtube: "youtube", article: "website" } as const;
