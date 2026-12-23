// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "../../src/lib/db";
import { expectConformance } from "./design-conformance";
import { expect, test, type Page } from "./fixtures";
import { measureTextContrast } from "./text-contrast";

/**
 * Tutor redesign (11 Nov): the tutor as a chat. The start screen in the middle on the flag colours,
 * which disperse on the first message; the reply's options above the writing box (next steps, the
 * tutor's question's answers, actions); Rapide, Normal, Détaillé; word order, matching, conjugation,
 * role-play. AI is blocked here, so a reply is mocked at the route; seeded turns go straight to the
 * database.
 */
const box = (page: Page) => page.getByRole("textbox", { name: "Votre message au tuteur" });
const SCOPE = ["[data-tutor-page]"];

async function open(page: Page, theme = "light", width = 1440) {
  await page.setViewportSize({ width, height: 900 });
  await page.addInitScript((theme) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
  }, theme);
  await page.goto("/tutor");
  await expect(page.locator("[data-tutor-surface][data-ready]")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
}

/** Every animation has played: the arrival of parts and options, the wash leaving. */
async function calm(page: Page) {
  await page.waitForFunction(() => document.getAnimations().filter((one) => one.effect?.getTiming().iterations !== Infinity).every((animation) => animation.playState !== "running"));
}

const next = {
  kind: "next",
  source: "model",
  choices: ["Le subjonctif", "L’indicatif", "Les deux"],
  steps: [
    { kind: "reply", intent: "quiz", text: "Testez-moi sur cette règle." },
    { kind: "reply", intent: "example", text: "Donnez-moi un autre exemple." },
    { kind: "action", action: { type: "add-to-plan", label: "Ajouter à mon plan", title: "Bien que", skill: "grammar", minutes: 10 } },
  ],
};

async function seed(title: string, turns: { question: string; parts: unknown[]; next?: unknown }[]) {
  const now = Date.now();
  return db.tutorConversation.create({
    data: {
      title,
      messages: {
        create: turns.flatMap((turn, index) => [
          { role: "learner", text: turn.question, createdAt: new Date(now - 10_000 + index * 2) },
          {
            role: "tutor",
            text: "réponse",
            partsJson: JSON.stringify(turn.next ? [...turn.parts, turn.next] : turn.parts),
            createdAt: new Date(now - 10_000 + index * 2 + 1),
          },
        ]),
      },
    },
  });
}

async function openConversation(page: Page, id: string, theme = "light", width = 1440) {
  await page.addInitScript((id) => localStorage.setItem("frenchprep:tutor-active-v2", id), id);
  await open(page, theme, width);
  await expect(page.locator("[data-turn]").first()).toBeVisible();
  await calm(page);
}

const rule = { kind: "rule", title: "Bien que", lines: [{ use: "bien que + subjonctif", sample: "« Bien qu’il pleuve », nous sortons." }] };
const asking = [
  { kind: "text", text: "Voici la règle." },
  rule,
  { kind: "example", french: "Bien qu’il « fasse » froid, je sors.", note: "Subjonctif présent." },
  { kind: "text", text: "Vous voulez travailler le subjonctif ou l’indicatif ?" },
];

