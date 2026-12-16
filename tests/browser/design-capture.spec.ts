// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "./fixtures";

/**
 * Before/after evidence for design-system chunks (9.1a onwards). It only runs when
 * FRENCHPREP_DESIGN_CAPTURE_DIR is set, and writes outside the repository:
 *   <dir>/<screen>-<theme>.png    full-page screenshot
 *   <dir>/<screen>-<theme>.json   root custom properties and computed paint of every element
 *   <dir>/root-<theme>-<accent>.json   root custom properties per accent palette
 * Run it through the isolated runner on each version of the code, then compare the folders:
 *   node scripts/run-isolated-tests.mjs browser tests/browser/design-capture.spec.ts
 */
const dir = process.env.FRENCHPREP_DESIGN_CAPTURE_DIR;

const screens = [
  ["dashboard", "/", ".home-dashboard"],
  ["planifier", "/schedule", "main h1"],
  ["vocabulary", "/vocabulary", ".vocabulary-workspace"],
  ["settings", "/settings", "main h1"],
  ["grammar-lesson", "/grammar/cmuwnfb38003hk6v4613atx3j", "#regle"],
  ["activities", "/flashcards", "main h1"],
  ["speaking", "/speaking", "main h1"],
] as const;

const paintProps = [
  "color",
  "background-color",
  "background-image",
  "border-top-color",
  "border-right-color",
  "border-bottom-color",
  "border-left-color",
  "outline-color",
  "box-shadow",
  "text-shadow",
  "backdrop-filter",
  "filter",
  "opacity",
  "fill",
  "stroke",
  "border-top-left-radius",
  "font-size",
  "font-weight",
  "transition-duration",
  "accent-color",
  "caret-color",
];

async function setAppearance(page: Page, theme: string, accent: string) {
  await page.addInitScript(
    ([theme, accent]) => {
      localStorage.setItem(
        "frenchprep:appearance",
        JSON.stringify({ theme, accent }),
      );
      localStorage.setItem("grammar-lesson-view", "full");
    },
    [theme, accent],
  );
}

const rootVariables = (page: Page) =>
  page.evaluate(() => {
    const html = document.documentElement;
    const style = getComputedStyle(html);
    const out: Record<string, string> = {};
    for (const [name] of html.computedStyleMap()) {
      if (name.startsWith("--"))
        out[name] = style.getPropertyValue(name).replace(/\s+/g, " ").trim();
    }
    return out;
  });

test.describe("design capture", () => {
  test.skip(!dir, "Set FRENCHPREP_DESIGN_CAPTURE_DIR to capture");

  test.beforeEach(async ({ page }) => {
    expect(process.env.FRENCHPREP_TEST_DATABASE_URL).toBeTruthy();
    expect(process.env.FRENCHPREP_BLOCK_AI).toBe("1");
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.clock.setFixedTime(new Date("2026-11-05T10:00:00"));
    await page.route("**/api/ai/queue", (route) =>
      route.fulfill({
        json: {
          jobs: [],
          words: [],
          settings: { paused: false, autoClose: true },
        },
      }),
    );
  });

  for (const theme of ["light", "dark"] as const) {
    for (const [name, url, ready] of screens) {
      test(`${name} ${theme}`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: theme });
        await setAppearance(page, theme, "green");
        await page.goto(url);
        await expect(page.locator(ready).first()).toBeVisible();
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await page.evaluate(() => document.fonts.ready);
        await page.mouse.move(0, 0);
        await page.waitForLoadState("networkidle").catch(() => {});
        await page.waitForTimeout(1500);
        const elements = await page.evaluate((props) => {
          const read = (style: CSSStyleDeclaration) =>
            props.map((p) => style.getPropertyValue(p)).join("|");
          return [...document.querySelectorAll("body, body *")]
            .filter(
              (el) => !["SCRIPT", "STYLE", "NOSCRIPT"].includes(el.tagName),
            )
            .map((el) => {
              const tag = el.tagName.toLowerCase();
              const before = getComputedStyle(el, "::before");
              const after = getComputedStyle(el, "::after");
              return [
                tag,
                read(getComputedStyle(el)),
                before.content === "none" ? "" : read(before),
                after.content === "none" ? "" : read(after),
              ];
            });
        }, paintProps);
        fs.mkdirSync(dir!, { recursive: true });
        fs.writeFileSync(
          path.join(dir!, `${name}-${theme}.json`),
          JSON.stringify({
            root: await rootVariables(page),
            props: paintProps,
            elements,
          }),
        );
        await page.screenshot({
          path: path.join(dir!, `${name}-${theme}.png`),
          fullPage: true,
          animations: "disabled",
        });
      });
    }

    for (const accent of ["green", "blue", "violet", "terracotta"]) {
      test(`root variables ${theme} ${accent}`, async ({ page }) => {
        await setAppearance(page, theme, accent);
        await page.goto("/settings");
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await expect(page.locator("html")).toHaveAttribute(
          "data-accent",
          accent,
        );
        fs.mkdirSync(dir!, { recursive: true });
        fs.writeFileSync(
          path.join(dir!, `root-${theme}-${accent}.json`),
          JSON.stringify(await rootVariables(page)),
        );
      });
    }
  }
});
