// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/* eslint-disable @typescript-eslint/no-explicit-any */
import samples from "../../src/app/design/quiz/formats/format-samples.json";
import { rightTiles } from "../../src/app/design/quiz/formats/right-tiles";
import { expect, type Page } from "./fixtures";

/**
 * Shared by the 10.3 browser specs: open /design/quiz/formats, and make each format's moves by the
 * names a learner sees, from the real stored samples.
 */
export const sample = (key: string): Record<string, any> => {
  const found = (samples as Record<string, any>[]).find((item) => item.key === key);
  if (!found) throw new Error(key);
  return found;
};

export async function open(page: Page, mode: string, only: string | string[] = "", extra = "", theme = "light", set = "all") {
  await page.addInitScript((theme) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
  }, theme);
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }),
  );
  const keys = Array.isArray(only) ? only.join(",") : only;
  await page.goto(`/design/quiz/formats?mode=${mode}&set=${set}${keys ? `&only=${keys}` : ""}${extra}`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: "[data-tutor-launcher] { display: none !important; }" });
  await expect(page.locator("[data-quiz-mode]")).not.toHaveAttribute("data-quiz-phase", "loading");
}
export const primary = (page: Page) => page.locator("[data-quiz-primary]");
export const feedback = (page: Page) => page.locator("[data-quiz-feedback]");
export const format = (page: Page, name: string) => page.locator(`[data-format="${name}"]`);

/** Press the primary button and wait for the correction. */
export async function check(page: Page) {
  await primary(page).click();
  await expect(feedback(page)).toBeVisible();
}

/** Moves each step to its place with the round buttons, by name. */
export async function arrangeOrder(page: Page, key: string, wrong = false) {
  const item = sample(key);
  const wanted: string[] = wrong ? [...item.task.correctOrder].reverse() : item.task.correctOrder;
  const texts = new Map<string, string>(item.task.items.map((entry: { id: string; text: string }) => [entry.id, entry.text]));
  for (let position = 0; position < wanted.length; position++) {
    const text = texts.get(wanted[position])!;
    for (let guard = 0; guard < 10; guard++) {
      const at = await page.locator("[data-step]").evaluateAll((rows, text) => rows.findIndex((row) => row.textContent!.includes(text)), text);
      if (at <= position) break;
      await page.getByRole("button", { name: `Monter l’étape ${at + 1}` }).click();
    }
  }
  // A reversed order of an already reversed list moves nothing: keep it as the answer.
  const keep = page.getByRole("button", { name: "Garder cet ordre" });
  if (await keep.count()) await keep.click();
}
export async function classifyAll(page: Page, key: string, wrong = false) {
  const item = sample(key);
  const labelOf = (id: string) => item.task.categories.find((category: { id: string }) => category.id === id).label as string;
  for (const entry of item.task.items as { id: string; text: string }[]) {
    const right: string = item.task.correctCategories[entry.id];
    const other = item.task.categories.find((category: { id: string }) => category.id !== right).id as string;
    await page
      .locator(`[data-statement="${entry.id}"]`)
      .getByRole("button", { name: labelOf(wrong ? other : right), exact: true })
      .click();
  }
}
export async function matchAll(page: Page, key: string, wrong = false) {
  const item = sample(key);
  const pairs = item.pairs as { left: string; right: string }[];
  for (const [index, pair] of pairs.entries()) {
    const right = wrong ? pairs[(index + 1) % pairs.length].right : pair.right;
    await page.locator(`[data-clue="${index + 1}"] button`).first().click();
    await page.getByRole("button", { name: new RegExp(`^Mot [A-H] : ${right.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`) }).click();
  }
}
export async function fillGaps(page: Page, key: string, wrong = false) {
  const item = sample(key);
  for (const gap of item.gaps as { id: string; options: string[]; correctIndex: number }[]) {
    const pick = wrong ? (gap.correctIndex + 1) % gap.options.length : gap.correctIndex;
    await page.locator("[data-gap-panel]").getByRole("radio").nth(pick).click();
  }
}
export async function buildSentence(page: Page, key: string, wrong = false) {
  const item = sample(key);
  const tokens = item.tokens as string[];
  const order = wrong ? tokens.map((_, index) => tokens.length - 1 - index) : rightTiles(tokens, item.expectedAnswer);
  for (const index of order) await page.locator(`[data-pool-index="${index}"]`).click();
}
export { rightTiles };
