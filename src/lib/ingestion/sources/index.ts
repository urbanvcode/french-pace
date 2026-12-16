// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { fetchArticle } from "../article";
import { fetchRfi } from "../rfi";
import { fetchYoutube } from "../youtube";
import { FETCH_FAILED_MESSAGE } from "@/lib/http";
import { fitToLessonLimit } from "./segments";
import type { ResolveContext, ResolvedSource, SourceInput, SourceKind } from "./types";

export * from "./segments";
export * from "./types";

type Resolver<K extends SourceKind> = (
  input: Extract<SourceInput, { kind: K }>,
  context: ResolveContext,
) => Promise<ResolvedSource>;

const opt = <T extends object>(values: T) =>
  Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined)) as Partial<T>;

/**
 * One resolver per kind of source. Each turns what the learner gave (a link, a file, some
 * text) into the same shape, so everything after it doesn't care where the lesson came from.
 * Network and yt-dlp work happens here and nowhere else, so it can run in a job instead of a
 * request.
 */
export const sourceResolvers: { [K in SourceKind]: Resolver<K> } = {
  async rfi({ url }, { signal }) {
    const page = await fetchRfi(url, { signal });
    return {
      kind: "rfi",
      title: page.title,
      text: page.rawText,
      segments: [],
      audio: page.audioUrl ?? null,
      warnings: [],
      sourceType: page.sourceType,
      sourceUrl: page.sourceUrl,
      ...opt({ durationSeconds: page.durationSeconds, timingSource: page.timingSource }),
    };
  },
  async youtube({ url }, { signal }) {
    const video = await fetchYoutube(url, { signal });
    return {
      kind: "youtube",
      title: video.title,
      text: video.rawText,
      segments: video.segments,
      audio: video.audioUrl ?? null,
      warnings: video.warning ? [video.warning] : [],
      sourceType: video.sourceType,
      sourceUrl: video.sourceUrl,
      durationSeconds: video.durationSeconds,
      timingSource: video.timingSource,
    };
  },
  async article({ url }, { signal }) {
    const page = await fetchArticle(url, { signal });
    return {
      kind: "article",
      title: page.title,
      text: page.rawText,
      segments: [],
      audio: page.audioUrl ?? null,
      warnings: [],
      sourceType: page.sourceType,
      sourceUrl: page.sourceUrl,
      timingSource: page.timingSource,
    };
  },
  async upload({ audioUrl, title, text }) {
    return { kind: "upload", title, text, segments: [], audio: audioUrl, warnings: [], sourceType: "upload" };
  },
  async text({ title, text }) {
    return {
      kind: "text",
      title: title || "French text",
      text: text.trim(),
      segments: [],
      audio: null,
      warnings: [],
      sourceType: "text",
    };
  },
};

/** Turns any source into a lesson-ready text, with timing and audio where it has them. */
export async function resolveSource(input: SourceInput, context: ResolveContext = {}): Promise<ResolvedSource> {
  const resolver = sourceResolvers[input.kind] as Resolver<SourceKind> | undefined;
  if (!resolver) throw new Error("This source can't be imported.");
  let source: ResolvedSource;
  try {
    source = await resolver(input as never, context);
  } catch (error) {
    // Node's fetch hides why it failed behind this message; the route says it in French.
    if (error instanceof TypeError && error.message === "fetch failed") {
      console.error("[sources] outbound fetch failed", error.cause ?? error);
      throw new Error(FETCH_FAILED_MESSAGE);
    }
    throw error;
  }
  // An upload may arrive without text: it is transcribed after it is saved.
  if (source.kind !== "upload" && !source.text.trim()) throw new Error("Paste a French text to continue.");
  const fitted = fitToLessonLimit(source.text, source.segments);
  return {
    ...source,
    text: fitted.text,
    segments: fitted.segments,
    warnings: fitted.warning ? [...source.warnings, fitted.warning] : source.warnings,
  };
}
