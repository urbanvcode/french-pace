import fs from "node:fs";
import path from "node:path";
import { db } from "../../src/lib/db";
import { saveAnalysis } from "../../src/lib/lessons";
import { sampleAnalysis, sampleText, sampleTitle } from "../../src/lib/sample";
import { lowContrast, settle } from "./capture-helpers";
import { expectControlRowsMatch } from "./control-rows";
import { expect, test, type Locator, type Page } from "./fixtures";

/**
 * T.3d: the docked mini form and every way into it. With FRENCHPREP_TUTOR_V2=0 the old tutor is
 * back, and only the last tests run: they check the senders reach the old mini.
 * Screenshots run only when FRENCHPREP_TUTOR_DOCK_SHOTS_DIR is also set.
 */
const live = process.env.FRENCHPREP_TUTOR_V2 !== "0";
const dir = process.env.FRENCHPREP_TUTOR_DOCK_SHOTS_DIR;

const dock = (page: Page) => page.locator("[data-tutor-dock]");
const box = (page: Page) => dock(page).getByRole("textbox", { name: "Votre message au tuteur" });
const launcher = (page: Page) => page.getByRole("button", { name: "Demander au tuteur", exact: true });
const chips = (page: Page) => page.locator("[data-attached]");
const selectionBar = (page: Page) => page.getByRole("toolbar", { name: "Actions pour le texte sélectionné" });

let lessonId = "";
async function seedLesson() {
  const row = await db.lesson.create({
    data: {
      title: sampleTitle,
      sourceType: "text",
      rawText: sampleText,
      analysisStatus: "pending",
      sentences: {
        create: sampleAnalysis.sentences.map((s, orderIndex) => ({ orderIndex, frenchText: s.frenchText, englishText: "" })),
      },
    },
  });
  await saveAnalysis(row.id, sampleAnalysis);
  return row.id;
}

async function prepare(page: Page, theme = "light") {
  await page.addInitScript((theme) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
  }, theme);
  await page.route("**/api/ai/queue", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } })
      : route.fallback(),
  );
}

async function openLesson(page: Page, theme = "light") {
  await prepare(page, theme);
  await page.goto(`/study/${lessonId}?mode=reading`);
  await expect(page.getByRole("heading", { name: sampleTitle, level: 1 }).first()).toBeVisible();
  await hydrated(page);
}

/** The page is drawn before it listens, so a click or an event straight after a load can be lost. */
async function hydrated(page: Page) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(400);
}

const ready = (page: Page) => expect(page.locator('[data-tutor-surface][data-ready]')).toBeVisible();

async function selectText(element: Locator) {
  await element.evaluate((node) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    node.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
  });
}

/** The desk's panel for one word opens on a right-click of a selection in the text. */
async function selectFocusWord(page: Page, _word: string) {
  const target = page.locator(".transcript .interactive-word").first();
  await selectText(target);
  await target.dispatchEvent("contextmenu", { bubbles: true, cancelable: true });
}

const firstReply = (body: { turnId: string; text: string; conversationId?: string }) => ({
  version: 2,
  conversationId: body.conversationId ?? "conv-shared",
  title: "Une discussion",
  replayed: false,
  stats: null,
  learner: { id: `${body.turnId}-l`, role: "learner", text: body.text, parts: [], attached: [], hadImage: false, createdAt: new Date().toISOString() },
  tutor: {
    id: `${body.turnId}-t`,
    role: "tutor",
    text: "Avec plaisir.",
    parts: [
      { kind: "text", text: `Réponse à : ${body.text}` },
      { kind: "word", word: "néanmoins", grammar: "adverbe", meaning: "Malgré cela, et pourtant.", register: "soutenu", near: ["pourtant", "toutefois"] },
      { kind: "example", french: "Le projet est risqué ; néanmoins, il mérite d’être tenté.", note: "Souvent après un point-virgule." },
    ],
    attached: [],
    hadImage: false,
    createdAt: new Date().toISOString(),
  },
});

/** Answers turns, and keeps what was sent. `hold` keeps them waiting until released. */
async function answerTurns(page: Page, { hold = false } = {}) {
  const bodies: Record<string, never>[] = [];
  let release: () => void = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/tutor", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    const body = route.request().postDataJSON();
    bodies.push(body);
    if (hold) await released;
    await route.fulfill({ json: firstReply(body) }).catch(() => {});
  });
  return { bodies: bodies as unknown as Record<string, unknown>[], release };
}

