// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import { test, expect, type Page } from "./fixtures";

// Real computed values for tokens and materials. Never reads the study database.
const frozen: Record<string, Record<string, string>> = JSON.parse(
  fs.readFileSync("tests/fixtures/design-alias-values.json", "utf8"),
);

async function open(page: Page, theme: string, accent = "green") {
  await page.addInitScript(
    ([theme, accent]) => {
      localStorage.setItem(
        "frenchprep:appearance",
        JSON.stringify({ theme, accent }),
      );
    },
    [theme, accent],
  );
  await page.goto("/settings");
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
}

const computed = (page: Page, names: string[]) =>
  page.evaluate((names) => {
    const style = getComputedStyle(document.documentElement);
    return Object.fromEntries(
      names.map((name) => [
        name,
        style.getPropertyValue(name).replace(/\s+/g, " ").trim(),
      ]),
    );
  }, names);

// Serialised as color(srgb r g b / a) when the mix has transparency; alpha is what we assert on.
const alphaOf = (colour: string) => {
  const slash = colour.match(/\/\s*([\d.]+)\s*\)$/);
  if (slash) return Number(slash[1]);
  const rgba = colour.match(/^rgba\(.*,\s*([\d.]+)\)$/);
  return rgba ? Number(rgba[1]) : 1;
};

const material = (page: Page, className: string, frost: number | null) =>
  page.evaluate(
    ([className, frost]) => {
      const el = document.createElement("div");
      el.className = className as string;
      if (frost !== null) el.style.setProperty("--frost", String(frost));
      document.body.append(el);
      const style = getComputedStyle(el);
      const out = {
        background: style.backgroundColor,
        blur: style.backdropFilter,
        shadow: style.boxShadow,
      };
      el.remove();
      return out;
    },
    [className, frost] as const,
  );

test.beforeEach(() => {
  expect(process.env.FRENCHPREP_TEST_DATABASE_URL).toBeTruthy();
  expect(process.env.FRENCHPREP_BLOCK_AI).toBe("1");
});

for (const theme of ["light", "dark"] as const) {
  test(`aliased tokens compute to their exact old values in ${theme}`, async ({
    page,
  }) => {
    await open(page, theme);
    const {
      "--shadow-sm": shadowSm,
      "--shadow-md": shadowMd,
      ...colours
    } = frozen[theme];
    expect(await computed(page, Object.keys(colours))).toEqual(colours);
    // The CSS minifier rewrites rgba() inside custom properties, so compare painted shadows.
    const painted = (shadow: string) =>
      page.evaluate((shadow) => {
        const el = document.createElement("div");
        el.style.boxShadow = shadow;
        document.body.append(el);
        const value = getComputedStyle(el).boxShadow;
        el.remove();
        return value;
      }, shadow);
    expect(await painted("var(--shadow-sm)")).toBe(await painted(shadowSm));
    expect(await painted("var(--shadow-md)")).toBe(await painted(shadowMd));
  });

  test(`the frost fill never drops below its minimum in ${theme}`, async ({
    page,
  }) => {
    await open(page, theme);
    const clear = await material(page, "material-frost", 0);
    const full = await material(page, "material-frost", 1);
    expect(alphaOf(clear.background)).toBeCloseTo(0.7, 2);
    expect(alphaOf(full.background)).toBeCloseTo(0.95, 2);
    expect(clear.blur).toContain("blur(6px)");
    expect(full.blur).toContain("blur(40px)");
    // Out-of-range values clamp instead of breaking the glass.
    expect((await material(page, "material-frost", 5)).blur).toBe(full.blur);
    expect((await material(page, "material-frost", -5)).blur).toBe(clear.blur);
    // Default --frost renders valid glass.
    expect(
      alphaOf((await material(page, "material-frost", null)).background),
    ).toBeGreaterThanOrEqual(0.7);

    expect(
      alphaOf((await material(page, "material-liquid", 0)).background),
    ).toBeCloseTo(theme === "dark" ? 0.68 : 0.55, 2);
    expect((await material(page, "material-liquid", 0.5)).shadow).toContain(
      "inset",
    );
    expect(
      alphaOf(
        (await material(page, "material-frost material-no-text", 0)).background,
      ),
    ).toBeCloseTo(0.45, 2);

    const surface = await material(page, "material-surface", 0);
    expect(alphaOf(surface.background)).toBe(1);
    expect(surface.blur).toBe("none");
  });

  test(`reduced transparency makes frost and liquid solid in ${theme}`, async ({
    page,
  }) => {
    await open(page, theme);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-transparency", value: "reduce" }],
    });
    expect(
      await page.evaluate(
        () => matchMedia("(prefers-reduced-transparency: reduce)").matches,
      ),
    ).toBe(true);
    for (const className of ["material-frost", "material-liquid"]) {
      const solid = await material(page, className, 0);
      expect(alphaOf(solid.background)).toBe(1);
      expect(solid.blur).toBe("none");
    }
  });
}

test("accent palettes still override the aliases", async ({ page }) => {
  await open(page, "light", "blue");
  expect(
    await computed(page, [
      "--green",
      "--green-strong",
      "--soft",
      "--soft-strong",
    ]),
  ).toEqual({
    "--green": "#276b9a",
    "--green-strong": "#194d73",
    "--soft": "#eaf3fa",
    "--soft-strong": "#d7e9f5",
  });
});

test("accent palettes still override the aliases in dark", async ({ page }) => {
  await open(page, "dark", "violet");
  expect(
    await computed(page, [
      "--green",
      "--green-strong",
      "--soft",
      "--soft-strong",
    ]),
  ).toEqual({
    "--green": "#b2a1ed",
    "--green-strong": "#493779",
    "--soft": "#302b43",
    "--soft-strong": "#40395a",
  });
});
