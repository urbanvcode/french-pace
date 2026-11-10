import { test, expect, type Page } from "./fixtures";

/**
 * A finished job's mark (12.18, the user's choice): a light glass circle with the tick in the flag
 * colours, in the bottom row and in « Vos générations », Historique. TickBloom plays once as the job
 * finishes in the drawn look; the colourful set keeps Goutte. No charcoal disc, no green, and
 * nothing plays under reduced motion.
 */
const job = (status: string) => ({
  id: "done-job",
  label: "Le télétravail en France",
  status,
  createdAt: new Date().toISOString(),
  ...(status === "completed" ? { completedAt: new Date().toISOString() } : {}),
});

async function start(page: Page, theme: string, look: string) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(
    ([theme, look]) => {
      localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
      sessionStorage.removeItem("frenchprep:job-bar-open");
      localStorage.setItem("frenchprep:mark-look", look);
    },
    [theme, look],
  );
  let status = "processing";
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({ json: { jobs: [job(status)], words: [], settings: { paused: false, autoClose: false } } }),
  );
  await page.goto("/vocabulary");
  await expect(page.locator(".ai-job-bar")).toBeVisible({ timeout: 8000 });
  return () => {
    status = "completed";
    return page.evaluate(() => window.dispatchEvent(new Event("frenchprep:word-queued")));
  };
}

/** The finished mark's look: its fill, its edge and the tick's gradient colours. */
const look = (page: Page, scope: string) =>
  page.locator(`${scope} [data-job-mark="done"]`).first().evaluate((mark) => {
    const style = getComputedStyle(mark);
    const stops = [...mark.querySelectorAll("stop")].map((stop) => getComputedStyle(stop).stopColor);
    return { fill: style.backgroundColor, shadow: style.boxShadow, stops };
  });

const green = (colour: string) => {
  const [r, g, b] = colour.match(/\d+(\.\d+)?/g)!.map(Number);
  return g > r + 30 && g > b + 30;
};

for (const theme of ["light", "dark"])
  test(`drawn look, ${theme}: the finished mark is glass with a flag tick, and blooms once`, async ({ page }) => {
    const finish = await start(page, theme, "drawn");
    const bar = ".ai-job-bar";
    await finish();
    await expect(page.locator(`${bar} [data-job-mark="done"]`)).toBeVisible({ timeout: 8000 });
    await expect(page.locator(`${bar} [data-moment="tick"]`)).toHaveCount(1);
    const seen = await look(page, bar);
    const action = await page.evaluate(() => {
      const probe = document.createElement("i");
      probe.style.background = "var(--action)";
      document.body.append(probe);
      const colour = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return colour;
    });
    expect(seen.fill, "no charcoal disc").not.toBe(action);
    expect(seen.shadow, "a glass edge").not.toBe("none");
    expect(seen.stops.length).toBe(2);
    expect(seen.stops.some(green), "no green").toBe(false);
    // The bloom is gone once played.
    await expect(page.locator(`${bar} [data-moment="tick"]`)).toHaveCount(0, { timeout: 4000 });

    // Historique: the same mark on the finished row.
    await page.locator(bar).getByRole("button", { name: "Afficher la file" }).click();
    await page.getByRole("tab", { name: "Historique" }).click();
    const history = "[data-job='done-job']";
    await expect(page.locator(`${history} [data-job-mark="done"]`)).toBeVisible();
    const row = await look(page, history);
    expect(row.fill).toBe(seen.fill);
    expect(row.stops.some(green)).toBe(false);
  });

test("colourful set: Goutte plays as the job finishes, no bloom", async ({ page }) => {
  const finish = await start(page, "light", "lottie");
  await finish();
  await expect(page.locator('.ai-job-bar [data-job-mark="done"][data-look="lottie"]')).toBeVisible({ timeout: 8000 });
  await expect(page.locator(".ai-job-bar [data-moment='tick']")).toHaveCount(0);
});

test("reduced motion: the finished mark rests without a bloom", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const finish = await start(page, "light", "drawn");
  await finish();
  await expect(page.locator('.ai-job-bar [data-job-mark="done"]')).toBeVisible({ timeout: 8000 });
  await page.waitForTimeout(300);
  await expect(page.locator(".ai-job-bar [data-moment='tick']")).toHaveCount(0);
});
