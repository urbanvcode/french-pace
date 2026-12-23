// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { db } from "../../src/lib/db";
import { expectControlRowsMatch } from "./control-rows";
import { expect, test, type Page } from "./fixtures";

/**
 * T.3e: starters, the picture control, notes, archive, the data page and the reading size.
 * Screenshots run only when FRENCHPREP_TUTOR_SETTINGS_SHOTS_DIR is set.
 */
const PAGE = "/tutor";
const dir = process.env.FRENCHPREP_TUTOR_SETTINGS_SHOTS_DIR;
const PREFS = "frenchprep:learning-preferences";

const box = (page: Page) => page.getByRole("textbox", { name: "Votre message au tuteur" });
const starters = (page: Page) => page.locator("[data-starters] li");
const imageControl = (page: Page) => page.locator("[data-image-control]");

async function open(page: Page, { theme = "light", textSize = "default" } = {}) {
  await page.addInitScript(
    ({ theme, textSize, PREFS }) => {
      localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
      localStorage.setItem(PREFS, JSON.stringify({ textSize }));
    },
    { theme, textSize, PREFS },
  );
  await page.goto(PAGE);
  await expect(page.locator("[data-tutor-page] [data-ready]")).toBeVisible();
}

const reply = (body: { turnId: string; text: string; image?: unknown }) => ({
  version: 2,
  conversationId: "conv-from-mock",
  title: body.text.slice(0, 40),
  replayed: false,
  stats: null,
  learner: {
    id: `${body.turnId}-l`,
    role: "learner",
    text: body.text,
    parts: [],
    attached: [],
    hadImage: Boolean(body.image),
    createdAt: new Date().toISOString(),
  },
  tutor: {
    id: `${body.turnId}-t`,
    role: "tutor",
    text: "Avec plaisir.",
    parts: [{ kind: "text", text: "Avec plaisir, parlons-en." }],
    attached: [],
    hadImage: false,
    createdAt: new Date().toISOString(),
  },
});

async function answerTurns(page: Page, { failFirst = false } = {}) {
  const bodies: { text: string; form: string; image?: { mimeType: string; base64: string } }[] = [];
  await page.route("**/api/tutor", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    const body = route.request().postDataJSON();
    bodies.push(body);
    if (failFirst && bodies.length === 1)
      return route.fulfill({ status: 503, json: { error: "x", code: "provider_error" } });
    await route.fulfill({ json: reply(body) });
  });
  return bodies;
}

const acceptImages = (page: Page) =>
  page.route("**/api/tutor/context**", (route) => route.fulfill({ json: { imagesAccepted: true, attached: [] } }));

/** A real PNG, made in the page. `side` and noise set how heavy it is. */
async function dropFile(page: Page, how: "input" | "paste" | "drop", side = 40, noise = false) {
  await page.evaluate(
    async ({ how, side, noise }) => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = side;
      const context = canvas.getContext("2d")!;
      const pixels = context.createImageData(side, side);
      for (let i = 0; i < pixels.data.length; i += 1)
        pixels.data[i] = i % 4 === 3 ? 255 : noise ? Math.floor(Math.random() * 256) : 120;
      context.putImageData(pixels, 0, 0);
      const blob = await new Promise<Blob>((resolve) => canvas.toBlob((made) => resolve(made!), "image/png"));
      const transfer = new DataTransfer();
      transfer.items.add(new File([blob], "capture.png", { type: "image/png" }));
      if (how === "input") {
        const input = document.querySelector<HTMLInputElement>("[data-image-input]")!;
        input.files = transfer.files;
        input.dispatchEvent(new Event("change", { bubbles: true }));
      } else if (how === "paste") {
        document
          .querySelector("[data-composer] textarea")!
          .dispatchEvent(new ClipboardEvent("paste", { clipboardData: transfer, bubbles: true, cancelable: true }));
      } else {
        document
          .querySelector("[data-composer]")!
          .dispatchEvent(new DragEvent("drop", { dataTransfer: transfer, bubbles: true, cancelable: true }));
      }
    },
    { how, side, noise },
  );
}

