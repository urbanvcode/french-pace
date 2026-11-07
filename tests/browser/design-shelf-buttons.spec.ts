import fs from "node:fs";
import path from "node:path";
import { lowContrast, settle } from "./capture-helpers";
import { test, expect, type Page } from "./fixtures";

/**
 * U.9, stage 1: the notification, message and user marks on /design/shelf-buttons. Behaviour tests
 * always run. Shots, clips and the cost figures run only when FRENCHPREP_U9_SHOTS_DIR is set, and
 * FRENCHPREP_U9_SHOTS_ONLY limits shots to names containing one of its comma-separated words.
 */
const dir = process.env.FRENCHPREP_U9_SHOTS_DIR;
const only = process.env.FRENCHPREP_U9_SHOTS_ONLY?.split(",") ?? [];
const directions = ["teinte", "givre", "lentille"] as const;
const looks = [...directions.map((d) => ({ name: d, query: `d=${d}` })), { name: "plain", query: "look=plain" }];
const kinds = ["bell", "mail", "user"] as const;
const desk = { width: 1440, height: 900 };
const phone = { width: 390, height: 844 };

async function open(page: Page, query: string, theme = "light") {
  await page.addInitScript((theme) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
  }, theme);
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }),
  );
  await page.goto(`/design/shelf-buttons?bare=1&${query}`);
  await expect(page.locator("[data-sample-root]")).toBeVisible();
  await settle(page, theme);
}

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** Everything moving right now, CSS and Lottie's own frames. */
const moving = (page: Page) =>
  page.evaluate(() => document.getAnimations().filter((item) => item.playState === "running").length);

/**
 * The three marks' drawing and how far each part has moved: Lottie writes its frames into the SVG,
 * and CSS leaves them in computed styles. The same text means the same picture.
 */
const capsuleArt = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("[data-shelf-capsule] [data-mark]")]
      .map((mark) =>
        [mark, ...mark.querySelectorAll("*")]
          .map((part) => `${part.getAttribute("transform") ?? ""}|${getComputedStyle(part).transform}`)
          .join(";"),
      )
      .join("\n"),
  );

