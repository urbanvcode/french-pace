import { test, expect } from "@playwright/test";

test("themes are opt-in and disabling them removes the topic from generation", async ({
  page,
}) => {
  await page.goto("/writing");
  await page
    .getByRole("button", { name: "Créer une leçon", exact: true })
    .first()
    .click();
  const dialog = page.getByRole("dialog");
  for (const skill of ["reading", "writing", "speaking", "listening"]) {
    await page.evaluate(
      (skill) =>
        window.dispatchEvent(
          new CustomEvent("frenchprep:create-lesson", {
            detail: {
              skill,
              exam: "tcf",
              step: 2,
              origin: skill === "listening" ? "planner" : undefined,
            },
          }),
        ),
      skill,
    );
    await expect(
      dialog.getByRole("checkbox", { name: /Choisir un thème/ }),
    ).not.toBeChecked();
    await expect(dialog.locator(".theme-studio")).toHaveCount(0);
    await expect(
      dialog.getByRole("button", { name: "Continuer", exact: true }),
    ).toBeEnabled();
  }
  let body: any;
  await page.route("**/api/writing/generate", (route) => {
    body = route.request().postDataJSON();
    return route.fulfill({ json: { prompt: "Test prompt" } });
  });
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent("frenchprep:create-lesson", {
        detail: { skill: "writing", exam: "tcf", step: 2 },
      }),
    ),
  );
  await dialog
    .getByText("Choisir un thème · facultatif", { exact: true })
    .click();
  await dialog
    .getByLabel("Thème ou objectif personnalisé")
    .fill("La restauration des orgues");
  await dialog
    .getByText("Choisir un thème · facultatif", { exact: true })
    .click();
  await dialog.getByRole("button", { name: "Continuer", exact: true }).click();
  await expect(
    dialog.getByText("Sujet surprise · inventé librement à chaque création", {
      exact: true,
    }),
  ).toBeVisible();
  await dialog
    .getByRole("button", { name: "Créer la leçon", exact: true })
    .click();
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