test.beforeAll(async () => {
  lessonId = await seedLesson();
});
test.afterAll(async () => {
  await db.lesson.deleteMany({ where: { id: lessonId } });
});
test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await db.tutorConversation.deleteMany();
  await db.tutorNote.deleteMany();
});

test.describe("with the new tutor on", () => {
  test.skip(!live, "The new tutor is off.");

  test("there is one tutor: the launcher, no old mini, and /tutor is the new page", async ({ page }) => {
    await openLesson(page);
    await expect(launcher(page)).toBeVisible();
    await expect(page.locator(".smart-tutor")).toHaveCount(0);
    await page.goto("/tutor");
    await expect(page.locator("[data-tutor-page]")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Tuteur IA Personnel" })).toHaveCount(0);
    await expect(launcher(page)).toHaveCount(0);
    await expect(page.locator(".smart-tutor")).toHaveCount(0);
  });

  test("the launcher opens the tutor through openTutor, like every other sender", async ({ page }) => {
    await openLesson(page);
    await page.evaluate(() => {
      window.addEventListener("frenchprep:open-tutor", () => {
        (window as unknown as { opened: number }).opened = ((window as unknown as { opened?: number }).opened ?? 0) + 1;
      });
    });
    await launcher(page).click();
    await expect(dock(page)).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { opened?: number }).opened)).toBe(1);
  });

  test("docked to the edge: the page moves aside, so the lesson stays readable", async ({ page }) => {
    await openLesson(page);
    await launcher(page).click();
    await ready(page);
    await page.waitForTimeout(400);
    const panel = (await dock(page).boundingBox())!;
    expect(panel.x + panel.width).toBe(1440);
    expect(panel.y).toBe(0);
    expect(panel.height).toBe(900);
    const main = (await page.locator("main.main").boundingBox())!;
    expect(main.x + main.width).toBeLessThanOrEqual(panel.x + 1);
    const heading = (await page.getByRole("heading", { name: sampleTitle, level: 1 }).first().boundingBox())!;
    expect(heading.x + heading.width).toBeLessThanOrEqual(panel.x);
    const reading = (await page.locator(".transcript").first().boundingBox())!;
    expect(reading.width, "the lesson's text is still a column to read").toBeGreaterThan(420);
    expect(reading.x + reading.width).toBeLessThanOrEqual(panel.x);
    await expect(launcher(page)).toHaveCount(0);
    await expectControlRowsMatch(page);
    await dock(page).getByRole("button", { name: "Fermer" }).click();
    await expect(dock(page)).toHaveCount(0);
    expect((await page.locator("main.main").boundingBox())!.x + (await page.locator("main.main").boundingBox())!.width).toBe(1440);
    await expect(launcher(page)).toBeFocused();
  });

  test("Escape closes it, unless a popup inside takes the Escape first", async ({ page }) => {
    await openLesson(page);
    await launcher(page).click();
    await ready(page);
    await dock(page).locator("[data-level-control]").click();
    await expect(page.getByRole("dialog", { name: "Niveau et langue" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Niveau et langue" })).toHaveCount(0);
    await expect(dock(page)).toBeVisible();
    await box(page).focus();
    await page.keyboard.press("Escape");
    await expect(dock(page)).toHaveCount(0);
  });

  test("on its own it sees the page, in a chip that comes off, and the text goes with the message", async ({ page }) => {
    const { bodies } = await answerTurns(page);
    await openLesson(page);
    await launcher(page).click();
    await ready(page);
    const chip = chips(page).getByText(`Écran : ${sampleTitle.slice(0, 40)}`, { exact: false });
    await expect(chip).toBeVisible();
    await box(page).fill("De quoi parle ce texte ?");
    await box(page).press("Enter");
    await expect.poll(() => bodies.length).toBe(1);
    const context = bodies[0].context as { kind: string; title: string; text: string; href: string };
    expect(bodies[0].form).toBe("mini");
    expect(context.kind).toBe("screen");
    expect(context.text).toContain("Depuis septembre");
    expect(context.href).toBe(`/study/${lessonId}`);
    await page.getByRole("button", { name: /^Retirer : Écran/ }).click();
    await expect(chip).toHaveCount(0);
    await box(page).fill("Et ensuite ?");
    await box(page).press("Enter");
    await expect.poll(() => bodies.length).toBe(2);
    expect(bodies[1].context).toBeUndefined();
  });

  test("the rest of what it sees sits behind the count, each removable", async ({ page }) => {
    await db.vocabularyItem.create({ data: { french: "néanmoins", english: "t3d-test", saved: true } });
    await openLesson(page);
    await launcher(page).click();
    await ready(page);
    const more = chips(page).getByRole("button", { name: /^Voir tout ce que le tuteur voit/ });
    await expect(more).toBeVisible();
    await expect(more).toBeInViewport({ ratio: 1 });
    await more.click();
    await expect(page.getByRole("dialog", { name: "Ce que le tuteur voit aussi" })).toContainText(/mots? enregistrés?/);
    await db.vocabularyItem.deleteMany({ where: { english: "t3d-test" } });
  });

  test("expanding keeps the conversation, the same one, with a turn still on its way", async ({ page }) => {
    const { bodies, release } = await answerTurns(page, { hold: true });
    await openLesson(page);
    await launcher(page).click();
    await ready(page);
    await box(page).fill("Une question depuis la fenêtre");
    await box(page).press("Enter");
    await expect(dock(page).locator("[data-wait]")).toBeVisible();
    await dock(page).getByRole("button", { name: "Ouvrir en grand" }).click();
    await expect(page).toHaveURL(/\/tutor$/);
    await expect(page.locator("[data-tutor-page] [data-wait]")).toBeVisible();
    await expect(page.locator('[data-tutor-page] [data-pending]')).toHaveText("Une question depuis la fenêtre");
    release();
    await expect(page.locator('[data-tutor-page] [data-role="tutor"]')).toContainText("Réponse à : Une question depuis la fenêtre");
    await page.getByRole("textbox", { name: "Votre message au tuteur" }).fill("Et la suite");
    await page.getByRole("textbox", { name: "Votre message au tuteur" }).press("Enter");
    await expect.poll(() => bodies.length).toBe(2);
    expect(bodies[1].conversationId).toBe("conv-shared");
    expect(bodies[0].form).toBe("mini");
    expect(bodies[1].form).toBe("full");
  });

  test("the same conversation in both forms, across moving page and a reload", async ({ page }) => {
    const conversation = await db.tutorConversation.create({
      data: {
        title: "Déjà commencée",
        messages: {
          create: [
            { role: "learner", text: "Bonjour", createdAt: new Date(Date.now() - 2000) },
            { role: "tutor", text: "Bonjour à vous.", partsJson: JSON.stringify([{ kind: "text", text: "Bonjour à vous." }]), createdAt: new Date(Date.now() - 1000) },
          ],
        },
      },
    });
    await page.addInitScript((id) => localStorage.setItem("frenchprep:tutor-active-v2", id), conversation.id);
    await openLesson(page);
    await launcher(page).click();
    await expect(dock(page).locator('[data-role="learner"]')).toHaveText("Bonjour");
    await page.goto("/tutor");
    await expect(page.locator('[data-tutor-page] [data-role="learner"]')).toHaveText("Bonjour");
  });

  test("moving page with it open: it stays, and what it sees moves too", async ({ page }) => {
    await openLesson(page);
    await launcher(page).click();
    await ready(page);
    await expect(chips(page)).toContainText("Écran");
    await page.getByRole("link", { name: "Mes leçons" }).first().click();
    await expect(page).toHaveURL(/\/lessons/);
    await expect(dock(page)).toBeVisible();
    await expect(chips(page)).not.toContainText(sampleTitle.slice(0, 30), { timeout: 8000 });
  });

  test("from a selection: stays on the page, attached and ready, and nothing is sent", async ({ page }) => {
    const { bodies } = await answerTurns(page);
    await openLesson(page);
    const url = page.url();
    await selectText(page.getByText("Depuis septembre", { exact: false }).first());
    await selectionBar(page).getByRole("button", { name: "Plus d’options" }).click();
    await page.locator(".selection-tutor-popover").getByRole("button", { name: "Demander au tuteur", exact: true }).click();
    await expect(dock(page)).toBeVisible();
    expect(page.url()).toBe(url);
    await expect(chips(page)).toContainText("Passage :");
    await expect(box(page)).toHaveValue("Expliquez-moi ce passage.");
    await expect(box(page)).toBeFocused();
    expect(bodies).toHaveLength(0);
    await box(page).press("Enter");
    await expect.poll(() => bodies.length).toBe(1);
    expect((bodies[0].context as { kind: string }).kind).toBe("selection");
  });

  test("what the learner is writing isn't overwritten by a new request", async ({ page }) => {
    await openLesson(page);
    await launcher(page).click();
    await ready(page);
    await box(page).fill("Ma propre question");
    await page.evaluate(() =>
      window.dispatchEvent(
        new CustomEvent("frenchprep:open-tutor", {
          detail: { draft: "Autre chose", context: { kind: "word", title: "Mot : billet" } },
        }),
      ),
    );
    await expect(chips(page)).toContainText("Mot : billet");
    await expect(box(page)).toHaveValue("Ma propre question");
  });

  test("from the word menu", async ({ page }) => {
    await openLesson(page);
    const url = page.url();
    await page.locator(".interactive-word").first().click();
    const ask = page.locator(".tutor-word-actions").getByRole("button", { name: "Demander au tuteur", exact: true });
    await expect(ask).toBeAttached();
    await ask.scrollIntoViewIfNeeded();
    await ask.click();
    await expect(dock(page)).toBeVisible();
    await expect(chips(page)).toContainText("Mot :");
    await expect(box(page)).toHaveValue(/^Expliquez-moi/);
    expect(page.url()).toBe(url);
  });

  test("from the study desk: a word in the bank", async ({ page }) => {
    await openLesson(page);
    const word = sampleAnalysis.vocabularies[0].french;
    await page.getByRole("button", { name: `Demander au tuteur IA à propos de ${word}` }).click();
    await expect(chips(page)).toContainText(`Mot : ${word}`);
    await expect(box(page)).toHaveValue(new RegExp(`Expliquez-moi « ${word} »`));
  });

  test("from the study desk: the word in focus", async ({ page }) => {
    await openLesson(page);
    const word = sampleAnalysis.vocabularies[0].french;
    // A word selected in the text comes into focus through the desk's own "explain".
    await selectFocusWord(page, word);
    await page.getByRole("button", { name: new RegExp(`^Demander au tuteur à propos de`) }).click();
    await expect(chips(page)).toContainText("Mot :");
  });

  test("from the study desk: a connector", async ({ page }) => {
    await openLesson(page);
    await page.locator(".inspector-tabs").getByRole("button", { name: "Liens" }).click();
    const connector = sampleAnalysis.connectors[0].connector;
    await page.getByRole("button", { name: `Demander au tuteur IA à propos de ${connector}` }).click();
    await expect(chips(page)).toContainText(`Connecteur : ${connector}`);
    await expect(box(page)).toHaveValue(new RegExp(connector));
  });

  test("from the analysis, with the page attached since it names no context", async ({ page }) => {
    // With AI blocked, the route answers with its own rule-based analysis.
    await openLesson(page);
    await page.locator(".inspector-tabs").getByRole("button", { name: "Analyse" }).click();
    await page.locator(".analysis-synthesis-tip summary").click();
    await page.getByRole("button", { name: "Approfondir avec le Tuteur IA" }).click();
    await expect(dock(page)).toBeVisible();
    await expect(chips(page)).toContainText("Écran");
    await expect(box(page)).toHaveValue(/Conseil stratégique/);
  });

  test("from a quiz: a wrong answer offers it, with the question and both answers", async ({ page }) => {
    const { bodies } = await answerTurns(page);
    await openLesson(page);
    const quiz = sampleAnalysis.quizQuestions[0];
    const wrong = (["A", "B", "C", "D"] as const).find((letter) => letter !== quiz.correctOption)!;
    // Each answer is checked at once. Give the same letter until one is wrong.
    const ask = page.locator(".revision-answer-options").locator("xpath=ancestor::*[position()<6]").getByRole("button", { name: "Demander au tuteur", exact: true }).first();
    for (let step = 0; step < 30; step++) {
      // Its letter: a word in the answer's text has a click of its own.
      await page
        .getByRole("radiogroup", { name: "Choisir une réponse" })
        .getByRole("button", { name: new RegExp(`^${wrong} `) })
        .locator(":scope > span")
        .first()
        .click();
      await page.waitForTimeout(600);
      if (await ask.isVisible()) break;
      await page.getByRole("button", { name: "Suivante" }).click();
    }
    await ask.click();
    await expect(chips(page)).toContainText("Question :");
    await expect(box(page)).toHaveValue(/nuance/);
    await box(page).press("Enter");
    await expect.poll(() => bodies.length).toBe(1);
    const context = bodies[0].context as { kind: string; learnerAnswer: string; rightAnswer: string };
    expect(context.kind).toBe("quiz-question");
    expect(context.learnerAnswer).toMatch(new RegExp(`^${wrong} : `));
    expect(context.rightAnswer).toMatch(/^[A-D] : /);
    expect(context.rightAnswer.slice(0, 1)).not.toBe(wrong);
  });

  test("the job bar sits beside the panel, off it", async ({ page }) => {
    await page.route("**/api/ai/queue", (route) =>
      route.fulfill({
        json: {
          jobs: [{ id: "job-other", label: "Une autre génération", status: "processing", createdAt: new Date().toISOString() }],
          words: [],
          settings: { paused: false, autoClose: false },
        },
      }),
    );
    await page.goto(`/study/${lessonId}?mode=reading`);
    await launcher(page).click();
    await ready(page);
    const bar = page.getByRole("region", { name: "File des générations IA" });
    await expect(bar).toBeVisible();
    const panel = (await dock(page).boundingBox())!;
    const barBox = (await bar.boundingBox())!;
    expect(barBox.x + barBox.width).toBeLessThanOrEqual(panel.x);
  });

  test("on a phone: the panel is the screen, with no sideways scroll, and it closes back to the page", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openLesson(page);
    await launcher(page).click();
    await ready(page);
    await page.waitForTimeout(400);
    const panel = (await dock(page).boundingBox())!;
    // The phone's strip stays above it, so the queue, sound and the way out stay in reach.
    const strip = (await page.locator("[data-shelf]").boundingBox())!;
    expect(panel.y).toBeGreaterThanOrEqual(strip.y + strip.height);
    expect(panel).toMatchObject({ x: 0, width: 390 });
    expect(panel.y + panel.height).toBe(844);
    const send = (await dock(page).getByRole("button", { name: "Envoyer" }).boundingBox())!;
    expect(send.y + send.height).toBeLessThanOrEqual(844);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await expectControlRowsMatch(page);
    await dock(page).getByRole("button", { name: "Fermer" }).click();
    await expect(launcher(page)).toBeVisible();
  });

  test("selecting text inside the tutor doesn't offer to ask the tutor", async ({ page }) => {
    await answerTurns(page);
    await openLesson(page);
    await launcher(page).click();
    await ready(page);
    await box(page).fill("Bonjour");
    await box(page).press("Enter");
    const reply = dock(page).locator('[data-role="tutor"] p').first();
    await expect(reply).toBeVisible();
    // The toolbar doesn't appear while typing; a real drag moves the focus out first.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await selectText(reply);
    await selectionBar(page).getByRole("button", { name: "Plus d’options" }).click();
    const popover = page.locator(".selection-tutor-popover");
    await expect(popover.getByRole("button", { name: "Copier", exact: true })).toBeVisible();
    await expect(popover.getByRole("button", { name: "Demander au tuteur", exact: true })).toHaveCount(0);
  });

  test("text stays readable in the panel, in both themes", async ({ page }) => {
    for (const theme of ["light", "dark"]) {
      await openLesson(page, theme);
      await launcher(page).click();
      await ready(page);
      await settle(page, theme);
      const inside = await lowContrast(page);
      expect(inside.filter((line) => !line.includes("skill")), theme).toEqual([]);
      await page.evaluate(() => localStorage.clear());
    }
  });

  test.describe("screenshots", () => {
    test.skip(!dir, "Set FRENCHPREP_TUTOR_DOCK_SHOTS_DIR to capture.");
    test.setTimeout(900_000);
    test("each way in, at both widths and in both themes", async ({ page }) => {
      fs.mkdirSync(dir!, { recursive: true });
      await db.vocabularyItem.create({ data: { french: "néanmoins", english: "t3d-test", saved: true } });
      const shot = async (name: string, width: number, theme: string) => {
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(900);
        await page.mouse.move(0, 0);
        await page.screenshot({ path: path.join(dir!, `${name}-${width}-${theme}.png`), animations: "disabled" });
      };
      await answerTurns(page);
      for (const theme of ["light", "dark"])
        for (const width of [1440, 390]) {
          await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
          await prepare(page, theme);
          const lesson = async () => {
            await page.goto(`/study/${lessonId}?mode=reading`);
            await page.evaluate(() => localStorage.removeItem("frenchprep:tutor-active-v2"));
            await page.reload();
            await expect(launcher(page)).toBeVisible();
            await hydrated(page);
          };
          await lesson();
          await shot("lesson-closed", width, theme);
          await launcher(page).click();
          await ready(page);
          await shot("docked-first", width, theme);
          await box(page).fill("Pourquoi « expérimente » est au présent ici ?");
          await box(page).press("Enter");
          await expect(dock(page).locator('[data-role="tutor"]')).toBeVisible();
          await shot("docked-conversation", width, theme);
          await dock(page).getByRole("button", { name: "Ouvrir en grand" }).click();
          await expect(page.locator('[data-tutor-page] [data-role="tutor"]')).toBeVisible();
          await shot("expanded-same-conversation", width, theme);
          await lesson();
          await page.evaluate((text) => {
            window.dispatchEvent(
              new CustomEvent("frenchprep:open-tutor", {
                detail: { context: { kind: "selection", title: `Passage : ${text.slice(0, 60)}…`, text }, draft: "Expliquez-moi ce passage." },
              }),
            );
          }, sampleText.slice(0, 200));
          await ready(page);
          await shot("from-selection", width, theme);
          await lesson();
          await page.evaluate(() => {
            window.dispatchEvent(
              new CustomEvent("frenchprep:open-tutor", {
                detail: {
                  context: { kind: "quiz-question", title: "Question : Que veut réduire la ville ?", text: "Que veut réduire la ville ?", learnerAnswer: "B : le bruit", rightAnswer: "A : la circulation" },
                  draft: "Pouvez-vous m’expliquer la nuance dans le passage ?",
                },
              }),
            );
          });
          await ready(page);
          await shot("from-quiz", width, theme);
        }
      await db.vocabularyItem.deleteMany({ where: { english: "t3d-test" } });
    });
  });
});

