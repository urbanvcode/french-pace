// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";
import { db } from "../../src/lib/db";
import { card } from "../fixtures/vocabulary-card";
import { wordDetailsSchema } from "../../src/lib/vocabulary";
import { advanceCardJob, createCardJob } from "../../src/lib/vocabulary-jobs";
import { CARD_CONTENT_VERSION } from "../../src/lib/vocabulary-content-version";
test.skip(
  !process.env.FRENCHPREP_TEST_DATABASE_URL,
  "Requires isolated database.",
);
const prefix = `zz-vocab-overhaul-${Date.now()}`;
const ids: string[] = [],
  jobs: string[] = [],
  sets: string[] = [];
test.afterEach(async () => {
  await db.practiceSession.deleteMany({
    where: { id: { in: jobs.splice(0) } },
  });
  await db.dailyWordSet.deleteMany({ where: { id: { in: sets.splice(0) } } });
  await db.vocabularyItem.deleteMany({
    where: {
      OR: [{ id: { in: ids.splice(0) } }, { french: { startsWith: prefix } }],
    },
  });
});
async function saved(name: string, details = card(name)) {
  const word = await db.vocabularyItem.create({
    data: {
      french: name,
      english: details.english,
      partOfSpeech: details.partOfSpeech,
      cefrLevel: details.cefrLevel,
      detailsJson: JSON.stringify(details),
      saved: true,
      notes: "My personal note",
      favorite: true,
      status: "mastered",
      repetitions: 7,
      intervalDays: 20,
      createdAt: new Date("1990-01-01"),
    },
  });
  ids.push(word.id);
  return word;
}
test("manual series generation builds full family previews without creating derived dictionary entries", async ({
  request,
}) => {
  const parent = card(`${prefix}-root`),
    child = card(`${prefix}-derived`);
  parent.wordFamilyRelations = [
    {
      form: child.french,
      partOfSpeech: "nom",
      relationType: "related",
      note: "Dérivé de la même famille.",
    },
  ];
  const first = await request.post("/api/vocabulary/daily", {
    data: {
      dateKey: "2026-10-12",
      count: 1,
      provider: "manual",
      previewOnly: true,
      response: JSON.stringify({ words: [parent] }),
    },
  });
  expect(first.ok(), await first.text()).toBe(true);
  let result = await first.json();
  jobs.push(result.draftId);
  result = await (
    await request.post("/api/vocabulary/daily", {
      data: {
        dateKey: "2026-10-12",
        provider: "manual",
        draftId: result.draftId,
      },
    })
  ).json();
  expect(result.prompt).toContain(child.french);
  result = await (
    await request.post("/api/vocabulary/daily", {
      data: {
        dateKey: "2026-10-12",
        provider: "manual",
        draftId: result.draftId,
        response: JSON.stringify(child),
      },
    })
  ).json();
  result = await (
    await request.post("/api/vocabulary/daily", {
      data: {
        dateKey: "2026-10-12",
        provider: "manual",
        draftId: result.draftId,
      },
    })
  ).json();
  expect(result.ready).toBe(true);
  expect(result.words[0].familyPreviews[0].french).toBe(child.french);
  expect(
    await db.vocabularyItem.count({ where: { french: child.french } }),
  ).toBe(0);
});
test("family browsing keeps the original tile and only an explicit save adds the derived word", async ({
  page,
  request,
}) => {
  const name = `${prefix}-parent`,
    child = card(`${prefix}-child`);
  const details = wordDetailsSchema.parse({
    ...card(name),
    wordFamilyRelations: [
      {
        form: child.french,
        partOfSpeech: "nom",
        relationType: "related",
        note: "Même famille.",
      },
    ],
    familyCards: [
      { french: name, partOfSpeech: "nom" },
      { french: child.french, partOfSpeech: "nom" },
    ],
    familyPreviews: [
      { french: child.french, partOfSpeech: "nom", details: child },
    ],
  });
  const root = await saved(name, details);
  const set = await db.dailyWordSet.create({
    data: {
      dateKey: `2026-10-12 #${Date.now()}`,
      theme: "Test family",
      cefrLevel: "Mixte",
      wordIdsJson: JSON.stringify([root.id]),
    },
  });
  sets.push(set.id);
  await page.route("**/api/providers", (r) =>
    r.fulfill({ json: [{ id: "manual", configured: true }] }),
  );
  await page.goto(`/vocabulary?mode=daily&set=${set.id}`);
  // Noun tiles show the article ("une …").
  const tile = page
    .locator(".word-tile")
    .filter({ has: page.getByRole("heading", { name: new RegExp(`^(?:(?:un|une|le|la|les|des) |l’)?${name}$`) }) });
  await tile.click();
  const dialog = page
    .getByRole("dialog")
    .filter({ has: page.locator(".lexical-head") });
  await dialog
    .getByRole("button", { name: new RegExp(`^(?:(?:un|une|le|la|les|des) |l’)?${child.french} nom$`) })
    .click();
  await expect(tile.locator("h2")).toHaveText(new RegExp(`^(?:(?:un|une|le|la|les|des) |l’)?${name}$`));
  await expect(
    dialog.getByRole("button", { name: "Enregistrer ce mot", exact: true }),
  ).toBeVisible();
  expect(
    await db.vocabularyItem.count({ where: { french: child.french } }),
  ).toBe(0);
  await dialog.getByRole("tab", { name: "Relations", exact: true }).click();
  await expect(
    dialog.getByRole("heading", { name: "Synonymes", exact: true }),
  ).toBeVisible();
  // Relations are browsed one section at a time.
  await dialog
    .getByRole("navigation", { name: "Catégories de relations" })
    .getByRole("button", { name: "Antonymes", exact: true })
    .click();
  await expect(
    dialog.getByRole("heading", { name: "Antonymes", exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: "test-results/vocabulary-relations.png" });
  await dialog
    .getByRole("button", { name: "Enregistrer ce mot", exact: true })
    .click();
  await expect
    .poll(() =>
      db.vocabularyItem.count({ where: { french: child.french, saved: true } }),
    )
    .toBe(1);
  const duplicate = await request.post("/api/vocabulary/family/save", {
    data: { details: child },
  });
  expect(duplicate.ok()).toBe(true);
  expect(
    await db.vocabularyItem.count({ where: { french: child.french } }),
  ).toBe(1);
  await dialog
    .getByRole("button", { name: "Fermer la fiche", exact: true })
    .click();
  await tile.click();
  await expect(dialog.locator("#lexical-word-title")).toBeVisible();
  await page.reload();
  await tile.click();
  await dialog
    .getByRole("button", { name: new RegExp(`^(?:(?:un|une|le|la|les|des) |l’)?${child.french} nom$`) })
    .click();
  await expect(
    dialog.getByRole("button", { name: "Enregistrer ce mot", exact: true }),
  ).toHaveCount(0);
  const parent = await db.vocabularyItem.findUniqueOrThrow({
    where: { id: root.id },
  });
  expect(
    JSON.parse(parent.detailsJson!).familyPreviews[0].entryId,
  ).toBeTruthy();
});
test("saved card updates resume manual work and preserve user progress and notes", async ({
  request,
}) => {
  const word = await saved(`${prefix}-update`);
  // Fixed queue scope remains the saved dictionary; this fixture is oldest.
  const created = await (
    await request.post("/api/vocabulary/updates", {
      data: { action: "create", provider: "manual" },
    })
  ).json();
  jobs.push(created.jobId);
  const prepared = await (
    await request.post("/api/vocabulary/updates", {
      data: { action: "advance", jobId: created.jobId, provider: "manual" },
    })
  ).json();
  expect(prepared.prompt).toContain(word.french);
  await request.post("/api/vocabulary/updates", {
    data: { action: "pause", jobId: created.jobId },
  });
  const status = await (await request.get("/api/vocabulary/updates")).json();
  expect(status.job.jobId).toBe(created.jobId);
  const updated = await request.post("/api/vocabulary/updates", {
    data: {
      action: "advance",
      jobId: created.jobId,
      provider: "manual",
      response: JSON.stringify(card(word.french)),
    },
  });
  expect(updated.ok(), await updated.text()).toBe(true);
  const after = await db.vocabularyItem.findUniqueOrThrow({
    where: { id: word.id },
  });
  expect(after.cardContentVersion).toBe(1);
  expect(after.contentRevision).toBe(1);
  expect(after.notes).toBe("My personal note");
  expect(after.favorite).toBe(true);
  expect(after.repetitions).toBe(7);
  expect(after.intervalDays).toBe(20);
  expect(after.status).toBe("mastered");
});
test("a concurrent content edit rejects the replacement", async ({
  request,
}) => {
  const word = await saved(`${prefix}-stale`);
  const created = await (
    await request.post("/api/vocabulary/updates", {
      data: { action: "create", provider: "manual" },
    })
  ).json();
  jobs.push(created.jobId);
  await request.post("/api/vocabulary/updates", {
    data: { action: "advance", jobId: created.jobId, provider: "manual" },
  });
  const changed = JSON.stringify({
    ...card(word.french),
    notes: "A concurrently edited explanation",
  });
  await db.vocabularyItem.update({
    where: { id: word.id },
    data: { detailsJson: changed },
  });
  const response = await request.post("/api/vocabulary/updates", {
    data: {
      action: "advance",
      jobId: created.jobId,
      provider: "manual",
      response: JSON.stringify(card(word.french)),
    },
  });
  expect(response.ok()).toBe(false);
  expect(
    (await db.vocabularyItem.findUniqueOrThrow({ where: { id: word.id } }))
      .detailsJson,
  ).toBe(changed);
});

test("bounded automatic root batches retain validated work across provider failure", async () => {
  const draft = await createCardJob("series", "gemini", [], {
    count: 5,
    theme: "Test",
  });
  jobs.push(draft.id);
  let calls = 0;
  const first = await advanceCardJob(
    draft.id,
    "gemini",
    undefined,
    async () => {
      calls++;
      return JSON.stringify({
        words: Array.from({ length: 4 }, (_, i) =>
          card(`${prefix}-batch-${i}`),
        ),
      });
    },
  );
  expect(first.preparedWords).toBe(4);
  expect(first.ready).toBe(false);
  await expect(
    advanceCardJob(draft.id, "gemini", undefined, async () => {
      throw new Error("Provider down");
    }),
  ).rejects.toThrow("conservées");
  const persisted = await db.practiceSession.findUniqueOrThrow({
    where: { id: draft.id },
  });
  expect(JSON.parse(persisted.questionsJson)).toHaveLength(4);
  expect(persisted.status).toBe("paused");
  const next = await advanceCardJob(draft.id, "gemini", undefined, async () =>
    JSON.stringify({ words: [card(`${prefix}-batch-4`)] }),
  );
  expect(next.preparedWords).toBe(5);
  expect(calls).toBe(1);
});

test("automatic invalid updates retry once, continue, skip deleted/current cards, and retry failures", async ({
  request,
}) => {
  const bad = await saved(`${prefix}-invalid`),
    good = await saved(`${prefix}-good`),
    deleted = await saved(`${prefix}-deleted`),
    current = await saved(`${prefix}-current`);
  await db.vocabularyItem.update({
    where: { id: current.id },
    data: { cardContentVersion: 1 },
  });
  const draft = await db.practiceSession.create({
    data: {
      kind: "vocabulary_update_job",
      status: "paused",
      questionsJson: JSON.stringify(
        [bad, good, deleted, current].map((word) => ({
          id: word.id,
          state: "pending",
        })),
      ),
      metaJson: JSON.stringify({
        mode: "update",
        cursor: 0,
        provider: "gemini",
      }),
    },
  });
  jobs.push(draft.id);
  let calls = 0;
  const failed = await advanceCardJob(
    draft.id,
    "gemini",
    undefined,
    async () => {
      calls++;
      return "{}";
    },
  );
  expect(failed.failed).toBe(1);
  expect(calls).toBe(2);
  expect(
    (await db.vocabularyItem.findUniqueOrThrow({ where: { id: bad.id } }))
      .contentRevision,
  ).toBe(0);
  expect(
    (
      await advanceCardJob(draft.id, "gemini", undefined, async () =>
        JSON.stringify(card(good.french)),
      )
    ).completed,
  ).toBe(1);
  await db.vocabularyItem.delete({ where: { id: deleted.id } });
  await advanceCardJob(draft.id, "manual");
  const finished = await advanceCardJob(draft.id, "manual");
  expect(finished.ready).toBe(true);
  expect(finished.skipped).toBe(2);
  const retry = await request.post("/api/vocabulary/updates", {
    data: { action: "retry", jobId: draft.id },
  });
  expect(retry.ok()).toBe(true);
  const recovered = await advanceCardJob(
    draft.id,
    "gemini",
    undefined,
    async () => JSON.stringify(card(bad.french)),
  );
  expect(recovered.completed).toBe(2);
  expect(recovered.failed).toBe(0);
  // Completed and skipped rows cannot be updated again after retrying the first row.
  const final = await advanceCardJob(draft.id, "manual");
  expect(final.ready).toBe(true);
});

test("explicit family saving reuses article/case variants and rejects a conflicting word class", async ({
  request,
}) => {
  const name = `${prefix}-canonical`;
  const existing = await saved(`L’${name}`);
  const first = await request.post("/api/vocabulary/family/save", {
    data: { details: card(name.toUpperCase()) },
  });
  expect(first.ok(), await first.text()).toBe(true);
  expect((await first.json()).word.id).toBe(existing.id);
  const conflict = await request.post("/api/vocabulary/family/save", {
    // A different word class is a different entry: refuse rather than merge.
    data: { details: { ...card(name), partOfSpeech: "verbe", english: "An unrelated meaning" } },
  });
  expect(conflict.ok()).toBe(false);
  expect(await db.vocabularyItem.count({ where: { id: existing.id } })).toBe(1);
});

test("dictionary update modal resumes a paused update after reload and completes it", async ({
  page,
}) => {
  const word = await saved(`${prefix}-modal`);
  const draft = await db.practiceSession.create({
    data: {
      kind: "vocabulary_update_job",
      status: "paused",
      questionsJson: JSON.stringify([
        { id: word.id, label: word.french, state: "pending" },
      ]),
      metaJson: JSON.stringify({ mode: "update", cursor: 0 }),
    },
  });
  jobs.push(draft.id);
  // Card generation is automatic; stand in for the provider's step.
  const advanced: string[] = [];
  await page.route("**/api/vocabulary/updates*", async (route) => {
    const body = route.request().method() === "POST" ? route.request().postDataJSON() : null;
    if (body?.action !== "advance") return route.continue();
    advanced.push(body.jobId);
    return route.fulfill({
      json: { jobId: draft.id, ready: true, status: "completed", completed: 1, skipped: 0, failed: 0, total: 1 },
    });
  });
  await page.goto("/vocabulary");
  await page
    .getByRole("button", { name: "Actualiser les fiches", exact: true })
    .click();
  let modal = page.getByRole("dialog");
  await expect(
    modal.getByText("Prête à reprendre", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await page
    .getByRole("button", { name: "Actualiser les fiches", exact: true })
    .click();
  modal = page.getByRole("dialog");
  await expect(
    modal.getByText("Prête à reprendre", { exact: true }),
  ).toBeVisible();
  await modal.getByRole("button", { name: "Reprendre", exact: true }).click();
  await expect(
    modal.getByText("Actualisation terminée", { exact: true }),
  ).toBeVisible();
  await expect(
    modal.getByText("1 / 1 · 1 actualisées · 0 ignorées · 0 en échec"),
  ).toBeVisible();
  expect(advanced).toEqual([draft.id]);
});

test("search distinguishes the three saved family entries and their inflections", async ({
  request,
  page,
}) => {
  const entries = [
    { french: "encombrant", category: "adjectif", form: "encombrantes" },
    { french: "encombrer", category: "verbe", form: "encombrait" },
    { french: "encombrement", category: "nom", form: "encombrements" },
  ];
  for (const entry of entries) {
    let word = await db.vocabularyItem.findFirst({
      where: { french: entry.french, saved: true },
    });
    word ||= await saved(entry.french, card(entry.french, entry.category));
    const exact = await request.post("/api/vocabulary/search", {
      data: { query: entry.french, provider: "manual", previewOnly: true },
    });
    expect(exact.ok()).toBe(true);
    expect((await exact.json()).word.id).toBe(word.id);
    const inflected = await request.get(
      `/api/vocabulary/search?query=${entry.form}&partOfSpeech=${entry.category}`,
    );
    expect((await inflected.json()).word?.id).toBe(word.id);
  }
  await page.goto("/vocabulary");
  const count = page
    .getByRole("button", { name: "Actualiser les fiches", exact: true })
    .locator("..");
  await expect(count).toContainText("fiches");
  // The row also holds the two random-word buttons; the refresh control keeps one icon.
  await expect(
    page.getByRole("button", { name: "Actualiser les fiches", exact: true }).locator("svg"),
  ).toHaveCount(1);
  const shown = await db.vocabularyItem.findFirstOrThrow({
    where: { french: "encombrant", saved: true },
  });
  await page.setViewportSize({ width: 1280, height: 960 });
  await page.goto(`/vocabulary?mode=dictionary&open=${shown.id}`);
  await page.getByRole("tab", { name: "Relations", exact: true }).click();
  await page.screenshot({
    path: "test-results/vocabulary-relations-integrated.png",
  });
  await page.getByRole("tab", { name: "Exemples", exact: true }).click();
  await page.getByLabel("Voir la traduction", { exact: true }).first().click();
  await page.screenshot({
    path: "test-results/vocabulary-examples-integrated.png",
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: "test-results/vocabulary-examples-mobile.png",
  });
});

test("individual regeneration shows an animated progress indicator while preparing", async ({
  page,
}) => {
  const root = await saved(`${prefix}-progress`);
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "gemini", configured: true }] }),
  );
  await page.addInitScript(() =>
    localStorage.setItem("frenchprep:ai-provider", "gemini"),
  );
  let finish!: () => void;
  const waiting = new Promise<void>((resolve) => {
    finish = resolve;
  });
  await page.route("**/api/vocabulary/enrich", async (route) => {
    await waiting;
    await route.fulfill({ json: { ready: true, details: card(root.french) } });
  });
  await page.goto(`/vocabulary?mode=dictionary&open=${root.id}`);
  await page
    .getByRole("button", { name: "Actualiser la fiche complète", exact: true })
    .click();
  const bar = page.getByRole("progressbar", {
    name: "Actualisation de la fiche et de sa famille…",
    exact: true,
  });
  await expect(bar).toBeVisible();
  expect(await bar.getAttribute("aria-valuenow")).toBeNull();
  finish();
  await expect(bar).toHaveCount(0);
});

