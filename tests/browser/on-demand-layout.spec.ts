// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";

for (const viewport of [
  { width: 1280, height: 768 },
  { width: 390, height: 844 },
]) {
  test(`activity creation fits both steps and preserves choices at ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.route("**/api/providers", (route) =>
      route.fulfill({ json: [{ id: "gemini", configured: true }] }),
    );
    let submitted: Record<string, unknown> | undefined;
    await page.route("**/api/scheduled-activities/on-demand", (route) => {
      submitted = route.request().postDataJSON();
      return route.fulfill({
        status: 400,
        json: { error: "Test : aucune activité créée." },
      });
    });
    await page.goto("/flashcards?tab=activities");
    await page
      .getByRole("button", {
        name: "Créer une activité pour aujourd’hui",
        exact: true,
      })
      .click();
    const dialog = page.getByRole("dialog", {
      name: "Une activité pour aujourd’hui",
    });
    const fits = async () => {
      await expect
        .poll(() =>
          // 12.15: the creator is the shared Dialog; its body is the region that scrolls. On a desktop
          // both steps fit without it; on a phone the body scrolls (the old frame scrolled there too,
          // as a whole), and nothing runs sideways.
          dialog.evaluate((el, desktop) => {
            const body = el.querySelector("[role=region]")!;
            return (!desktop || body.scrollHeight <= body.clientHeight + 1) && el.scrollWidth <= el.clientWidth && body.scrollWidth <= body.clientWidth;
          }, viewport.width > 700),
        )
        .toBe(true);
    };
    for (const skill of [
      "Grammaire",
      "Vocabulaire",
      "Lecture",
      "Écriture",
      "Écoute",
    ]) {
      await dialog
        .getByRole("button", { name: new RegExp(`^${skill}`) })
        .click();
      await fits();
      await dialog
        .getByRole("button", { name: "Continuer", exact: true })
        .click();
      const recap = dialog.getByRole("region", {
        name: "Vos choix de l’étape 1",
      });
      await expect(recap).toContainText(skill);
      const formats: Record<string, string> = {
        Grammaire: "Quiz ciblé",
        Vocabulaire: "Quiz ciblé",
        Lecture: "Deux textes et quiz",
        Écriture: "TCF Canada · Tâche 1 · Message",
        Écoute: "Conversation",
      };
      await expect(recap).toContainText(formats[skill]);
      if (skill === "Écoute")
        await expect(recap).toContainText("Repérer les informations");
      await fits();
      await recap
        .getByRole("button", { name: "Modifier", exact: true })
        .click();
    }
    const selected = dialog.getByRole("button", { name: /^Conversation/ });
    // No separate tick badge; the user asked (10 Nov) for the chosen option's circle to hold a check.
    await expect(selected.locator("svg.lucide-check")).toHaveCount(0);
    await expect(selected.locator("svg.lucide-circle-check")).toHaveCount(1);
    await expect(selected).not.toHaveCSS(
      "background-color",
      "rgba(0, 0, 0, 0)",
    );
    await expect(selected).toHaveAttribute("aria-pressed", "true");
    await dialog
      .getByRole("button", { name: "Continuer", exact: true })
      .click();
    await fits();
    await expect(
      dialog.getByRole("group", { name: "Compétence", exact: true }),
    ).toBeHidden();
    await dialog
      .getByRole("textbox", { name: "Sujet ou notion" })
      .fill("Le logement");
    await dialog
      .getByRole("group", { name: "Niveau", exact: true })
      .getByRole("button", { name: "C1", exact: true })
      .click();
    await dialog.getByRole("button", { name: "30 min", exact: true }).click();
    await dialog.getByRole("button", { name: "Retour", exact: true }).click();
    await expect(selected).toHaveAttribute("aria-pressed", "true");
    await dialog
      .getByRole("button", { name: "Continuer", exact: true })
      .click();
    await expect(
      dialog.getByRole("textbox", { name: "Sujet ou notion" }),
    ).toHaveValue("Le logement");
    await dialog
      .getByRole("button", { name: "Créer et commencer", exact: true })
      .click();
    await expect(
      dialog.getByText("Test : aucune activité créée."),
    ).toBeVisible();
    expect(submitted).toMatchObject({
      skill: "listening",
      level: "C1",
      minutes: 30,
      topic: "Le logement",
    });
  });
}
