// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Where a lesson's text comes from. `upload` is an audio file already saved by the route. */
export const sourceKinds = ["rfi", "youtube", "article", "upload", "text"] as const;
export type SourceKind = (typeof sourceKinds)[number];

export type SourceSegment = { text: string; startTimeMs: number; endTimeMs: number };

/** What every resolver returns, whatever the source. */
export type ResolvedSource = {
  kind: SourceKind;
  title: string;
  /** The French text of the lesson. May be empty for an upload that is transcribed later. */
  text: string;
  /** Timed sentences. Empty when the source has no timing, so the lesson splits paragraphs. */
  segments: SourceSegment[];
  /** A local `/api/audio/...` path or a trusted remote audio URL. */
  audio: string | null;
  /** Things the learner should know that didn't stop the import. */
  warnings: string[];
  /** What the lesson stores as `sourceType`: rfi, youtube, website, upload or text. */
  sourceType: string;
  sourceUrl?: string;
  durationSeconds?: number;
  timingSource?: string;
};

export type SourceInput =
  | { kind: "rfi" | "youtube" | "article"; url: string }
  | { kind: "upload"; audioUrl: string; title: string; text: string }
  | { kind: "text"; title: string; text: string };

export type ResolveContext = {
  /** Stops the work, including a running yt-dlp. */
  signal?: AbortSignal;
};