test("bulk progress is visible during the first request and a pause retains its checkpoint", async ({
  page,
}) => {
  let checkpoint: any = null;
  let finish!: () => void;
  const waiting = new Promise<void>((resolve) => {
    finish = resolve;
  });
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "gemini", configured: true }] }),
  );
  await page.addInitScript(() =>
    localStorage.setItem("frenchprep:ai-provider", "gemini"),
  );
  await page.route("**/api/vocabulary/updates", async (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({ json: { outdated: 200, job: checkpoint } });
    const body = route.request().postDataJSON();
    if (body.action === "create") {
      checkpoint = {
        jobId: "test-progress",
        ready: false,
        status: "paused",
        completed: 0,
        skipped: 0,
        failed: 0,
        total: 200,
        currentWord: "encombrant",
      };
      return route.fulfill({ json: checkpoint });
    }
    await waiting;
    checkpoint = { ...checkpoint, completed: 1, currentWord: "encombrer" };
    return route.fulfill({ json: checkpoint });
  });
  await page.goto("/vocabulary");
  await page
    .getByRole("button", { name: "Actualiser les fiches", exact: true })
    .click();
  const modal = page.getByRole("dialog");
  await modal.getByRole("button", { name: "Commencer", exact: true }).click();
  await expect(
    modal.getByRole("progressbar", { name: "encombrant", exact: true }),
  ).toHaveAttribute("aria-valuenow", "0");
  await expect(
    modal.getByText("0 / 200 · 0 actualisées · 0 ignorées · 0 en échec"),
  ).toBeVisible();
  await expect(modal.getByLabel("Temps écoulé")).not.toHaveText("0 min 00 s");
  await page.screenshot({ path: "test-results/vocabulary-update-timer.png" });
  await modal
    .getByRole("button", {
      name: "Pause après la demande en cours",
      exact: true,
    })
    .click();
  finish();
  await expect(
    modal.getByRole("button", { name: "Reprendre", exact: true }),
  ).toBeVisible();
  await expect(
    modal.getByText("1 / 200 · 1 actualisées · 0 ignorées · 0 en échec"),
  ).toBeVisible();
  await page.reload();
  await page
    .getByRole("button", { name: "Actualiser les fiches", exact: true })
    .click();
  await expect(
    page
      .getByRole("dialog")
      .getByText("1 / 200 · 1 actualisées · 0 ignorées · 0 en échec"),
  ).toBeVisible();
});