test.describe("with the switch off: the old tutor is still the live one", () => {
  test.skip(live, "Only with FRENCHPREP_TUTOR_V2=0.");

  test("/tutor is the old page, and no launcher or dock appears", async ({ page }) => {
    await page.goto("/tutor");
    await expect(page.getByRole("heading", { name: "Tuteur IA Personnel" })).toBeVisible();
    await expect(page.locator("[data-tutor-dock], [data-tutor-launcher], [data-tutor-page]")).toHaveCount(0);
    await expect(page.locator(".smart-tutor")).toBeAttached();
  });

  test("a sender reaches the old mini, with its context as text", async ({ page }) => {
    await openLesson(page);
    await expect(page.locator(".smart-tutor")).toBeAttached();
    await page.evaluate(() =>
      window.dispatchEvent(
        new CustomEvent("frenchprep:open-tutor", {
          detail: {
            draft: "Pouvez-vous m’expliquer ?",
            context: { kind: "quiz-question", title: "Question", text: "Que veut réduire la ville ?", learnerAnswer: "B : le bruit", rightAnswer: "A : la circulation" },
          },
        }),
      ),
    );
    await expect(page.locator(".smart-tutor.open")).toBeVisible();
    const box = page.locator(".smart-tutor textarea");
    await expect(box).toHaveValue(/Pouvez-vous m’expliquer.*Que veut réduire la ville.*B : le bruit.*A : la circulation/);
  });

  test("the study desk's own sender reaches it too", async ({ page }) => {
    await openLesson(page);
    const word = sampleAnalysis.vocabularies[0].french;
    await page.getByRole("button", { name: `Demander au tuteur IA à propos de ${word}` }).click();
    await expect(page.locator(".smart-tutor.open")).toBeVisible();
    await expect(page.locator(".smart-tutor textarea")).toHaveValue(new RegExp(word));
  });
});