test.describe("the three buttons", () => {
  for (const { name, query } of looks) {
    test(`${name}: named, with tooltips, in one capsule, at every width`, async ({ page }) => {
      for (const size of [desk, phone, { width: 320, height: 640 }]) {
        await page.setViewportSize(size);
        await open(page, query);
        expect(await overflow(page)).toBeLessThanOrEqual(0);
        const capsule = page.locator("[data-shelf-capsule]");
        await expect(capsule).toHaveCount(1);
        await expect(capsule.getByRole("button")).toHaveCount(3);
        await expect(capsule.getByRole("button", { name: /Notifications : 3 non lues/ })).toBeVisible();
        await expect(capsule.getByRole("button", { name: "Messages" })).toBeVisible();
        await expect(capsule.getByRole("button", { name: "Profil" })).toBeVisible();
        // Inside the window, and no piece of the shelf on another.
        for (const button of await capsule.getByRole("button").all()) {
          const box = (await button.boundingBox())!;
          expect(box.x).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width).toBeLessThanOrEqual(size.width);
          expect(box.width).toBeGreaterThanOrEqual(34);
        }
      }
      await page.setViewportSize(desk);
      await open(page, `${query}&scene=lecture`);
      await page.locator('[data-shelf-button="mail"]').hover();
      await expect(page.getByRole("tooltip")).toContainText("Messages");
    });

    test(`${name}: nothing moves at rest, and a gesture ends by itself`, async ({ page }) => {
      await page.setViewportSize(desk);
      await open(page, `${query}&scene=lecture`);
      expect(await moving(page)).toBe(0);
      const rest = await capsuleArt(page);
      await page.waitForTimeout(1000);
      expect(await capsuleArt(page)).toBe(rest);
      // A gesture is a change that shows, then the very same picture again.
      await page.mouse.move(800, 400);
      await page.locator('[data-shelf-button="bell"]').hover();
      await page.waitForTimeout(150);
      expect(await capsuleArt(page)).not.toBe(rest);
      await page.mouse.move(800, 400);
      await page.waitForTimeout(1500);
      expect(await moving(page)).toBe(0);
      expect(await capsuleArt(page)).toBe(rest);
    });

    test(`${name}: reduced motion moves nothing on hover or arrival`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize(desk);
      await page.goto(`/design/shelf-buttons?${query}&scene=lecture`);
      await settle(page, "light");
      const rest = await capsuleArt(page);
      await page.locator('[data-shelf-button="mail"]').hover();
      await page.waitForTimeout(150);
      expect(await capsuleArt(page)).toBe(rest);
      await page.locator("[data-simulate-arrival]").click();
      await expect(page.locator("[data-unread]")).toHaveText("1");
      await page.waitForTimeout(150);
      expect(await moving(page)).toBe(0);
      expect(await capsuleArt(page)).toBe(rest);
    });
  }

  test("each opens its menu, says so, and closes again", async ({ page }) => {
    await page.setViewportSize(desk);
    await open(page, "scene=lecture");
    for (const kind of kinds) {
      const button = page.locator(`[data-shelf-button="${kind}"]`);
      await expect(button).toHaveAttribute("aria-expanded", "false");
      await button.click();
      await expect(button).toHaveAttribute("aria-expanded", "true");
      await expect(page.locator(`[data-panel="${kind}"]`)).toBeVisible();
      await button.click();
      await expect(button).toHaveAttribute("aria-expanded", "false");
      await expect(page.locator(`[data-panel="${kind}"]`)).toHaveCount(0);
    }
  });

  test("the keyboard reaches each button, with a visible ring", async ({ page }) => {
    await page.setViewportSize(desk);
    await open(page, "scene=lecture");
    const button = page.locator('[data-shelf-button="bell"]');
    await button.focus();
    await page.keyboard.press("Tab");
    await expect(page.locator('[data-shelf-button="mail"]')).toBeFocused();
    const outline = await page
      .locator('[data-shelf-button="mail"]')
      .evaluate((element) => getComputedStyle(element).outlineStyle);
    expect(outline).toBe("solid");
  });

  test("a new arrival counts up and plays once", async ({ page }) => {
    await page.setViewportSize(desk);
    await page.goto("/design/shelf-buttons?d=teinte&scene=lecture");
    await settle(page, "light");
    await page.locator("[data-simulate-arrival]").click();
    await expect(page.locator("[data-unread]")).toHaveText("1");
    await expect(page.locator('[data-shelf-button="bell"] [data-mark]')).toHaveAttribute("data-gesture", "arrive");
    await expect(page.locator('[data-shelf-button="bell"] [data-mark]')).not.toHaveAttribute("data-gesture", /./, {
      timeout: 3000,
    });
  });

  test("the marks and the old animations take the logo's flag, and change with it", async ({ page }) => {
    await page.setViewportSize(desk);
    await open(page, "d=teinte&scene=famille");
    const colourOf = (kind: string) =>
      page.evaluate((kind) => {
        const stop = document.querySelector(`[data-shelf-button="${kind}"] linearGradient stop:nth-child(2)`)!;
        return getComputedStyle(stop).stopColor;
      }, kind);
    expect(await colourOf("mail")).toBe("rgb(11, 58, 168)");
    expect(await colourOf("bell")).toBe("rgb(227, 40, 59)");
    // Perles and the others are painted from the same flag, on load.
    const painted = () => page.locator('[data-old-mark="queue"] svg').innerHTML();
    await expect.poll(painted).toContain("rgb(11,58,168)");
    await open(page, "d=teinte&scene=famille&flag=german");
    expect(await colourOf("bell")).toBe("rgb(242, 184, 0)");
    await expect.poll(painted).toContain("rgb(20,22,28)");
  });

  test("the shelf leaves the menu's foot clear, and the plain tutor mark shows", async ({ page }) => {
    await page.setViewportSize(desk);
    await open(page, "d=teinte&scene=lecture&foot=row");
    const foot = (await page.locator(".sidebar-bottom").boundingBox())!;
    const shelf = (await page.locator("[data-shelf]").boundingBox())!;
    expect(foot.y + foot.height).toBeLessThanOrEqual(shelf.y + 1);
    await open(page, "look=plain&scene=lecture");
    // The sound bars keep their own small size in the plain look.
    const bars = (await page.locator("[data-shelf] [data-sound-levels]").first().boundingBox())!;
    expect(bars.width).toBeLessThanOrEqual(20);
    for (const name of ["Mettre en pause", "Arrêter"])
      await expect(page.locator("[data-shelf]").getByRole("button", { name })).toBeVisible();
    const disc = await page
      .locator("[data-shelf] [data-tutor-mark]")
      .first()
      .evaluate((element) => {
        const box = element.getBoundingClientRect();
        return { width: box.width, background: getComputedStyle(element).backgroundColor };
      });
    expect(disc.width).toBeGreaterThan(30);
    expect(disc.background).not.toBe("rgba(0, 0, 0, 0)");
  });

  test("the picker's look swaps every mark, the same setting for all", async ({ page }) => {
    await page.setViewportSize(desk);
    await page.goto("/design/shelf-buttons?d=givre&scene=lecture");
    await settle(page, "light");
    await page.getByRole("button", { name: "Anneau et barres" }).click();
    await expect(page.locator('[data-shelf-capsule] [data-family="plain"]')).toHaveCount(3);
  });

  for (const theme of ["light", "dark"]) {
    test(`text stays readable and no colour is written in, ${theme}`, async ({ page }) => {
      await page.setViewportSize(desk);
      await open(page, "d=givre", theme);
      expect(await lowContrast(page)).toEqual([]);
      // Every mark names tokens, never colours.
      const written = await page.evaluate(() =>
        [...document.querySelectorAll("[data-mark] *")]
          .flatMap((part) => ["fill", "stroke", "stop-color"].map((name) => part.getAttribute(name) ?? ""))
          .filter((value) => /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i.test(value)),
      );
      expect(written).toEqual([]);
    });
  }
});