async function seedHistory() {
  const conversation = await db.tutorConversation.create({
    data: {
      title: "Bien que et le subjonctif",
      messages: {
        create: [
          { role: "learner", text: "Bien que j’ai du travail, je sors." },
          {
            role: "tutor",
            text: "Après « bien que », il faut le subjonctif.",
            partsJson: JSON.stringify([{ kind: "text", text: "Après « bien que », il faut le subjonctif : j’aie." }]),
          },
        ],
      },
    },
  });
  await db.tutorNote.create({ data: { text: "« Bien que » demande le subjonctif.", conversationId: conversation.id } });
  await db.tutorNote.create({ data: { text: "Néanmoins est plus soutenu que mais." } });
  return conversation;
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await db.tutorNote.deleteMany();
  await db.tutorConversation.deleteMany();
  await db.vocabularyItem.deleteMany({ where: { english: "t3e-test" } });
});

test("starters: the fixed list on an empty account, and opening calls no AI", async ({ page }) => {
  const posts: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && /\/api\/(tutor|ai)(\/|$)/u.test(new URL(request.url()).pathname))
      posts.push(request.url());
  });
  await open(page);
  await expect(starters(page)).toHaveCount(4);
  await expect(page.locator("[data-starters]")).toContainText("Grammaire");
  await page.waitForTimeout(500);
  expect(posts).toEqual([]);
});

test("starters: saved words come first; taking the chip off takes the starter too; one sends it", async ({ page }) => {
  await db.vocabularyItem.create({ data: { french: "néanmoins", english: "t3e-test", saved: true } });
  const bodies = await answerTurns(page);
  await open(page);
  const list = page.locator("[data-starters]");
  await expect(list).toContainText("Vos mots");
  await expect(starters(page)).toHaveCount(4);
  await page.getByRole("button", { name: /^Retirer : .*mot/u }).click();
  await expect(list).not.toContainText("Vos mots");
  await expect(starters(page)).toHaveCount(4);
  await starters(page).first().getByRole("button").click();
  await expect.poll(() => bodies.length).toBe(1);
  expect(bodies[0].text.length).toBeGreaterThan(10);
  await expect(page.getByText("Avec plaisir, parlons-en.")).toBeVisible();
});

test("picture: no control on a connection that doesn't take pictures, and paste does nothing", async ({ page }) => {
  // The saved connection is shared by every spec and an earlier one can leave Gemini, which takes
  // pictures. Choose one that doesn't, so the server's own answer is what the page follows.
  await page.route("**/api/settings/ai-provider", (route) => route.fulfill({ json: { provider: "codex-cli" } }));
  await open(page);
  await expect(imageControl(page)).toHaveCount(0);
  await dropFile(page, "paste");
  await expect(page.getByRole("button", { name: /^Retirer : capture/u })).toHaveCount(0);
});

test("picture: joins by button, goes with one message, and leaves when that's saved", async ({ page }) => {
  await acceptImages(page);
  const bodies = await answerTurns(page);
  await open(page);
  await expect(imageControl(page)).toBeVisible();
  await expect(imageControl(page)).toHaveAccessibleName("Joindre une image");
  await dropFile(page, "input");
  const chip = page.getByRole("button", { name: /^Retirer : capture/u });
  await expect(chip).toBeVisible();
  await box(page).fill("Que dit cette capture ?");
  await box(page).press("Enter");
  await expect.poll(() => bodies.length).toBe(1);
  expect(bodies[0].image?.mimeType).toBe("image/png");
  expect(bodies[0].image?.base64.length).toBeGreaterThan(20);
  await expect(page.locator("[data-had-image]")).toContainText("Image jointe");
  await expect(chip).toHaveCount(0);
  await box(page).fill("Et ensuite ?");
  await box(page).press("Enter");
  await expect.poll(() => bodies.length).toBe(2);
  expect(bodies[1].image).toBeUndefined();
});

