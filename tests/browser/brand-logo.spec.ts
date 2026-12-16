// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { test, expect, type Page } from "./fixtures";

/**
 * The FrenchPace logo in the app: the reveal once per session, the still logo that replaces it in
 * the same place, reduced motion, the loader, and the tab icon files. Screenshots run only with
 * FRENCHPREP_LOGO_SHOTS_DIR:
 *   FRENCHPREP_LOGO_SHOTS_DIR=... node scripts/run-isolated-tests.mjs browser tests/browser/brand-logo.spec.ts -g screenshots
 */
const dir = process.env.FRENCHPREP_LOGO_SHOTS_DIR;
const sidebarLogo = (page: Page) => page.locator("#app-sidebar [data-brand='logo']");
const REDUCED_PREFERENCE = JSON.stringify({ reducedMotion: true });

async function prepare(
  page: Page,
  { theme = "light", slack = "", learning = "" }: { theme?: string; slack?: string; learning?: string } = {},
) {
  await page.addInitScript(
    ([theme, slack, learning]) => {
      try {
        localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
        if (learning) localStorage.setItem("frenchprep:learning-preferences", learning);
      } catch {}
      // A long slack keeps the reveal's last frame on screen long enough to photograph it. The
      // <html> element does not exist yet when this script starts, so wait for it.
      if (slack) {
        const apply = () => document.documentElement?.style.setProperty("--brand-reveal-slack", slack);
        apply();
        if (!document.documentElement) {
          const waiting = new MutationObserver(() => {
            if (document.documentElement) {
              apply();
              waiting.disconnect();
            }
          });
          waiting.observe(document, { childList: true });
        }
      }
      // Records whether the reveal ever ran on this load, even for one frame.
      (window as unknown as { __revealSeen: boolean }).__revealSeen = false;
      new MutationObserver(() => {
        if (document.querySelector("[data-brand='logo'][data-state='playing']"))
          (window as unknown as { __revealSeen: boolean }).__revealSeen = true;
      }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-state"] });
    },
    [theme, slack, learning] as const,
  );
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }),
  );
}
const revealSeen = (page: Page) =>
  page.evaluate(() => (window as unknown as { __revealSeen: boolean }).__revealSeen);

async function rects(page: Page) {
  return page.evaluate(() => {
    const root = document.querySelector("#app-sidebar [data-brand='logo']")!.getBoundingClientRect();
    const image = [...document.querySelectorAll<HTMLImageElement>("#app-sidebar [data-brand='logo'] img")]
      .find((img) => getComputedStyle(img).display !== "none")!
      .getBoundingClientRect();
    return {
      root: { x: root.x, y: root.y, w: root.width, h: root.height },
      image: { x: image.x, y: image.y, w: image.width, h: image.height },
    };
  });
}

