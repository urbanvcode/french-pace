// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { failure } from "@/lib/http";
import { seriesList } from "@/lib/server/series-list";
import { wordList } from "@/lib/server/word-list";
import { searchVocabulary } from "@/lib/vocabulary-search";

/** With `q`, the saved words a text stands for, also as a conjugated form or misspelt: their ids, best first. Without it, everything the vocabulary screens show. */
export async function GET(request: Request) {
  try {
    const query = (new URL(request.url).searchParams.get("q") || "").trim().slice(0, 100);
    if (!query) {
      const words = await wordList();
      return Response.json({ words, ...(await seriesList(words)) });
    }
    const words = await db.vocabularyItem.findMany({ where: { saved: true }, select: { id: true, french: true, english: true, definitionFrench: true, partOfSpeech: true, detailsJson: true } });
    return Response.json({ ids: searchVocabulary(query, words).map((word) => word.id) });
  } catch (error) { return failure(error); }
}