test.describe("evidence", () => {
  test.skip(!dir, "Set FRENCHPREP_U9_SHOTS_DIR to take shots");
  test.setTimeout(900_000);

  const wanted = (name: string) => !only.length || only.some((word) => name.includes(word));
  async function shot(page: Page, name: string, query: string, size: typeof desk, theme: string, scroll = 0) {
    if (!wanted(name)) return;
    await page.setViewportSize(size);
    await open(page, query, theme);
    if (scroll) await page.evaluate((y) => window.scrollTo(0, y), scroll);
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(dir!, `${name}.png`) });
  }

  test("shots", async ({ page }) => {
    // The logo's reveal plays once a session: let it finish before the first shot.
    await page.setViewportSize(desk);
    await open(page, "scene=lecture");
    await page.waitForTimeout(3700);
    for (const { name, query } of looks)
      for (const theme of ["light", "dark"])
        for (const [label, size] of [["1440", desk], ["390", phone]] as const) {
          const end = `${label}-${theme}`;
          await shot(page, `${name}-etats-${end}`, `${query}&scene=etats`, size, theme);
          await shot(page, `${name}-famille-${end}`, `${query}&scene=famille`, size, theme);
          await shot(page, `${name}-lecture-${end}`, `${query}&scene=lecture`, size, theme);
          await shot(page, `${name}-ouvert-${end}`, `${query}&scene=ouvert`, size, theme);
          await shot(page, `${name}-mouvements-${end}`, `${query}&scene=mouvements`, size, theme);
          if (label === "1440") {
            await shot(page, `${name}-replie-${end}`, `${query}&scene=lecture&menu=hidden`, size, theme);
            await shot(page, `${name}-messages-${end}`, `${query}&scene=ouvert&open=mail`, size, theme);
            await shot(page, `${name}-profil-${end}`, `${query}&scene=ouvert&open=user`, size, theme);
            await shot(page, `${name}-court-${end}`, `${query}&scene=lecture`, { width: 1280, height: 640 }, theme);
          } else {
            await shot(page, `${name}-mouvements2-${end}`, `${query}&scene=mouvements`, size, theme, 700);
          }
        }
    for (const flag of ["spanish", "german", "english"])
      for (const theme of ["light", "dark"])
        await shot(page, `drapeau-${flag}-1440-${theme}`, `d=teinte&scene=famille&flag=${flag}`, desk, theme);
    await shot(page, "pied-en-ligne-1440-light", "d=teinte&scene=lecture", desk, "light");
    await shot(page, "pied-sur-sa-ligne-1440-light", "d=teinte&scene=lecture&foot=row", desk, "light");
  });
});