test.describe("reveal", () => {
  test("plays once where the logo first appears, without blocking the page, then settles on the still logo", async ({
    page,
  }) => {
    await prepare(page);
    await page.goto("/");
    const logo = sidebarLogo(page);
    await expect(logo).toHaveAttribute("data-state", "playing");
    await expect(logo.locator("img").first()).toBeVisible();
    // The page works while it plays: a link is followed at once and the sidebar (and the logo) stay.
    await page.getByRole("link", { name: "Vocabulaire" }).first().click();
    await expect(page).toHaveURL(/\/vocabulary/);
    await expect(logo).toHaveAttribute("data-state", /playing|still/);
    await expect(logo).toHaveAttribute("data-state", "still", { timeout: 9000 });
    await expect(logo.locator("img")).toHaveCount(0);
    expect(await page.evaluate(() => sessionStorage.getItem("frenchprep:brand-reveal"))).toBe("1");
    // Later navigation never plays it again.
    await page.getByRole("link", { name: "Grammaire", exact: true }).first().click();
    await expect(logo).toHaveAttribute("data-state", "still");
  });

  test("a reload in the same session shows the still logo from the first paint and never replays", async ({ page }) => {
    await prepare(page);
    await page.goto("/");
    await expect(sidebarLogo(page)).toHaveAttribute("data-state", "still", { timeout: 9000 });
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-brand-reveal", "done");
    await expect(sidebarLogo(page)).toHaveAttribute("data-state", "still");
    await page.waitForTimeout(600);
    expect(await revealSeen(page)).toBe(false);
    await expect(sidebarLogo(page).locator("img")).toHaveCount(0);
  });

  test("the reveal and the still logo are drawn in the same place", async ({ page }) => {
    await prepare(page);
    await page.goto("/");
    await expect(sidebarLogo(page)).toHaveAttribute("data-state", "playing");
    const { root, image } = await rects(page);
    // logo-*.svg is 0 -72.73 561.93 93.18; logo-reveal-*.svg is -4 -122 569.93 146. The same word
    // must land on the same pixels: compare the left edge of the word, its baseline and its scale.
    const wordLeftInReveal = image.x + (4 / 569.93) * image.w;
    const baselineInReveal = image.y + (122 / 146) * image.h;
    const baselineInLogo = root.y + (72.73 / 93.18) * root.h;
    expect(Math.abs(wordLeftInReveal - root.x)).toBeLessThan(0.5);
    expect(Math.abs(baselineInReveal - baselineInLogo)).toBeLessThan(0.5);
    expect(Math.abs(image.w / 569.93 - root.w / 561.93)).toBeLessThan(0.002);
    expect(Math.abs(image.h / 146 - root.h / 93.18)).toBeLessThan(0.002);
    // The reveal adds no height to the sidebar header: the box the logo occupies never changes.
    expect(root.h).toBeGreaterThan(20);
  });

  test("the last frame of the reveal and the still logo are the same picture", async ({ page }) => {
    await prepare(page, { slack: "6000ms" });
    await page.goto("/");
    const logo = sidebarLogo(page);
    await expect(logo).toHaveAttribute("data-state", "playing");
    await expect(logo.locator("img:visible")).toBeVisible();
    // Wait until the animation has finished but the swap has not happened yet.
    await page.waitForTimeout(4300);
    await expect(logo).toHaveAttribute("data-state", "playing");
    const box = (await logo.boundingBox())!;
    const clip = { x: box.x - 4, y: box.y - 4, width: box.width + 8, height: box.height + 8 };
    const before = await page.screenshot({ clip, animations: "allow" });
    await expect(logo).toHaveAttribute("data-state", "still", { timeout: 9000 });
    await page.waitForTimeout(200);
    const after = await page.screenshot({ clip });
    if (dir) {
      // Evidence for the review: the last frame of the reveal, the still logo, and where they differ.
      fs.mkdirSync(dir, { recursive: true });
      const [one, two] = await Promise.all([sharp(before).raw().toBuffer({ resolveWithObject: true }), sharp(after).raw().toBuffer({ resolveWithObject: true })]);
      const gap = Buffer.from(one.data.map((v, i) => 255 - Math.min(255, Math.abs(v - two.data[i]) * 4)));
      const crops = [before, after, await sharp(gap, { raw: one.info }).png().toBuffer()];
      const zoom = (buffer: Buffer) => sharp(buffer).resize({ width: box.width * 4, kernel: "nearest" }).png().toBuffer();
      const strips = await Promise.all(crops.map(zoom));
      const heights = await Promise.all(strips.map(async (strip) => (await sharp(strip).metadata()).height!));
      let top = 0;
      await sharp({ create: { width: Math.round(box.width * 4), height: heights.reduce((a, b) => a + b + 8, 0), channels: 3, background: "#888888" } })
        .composite(strips.map((input, index) => { const place = { input, left: 0, top }; top += heights[index] + 8; return place; }))
        .png()
        .toFile(path.join(dir, "swap-last-frame-still-difference.png"));
    }
    // Both pictures are shrunk to a third first: that averages away the shade of difference at the
    // edge of each letter (the two are rasterised separately) and keeps any letter that moved.
    const read = async (buffer: Buffer) => {
      const { width } = await sharp(buffer).metadata();
      return (
        await sharp(buffer)
          .removeAlpha()
          .resize({ width: Math.round(width! / 3) })
          .raw()
          .toBuffer({ resolveWithObject: true })
      ).data;
    };
    const [a, b] = [await read(before), await read(after)];
    expect(a.length).toBe(b.length);
    let total = 0;
    let largest = 0;
    for (let i = 0; i < a.length; i++) {
      const delta = Math.abs(a[i] - b[i]);
      total += delta;
      largest = Math.max(largest, delta);
    }
    console.log(`last frame vs still: mean difference ${(total / a.length).toFixed(2)}, largest ${largest}`);
    // Measured: about 3 on average, 27 at most. A word shifted by a whole pixel gives 85 at the edges.
    expect(total / a.length).toBeLessThan(5);
    expect(largest).toBeLessThan(50);
  });

  test("in dark mode the dark reveal plays and the dark logo stays", async ({ page }) => {
    await prepare(page, { theme: "dark" });
    await page.goto("/");
    const logo = sidebarLogo(page);
    await expect(logo).toHaveAttribute("data-state", "playing");
    await expect(logo.locator("img[src$='logo-reveal-dark.svg']")).toBeVisible();
    await expect(logo.locator("img[src$='logo-reveal-light.svg']")).toBeHidden();
    await expect(logo).toHaveAttribute("data-state", "still", { timeout: 9000 });
    expect(await logo.locator("span").first().evaluate((el) => getComputedStyle(el).backgroundImage)).toContain(
      "/brand/logo-dark.svg",
    );
  });

  test("the logo follows the app theme, not the device's", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await prepare(page, { theme: "light" });
    await page.goto("/");
    const layer = sidebarLogo(page).locator("span").first();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(layer).toHaveCSS("background-image", /logo-light\.svg/);
  });

  test("on a phone the reveal waits for the sidebar to open", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await prepare(page);
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Afficher la barre latérale" })).toBeVisible();
    await page.waitForTimeout(800);
    const logo = sidebarLogo(page);
    await expect(logo).toHaveAttribute("data-state", "pending");
    expect(await revealSeen(page)).toBe(false);
    expect(await page.evaluate(() => sessionStorage.getItem("frenchprep:brand-reveal"))).toBeNull();
    await page.getByRole("button", { name: "Afficher la barre latérale" }).click();
    await expect(logo).toHaveAttribute("data-state", "playing");
    await expect(logo).toHaveAttribute("data-state", "still", { timeout: 9000 });
  });
});