test("a new chat starts in the middle on the flag colours, and the first message sends the box down as they disperse", async ({ page }) => {
  await page.route("**/api/tutor", async (route) => {
    const body = route.request().postDataJSON();
    await new Promise((resolve) => setTimeout(resolve, 600));
    await route.fulfill({
      json: {
        version: 2,
        conversationId: "conv-chat",
        title: body.text,
        replayed: false,
        stats: null,
        learner: { id: "l1", role: "learner", text: body.text, parts: [], attached: [], hadImage: false, createdAt: new Date().toISOString() },
        tutor: { id: "t1", role: "tutor", text: "ok", parts: asking, next, attached: [], hadImage: false, createdAt: new Date().toISOString() },
      },
    });
  });
  await open(page);
  await expect(page.locator("[data-empty-chat]")).toBeVisible();
  await expect(page.locator(".page-wash")).toHaveCount(1);
  const middle = await page.locator("[data-composer]").boundingBox();
  expect(middle!.y).toBeLessThan(900 / 2);
  await expect(page.locator("[data-starters] li").first()).toBeVisible();
  // No bubble while waiting: the wait line says it.
  await box(page).fill("Bien que ou même si ?");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-empty-chat]")).toHaveCount(0);
  await expect(page.locator(".page-wash[data-dispersing]")).toHaveCount(1);
  await expect(page.locator("[data-reply-wait]")).toHaveCount(0);
  await expect(page.locator(".page-wash")).toHaveCount(0);
  await calm(page);
  const foot = await page.locator("[data-composer]").boundingBox();
  expect(foot!.y).toBeGreaterThan(900 / 2);
  // The reply's options sit just above the writing box.
  const options = await page.locator("[data-live-options]").boundingBox();
  expect(options!.y + options!.height).toBeLessThanOrEqual(foot!.y + 1);
});

test("a choice sends its words in one click; the answer stays ticked and the rest recede", async ({ page }) => {
  const sent: string[] = [];
  await page.route("**/api/tutor", async (route) => {
    sent.push(route.request().postDataJSON().text);
    await route.fulfill({ status: 503, json: { version: 2, error: { code: "service", message: "Le service ne répond pas.", retryable: true } } });
  });
  const conversation = await seed("Choix", [{ question: "Bien que ?", parts: asking, next }]);
  await openConversation(page, conversation.id);
  const live = page.locator("[data-live-options]");
  await expect(live.locator("[data-next-choices] button")).toHaveCount(3);
  await expect(live.locator("[data-next-step]")).toHaveCount(2);
  await live.getByRole("button", { name: /L’indicatif/ }).click();
  await expect.poll(() => sent).toEqual(["L’indicatif"]);
});

test("an older reply keeps only the answer taken, ticked; its next steps are gone", async ({ page }) => {
  const conversation = await seed("Plus tard", [
    { question: "Bien que ?", parts: asking, next },
    { question: "L’indicatif", parts: [{ kind: "text", text: "Très bien, l’indicatif." }], next: { ...next, choices: [] } },
  ]);
  await openConversation(page, conversation.id);
  const first = page.locator("[data-turn]").first();
  await expect(first.locator("[data-next-choices] [aria-pressed='true']")).toHaveText(/L’indicatif/);
  await expect(first.locator("[data-next-choices] [data-receded]")).toHaveCount(2);
  await expect(first.locator("[data-next-step]")).toHaveCount(0);
});

test("an action step does nothing until the learner clicks it", async ({ page }) => {
  const calls: unknown[] = [];
  await page.route("**/api/tutor/actions", async (route) => {
    calls.push(route.request().postDataJSON());
    await route.fulfill({ json: { result: { status: "done", message: "Ajouté à votre plan" } } });
  });
  const conversation = await seed("Action", [{ question: "Bien que ?", parts: asking, next }]);
  await openConversation(page, conversation.id);
  await page.waitForTimeout(500);
  expect(calls).toEqual([]);
  await page.locator("[data-live-options] [data-action='add-to-plan']").click();
  await expect(page.locator("[data-live-options]").getByText("Ajouté à votre plan")).toBeVisible();
  expect(calls).toHaveLength(1);
});

test("Rapide, Normal, Détaillé: the choice goes with the next message and is kept", async ({ page }) => {
  const depths: unknown[] = [];
  await page.route("**/api/tutor", async (route) => {
    depths.push(route.request().postDataJSON().depth);
    await route.fulfill({ status: 503, json: { version: 2, error: { code: "service", message: "Le service ne répond pas.", retryable: true } } });
  });
  await open(page);
  await expect(page.locator("[data-depth-control]")).toHaveAttribute("data-depth-control", "normal");
  await page.locator("[data-depth-control]").click();
  await page.getByRole("menuitem", { name: /Détaillé/ }).click();
  await expect(page.locator("[data-depth-control]")).toHaveAttribute("data-depth-control", "detailed");
  await box(page).fill("Le subjonctif ?");
  await page.keyboard.press("Enter");
  await expect.poll(() => depths).toEqual(["detailed"]);
  await page.reload();
  await expect(page.locator("[data-depth-control]")).toHaveAttribute("data-depth-control", "detailed");
});

