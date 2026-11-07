import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "./fixtures";
import { measureTextContrast } from "./text-contrast";

/**
 * The shared wash and glass, the design standard from the home page, on the design system's sample
 * so no screen is needed. A skill's identity and the app-wide setting work through tokens, nothing
 * moves while idle, and every competence stays readable and away from green.
 * FRENCHPREP_WASH_REPORT=<file> and FRENCHPREP_WASH_SHOTS=<dir> write the measures and the shots.
 */
const skills = ["listening", "speaking", "reading", "writing", "grammar", "vocabulary"];
const themes = ["light", "dark"];

async function open(page: Page, url: string, theme = "light", pageGlass = true, width = 1440) {
  await page.setViewportSize({ width, height: 900 });
  await page.addInitScript(
    ([theme, pageGlass]) =>
      localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green", pageGlass })),
    [theme, pageGlass] as const,
  );
  await page.goto(url);
  await expect(page.locator("html")).toHaveAttribute("data-theme", String(theme));
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: "[data-tutor-launcher] { display: none !important; }" });
  await page.waitForTimeout(500);
}

const blobs = (page: Page, scope = ".page-wash") =>
  page.locator(`${scope} i`).evaluateAll((all) => all.map((el) => getComputedStyle(el).backgroundColor));
const colourOf = (page: Page, token: string) =>
  page.evaluate((token) => {
    const probe = document.createElement("i");
    probe.style.background = `var(${token})`;
    document.body.append(probe);
    const colour = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return colour;
  }, token);

function hue([r, g, b]: number[]) {
  const [red, green, blue] = [r / 255, g / 255, b / 255];
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const delta = max - min;
  const saturation = max ? delta / max : 0;
  if (!delta) return { hue: 0, saturation };
  const part =
    max === red ? ((green - blue) / delta) % 6 : max === green ? (blue - red) / delta + 2 : (red - green) / delta + 4;
  return { hue: Math.round((part * 60 + 360) % 360), saturation: +saturation.toFixed(3) };
}

function save(name: string, value: unknown) {
  const file = process.env.FRENCHPREP_WASH_REPORT;
  if (!file) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const known = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  known[name] = value;
  fs.writeFileSync(file, JSON.stringify(known, null, 2));
}

test("one prop gives a screen its competence's colour; no prop keeps the flag wash", async ({ page }) => {
  await open(page, "/design/wash?skill=listening");
  expect((await blobs(page))[0]).toBe(await colourOf(page, "--skill-listening"));
  await page.goto("/design/wash?skill=writing");
  expect((await blobs(page))[0]).toBe(await colourOf(page, "--skill-writing"));
  await page.goto("/");
  expect((await blobs(page))[0]).toBe(await colourOf(page, "--aura-sky"));
  expect((await blobs(page))[1]).toBe(await colourOf(page, "--aura-rose"));
});

test("a changed token changes the wash, so an identity needs no styling of its own", async ({ page }) => {
  await open(page, "/");
  await page.addStyleTag({ content: ":root { --aura-sky: rgb(1, 2, 3); }" });
  expect((await blobs(page))[0]).toBe("rgb(1, 2, 3)");
  await page.addStyleTag({ content: ".page-wash { --wash-a: rgb(4, 5, 6); }" });
  expect((await blobs(page))[0]).toBe("rgb(4, 5, 6)");
});

test("the setting turns any screen's wash and panels into white cards, with no code in the screen", async ({
  page,
}) => {
  await open(page, "/design/wash?skill=reading", "light", true);
  const panel = page.locator("[data-wash-sample] .material-panel");
  await expect(page.locator(".page-wash")).toBeVisible();
  expect(await panel.evaluate((el) => getComputedStyle(el).backdropFilter)).toContain("blur");
  await page.addInitScript(() =>
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: "light", accent: "green", pageGlass: false })),
  );
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-page-glass", "off");
  await expect(page.locator(".page-wash")).toBeHidden();
  expect(await panel.evaluate((el) => getComputedStyle(el).backdropFilter)).toBe("none");
  expect(await panel.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(255, 255, 255)");
});

for (const url of ["/", "/design/wash?skill=grammar"])
  test(`nothing in the wash animates while idle: ${url}`, async ({ page }) => {
    await open(page, url);
    await page.waitForTimeout(1500);
    expect(
      await page.locator(".page-wash").evaluate((el) => el.getAnimations({ subtree: true }).length),
    ).toBe(0);
  });

for (const theme of themes)
  test(`every competence's wash, in the sample and as a page: ${theme}`, async ({ page }) => {
    test.setTimeout(120_000);
    await open(page, "/design/wash", theme);
    const shots = process.env.FRENCHPREP_WASH_SHOTS;
    if (shots) {
      fs.mkdirSync(shots, { recursive: true });
      await page.screenshot({ path: path.join(shots, `wash-all-${theme}.png`), fullPage: true, animations: "disabled" });
    }
    for (const skill of skills) {
      await page.goto(`/design/wash?skill=${skill}`);
      await page.waitForTimeout(400);
      const asIs = await measureTextContrast(page, ["[data-wash-sample]", ".topbar", ".footer"]);
      // The wash at its strongest, over the whole window, wherever text may fall.
      await page.addStyleTag({
        content: `.page-wash i { display: none !important; } .page-wash { background: color-mix(in srgb, var(--skill-${skill}) calc(var(--wash-skill-share) * 100%), var(--surface-page)) !important; }`,
      });
      await page.waitForTimeout(120);
      const strongest = await measureTextContrast(page, ["[data-wash-sample]", ".topbar", ".footer"]);
      const pixel = await page.evaluate(
        async (shot) => {
          const image = new Image();
          image.src = `data:image/png;base64,${shot}`;
          await image.decode();
          const canvas = document.createElement("canvas");
          canvas.width = image.width;
          canvas.height = image.height;
          const context = canvas.getContext("2d")!;
          context.drawImage(image, 0, 0);
          return [...context.getImageData(image.width - 40, image.height - 40, 1, 1).data].slice(0, 3);
        },
        (await page.screenshot({ animations: "disabled" })).toString("base64"),
      );
      const shade = hue(pixel);
      const lowest = (list: typeof asIs) => Math.min(...list.map((reading) => reading.ratio));
      save(`${theme} ${skill}`, {
        lowestAsIs: lowest(asIs),
        lowestStrongest: lowest(strongest),
        washPixel: pixel,
        ...shade,
      });
      expect(asIs.filter((reading) => reading.ratio < reading.needs), `${skill} ${theme} as it is`).toEqual([]);
      expect(strongest.filter((reading) => reading.ratio < reading.needs), `${skill} ${theme} at its strongest`).toEqual([]);
      // Green is for right answers. No wash may read as green.
      expect(shade.hue >= 80 && shade.hue <= 170 && shade.saturation > 0.08, `${skill} ${theme} hue ${shade.hue}`).toBe(false);
    }
  });