test("stopping AI preserves the pending card and resumes the same update queue", async () => {
  const word = await saved(`${prefix}-cancelled`);
  const draft = await db.practiceSession.create({
    data: {
      kind: "vocabulary_update_job",
      status: "paused",
      questionsJson: JSON.stringify([{ id: word.id, state: "pending" }]),
      metaJson: JSON.stringify({
        mode: "update",
        cursor: 0,
        provider: "gemini",
      }),
    },
  });
  jobs.push(draft.id);
  await expect(
    advanceCardJob(draft.id, "gemini", undefined, async () => {
      throw new Error("Génération annulée.");
    }),
  ).rejects.toThrow("conservées");
  const checkpoint = await db.practiceSession.findUniqueOrThrow({
    where: { id: draft.id },
  });
  expect(checkpoint.status).toBe("paused");
  expect(JSON.parse(checkpoint.metaJson!).cursor).toBe(0);
  expect(JSON.parse(checkpoint.questionsJson)[0].state).toBe("pending");
  const resumed = await advanceCardJob(
    draft.id,
    "gemini",
    undefined,
    async () => JSON.stringify(card(word.french)),
  );
  expect(resumed.completed).toBe(1);
  expect(resumed.failed).toBe(0);
});

test("prepared family content is reused when its saved root is refreshed later", async () => {
  const a = await saved(`${prefix}-cache-a`),
    b = await saved(`${prefix}-cache-b`);
  const root = card(a.french);
  root.wordFamilyRelations = [
    {
      form: b.french,
      partOfSpeech: "nom",
      relationType: "related",
      note: "Même famille.",
    },
  ];
  const draft = await db.practiceSession.create({
    data: {
      kind: "vocabulary_update_job",
      status: "paused",
      questionsJson: JSON.stringify(
        [a, b].map((word) => ({ id: word.id, state: "pending" })),
      ),
      metaJson: JSON.stringify({
        mode: "update",
        cursor: 0,
        provider: "gemini",
      }),
    },
  });
  jobs.push(draft.id);
  let calls = 0;
  const generate = async () => {
    calls++;
    return JSON.stringify(calls === 1 ? root : card(b.french));
  };
  await advanceCardJob(draft.id, "gemini", undefined, generate);
  await advanceCardJob(draft.id, "gemini", undefined, generate);
  const result = await advanceCardJob(draft.id, "gemini", undefined, generate);
  expect(result.completed).toBe(2);
  expect(result.ready).toBe(true);
  // The root's family preparation already holds b's card, so b needs no second call.
  expect(calls).toBe(1);
  expect(
    (await db.vocabularyItem.findUniqueOrThrow({ where: { id: b.id } }))
      .cardContentVersion,
  ).toBe(1);
});

