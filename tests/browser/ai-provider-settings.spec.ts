import { test, expect } from "@playwright/test";

const statuses = [
  { id: "manual", configured: true },
  { id: "codex-cli", configured: true },
  { id: "gemini-cli", configured: true },
  { id: "gemini", configured: true },
  ...["anthropic", "openai", "openrouter"].map((id) => ({
    id,
    configured: false,
  })),
];

for (const choice of [
  { id: "codex-cli", label: "Compte ChatGPT · Codex CLI" },
  { id: "gemini-cli", label: "Compte Google · Gemini CLI" },
]) {
  test(`${choice.id} stays selected across refreshes, visits and temporary unavailability`, async ({
    page,
  }) => {
    let available = true;
    await page.route("**/api/providers", (route) =>
      route.fulfill({
        json: statuses.map((item) =>
          item.id === choice.id ? { ...item, configured: available } : item,
        ),
      }),
    );
    await page.goto("/settings?tab=ai");
    const section = page.getByRole("region", {
      name: "Connexion IA par défaut",
    });
    const selected = section.getByRole("button", {
      name: choice.label,
      exact: true,
    });
    await selected.click();
    await expect(selected).toHaveAttribute("aria-pressed", "true");
    expect(
      await page.evaluate(() => localStorage.getItem("frenchprep:ai-provider")),
    ).toBe(choice.id);
    await page.reload();
    await expect(selected).toHaveAttribute("aria-pressed", "true");
    await page.goto("/settings?tab=appearance");
    await page.goto("/settings?tab=ai");
    await expect(selected).toHaveAttribute("aria-pressed", "true");
    available = false;
    await page.reload();
    await expect(selected).toHaveAttribute("aria-pressed", "true");
    await expect(selected).toContainText("À configurer");
    await expect(
      section.getByRole("button", { name: "Gemini · Google API", exact: true }),
    ).toHaveAttribute("aria-pressed", "false");
    await page.screenshot({
      path: test.info().outputPath(`${choice.id}-desktop.png`),
      fullPage: true,
    });
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: test.info().outputPath(`${choice.id}-mobile.png`),
      fullPage: true,
    });
  });
}

test("an explicit connection change synchronizes to another open tab", async ({
  page,
  context,
}) => {
  await context.route("**/api/providers", (route) =>
    route.fulfill({ json: statuses }),
  );
  await page.goto("/settings?tab=ai");
  const other = await context.newPage();
  await other.goto("/settings?tab=ai");
  const name = "Compte ChatGPT · Codex CLI";
  await page.getByRole("button", { name, exact: true }).click();
  await expect(
    other.getByRole("button", { name, exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await other
    .getByRole("button", { name: "Compte Google · Gemini CLI", exact: true })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Compte Google · Gemini CLI",
      exact: true,
    }),
  ).toHaveAttribute("aria-pressed", "true");
});