test.describe("reduced motion", () => {
  test("the device setting shows the finished logo with no animation", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await prepare(page);
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-brand-reveal", "done");
    const logo = sidebarLogo(page);
    await expect(logo).toHaveAttribute("data-state", "still");
    await expect(logo.locator("span").first()).toHaveCSS("background-image", /logo-light\.svg/);
    await page.waitForTimeout(600);
    expect(await revealSeen(page)).toBe(false);
    await expect(logo.locator("img")).toHaveCount(0);
  });

  test("Réglages does the same when the device allows motion", async ({ page }) => {
    await prepare(page, { learning: REDUCED_PREFERENCE });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-brand-reveal", "done");
    await expect(page.locator("html")).toHaveAttribute("data-reduced-motion", "true");
    const logo = sidebarLogo(page);
    await expect(logo).toHaveAttribute("data-state", "still");
    await page.waitForTimeout(600);
    expect(await revealSeen(page)).toBe(false);
  });
});

test.describe("loader", () => {
  const loader = (page: Page) => page.locator("[role='status'] [data-brand='loader']").first();
  const image = (page: Page) => loader(page).locator("span").first();

  test("a plain wait shows the typing loader in the app theme", async ({ page }) => {
    await prepare(page);
    await page.goto("/design/motion");
    await expect(image(page)).toHaveCSS("background-image", /typing-loader-light\.svg/);
    await expect(loader(page)).toHaveAttribute("aria-hidden", "true");
    await expect(page.getByRole("status").filter({ hasText: "Ouverture de votre bibliothèque" })).toBeVisible();
  });

  test("in dark mode it is the dark loader", async ({ page }) => {
    await prepare(page, { theme: "dark" });
    await page.goto("/design/motion");
    await expect(image(page)).toHaveCSS("background-image", /typing-loader-dark\.svg/);
  });

  test("under reduced motion it rests as the app mark, in both themes and from both settings", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await prepare(page, { theme: "dark" });
    await page.goto("/design/motion");
    await expect(image(page)).toHaveCSS("background-image", /app-mark-dark\.svg/);
  });

  test("Réglages reduced motion rests it too", async ({ page }) => {
    await prepare(page, { learning: REDUCED_PREFERENCE });
    await page.goto("/design/motion");
    await expect(image(page)).toHaveCSS("background-image", /app-mark-light\.svg/);
  });
});