test("current complete cards are excluded from refresh regardless of app release updates", async ({
  request,
}) => {
  const word = await saved(`${prefix}-current-format`);
  await db.vocabularyItem.update({
    where: { id: word.id },
    data: {
      cardContentVersion: CARD_CONTENT_VERSION,
      contentRevision: 4,
      contentUpdatedAt: new Date(),
    },
  });
  const job = await createCardJob("update", "manual");
  jobs.push(job.id);
  expect(
    JSON.parse(job.questionsJson).some(
      (entry: { id: string }) => entry.id === word.id,
    ),
  ).toBe(false);
  // Missing required content still qualifies; a cosmetic release does not.
  const reused = await request.post("/api/vocabulary/enrich", {
    data: { id: word.id, provider: "manual", onlyIfIncomplete: true },
  });
  expect((await reused.json()).reused).toBe(true);
  expect(
    (await db.vocabularyItem.findUniqueOrThrow({ where: { id: word.id } }))
      .contentRevision,
  ).toBe(4);
  const incomplete = { ...card(word.french), antonymsNote: "" };
  await db.vocabularyItem.update({
    where: { id: word.id },
    data: { detailsJson: JSON.stringify(incomplete) },
  });
  const next = await createCardJob("update", "manual");
  jobs.push(next.id);
  expect(
    JSON.parse(next.questionsJson).some(
      (entry: { id: string }) => entry.id === word.id,
    ),
  ).toBe(true);
});