test.describe("clips and cost", () => {
  test.skip(!dir, "Set FRENCHPREP_U9_SHOTS_DIR to measure");
  test.setTimeout(300_000);

  /** Busy time in the page, in ms, over a stretch, from Chrome's own counters. */
  async function busy(page: Page, stretch: () => Promise<unknown>) {
    const session = await page.context().newCDPSession(page);
    await session.send("Performance.enable");
    const read = async () => {
      const { metrics } = await session.send("Performance.getMetrics");
      const get = (name: string) => metrics.find((m) => m.name === name)?.value ?? 0;
      return { task: get("TaskDuration"), script: get("ScriptDuration"), style: get("RecalcStyleDuration"), layout: get("LayoutDuration") };
    };
    const before = await read();
    const started = Date.now();
    await stretch();
    const after = await read();
    const ms = (value: number) => Math.round(value * 10000) / 10;
    return {
      wallMs: Date.now() - started,
      taskMs: ms(after.task - before.task),
      scriptMs: ms(after.script - before.script),
      styleMs: ms(after.style - before.style),
      layoutMs: ms(after.layout - before.layout),
    };
  }

  /** The longest gap between frames while the marks play, with the CPU slowed like an old laptop. */
  async function frames(page: Page, stretch: () => Promise<unknown>) {
    await page.evaluate(() => {
      const w = window as unknown as { gaps: number[]; stop: boolean };
      w.gaps = [];
      w.stop = false;
      let last = performance.now();
      const tick = (now: number) => {
        w.gaps.push(now - last);
        last = now;
        if (!w.stop) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await stretch();
    return page.evaluate(() => {
      const w = window as unknown as { gaps: number[]; stop: boolean };
      w.stop = true;
      const gaps = w.gaps.slice(1);
      return { frames: gaps.length, worstMs: Math.round(Math.max(...gaps)), over50ms: gaps.filter((g) => g > 50).length };
    });
  }

  test("cost of each look on a page", async ({ page }) => {
    const results: Record<string, unknown> = {};
    await page.setViewportSize(desk);
    for (const { name, query } of looks) {
      const seen: { url: string; bytes: number }[] = [];
      page.removeAllListeners("response");
      page.on("response", async (response) => {
        if (response.url().includes("/animations/shelf-sample")) {
          const body = await response.body().catch(() => null);
          seen.push({ url: path.basename(response.url()), bytes: body?.length ?? 0 });
        }
      });
      await open(page, `${query}&scene=lecture`);
      await page.waitForTimeout(800);
      const capsule = page.locator("[data-shelf-capsule]");
      const nodes = await capsule.evaluate((element) => element.querySelectorAll("*").length);
      await page.mouse.move(800, 400);
      await page.waitForTimeout(500);
      const idle = await busy(page, () => page.waitForTimeout(10_000));
      const motionAtRest = await moving(page);
      const hover = await busy(page, async () => {
        for (const kind of kinds) {
          await page.locator(`[data-shelf-button="${kind}"]`).hover();
          await page.waitForTimeout(1000);
          await page.mouse.move(800, 400);
        }
      });
      const session = await page.context().newCDPSession(page);
      await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      const smooth = await frames(page, async () => {
        for (const kind of kinds) {
          await page.locator(`[data-shelf-button="${kind}"]`).hover();
          await page.waitForTimeout(1000);
          await page.mouse.move(800, 400);
        }
      });
      await session.send("Emulation.setCPUThrottlingRate", { rate: 1 });
      const repaint = await busy(page, async () => {
        await page.evaluate(() => {
          document.documentElement.dataset.theme = "dark";
        });
        await page.waitForTimeout(500);
      });
      results[name] = {
        files: [...new Map(seen.map((file) => [file.url, file.bytes])).entries()],
        capsuleNodes: nodes,
        idle10s: idle,
        motionAtRest,
        threeHovers: hover,
        cpuSlowedFourTimes: smooth,
        themeChange: repaint,
      };
    }
    fs.writeFileSync(path.join(dir!, "cost.json"), JSON.stringify(results, null, 2));
  });

  for (const { name, query } of looks) {
    test(`clip: ${name}`, async ({ browser }) => {
      const context = await browser.newContext({
        viewport: { width: 760, height: 480 },
        deviceScaleFactor: 2,
        recordVideo: { dir: path.join(dir!, "clips-raw"), size: { width: 760, height: 480 } },
      });
      const page = await context.newPage();
      await page.goto(`/design/shelf-buttons?${query}&scene=lecture&menu=hidden`);
      await page.waitForTimeout(2500);
      await page.mouse.move(600, 100);
      for (const kind of kinds) {
        await page.locator(`[data-shelf-button="${kind}"]`).hover();
        await page.waitForTimeout(1300);
        await page.mouse.move(600, 100);
        await page.waitForTimeout(200);
      }
      await page.locator("[data-simulate-arrival]").click();
      await page.mouse.move(600, 100);
      await page.waitForTimeout(1800);
      await page.locator('[data-shelf-button="mail"]').click();
      await page.waitForTimeout(900);
      await page.locator('[data-shelf-button="mail"]').click();
      await page.waitForTimeout(900);
      const video = page.video();
      await context.close();
      if (video) await video.saveAs(path.join(dir!, `clip-${name}.webm`));
    });
  }
});
