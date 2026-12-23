// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, whenHydrated } from "./fixtures";

/** What the learner writes survives a reload (the user, 21 Dec 2026). A workshop's sentences are in atelier-workshop.spec.ts. No AI. */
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
