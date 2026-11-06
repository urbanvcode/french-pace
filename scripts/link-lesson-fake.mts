// The gate's dry run (Chunk 7.6): a stub for reading links and a fake connection, so the script can be
// tried end to end with no network and no AI. Nothing here is used by the app.
import type { GenerationRecipe } from "../src/lib/generation/engine";
import { LINK_QUESTIONS_RECIPE, type LinkQuestionsResult } from "../src/lib/generation/recipes/link-questions";
import { linkConnectorsRecipe, linkTranslationsRecipe, linkVocabularyRecipe } from "../src/lib/generation/recipes/link-enrichment";
import type { CompletionRequest, GenerationProvider } from "../src/lib/generation/providers/types";
import { useSourceResolver } from "../src/lib/lesson-build";
import { useLessonEnrichmentRecipe } from "../src/lib/lesson-enrichment";
import { useLessonQuestionsRecipe } from "../src/lib/lesson-questions";
import { linkAnalysis } from "../tests/generation/fixtures";

export function installFakeLinkLesson(texts: Map<string, string>) {
  useSourceResolver(async (input) => {
    const url = (input as { url: string }).url;
    const text = texts.get(url);
    if (!text) throw new Error("Request failed with status 404");
    return {
      kind: input.kind,
      title: `Page ${url.slice(-12)}`,
      text,
      segments: [],
      audio: null,
      warnings: [],
      sourceType: input.kind === "article" ? "website" : input.kind,
      sourceUrl: url,
    } as Awaited<ReturnType<typeof import("../src/lib/ingestion/sources").resolveSource>>;
  });
  const askedIn = (prompt: string) => JSON.parse(prompt.slice(prompt.lastIndexOf("\n") + 1)) as { index: number; french: string }[];
  const provider: GenerationProvider = {
    id: "codex-cli",
    capabilities: () => ({ schemaOutput: true, jsonMode: true, image: false, audio: false, files: false }),
    status: () => ({ id: "codex-cli", configured: true, model: "fake" }),
    async complete(request: CompletionRequest) {
      const kind = request.prompt.startsWith("Tu traduis") ? "translations" : request.prompt.startsWith("Tu prépares") ? "vocabulary" : "connectors";
      const rows = askedIn(request.prompt);
      const value =
        kind === "translations"
          ? { translations: rows.map((row) => ({ index: row.index, english: `English sentence number ${row.index}, a fair rendering.` })) }
          : kind === "vocabulary"
            ? { words: [] }
            : { connectors: [] };
      return { text: JSON.stringify(value), finish: "stop", model: "fake", usage: null, timing: { totalMs: 0, attempts: 1, slow: false } };
    },
  };
  useLessonEnrichmentRecipe("translations", { ...linkTranslationsRecipe, provider });
  useLessonEnrichmentRecipe("vocabulary", { ...linkVocabularyRecipe, provider });
  useLessonEnrichmentRecipe("connectors", { ...linkConnectorsRecipe, provider });
  const questions: GenerationRecipe = {
    name: LINK_QUESTIONS_RECIPE,
    provider,
    parts: [
      {
        key: "questions",
        async run({ jobInput }) {
          const first = (jobInput as { sentences: { text: string }[] }).sentences[0].text;
          return { rows: linkAnalysis().quizQuestions.map((q) => ({ ...q, evidence: first })) };
        },
      },
    ],
    assemble: {
      async run({ outputs }) {
        const { rows } = outputs.questions as { rows: LinkQuestionsResult["rows"] };
        return { rows, evidence: [], reviewed: true, positionsBalanced: true, positions: [] } as unknown as LinkQuestionsResult;
      },
    },
  };
  useLessonQuestionsRecipe(questions);
}