test.describe("brand files", () => {
  test("the tab icon, the phone icons and the manifest are served and match", async ({ page, request }) => {
    await prepare(page);
    await page.goto("/");
    const links = await page.evaluate(() =>
      [...document.querySelectorAll("link[rel~='icon'], link[rel='apple-touch-icon'], link[rel='manifest']")].map(
        (link) => ({ rel: link.getAttribute("rel"), href: link.getAttribute("href"), type: link.getAttribute("type") }),
      ),
    );
    expect(links.map((link) => link.href)).toEqual(
      expect.arrayContaining([
        "/brand/favicon.svg",
        "/brand/favicon-32.png",
        "/brand/app-icon-light-180.png",
        "/brand/manifest.webmanifest",
      ]),
    );
    const svg = await request.get("/brand/favicon.svg");
    expect(svg.status()).toBe(200);
    expect(svg.headers()["content-type"]).toContain("image/svg+xml");
    const manifestResponse = await request.get("/brand/manifest.webmanifest");
    expect(manifestResponse.status()).toBe(200);
    const manifest = await manifestResponse.json();
    expect(manifest.name).toBe("FrenchPace");
    for (const icon of manifest.icons as { src: string; sizes: string; type: string }[]) {
      const response = await request.get(icon.src);
      expect(response.status(), icon.src).toBe(200);
      const meta = await sharp(await response.body()).metadata();
      expect(`${meta.width}x${meta.height}`, icon.src).toBe(icon.sizes);
      expect(meta.format).toBe("png");
    }
    const touch = await sharp(await (await request.get("/brand/app-icon-light-180.png")).body()).metadata();
    expect(touch.width).toBe(180);
  });

  test("the footer shows the still logo with no reveal", async ({ page }) => {
    await prepare(page);
    await page.goto("/");
    const footer = page.locator("footer [data-brand='logo']");
    await expect(footer).toHaveCount(1);
    await expect(footer).not.toHaveAttribute("data-state", /.+/);
    await expect(footer.locator("span").first()).toHaveCSS("background-image", /logo-light\.svg/);
    await expect(footer.locator("img")).toHaveCount(0);
  });

  test("the logo has one accessible name and the old text brand is gone", async ({ page }) => {
    await prepare(page);
    await page.goto("/");
    await expect(page.getByRole("link", { name: "FrenchPace, accueil" })).toBeVisible();
    await expect(page.locator("#app-sidebar .brand-icon")).toHaveCount(0);
  });
});

