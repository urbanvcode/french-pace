import { z } from "zod";
import { resolveSource } from "@/lib/ingestion/sources";
import type { ResolvedSource, SourceInput } from "@/lib/ingestion/sources";
import type { GenerationRecipe } from "../engine/recipe";

/**
 * The first part of a link lesson (7.1): turn what the learner gave into text, timing and
 * audio. It makes no model call. It exists so the slow, failure-prone work (a page fetch,
 * yt-dlp and FFmpeg) runs in a job, where it can be stopped and retried, and not inside a
 * request. Later parts (questions, sentences, translations) read its result.
 *
 * Not on the API allowlist. `/api/ingest` starts it for a link and waits, unless `link-lesson` is
 * set back to `legacy` in `flags.ts` or by `FRENCHPREP_ENGINE_LINK_LESSON`.
 */
export const LINK_SOURCE_RECIPE = "link-source";

const link = z.string().max(3000);
export const linkSourceInputSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.enum(["rfi", "youtube", "article"]), url: link }).strict(),
  z
    .object({
      kind: z.literal("upload"),
      audioUrl: z.string().max(500),
      title: z.string().max(300),
      text: z.string().max(60000),
    })
    .strict(),
  z.object({ kind: z.literal("text"), title: z.string().max(300), text: z.string().max(60000) }).strict(),
]);

export type LinkSourceResult = { source: ResolvedSource };

const noModel = {
  complete: async () => {
    throw new Error("The source recipe makes no model call.");
  },
} as unknown as NonNullable<GenerationRecipe["provider"]>;

/** `resolve` is a test seam. The default is the real registry. */
export function createLinkSourceRecipe(resolve: typeof resolveSource = resolveSource): GenerationRecipe {
  return {
    name: LINK_SOURCE_RECIPE,
    provider: noModel,
    parts: [
      {
        key: "source",
        async run({ jobInput, signal }) {
          // Throws when the source can't be used. The part is then marked failed, so Retry
          // runs it again instead of replaying the failure.
          const source = await resolve(linkSourceInputSchema.parse(jobInput) as SourceInput, { signal });
          return { source } satisfies LinkSourceResult;
        },
      },
    ],
    assemble: {
      async run({ outputs }) {
        return outputs.source as LinkSourceResult;
      },
    },
  };
}

export const linkSourceRecipe = createLinkSourceRecipe();
