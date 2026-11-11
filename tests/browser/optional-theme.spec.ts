import { test, expect } from "./fixtures";

test("themes are opt-in and choosing « Surprise » again removes the topic from generation", async ({
  page,
}) => {
  await page.goto("/writing");
  const dialog = page.getByRole("dialog");
  const question = dialog.locator("[data-question] h3").last();
  const open = async (detail: Record<string, unknown>) => {
    // The page may still be hydrating: send the request again until the creator hears it.
    await expect(async () => {
      await page.evaluate((d) => window.dispatchEvent(new CustomEvent("frenchprep:create-lesson", { detail: d })), detail);
      await expect(dialog.locator("[data-question]").last()).toBeVisible({ timeout: 1500 });
    }).toPass({ timeout: 20000 });
  };
  const toRecap = async () => {
    const recap = dialog.getByRole("list", { name: "Résumé de vos choix" });
    for (let i = 0; i < 8 && !(await recap.isVisible()); i++) {
      await dialog.getByRole("button", { name: "Continuer", exact: true }).click();
      await page.waitForTimeout(450);
    }
    return recap;
  };
  // 12.1: the theme is a question of its own, and its answer starts as « Surprise ».
  for (const skill of ["reading", "writing", "speaking", "listening"]) {
    await open({ skill, exam: "tcf", step: 2, origin: skill === "listening" ? "planner" : undefined });
    const recap = await toRecap();
    await expect(recap.locator("li").filter({ hasText: "Thème" })).toContainText("Surprise");
    await expect(dialog.getByRole("button", { name: "Créer la séance", exact: true })).toBeEnabled();
  }
  let body: any;
  await page.route("**/api/writing/generate", (route) => {
    body = route.request().postDataJSON();
    return route.fulfill({ json: { prompt: "Test prompt" } });
  });
  await open({ skill: "writing", exam: "tcf", step: 2 });
  for (let i = 0; i < 6 && (await question.textContent()) !== "Un thème en tête ?"; i++) {
    await dialog.getByRole("button", { name: "Continuer", exact: true }).click();
    await page.waitForTimeout(450);
  }
  await dialog.getByLabel("Votre thème").fill("La restauration des orgues");
  await expect(dialog.getByRole("button", { name: /^Surprise/ })).toHaveAttribute("aria-pressed", "false");
  await dialog.getByRole("button", { name: /^Surprise/ }).click();
  const recap = await toRecap();
  await expect(recap.locator("li").filter({ hasText: "Thème" })).toContainText("Surprise");
  await dialog.getByRole("button", { name: "Créer la séance", exact: true }).click();
  await expect.poll(() => body?.theme).toBe("");
});

test("manual generation requests invent topics outside the preset catalogue", async ({
  request,
}) => {
  for (const [url, body] of [
    ["/api/reading/generate", { exam: "tcf", level: "B1", length: "standard" }],
    ["/api/writing/generate", { exam: "tcf", level: "B1", task: "task1" }],
    ["/api/speaking/generate", { exam: "tcf", level: "B1", task: "task2" }],
  ] as const) {
    const response = await request.post(url, {
      data: { ...body, theme: "", provider: "manual" },
    });
    expect(response.ok()).toBe(true);
    const first = await response.json();
    expect(first.prompt).toContain("Aucun thème imposé");
    expect(first.prompt).toContain("Ne sélectionne pas dans un catalogue");
    const second = await request.post(url, {
      data: { ...body, provider: "manual" },
    });
    expect(second.ok()).toBe(true);
    expect((await second.json()).prompt).not.toBe(first.prompt);
  }
});

test("vocabulary series also default to unrestricted invention", async ({
  page,
}) => {
  let body: any;
  await page.route("**/api/vocabulary/daily", (route) => {
    body = route.request().postDataJSON();
    return route.fulfill({ json: { prompt: "Test vocabulary prompt" } });
  });
  await page.goto("/vocabulary?mode=daily");
  const checkbox = page.getByRole("checkbox", { name: /Choisir un thème/ });
  await expect(checkbox).not.toBeChecked();
  await expect(page.locator("#series-theme")).toHaveCount(0);
  await page.locator(".series-generate-button").click();
  await expect.poll(() => body?.theme).toBe("");
});