test("refresh prepares three missing family previews in one bounded AI batch", async () => {
  const savedRoot = await saved(`${prefix}-batched-root`);
  const root = card(savedRoot.french);
  const children = Array.from({ length: 3 }, (_, i) =>
    card(`${prefix}-batched-child-${i}`),
  );
  root.wordFamilyRelations = children.map((child) => ({
    form: child.french,
    partOfSpeech: "nom" as const,
    relationType: "related" as const,
    note: "Même famille.",
  }));
  const draft = await db.practiceSession.create({
    data: {
      kind: "vocabulary_update_job",
      status: "paused",
      questionsJson: JSON.stringify([{ id: savedRoot.id, state: "pending" }]),
      metaJson: JSON.stringify({
        mode: "update",
        cursor: 0,
        provider: "gemini",
      }),
    },
  });
  jobs.push(draft.id);
  let calls = 0;
  const generate = async () => {
    calls++;
    return JSON.stringify(calls === 1 ? root : { words: children });
  };
  const prepared = await advanceCardJob(
    draft.id,
    "gemini",
    undefined,
    generate,
  );
  expect(prepared.preparedFamilies).toBe(3);
  const result = await advanceCardJob(draft.id, "gemini", undefined, generate);
  expect(result.ready).toBe(true);
  expect(calls).toBe(2);
  const after = await db.vocabularyItem.findUniqueOrThrow({
    where: { id: savedRoot.id },
  });
  expect(JSON.parse(after.detailsJson!).familyPreviews).toHaveLength(3);
  expect(after.cardContentVersion).toBe(CARD_CONTENT_VERSION);
});