const practice = [
  {
    kind: "conjugation",
    verb: "aller",
    tenses: [{ tense: "présent", forms: ["je vais", "tu vas", "il va", "nous allons", "vous allez", "ils vont"] }],
  },
  { kind: "order", prompt: "Remettez la phrase dans l’ordre.", words: ["Je", "ne", "sais", "pas"] },
  { kind: "match", prompt: "Associez.", pairs: [["je", "vais"], ["nous", "allons"], ["ils", "vont"]] },
];

test("word order: tap the words in order; a wrong order says so and can be tried again; a right one turns green", async ({ page }) => {
  const conversation = await seed("Ordre", [{ question: "Un exercice", parts: practice }]);
  await openConversation(page, conversation.id);
  const order = page.locator("[data-order]");
  const bank = order.getByRole("group", { name: "Mots à placer" });
  for (const word of ["ne", "Je", "sais", "pas"]) await bank.getByRole("button", { name: word, exact: true }).click();
  await expect(order.getByRole("button", { name: "Réessayer" })).toBeVisible();
  await order.getByRole("button", { name: "Réessayer" }).click();
  for (const word of ["Je", "ne", "sais", "pas"]) await bank.getByRole("button", { name: word, exact: true }).click();
  await expect(order.locator("[data-practice-done]")).toBeVisible();
});

test("matching pairs: a right pair stays, a wrong one doesn't, and all four done says so", async ({ page }) => {
  const conversation = await seed("Paires", [{ question: "Un exercice", parts: practice }]);
  await openConversation(page, conversation.id);
  const match = page.locator("[data-match]");
  const left = match.getByRole("group", { name: "À associer" });
  const right = match.getByRole("group", { name: "Partenaires" });
  await left.getByRole("button", { name: "je" }).click();
  await right.getByRole("button", { name: "vont" }).click();
  await expect(right.locator('[data-state="right"]')).toHaveCount(0);
  await right.getByRole("button", { name: "vais" }).click();
  await expect(right.locator('[data-state="right"]')).toHaveCount(1);
  for (const [a, b] of [["nous", "allons"], ["ils", "vont"]]) {
    await left.getByRole("button", { name: a, exact: true }).click();
    await right.getByRole("button", { name: b, exact: true }).click();
  }
  await expect(match.locator("[data-practice-done]")).toBeVisible();
});

test("a role-play scene offers the learner's lines as answers by the writing box", async ({ page }) => {
  const conversation = await seed("Scène", [
    {
      question: "Jouons une scène.",
      parts: [{ kind: "scene", title: "À la boulangerie", character: "La boulangère", line: "Bonjour ! Qu’est-ce que je vous sers ?" }],
      next: { kind: "next", source: "model", choices: ["Une baguette, s’il vous plaît.", "Deux croissants."], steps: [{ kind: "reply", intent: "other", text: "Changeons de scène." }] },
    },
  ]);
  await openConversation(page, conversation.id);
  await expect(page.locator('[data-part="scene"]')).toContainText("La boulangère");
  await expect(page.locator("[data-live-options] [data-next-choices] button")).toHaveCount(2);
});

