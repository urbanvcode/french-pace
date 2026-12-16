// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";
import { db } from "../../src/lib/db";

// Chunk 7.5: what a learner reads when an uploaded audio has no transcript and nothing can
// listen to it. The isolated run blocks every model call, so the transcription can't succeed.


const wav = Buffer.alloc(16044);
wav.write("RIFF", 0);
wav.writeUInt32LE(wav.length - 8, 4);
wav.write("WAVE", 8);
wav.write("fmt ", 12);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20);
wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(8000, 24);
wav.writeUInt32LE(16000, 28);
wav.writeUInt16LE(2, 32);
wav.writeUInt16LE(16, 34);
wav.write("data", 36);
wav.writeUInt32LE(16000, 40);

test.afterAll(async () => {
  await db.lesson.deleteMany({ where: { title: "sans-texte.wav" } });
});

test("an uploaded audio with no transcript and no way to listen says so kindly, in French", async ({ page }) => {
  await page.goto("/listening");
  await expect(async () => {
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("frenchprep:create-lesson", { detail: { skill: "listening" } })));
    await expect(page.locator(".lesson-creator")).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 30000 });
  // 12.1: the course, « Votre document », then the audio file in the one field.
  await page.getByRole("button", { name: /^TCF Canada/ }).click();
  await page.getByRole("button", { name: /^Votre document/ }).click();
  await page.getByLabel("Fichier audio", { exact: true }).setInputFiles({ name: "sans-texte.wav", mimeType: "audio/wav", buffer: wav });
  const create = page.getByRole("button", { name: "Créer la séance", exact: true });
  // One field: the lesson opens first, and the same note is on its page, with the way to go on.
  for (let i = 0; i < 6 && !(await create.isVisible()); i++) {
    await page.getByRole("button", { name: "Continuer", exact: true }).click();
    await page.waitForTimeout(450);
  }
  await create.click();
  await page.waitForURL(/\/study\//, { timeout: 15000 });
  await expect(page.getByRole("heading", { name: "Cette leçon n’a pas encore de texte" })).toBeVisible({ timeout: 30000 });
  const note = page.getByText(/Collez le texte de la leçon/).first();
  await expect(note).toBeVisible();
  expect(await note.innerText()).not.toMatch(/Gemini|API|provider|connexion IA/i);
  await expect(page.getByLabel("Texte de la leçon")).toBeVisible();
});

