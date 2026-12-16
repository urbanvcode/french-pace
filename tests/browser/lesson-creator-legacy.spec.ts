// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";

// Chunk 6.7: the creator's three routes on the real server with their flags where they are (legacy).
// A manual exchange has no model to call, so it runs here: the prompt comes back, a pasted reply is
// saved, and the saved lesson opens in its own screen.
const post = (request: import("@playwright/test").APIRequestContext, path: string, data: object) => request.post(path, { data });

test("the three creator routes still answer a manual exchange with their prompt", async ({ request }) => {
  const reading = await post(request, "/api/reading/generate", { level: "B1", exam: "tcf", length: "standard", provider: "manual" });
  expect(((await reading.json()) as { prompt: string }).prompt).toMatch(/Tu es concepteur de compréhension écrite/);
  const writing = await post(request, "/api/writing/generate", { exam: "tcf", task: "task2", level: "B1", provider: "manual" });
  expect(((await writing.json()) as { prompt: string }).prompt).toMatch(/Crée UN nouvel exercice d'expression écrite/);
  const speaking = await post(request, "/api/speaking/generate", { exam: "tcf", task: "task2", level: "B1", provider: "manual" });
  expect(((await speaking.json()) as { prompt: string }).prompt).toMatch(/Après avoir rédigé le titre et le scénario/);
});

test("a pasted writing reply is saved and opens in the writing screen", async ({ request, page }) => {
  const reply = {
    titleFrench: "Une lettre à la mairie pour la piste cyclable",
    titleEnglish: "A letter to the town hall",
    instructionsFrench: "Écrivez une lettre à la mairie pour demander une piste cyclable le long de votre rue. Rédigez un message de 120 à 150 mots.",
    instructionsEnglish: "Write a letter to the town hall asking for a bike lane along your street.",
    level: "B1",
    tags: ["ville"],
    suggestedWords: 135,
  };
  const saved = await post(request, "/api/writing/generate", { exam: "tcf", task: "task2", level: "B1", provider: "manual", response: JSON.stringify(reply) });
  const { id } = (await saved.json()) as { id: string };
  expect(id).toBeTruthy();
  await page.goto(`/writing?prompt=${id}`);
  await expect(page.locator("main").first()).toContainText(reply.titleFrench);
  await expect(page.getByText("120–150 mots").first()).toBeVisible();
});

test("a pasted speaking reply is saved with the exam's times and opens in the speaking screen", async ({ request, page }) => {
  const reply = {
    title: "Réserver un hébergement pour le week-end",
    scenario: "Vous appelez une auberge pour réserver une chambre pour deux nuits. Vous demandez le prix, les repas et l’heure d’arrivée.",
    level: "B1",
    prepMinutes: 7,
    speakMinutes: 7,
    tips: ["Soyez précis", "Posez des questions courtes", "Remerciez à la fin"],
    continuationTopics: ["Demander le prix des repas", "Demander l’heure d’arrivée", "Demander s’il y a un parking"],
    coachActions: Array.from({ length: 5 }, (_, at) => ({ label: `Action ${at + 1}`, intent: `Une intention numéro ${at + 1}` })),
    responseStructure: [],
    tags: ["voyage"],
    openingLine: "Auberge du Lac, bonjour, que puis-je faire pour vous ?",
    openingSuggestions: Array.from({ length: 3 }, (_, at) => ({ french: `Bonjour, je voudrais réserver une chambre numéro ${at + 1}.`, english: `Hello, I would like to book room ${at + 1}.`, tags: ["question_precise"] })),
  };
  const saved = await post(request, "/api/speaking/generate", { exam: "tef", task: "sectionA", level: "B1", provider: "manual", response: JSON.stringify(reply) });
  const body = (await saved.json()) as { id: string; prompt: { prepMinutes: number; speakMinutes: number } };
  expect(body.prompt.prepMinutes).toBe(0);
  expect(body.prompt.speakMinutes).toBe(5);
  await page.goto(`/speaking?mode=lesson&promptId=${body.id}`);
  await expect(page.locator("main").last()).toContainText(reply.title);
});
