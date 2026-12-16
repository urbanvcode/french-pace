// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { tmpdir } from "node:os";

test("family previews are reused before generation, promoted once and linked in both directions", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "frenchprep-catalog-"));
  const schema = path.join(dir, "schema.prisma");
  const url = `file:${path.join(dir, "isolated.db").replaceAll("\\", "/")}`;
  writeFileSync(path.join(dir, "isolated.db"), "");
  writeFileSync(
    schema,
    readFileSync("prisma/schema.prisma", "utf8").replace("file:./dev.db", url),
  );
  execFileSync(
    process.execPath,
    [
      "node_modules/prisma/build/index.js",
      "db",
      "push",
      "--schema",
      schema,
      "--skip-generate",
    ],
    { stdio: "pipe" },
  );
  process.env.FRENCHPREP_TEST_DATABASE_URL = url;
  const { db } = await import("../src/lib/db");
  const { card } = await import("./fixtures/vocabulary-card");
  const { findCatalogEntry, reuseVocabularyCard, matchingCatalogEntry } =
    await import("../src/lib/vocabulary-catalog");
  const { createCardJob, advanceCardJob } =
    await import("../src/lib/vocabulary-jobs");
  const { saveDailyWords, wordDetailsSchema, vocabularyPrompt } =
    await import("../src/lib/vocabulary");
  const { completeCard } = await import("../src/lib/vocabulary-cards");
  try {
    const child = card("une optimisation");
    const root = {
      ...card("optimiser", "verbe"),
      familyNote: "",
      wordFamilyRelations: [
        {
          form: child.french,
          partOfSpeech: "nom",
          relationType: "nominalisation",
          note: "Action d’optimiser.",
        },
      ],
      familyCards: [
        { french: "optimiser", partOfSpeech: "verbe" },
        { french: child.french, partOfSpeech: "nom" },
      ],
      familyPreviews: [
        { french: child.french, partOfSpeech: "nom", details: child },
      ],
    };
    const parent = await db.vocabularyItem.create({
      data: {
        french: root.french,
        english: root.english,
        partOfSpeech: "verbe",
        detailsJson: JSON.stringify(root),
        saved: true,
        normalizedKey: "optimiser",
      },
    });
    assert.equal(
      (await findCatalogEntry("l’optimisation", "nom"))?.parentId,
      parent.id,
    );
    assert.ok(
      (await vocabularyPrompt("travail", 1)).includes("une optimisation"),
      "the new-word exclusion list must include generated family cards",
    );
    const job = await createCardJob("series", "gemini", [], {
      theme: "travail",
      count: 1,
      requiredWords: ["l’optimisation"],
    });
    let calls = 0;
    const failGeneration = async () => {
      calls++;
      throw new Error("No AI call should be needed");
    };
    let result = await advanceCardJob(
      job.id,
      "gemini",
      undefined,
      failGeneration,
    );
    for (let step = 0; !result.ready && step < 6; step++)
      result = await advanceCardJob(
        job.id,
        "gemini",
        undefined,
        failGeneration,
      );
    assert.equal(result.ready, true);
    assert.equal(calls, 0);
    assert.equal(result.words?.[0]?.french, child.french);
    const { POST } = await import("../src/app/api/vocabulary/search/route");
    const response = await POST(
      new Request("http://localhost/api/vocabulary/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: "optimisation",
          partOfSpeech: "nom",
          provider: "manual",
          previewOnly: true,
        }),
      }),
    );
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.existing, true);
    const canonicalId = body.word.id;
    const set = await saveDailyWords(
      "2099-10-22",
      "Travail",
      1,
      { words: result.words },
      true,
    );
    assert.deepEqual(JSON.parse(set.wordIdsJson), [canonicalId]);
    assert.equal(await db.vocabularyItem.count(), 2);
    const canonical = await db.vocabularyItem.update({
      where: { id: canonicalId },
      data: {
        status: "mastered",
        repetitions: 9,
        favorite: true,
        difficulty: "hard",
        notes: "Keep my note",
      },
    });
    const before = wordDetailsSchema.parse(JSON.parse(canonical.detailsJson!));
    assert.ok(before.familyCards.some((entry) => entry.french === "optimiser"));
    const updatedParent = await db.vocabularyItem.findUniqueOrThrow({
      where: { id: parent.id },
    });
    assert.equal(
      JSON.parse(updatedParent.detailsJson!).familyPreviews[0].entryId,
      canonicalId,
    );
    const variant = {
      ...child,
      french: "l’optimisation",
      english: "A replacement translation must not overwrite the saved card",
    };
    const again = await saveDailyWords("2099-10-23", "Travail", 1, {
      words: [variant],
    });
    assert.deepEqual(JSON.parse(again.wordIdsJson), [canonicalId]);
    const preserved = await db.vocabularyItem.findUniqueOrThrow({
      where: { id: canonicalId },
    });
    assert.equal(preserved.english, child.english);
    assert.equal(preserved.notes, "Keep my note");
    assert.equal(preserved.repetitions, 9);
    assert.equal(preserved.status, "mastered");
    assert.equal(preserved.favorite, true);
    assert.equal(preserved.difficulty, "hard");
    const otherRoot = {
      ...card("optimal", "adjectif"),
      familyNote: "",
      wordFamilyRelations: root.wordFamilyRelations,
      familyCards: [{ french: "optimal", partOfSpeech: "adjectif" }],
      familyPreviews: [],
    };
    const completed = await completeCard(otherRoot, "gemini", failGeneration);
    assert.equal(completed.familyPreviews[0].entryId, canonicalId);
    assert.equal(calls, 0);
    await saveDailyWords("2099-10-24", "Travail", 1, { words: [completed] });
    const linked = await db.vocabularyItem.findUniqueOrThrow({
      where: { id: canonicalId },
    });
    assert.ok(
      JSON.parse(linked.detailsJson!).familyCards.some(
        (entry: { french: string }) => entry.french === "optimal",
      ),
    );
    assert.equal(await db.vocabularyItem.count(), 3);
    const sibling = card("optimisable", "adjectif");
    const completedChild = {
      ...child,
      tags: ["efficacité"],
      wordFamilyRelations: [
        {
          form: sibling.french,
          partOfSpeech: sibling.partOfSpeech,
          relationType: "adjectif_derive",
          note: "Que l’on peut optimiser.",
        },
      ],
      familyCards: [
        { french: child.french, partOfSpeech: child.partOfSpeech },
        { french: sibling.french, partOfSpeech: sibling.partOfSpeech },
      ],
      familyPreviews: [
        {
          french: sibling.french,
          partOfSpeech: sibling.partOfSpeech,
          details: sibling,
        },
      ],
    };
    await saveDailyWords("2099-10-25", "Travail", 1, {
      words: [completedChild],
    });
    const merged = await db.vocabularyItem.findUniqueOrThrow({
      where: { id: canonicalId },
    });
    const mergedDetails = wordDetailsSchema.parse(
      JSON.parse(merged.detailsJson!),
    );
    assert.ok(
      mergedDetails.familyPreviews.some(
        (entry) => entry.french === sibling.french,
      ),
      "a promoted family card must retain the completed standalone card’s own family",
    );
    assert.ok(
      mergedDetails.familyCards.some((entry) => entry.french === "optimiser"),
      "merging must preserve existing backlinks",
    );
    assert.ok(mergedDetails.tags.includes("efficacité"));
    assert.equal(merged.notes, "Keep my note");
    assert.equal(merged.repetitions, 9);
    const { POST: quickAdd } =
      await import("../src/app/api/vocabulary/quick-add/route");
    const quickResponse = await quickAdd(
      new Request("http://localhost/api/vocabulary/quick-add", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          french: "l’optimisation",
          partOfSpeech: "nom",
          english: "Do not replace my saved meaning",
        }),
      }),
    );
    assert.equal(quickResponse.status, 200);
    assert.equal((await quickResponse.json()).item.id, canonicalId);
    const { POST: savePack } =
      await import("../src/app/api/vocabulary/pack/route");
    const packResponse = await savePack(
      new Request("http://localhost/api/vocabulary/pack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: "manual",
          count: 1,
          level: "B2",
          focus: "essential",
          response: JSON.stringify({ words: [variant] }),
        }),
      }),
    );
    assert.equal(packResponse.status, 200);
    const pack = await db.vocabularyPack.findUniqueOrThrow({
      where: { id: (await packResponse.json()).id },
    });
    assert.deepEqual(JSON.parse(pack.wordIdsJson), [canonicalId]);
    assert.equal(await db.vocabularyItem.count(), 3);
    const noun = {
      id: "noun",
      french: "soirée",
      partOfSpeech: "nom",
      detailsJson: JSON.stringify(card("soirée")),
    };
    const expression = {
      id: "expression",
      french: "en soirée",
      partOfSpeech: "locution",
      detailsJson: JSON.stringify({
        ...card("en soirée", "locution"),
        lookupForms: ["dans la soirée"],
      }),
    };
    assert.equal(
      matchingCatalogEntry([noun, expression], "une soirée", "nom")?.id,
      "noun",
    );
    assert.equal(
      matchingCatalogEntry([noun, expression], "dans la soirée", "locution")
        ?.id,
      "expression",
    );
    assert.equal(
      matchingCatalogEntry([noun], "en soirée"),
      undefined,
      "do not strip meaningful prepositions",
    );
    assert.equal(matchingCatalogEntry([expression], "soirée"), undefined);
    assert.equal(
      (await reuseVocabularyCard("une optimisation", "nom", true))?.id,
      canonicalId,
    );
    // A noun with an identical surface form must not hide its embedded verb.
    const verb = card("ajouter", "verbe");
    const ajoute = await db.vocabularyItem.create({
      data: {
        french: "ajoute",
        english: "addition",
        partOfSpeech: "nom",
        saved: true,
        detailsJson: JSON.stringify({
          ...card("ajoute"),
          familyCards: [{ french: "ajouter", partOfSpeech: "verbe" }],
          familyPreviews: [
            { french: "ajouter", partOfSpeech: "verbe", details: verb },
          ],
        }),
      },
    });
    const { GET: lookup } =
      await import("../src/app/api/vocabulary/search/route");
    const lookupUrl = `http://localhost/api/vocabulary/search?${new URLSearchParams({ query: "ajoute", context: "Elle ajoute qu’une salle pourrait accueillir des rencontres.", fresh: "1" })}`;
    const hover = await (await lookup(new Request(lookupUrl))).json();
    assert.equal(hover.word.french, "ajouter");
    assert.equal(hover.word.partOfSpeech, "verbe");
    assert.equal(hover.formAnalysis.canonical, "ajouter");
    assert.notEqual(hover.word.id, ajoute.id);
    const creation = await POST(
      new Request("http://localhost/api/vocabulary/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: "ajoute",
          contextSentence: "Elle ajoute une idée.",
          provider: "manual",
          requireFullDetails: true,
        }),
      }),
    );
    const reusedVerb = await creation.json();
    assert.equal(
      reusedVerb.word.id,
      hover.word.id,
      "creation reuses the contextually selected family verb without AI",
    );
    assert.equal(reusedVerb.existing, true);
    assert.equal(
      reusedVerb.word.saved,
      true,
      "adding a previously embedded card saves it to the collection",
    );
    assert.equal(
      await db.vocabularyItem.count({ where: { french: "ajouter" } }),
      1,
    );
    const nounLookup = await (
      await lookup(
        new Request(
          `http://localhost/api/vocabulary/search?${new URLSearchParams({ query: "ajoute", partOfSpeech: "nom", fresh: "1" })}`,
        ),
      )
    ).json();
    assert.equal(
      nounLookup.word.id,
      ajoute.id,
      "an explicit noun request still uses the noun card",
    );
    const dinnerVerb = card("dîner", "verbe");
    await db.vocabularyItem.create({
      data: {
        french: "repas test",
        english: "meal",
        saved: true,
        partOfSpeech: "nom",
        detailsJson: JSON.stringify({
          ...card("repas test"),
          familyCards: [{ french: "dîner", partOfSpeech: "verbe" }],
          familyPreviews: [
            { french: "dîner", partOfSpeech: "verbe", details: dinnerVerb },
          ],
        }),
      },
    });
    await db.vocabularyItem.create({
      data: {
        french: "dîner",
        english: "dinner",
        saved: true,
        partOfSpeech: "nom",
        detailsJson: JSON.stringify(card("dîner")),
      },
    });
    const { findSavedLexicalMatches } =
      await import("../src/lib/lexical-lookup");
    const dinnerMatches = await findSavedLexicalMatches("dîner");
    assert.deepEqual(
      dinnerMatches.map((entry) => entry.partOfSpeech).sort(),
      ["nom", "verbe"],
      "a standalone exact match must not hide a generated family card of another category",
    );
    const conjugated = await findSavedLexicalMatches(
      "dînons",
      undefined,
      false,
      false,
      "Nous dînons ensemble.",
    );
    assert.equal(conjugated.length, 1);
    assert.equal(conjugated[0].partOfSpeech, "verbe");
    assert.equal(conjugated[0].french, "dîner");
    for (const details of [card("une dépense"), card("dépenser", "verbe")]) {
      await db.vocabularyItem.create({
        data: {
          french: details.french,
          english: details.english,
          partOfSpeech: details.partOfSpeech,
          saved: true,
          detailsJson: JSON.stringify(details),
        },
      });
    }
    for (const [context, category, canonical] of [
      [
        "Pour éviter des dépenses trop importantes, Marc propose de partager la salle.",
        "nom",
        "une dépense",
      ],
      ["Tu les dépenses rapidement.", "verbe", "dépenser"],
    ]) {
      const result = await (
        await lookup(
          new Request(
            "http://localhost/api/vocabulary/search?" +
              new URLSearchParams({ query: "dépenses", context, fresh: "1" }),
          ),
        )
      ).json();
      assert.equal(result.word.partOfSpeech, category);
      assert.equal(result.word.french, canonical);
      assert.equal(result.formAnalysis.partOfSpeech, category);
      assert.equal(result.formAnalysis.kind, "inflection");
      assert.deepEqual(
        result.matches,
        [],
        "clear grammar must not ask the learner to choose a meaning",
      );
    }
    const createdNoun = await (
      await POST(
        new Request("http://localhost/api/vocabulary/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            query: "dépenses",
            contextSentence: "Pour éviter des dépenses trop importantes.",
            provider: "manual",
            previewOnly: true,
          }),
        }),
      )
    ).json();
    assert.equal(
      createdNoun.word.partOfSpeech,
      "nom",
      "generation and hover must use the same contextual category",
    );
  } finally {
    await db.$disconnect();
    delete process.env.FRENCHPREP_TEST_DATABASE_URL;
    rmSync(dir, { recursive: true, force: true });
  }
});