test("a complete newly generated dictionary word is current and excluded from bulk refresh", async ({
  request,
}) => {
  const details = card(`${prefix}-dictionary-new`);
  const response = await request.post("/api/vocabulary/search", {
    data: { query: details.french, provider: "manual", saveWord: details },
  });
  expect(response.ok(), await response.text()).toBe(true);
  const result = await response.json();
  ids.push(result.word.id);
  const saved = await db.vocabularyItem.findUniqueOrThrow({
    where: { id: result.word.id },
  });
  expect(saved.cardContentVersion).toBe(CARD_CONTENT_VERSION);
  const job = await createCardJob("update", "manual");
  jobs.push(job.id);
  expect(
    JSON.parse(job.questionsJson).some(
      (entry: { id: string }) => entry.id === saved.id,
    ),
  ).toBe(false);
});

test("legacy refresh requests missing relations only and keeps definitions and practice", async () => {
  const original = card(`${prefix}-legacy-upgrade`);
  const legacy = {
    ...original,
    synonyms: [],
    synonymsNote: "",
    antonyms: [],
    antonymsNote: "",
  };
  const word = await saved(original.french, legacy);
  const draft = await db.practiceSession.create({
    data: {
      kind: "vocabulary_update_job",
      status: "paused",
      questionsJson: JSON.stringify([{ id: word.id, state: "pending" }]),
      metaJson: JSON.stringify({
        mode: "update",
        cursor: 0,
        provider: "gemini",
      }),
    },
  });
  jobs.push(draft.id);
  let calls = 0;
  const result = await advanceCardJob(
    draft.id,
    "gemini",
    undefined,
    async () => {
      calls++;
      return JSON.stringify({
        synonyms: original.synonyms,
        synonymsNote: "",
        antonyms: [],
        antonymsNote: original.antonymsNote,
      });
    },
  );
  expect(result.ready).toBe(true);
  expect(calls).toBe(1);
  const updated = await db.vocabularyItem.findUniqueOrThrow({
    where: { id: word.id },
  });
  const content = JSON.parse(updated.detailsJson!);
  expect(content.definitionFrench).toBe(original.definitionFrench);
  expect(content.examples).toEqual(original.examples);
  expect(content.exercise).toEqual(original.exercise);
  expect(updated.cardContentVersion).toBe(CARD_CONTENT_VERSION);
  expect(updated.notes).toBe("My personal note");
});