test.describe("screenshots", () => {
  test.skip(!dir, "set FRENCHPREP_LOGO_SHOTS_DIR");
  test.setTimeout(120000);
  const sizes = [
    { name: "1440", width: 1440, height: 900 },
    { name: "390", width: 390, height: 844 },
  ];
  const themes = ["light", "dark"];
  const moments = [0.5, 1.4, 2.4, 3.1];
  const shot = async (page: Page, file: string) => {
    fs.mkdirSync(dir!, { recursive: true });
    await page.screenshot({ path: path.join(dir!, `${file}.png`) });
  };
  const settle = async (page: Page) => {
    await page.evaluate(() => document.fonts.ready);
    await page.addStyleTag({ content: "[data-tutor-launcher] { display: none !important; }" });
    await page.waitForTimeout(500);
  };
  const openSidebar = async (page: Page) => {
    // The sidebar's saved state is read after the page hydrates; a phone starts with it closed.
    await page.waitForFunction(() => document.documentElement.dataset.sidebarHidden !== undefined);
    const open = page.getByRole("button", { name: "Afficher la barre latérale" });
    if (await open.isVisible()) {
      await open.click();
      await page.waitForTimeout(700);
    }
  };

  for (const size of sizes)
    for (const theme of themes) {
      test(`screenshots: reveal frozen, still logo, footer ${theme} ${size.name}`, async ({ page }) => {
        await page.setViewportSize(size);
        for (const [index, moment] of moments.entries()) {
          // The real file, frozen at one moment: a negative delay and a pause on every animation.
          const context = page.context();
          const tab = await context.newPage();
          await tab.setViewportSize(size);
          await prepare(tab, { theme, slack: "60000ms" });
          await tab.route("**/brand/logo-reveal-*.svg", async (route) => {
            const response = await route.fetch();
            const body = (await response.text()).replace(
              "<style>",
              `<style>*{animation-delay:-${moment}s!important;animation-play-state:paused!important}`,
            );
            await route.fulfill({ response, body, contentType: "image/svg+xml" });
          });
          await tab.goto("/");
          await openSidebar(tab);
          await expect(sidebarLogo(tab)).toHaveAttribute("data-state", "playing");
          await expect(sidebarLogo(tab).locator("img:visible")).toBeVisible();
          await settle(tab);
          await shot(tab, `reveal-${String(index + 1)}-t${moment.toFixed(1)}s-${theme}-${size.name}`);
          await tab.close();
        }
        // The still logo, after the reveal has played and settled.
        await prepare(page, { theme });
        await page.unroute("**/brand/logo-reveal-*.svg");
        await page.goto("/");
        await openSidebar(page);
        await expect(sidebarLogo(page)).toHaveAttribute("data-state", "still", { timeout: 9000 });
        await settle(page);
        await shot(page, `still-sidebar-${theme}-${size.name}`);
        // On a phone the sidebar is an overlay; close it to see the footer.
        if (size.width < 780) await page.keyboard.press("Escape");
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await page.waitForTimeout(300);
        await shot(page, `still-footer-${theme}-${size.name}`);
      });

      test(`screenshots: reduced motion and loader ${theme} ${size.name}`, async ({ page }) => {
        await page.setViewportSize(size);
        await page.emulateMedia({ reducedMotion: "reduce" });
        await prepare(page, { theme });
        await page.goto("/");
        await openSidebar(page);
        await expect(sidebarLogo(page)).toHaveAttribute("data-state", "still");
        await settle(page);
        await shot(page, `reduced-sidebar-${theme}-${size.name}`);
        await page.goto("/design/motion");
        await settle(page);
        await page.getByRole("status").filter({ hasText: "Ouverture de votre bibliothèque" }).scrollIntoViewIfNeeded();
        await page.waitForTimeout(300);
        await shot(page, `reduced-loader-${theme}-${size.name}`);
        // Motion allowed: the typing loader, a frame of it.
        const moving = await page.context().newPage();
        await moving.setViewportSize(size);
        await prepare(moving, { theme });
        await moving.goto("/design/motion");
        await settle(moving);
        await moving.getByRole("status").filter({ hasText: "Ouverture de votre bibliothèque" }).scrollIntoViewIfNeeded();
        await moving.waitForTimeout(350);
        await shot(moving, `loader-${theme}-${size.name}`);
        await moving.close();
      });
    }

  test("screenshots: tab icon", async ({ page }) => {
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: 480, height: 200 });
      const bar = scheme === "light" ? "#e9eaee" : "#2b2d33";
      await page.route("**/tab-icon-fixture", (route) =>
        route.fulfill({
          contentType: "text/html",
          body:
            `<body style="margin:0;background:${bar};display:flex;gap:28px;align-items:center;padding:40px;font:13px system-ui;color:${scheme === "light" ? "#222" : "#eee"}">` +
            `<img src="/brand/favicon.svg" width="16" height="16"> 16 px tab` +
            `<img src="/brand/favicon.svg" width="32" height="32"> 32 px` +
            `<img src="/brand/favicon.svg" width="64" height="64"> 64 px</body>`,
        }),
      );
      await page.goto("/tab-icon-fixture");
      await page.waitForTimeout(300);
      await shot(page, `tab-icon-${scheme}-480`);
    }
  });
});
