// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, whenHydrated, type Page } from "./fixtures";
import { openAtelier } from "./atelier-page";

/** What the learner writes survives a reload (the user, 21 Dec 2026: « when i refreshed i lost my progress »). No AI. */
const point = (id: string) => ({ id, point: "p0", text: "Et ensuite ?", moves: [{ kind: "choice", ask: "Que dites-vous ?", options: ["Oui.", "Non."] }] });
const open = async (page: Page, saves: string[], fail = false) => {
  await openAtelier(page, {
    skill: "vocabulary",
    exercise: { play: { start: "Obtenir une place.", steps: [point("p1")] } },
    answered: ["p1.0", "u1.0", "u2.0"],
    onProduction: (text) => {
      saves.push(text);
      return !fail;
    },
  });
  await page.getByRole("button", { name: "Passer à l’écriture" }).click();
};
const paper = (page: Page) => page.getByRole("textbox", { name: "Vos phrases" });

test("the workshop's writing saves by itself, with the activity", async ({ page }) => {
  const saves: string[] = [];
  await open(page, saves);
  await whenHydrated(paper(page));
  await paper(page).pressSequentially("Je veux postuler", { delay: 20 });
  await expect(page.getByText("Enregistrement…")).toBeVisible();
  await expect(page.getByText("Enregistré", { exact: true })).toBeVisible();
  // One save for the pause, not one per letter; the cursor never left the page.
  expect(saves).toEqual(["Je veux postuler"]);
  await expect(paper(page)).toBeFocused();
});

test("text typed just before a reload comes back, even when it could not be saved", async ({ page }) => {
  const saves: string[] = [];
  await open(page, saves, true);
  await whenHydrated(paper(page));
  await paper(page).fill("Je cherche une formation en gestion.");
  // At once: before the save even starts.
  await page.reload();
  await page.getByRole("button", { name: "Passer à l’écriture" }).click();
  await expect(paper(page)).toHaveValue("Je cherche une formation en gestion.");
  await expect(page.getByText("Non enregistré, gardé ici")).toBeVisible();
});

test("the tutor's box keeps what was being written", async ({ page }) => {
  await page.goto("/tutor");
  const box = page.getByRole("textbox", { name: "Votre message au tuteur" });
  await whenHydrated(box);
  await box.fill("Pourquoi dit-on « postuler à » ?");
  await page.reload();
  await expect(box).toHaveValue("Pourquoi dit-on « postuler à » ?");
  await box.fill("");
  await page.reload();
  await expect(box).toHaveValue("");
});