for (const theme of ["light", "dark"]) {
  for (const width of [390, 664, 768, 1024, 1440]) {
    test(`${theme} ${width}: conformance, contrast and no sideways scroll, start and conversation`, async ({ page }) => {
      const conversation = await seed(`Largeur ${width}`, [
        { question: "Un exercice", parts: practice },
        { question: "Bien que ?", parts: asking, next },
      ]);
      await open(page, theme, width);
      await calm(page);
      const check = async (state: string) => {
        const sideways = await page.evaluate(() => {
          const found: string[] = [];
          if (document.documentElement.scrollWidth > innerWidth) found.push(`page ${document.documentElement.scrollWidth}`);
          for (const element of document.querySelectorAll("[data-tutor-page] *")) {
            if (element.closest(".page-wash")) continue;
            const box = element.getBoundingClientRect();
            if (box.width && box.right > innerWidth + 1) found.push(`${element.tagName} ${String(element.className).slice(0, 40)}`);
          }
          return found.slice(0, 8);
        });
        expect(sideways, `${state} sideways`).toEqual([]);
        const shelf = await page.addStyleTag({ content: "[data-shelf], [data-floating-piece] { visibility: hidden !important; }" });
        const low = (await measureTextContrast(page, SCOPE)).filter((reading) => reading.ratio < reading.needs);
        await shelf.evaluate((element) => (element as Element).remove());
        expect(low, `${state}: ${JSON.stringify(low)}`).toEqual([]);
        await expectConformance(page, SCOPE, [{ name: state }]);
      };
      await check("start");
      await page.evaluate((id) => localStorage.setItem("frenchprep:tutor-active-v2", id), conversation.id);
      await page.reload();
      await expect(page.locator("[data-turn]").first()).toBeVisible();
      await calm(page);
      await check("conversation");
    });
  }
}

test("a conversation can be renamed from its header and from the history; Escape leaves the name", async ({ page }) => {
  const conversation = await seed("how do you say hello", [{ question: "how do you say hello", parts: [{ kind: "text", text: "Bonjour." }] }]);
  await openConversation(page, conversation.id);
  const head = page.locator("[data-tutor-page] header");
  await head.locator("[data-rename-open]").click();
  const field = head.getByRole("textbox", { name: "Nom de la conversation" });
  await field.fill("Ne pas garder");
  await field.press("Escape");
  await expect(head.getByRole("heading", { level: 1 })).toHaveText("how do you say hello");
  await head.locator("[data-rename-open]").click();
  await head.getByRole("textbox", { name: "Nom de la conversation" }).fill("Dire bonjour");
  await page.keyboard.press("Enter");
  await expect(head.getByRole("heading", { level: 1 })).toHaveText("Dire bonjour");
  expect((await db.tutorConversation.findUniqueOrThrow({ where: { id: conversation.id } })).title).toBe("Dire bonjour");
  await page.getByRole("button", { name: "Historique" }).click();
  const row = page.locator("[data-history-row]", { hasText: "Dire bonjour" });
  await row.hover();
  await row.locator("[data-history-rename]").click();
  // The row is a field now, without its title as text.
  const editing = page.locator("[data-history-row] [data-rename]");
  await editing.getByRole("textbox", { name: "Nom de la conversation" }).fill("Les salutations");
  await editing.getByRole("button", { name: "Enregistrer le nom" }).click();
  await expect(page.locator("[data-history-row]", { hasText: "Les salutations" })).toBeVisible();
  await expect(head.getByRole("heading", { level: 1 })).toHaveText("Les salutations");
});

test("a highlighted phrase is one rounded band, and « Bien qu'il » keeps its apostrophe", async ({ page }) => {
  const conversation = await seed("Surlignage", [
    {
      question: "Le subjonctif ?",
      parts: [{ kind: "rule", title: "Subjonctif", lines: [{ use: "Conjonctions", sample: "« Bien qu'il pleuve », nous sortons." }] }],
    },
  ]);
  await openConversation(page, conversation.id);
  const sample = page.locator('[data-part="rule"] dd').first();
  await expect(sample).toHaveText("Bien qu'il pleuve, nous sortons.");
  const edges = await sample.locator("[data-edge]").evaluateAll((pieces) => pieces.map((piece) => (piece as HTMLElement).dataset.edge));
  expect(edges).toEqual(["start", "end"]);
  const inner = await sample.locator(".inline-quoted-term:not([data-edge])").first().evaluate((piece) => getComputedStyle(piece).borderTopLeftRadius);
  expect(inner).toBe("0px");
});