test("picture: paste and drop work, the chip comes off, and a failed send keeps it", async ({ page }) => {
  await acceptImages(page);
  const bodies = await answerTurns(page, { failFirst: true });
  await open(page);
  const chip = page.getByRole("button", { name: /^Retirer : capture/u });
  await dropFile(page, "paste");
  await expect(chip).toBeVisible();
  await chip.click();
  await expect(chip).toHaveCount(0);
  await dropFile(page, "drop");
  await expect(chip).toBeVisible();
  await box(page).fill("Et celle-ci ?");
  await box(page).press("Enter");
  await expect(page.locator("[data-failure]")).toBeVisible();
  await expect(chip).toBeVisible();
  await page.getByRole("button", { name: "Réessayer" }).click();
  await expect.poll(() => bodies.length).toBe(2);
  expect(bodies[1].image?.base64).toBe(bodies[0].image?.base64);
  await expect(chip).toHaveCount(0);
});

test("picture: a heavy one is made smaller, and a file that isn't a picture is refused", async ({ page }) => {
  test.setTimeout(90_000);
  await acceptImages(page);
  const bodies = await answerTurns(page);
  await open(page);
  await page.evaluate(() => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(["hello"], "notes.txt", { type: "text/plain" }));
    const input = document.querySelector<HTMLInputElement>("[data-image-input]")!;
    input.files = transfer.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await expect(page.locator("[data-image-error]")).toContainText("n’est pas une image");
  await dropFile(page, "input", 1500, true);
  await expect(page.getByRole("button", { name: /^Retirer : capture/u })).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("[data-image-error]")).toHaveCount(0);
  await box(page).fill("Trop lourde ?");
  await box(page).press("Enter");
  await expect.poll(() => bodies.length).toBe(1);
  expect(bodies[0].image?.mimeType).toBe("image/jpeg");
  expect(bodies[0].image?.base64.length).toBeLessThanOrEqual(1_700_000);
});

