// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, type Page } from "./fixtures";
import { sampleText, sampleAnalysis } from "../../src/lib/sample";
import { db } from "../../src/lib/db";

/**
 * The generations bar after a reload: it stays a collapsed pill unless the learner left it
 * open, the pill says plainly when work is running or has failed, and it never covers the
 * lesson's first word-save button.
 */
type Kind = "running" | "failed" | "idle";

async function mockQueue(page: Page, kind: Kind) {
  const status = { running: "processing", failed: "failed", idle: "completed" }[kind];
  let polls = 0;
  await page.route("**/api/ai/queue", (route) => {
    if (route.request().method() === "PATCH") return route.fulfill({ json: snapshot() });
    polls += 1;
    return route.fulfill({ json: snapshot() });
  });
  function snapshot() {
    return {
      jobs: [],
      words: [
        {
          id: "w1",
          word: "juge",
          status,
          createdAt: new Date().toISOString(),
          error: kind === "failed" ? "Interrompu." : undefined,
          saved: kind === "idle" ? { id: "s1", french: "juger" } : undefined,
        },
      ],
      settings: { paused: false, autoClose: false },
    };
  }
  return { polls: () => polls };
}

const queueOf = (page: Page) =>
  page.getByRole("region", { name: "File des générations IA" });

for (const kind of ["running", "failed"] as const) {
  test(`${kind} work: after a load the bar stays a collapsed pill and never opens by itself`, async ({
    page,
  }) => {
    const queue = await mockQueue(page, kind);
    await page.goto("/");
    const bar = queueOf(page);
    await expect(bar).toBeVisible();
    await expect(bar).toHaveAttribute("data-expanded", "false");
    // Let several polls pass: new snapshots must not open it either.
    const seen = queue.polls();
    await expect.poll(() => queue.polls(), { timeout: 15000 }).toBeGreaterThan(seen + 2);
    await expect(bar).toHaveAttribute("data-expanded", "false");
    await page.reload();
    await expect(bar).toBeVisible();
    await expect(bar).toHaveAttribute("data-expanded", "false");
  });
}

test("the pill says plainly that work is running or has failed, and one click reaches Stop and Retry", async ({
  page,
}) => {
  await mockQueue(page, "running");
  await page.goto("/");
  let bar = queueOf(page);
  await expect(bar).toHaveAttribute("data-queue-state", "running");
  await expect(bar).toContainText("1 en cours ou en attente");
  await expect(bar).not.toContainText(/failed|error|processing|undefined|null/i);
  // Opening is one click; Stop is in the row's actions.
  await bar.getByRole("button", { name: "Afficher la file", exact: true }).click();
  await bar.getByRole("button", { name: "Actions pour juge", exact: true }).click();
  await expect(bar.getByRole("button", { name: "Arrêter juge", exact: true })).toBeVisible();

  const second = await page.context().newPage();
  await mockQueue(second, "failed");
  await second.goto("/");
  bar = queueOf(second);
  await expect(bar).toHaveAttribute("data-queue-state", "failed");
  await expect(bar).toContainText("1 n’a pas abouti");
  await expect(bar).not.toContainText(/failed|error|processing|undefined|null/i);
  // A failed job is visibly distinct from running work: its own icon and the error ink.
  const colours = await bar.evaluate((root) => {
    const text = root.querySelector("small[aria-live] span") as HTMLElement;
    const normal = getComputedStyle(root.querySelector("strong")!).color;
    const icon = root.querySelector("[data-job-mark] svg") as SVGElement;
    return {
      textFailed: getComputedStyle(text).color,
      normal,
      icon: getComputedStyle(icon).color,
    };
  });
  expect(colours.textFailed).not.toBe(colours.normal);
  expect(colours.icon).toBe(colours.textFailed);
  await bar.getByRole("button", { name: "Afficher la file", exact: true }).click();
  await expect(bar.getByRole("button", { name: "Réessayer juge", exact: true })).toBeVisible();
});

test("the learner's choice is remembered across a reload: collapse stays collapsed, open stays open", async ({
  page,
}) => {
  await mockQueue(page, "failed");
  await page.goto("/");
  const bar = queueOf(page);
  const toggle = (name: "Afficher" | "Réduire") =>
    bar.getByRole("button", { name: `${name} la file`, exact: true });
  await toggle("Afficher").click();
  await expect(bar).toHaveAttribute("data-expanded", "true");
  // Their own choice to open it is kept for the session.
  await page.reload();
  await expect(bar).toHaveAttribute("data-expanded", "true");
  await toggle("Réduire").click();
  await expect(bar).toHaveAttribute("data-expanded", "false");
  // Collapsed on purpose, with a failed job still there: it never reopens, even after several loads.
  for (let i = 0; i < 2; i++) {
    await page.reload();
    await expect(bar).toBeVisible();
    await expect(bar).toHaveAttribute("data-expanded", "false");
  }
});

test("with storage blocked the bar still works: collapsed after a load, opens and closes by click, no errors", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // Only the bar's own key is blocked: other parts of the app (the audio control, for one)
  // do not survive storage being blocked outright, which is outside this fix.
  await page.addInitScript(() => {
    for (const name of ["getItem", "setItem", "removeItem"] as const) {
      const original = Storage.prototype[name] as (this: Storage, ...args: string[]) => unknown;
      Object.defineProperty(Storage.prototype, name, {
        configurable: true,
        value(this: Storage, key: string, ...rest: string[]) {
          if (key === "frenchprep:job-bar-open")
            throw new DOMException("blocked", "SecurityError");
          return original.call(this, key, ...rest);
        },
      });
    }
  });
  await mockQueue(page, "failed");
  await page.goto("/");
  const bar = queueOf(page);
  await expect(bar).toHaveAttribute("data-expanded", "false");
  await bar.getByRole("button", { name: "Afficher la file", exact: true }).click();
  await expect(bar).toHaveAttribute("data-expanded", "true");
  await bar.getByRole("button", { name: "Réduire la file", exact: true }).click();
  await expect(bar).toHaveAttribute("data-expanded", "false");
  await page.reload();
  await expect(bar).toHaveAttribute("data-expanded", "false");
  expect(errors).toEqual([]);
});

test.describe("the first word-save button stays clickable after a reload with a failed job", () => {
  const created: string[] = [];
  test.afterAll(async () => {
    for (const id of created) {
      const cards = await db.vocabularyItem.findMany({ where: { lessonId: id }, select: { id: true } });
      await db.reviewLog.deleteMany({ where: { vocabularyId: { in: cards.map((c) => c.id) } } });
      await db.vocabularyItem.deleteMany({ where: { lessonId: id } });
      await db.quizAttempt.deleteMany({ where: { lessonId: id } });
      await db.lesson.delete({ where: { id } }).catch(() => {});
    }
  });
  for (const width of [1280, 1440]) {
    test(`at ${width} px`, async ({ page, request }) => {
      const ingest = await request.post("/api/ingest", {
        data: { type: "text", title: "Job bar overlap lesson", rawText: sampleText, level: "B1" },
      });
      expect(ingest.status()).toBe(200);
      const { id } = await ingest.json();
      created.push(id);
      const analysed = await request.post("/api/analyze", {
        data: { lessonId: id, response: JSON.stringify(sampleAnalysis) },
      });
      expect(analysed.ok(), await analysed.text()).toBe(true);
      await mockQueue(page, "failed");
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/study/${id}`);
      await page.reload();
      const bar = queueOf(page);
      await expect(bar).toBeVisible();
      await expect(bar).toHaveAttribute("data-expanded", "false");
      await page.getByRole("button", { name: "Mots de la leçon", exact: true }).click();
      const save = page.getByRole("button", { name: /^Retenir /u }).first();
      await expect(save).toBeVisible();
      await page.evaluate(() => window.scrollTo(0, 0));
      // The first save button is in view at load; whatever is on top at its centre must be it.
      const hit = await save.evaluate((button) => {
        const box = button.getBoundingClientRect();
        const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        return {
          inView: box.bottom <= innerHeight && box.top >= 0,
          isButton: !!top && (top === button || button.contains(top)),
        };
      });
      expect(hit.inView).toBe(true);
      expect(hit.isButton).toBe(true);
    });
  }
});