test("notes: a tab beside conversations, searched, opened at their source, deleted after a yes", async ({ page }) => {
  await seedHistory();
  await open(page);
  await page.getByRole("button", { name: "Historique" }).click();
  await page.getByRole("tab", { name: "Notes" }).click();
  const rows = page.locator("[data-note-row]");
  await expect(rows).toHaveCount(2);
  await expect(page.locator("[data-notes]")).not.toContainText("«");
  await page.getByRole("searchbox", { name: "Chercher dans l’historique" }).fill("néanmoins");
  await expect(rows).toHaveCount(1);
  await page.getByRole("searchbox", { name: "Chercher dans l’historique" }).fill("");
  await expect(rows).toHaveCount(2);

  const target = rows.filter({ hasText: "Néanmoins" });
  await target.getByRole("button", { name: /^Supprimer la note/u }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Annuler" }).click();
  await expect(rows).toHaveCount(2);
  await target.getByRole("button", { name: /^Supprimer la note/u }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Confirmer" }).click();
  await expect(rows).toHaveCount(1);
  await expect.poll(() => db.tutorNote.count()).toBe(1);

  await rows.first().getByRole("button", { name: /Bien que et le subjonctif/u }).click();
  await expect(page.getByText("il faut le subjonctif : j’aie")).toBeVisible();
});

test("notes: says so when there are none", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Historique" }).click();
  await page.getByRole("tab", { name: "Notes" }).click();
  await expect(page.locator("[data-notes-empty]")).toBeVisible();
});

test("archive: a conversation leaves the list, waits under Archivées, and comes back", async ({ page }) => {
  const conversation = await seedHistory();
  await open(page);
  await page.getByRole("button", { name: "Historique" }).click();
  const rows = page.locator("[data-history-row]");
  await expect(rows).toHaveCount(1);
  await rows.first().hover();
  await rows.first().getByRole("button", { name: /^Archiver/u }).click();
  await expect(rows).toHaveCount(0);
  await expect(page.locator("[data-history-empty]")).toBeVisible();
  await expect.poll(async () => (await db.tutorConversation.findUnique({ where: { id: conversation.id } }))?.archived).toBeTruthy();

  await page.locator("[data-archived-filter]").click();
  await expect(rows).toHaveCount(1);
  await rows.first().hover();
  await rows.first().getByRole("button", { name: /^Sortir des archives/u }).click();
  await expect(rows).toHaveCount(0);
  await page.locator("[data-archived-filter]").click();
  await expect(rows).toHaveCount(1);
  await expectControlRowsMatch(page, 0);
});

test("Réglages: the counts come from the database, and the reset says what it clears", async ({ page }) => {
  await seedHistory();
  await page.goto("/settings?tab=data");
  // 12.10: the rubrics are the shared Chip, a pressed button.
  await page.getByRole("group", { name: "Rubriques de l’application" }).getByRole("button", { name: /Tuteur IA/u }).click();
  const stats = page.getByRole("region", { name: "Statistiques de la rubrique" });
  await expect(stats).toContainText("conversations");
  await expect(stats).toContainText("notes");
  await expect(page.getByText("Efface les conversations et les notes du tuteur")).toBeVisible();
});

test("Réglages: a backup of today's version isn't refused before it reaches the server", async ({ page }) => {
  await seedHistory();
  await page.goto("/settings?tab=data");
  await page.waitForLoadState("networkidle");
  const archive = await page.evaluate(async () => (await fetch("/api/data/backup")).text());
  await page.locator('input[type="file"]').first().setInputFiles({
    name: "sauvegarde.json",
    mimeType: "application/json",
    buffer: Buffer.from(archive),
  });
  await expect(page.locator(".dialog-backdrop, [role=dialog], [role=alertdialog]").first()).toBeVisible();
  await expect(page.getByText("Choisissez une sauvegarde portable FrenchPace prise en charge.")).toHaveCount(0);
  await expect(page.getByText(/versions 1 à 6/u)).toBeVisible();
});

test("reading size: the setting has three steps, and the reply grows with each", async ({ page }) => {
  await seedHistory();
  const conversation = await db.tutorConversation.findFirstOrThrow();
  const sizes: number[] = [];
  await page.goto("/settings", { waitUntil: "commit" });
  await page.evaluate((id) => localStorage.setItem("frenchprep:tutor-active-v2", id), conversation.id);
  for (const textSize of ["default", "large", "largest"]) {
    await page.goto("/settings", { waitUntil: "commit" });
    await page.evaluate(({ PREFS, textSize }) => localStorage.setItem(PREFS, JSON.stringify({ textSize })), { PREFS, textSize });
    await page.goto(PAGE);
    await expect(page.locator("[data-tutor-page] [data-ready]")).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-text-size", textSize);
    const text = page.getByText("il faut le subjonctif : j’aie");
    await expect(text).toBeVisible();
    sizes.push(await text.evaluate((el) => parseFloat(getComputedStyle(el).fontSize)));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  expect(sizes[1]).toBeGreaterThan(sizes[0]);
  expect(sizes[2]).toBeGreaterThan(sizes[1]);
});

test("reading size: chosen in Réglages, it reaches the whole app at once and stays", async ({ page }) => {
  await page.goto("/settings?tab=learning");
  await page.waitForLoadState("networkidle");
  // 12.10: text size is a row with the shared Tabs; the « Aa » preview tiles are gone, the page itself
  // changes size at once, which the rest of this test measures.
  const sizes = page.getByRole("tablist", { name: "Taille du texte" });
  await expect(sizes.getByRole("tab")).toHaveCount(3);
  await sizes.getByRole("tab", { name: /Encore plus grand/u }).click();
  await expect(page.locator("html")).toHaveAttribute("data-text-size", "largest");
  await page.goto(PAGE);
  await expect(page.locator("html")).toHaveAttribute("data-text-size", "largest");
  const base = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--type-base").trim());
  expect(base).toBe("18px");
});

test.describe("screenshots", () => {
  test.skip(!dir, "Set FRENCHPREP_TUTOR_SETTINGS_SHOTS_DIR to capture.");
  test.setTimeout(1_200_000);
  test("each moment, at both widths and in both themes, and each reading size", async ({ page }) => {
    fs.mkdirSync(dir!, { recursive: true });
    await db.vocabularyItem.create({ data: { french: "néanmoins", english: "t3e-test", saved: true } });
    const conversation = await seedHistory();
    const shot = async (name: string) => {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(900);
      await page.mouse.move(0, 0);
      await page.screenshot({ path: path.join(dir!, `${name}.png`), animations: "disabled" });
    };
    const go = async (url: string, theme: string, textSize: string, active: string | null) => {
      await page.goto("/settings", { waitUntil: "commit" });
      await page.evaluate(
        ({ theme, textSize, active, PREFS }) => {
          localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
          localStorage.setItem(PREFS, JSON.stringify({ textSize }));
          if (active) localStorage.setItem("frenchprep:tutor-active-v2", active);
          else localStorage.removeItem("frenchprep:tutor-active-v2");
        },
        { theme, textSize, active, PREFS },
      );
      await page.goto(url);
      await page.waitForLoadState("networkidle").catch(() => {});
    };
    for (const theme of ["light", "dark"])
      for (const width of [1440, 390]) {
        const tag = `${width}-${theme}`;
        await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
        await page.unrouteAll({ behavior: "ignoreErrors" });
        await go(PAGE, theme, "default", null);
        await shot(`starters-${tag}`);
        await page.getByRole("button", { name: "Historique" }).click();
        await shot(`history-${tag}`);
        await page.getByRole("tab", { name: "Notes" }).click();
        await expect(page.locator("[data-note-row]").first()).toBeVisible();
        await shot(`notes-${tag}`);
        await acceptImages(page);
        await go(PAGE, theme, "default", null);
        await dropFile(page, "input");
        await box(page).fill("Que dit cette capture ?");
        await shot(`image-${tag}`);
        await page.unrouteAll({ behavior: "ignoreErrors" });
        await go("/settings?tab=data", theme, "default", null);
        // 12.10: the rubrics are the shared Chip, a pressed button.
  await page.getByRole("group", { name: "Rubriques de l’application" }).getByRole("button", { name: /Tuteur IA/u }).click();
        await page.getByRole("region", { name: "Statistiques de la rubrique" }).scrollIntoViewIfNeeded();
        await shot(`reset-${tag}`);
        for (const textSize of ["default", "large", "largest"]) {
          await go(PAGE, theme, textSize, conversation.id);
          await expect(page.locator("[data-tutor-page] [data-ready]")).toBeVisible();
          await expect(page.getByText("il faut le subjonctif : j’aie")).toBeVisible();
          await shot(`size-${textSize}-tutor-${tag}`);
        }
      }
    // Spot checks: rebuilt screens at the largest size, then the settings choice itself.
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const [name, url] of [
      ["schedule", "/schedule"],
      ["vocabulary", "/vocabulary"],
      ["grammar", "/grammar"],
      ["writing", "/writing"],
      ["reading", "/reading"],
    ]) {
      for (const textSize of ["default", "largest"]) {
        await go(url, "light", textSize, null);
        await shot(`spot-${name}-${textSize}-1440-light`);
        await page.setViewportSize({ width: 390, height: 844 });
        await page.waitForTimeout(300);
        await shot(`spot-${name}-${textSize}-390-light`);
        await page.setViewportSize({ width: 1440, height: 900 });
      }
    }
    await go("/vocabulary", "light", "largest", null);
    await page.getByRole("button", { name: "Demander au tuteur", exact: true }).click();
    await expect(page.locator("[data-tutor-dock] [data-ready]")).toBeVisible();
    await shot("size-largest-mini-1440-light");
    await go(PAGE, "light", "default", null);
    await page.getByRole("button", { name: "Historique" }).click();
    await page.locator("[data-history-row]").first().hover();
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(dir!, "history-hover-1440-light.png"), animations: "disabled" });
    await go("/settings?tab=learning", "light", "largest", null);
    await page.getByRole("radio", { name: /Encore plus grand/u }).scrollIntoViewIfNeeded();
    await shot("settings-size-1440-light");
  });
});
