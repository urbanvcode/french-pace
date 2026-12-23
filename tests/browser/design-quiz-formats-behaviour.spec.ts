// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/* eslint-disable @typescript-eslint/no-explicit-any */
import samples from "../../src/app/design/quiz/formats/format-samples.json";
import { lowContrast } from "./capture-helpers";
import { test, expect, type Page } from "./fixtures";
import { arrangeOrder, buildSentence, check, classifyAll, feedback, fillGaps, matchAll, open, primary, sample } from "./formats-helpers";

/**
 * The 10.3 renderers (order, classify, match, gap text, build, repeat, old typed answers) on
 * /design/quiz/formats, with real stored questions. The learner never types in any of them.
 */
const calls = (page: Page) => page.evaluate(() => (window as unknown as { __formatsSample?: { calls: { save: unknown[]; grade: string[] } } }).__formatsSample?.calls);

const keysOf = (kind: string) =>
  (samples as Record<string, any>[])
    .filter((row) =>
      kind === "order"
        ? row.task?.kind === "chronology"
        : kind === "classify"
          ? row.task?.kind === "classification"
          : kind === "match"
            ? row.responseType === "matching"
            : kind === "gapText"
              ? row.responseType === "conversation"
              : kind === "build"
                ? row.responseType === "tiles"
                : row.responseType === "repeat",
    )
    .map((row) => row.key as string);
const clickKeys = ["order", "classify", "match", "gapText", "build", "repeat"].flatMap(keysOf);
const focusedName = (page: Page) =>
  page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent?.trim() ?? "");
const note = (page: Page) => page.locator("[data-quiz-note]");

/** A second of silence as a real file, so the real player plays it. */
function silentSecond() {
  const samples = 4000;
  const wav = Buffer.alloc(44 + samples, 128);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + samples, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(samples, 24);
  wav.writeUInt32LE(samples, 28);
  wav.writeUInt16LE(1, 32);
  wav.writeUInt16LE(8, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(samples, 40);
  return wav;
}

test("U.7: a question's sound doesn't show its text in the popup", async ({ page }) => {
  await page.route("**/api/vocabulary/audio**", (route) => route.fulfill({ contentType: "audio/wav", body: silentSecond() }));
  let sentences = 0;
  await open(page, "practice-batch", "build-listen");
  await page.exposeFunction("__sawSentence", () => { sentences += 1; });
  await page.evaluate(() =>
    new MutationObserver(() => {
      if (document.querySelector("[data-sound] [data-sentence]")) (window as any).__sawSentence();
    }).observe(document.body, { subtree: true, childList: true }),
  );
  await page.getByRole("button", { name: "Écouter la phrase" }).click();
  const pill = page.locator("[data-sound]");
  await expect(pill).toBeVisible();
  await page.locator("[data-sound-entry]:visible").click();
  await expect(page.locator("[data-shelf-panel=sound] [data-sound-title]")).toHaveText("Question");
  await expect(page.locator("[data-shelf-panel=sound] [data-sentence]")).toHaveCount(0);
  expect(await pill.innerText()).not.toContain(sample("build-listen").audioText as string);
  expect(sentences).toBe(0);
});

test.describe("nothing about the key before the correction", () => {
  for (const key of clickKeys)
    test(`${key}: no mark, no right answer, and no grading until it is marked`, async ({ page }) => {
      await open(page, "practice-batch", key);
      await expect(page.locator('[data-format] [data-state="right"], [data-format] [data-state="wrong"], [data-format-expected], [data-format-feedback]')).toHaveCount(0);
      const row = sample(key);
      // One real question writes its own answer in its text; the rest must not.
      if (row.responseType === "tiles" && !row.audioText && !String(row.question).includes(row.expectedAnswer)) expect(await page.locator("[data-format]").innerText()).not.toContain(row.expectedAnswer);
      expect((await calls(page))?.grade.length).toBe(0);
    });

  test("exam: no translation, hint or sound for the learner, and nothing graded before the end", async ({ page }) => {
    for (const key of ["gap-conversation-named", "match-3", "build-plain", "order-4", "classify-2"]) {
      await open(page, "exam", key);
      await expect(page.getByRole("button", { name: /Afficher la traduction|Écouter/ })).toHaveCount(0);
      expect((await calls(page))?.grade.length).toBe(0);
    }
  });
});

test.describe("another try", () => {
  const moves: [string, (page: Page) => Promise<void>][] = [
    ["order-4", (page) => arrangeOrder(page, "order-4", true)],
    ["classify-2", (page) => classifyAll(page, "classify-2", true)],
    ["match-3", (page) => matchAll(page, "match-3", true)],
    ["gap-message", (page) => fillGaps(page, "gap-message", true)],
    ["build-plain", (page) => buildSentence(page, "build-plain", true)],
  ];
  for (const [key, act] of moves)
    // The built sentence is marked as a whole, as the verdict says; nothing says which words were right.
    test(`${key}: a wrong try says so and gives no right answer, no mark and no key`, async ({ page }) => {
      await open(page, "practice-immediate", key, "&retry=1");
      await act(page);
      await check(page);
      await expect(feedback(page)).toContainText("Faux");
      await expect(page.locator('[data-format] [data-state="right"]:not([data-build-sentence]), [data-format] [data-state="wrong"]:not([data-build-sentence]), [data-format-expected], [data-gap-corrections], [data-statement-expected], [data-clue-expected]')).toHaveCount(0);
      expect(await page.locator("[data-format]").innerText()).not.toMatch(/Bonne (réponse|catégorie|association|place)|Ordre attendu|Phrase attendue/);
    });
});

test.describe("order", () => {
  test("two round buttons move a step; the first can't go up and the last can't go down", async ({ page }) => {
    await open(page, "practice-batch", "order-4");
    const steps = page.locator("[data-step]");
    await expect(steps).toHaveCount(4);
    await expect(page.getByRole("button", { name: "Monter l’étape 1" })).toHaveAttribute("aria-disabled", "true");
    await expect(page.getByRole("button", { name: "Descendre l’étape 4" })).toHaveAttribute("aria-disabled", "true");
    const before = await steps.evaluateAll((rows) => rows.map((row) => row.getAttribute("data-step")));
    await page.getByRole("button", { name: "Monter l’étape 1" }).click({ force: true });
    expect(await steps.evaluateAll((rows) => rows.map((row) => row.getAttribute("data-step")))).toEqual(before);
    await page.getByRole("button", { name: "Descendre l’étape 1" }).click();
    const after = await steps.evaluateAll((rows) => rows.map((row) => row.getAttribute("data-step")));
    expect(after).toEqual([before[1], before[0], before[2], before[3]]);
    await expect(page.getByRole("button", { name: "Garder cet ordre" })).toHaveCount(0);
  });

  test("the keyboard stays with the step that moved, and at an end goes to its other button", async ({ page }) => {
    await open(page, "practice-batch", "order-4");
    await page.getByRole("button", { name: "Descendre l’étape 1" }).focus();
    await page.keyboard.press("Enter");
    expect(await focusedName(page)).toBe("Descendre l’étape 2");
    await page.keyboard.press("Space");
    expect(await focusedName(page)).toBe("Descendre l’étape 3");
    await page.keyboard.press("Enter");
    // At the bottom the down button is off, so the up button of the same step has the focus.
    expect(await focusedName(page)).toBe("Monter l’étape 4");
    await page.keyboard.press("Enter");
    expect(await focusedName(page)).toBe("Monter l’étape 3");
  });

  test("the order as shown counts as an answer only once it is kept or changed", async ({ page }) => {
    await open(page, "practice-batch", "order-4");
    await primary(page).click();
    await expect(note(page)).toHaveText(/\S/);
    await expect(feedback(page)).toHaveCount(0);
    await page.getByRole("button", { name: "Garder cet ordre" }).click();
    await expect(page.getByRole("button", { name: "Garder cet ordre" })).toHaveCount(0);
    await primary(page).click();
    await expect(page.locator("[data-quiz-results]")).toBeVisible();
  });

  test("a wrong order marks each step and writes the right order from the grade", async ({ page }) => {
    await open(page, "practice-immediate", "order-4");
    await arrangeOrder(page, "order-4", true);
    await check(page);
    await expect(page.locator('[data-step][data-state="wrong"]')).toHaveCount(4);
    await expect(page.getByRole("button", { name: /Monter|Descendre/ })).toHaveCount(0);
    const item = sample("order-4");
    const texts = new Map<string, string>(item.task.items.map((entry: { id: string; text: string }) => [entry.id, entry.text]));
    await expect(page.locator("[data-format-expected] li")).toHaveText(item.task.correctOrder.map((id: string) => texts.get(id)!));
    await expect(page.getByText("Mauvaise place")).toHaveCount(4);
  });

  test("a right order shows right marks and no expected panel", async ({ page }) => {
    await open(page, "practice-immediate", "order-4");
    await arrangeOrder(page, "order-4");
    await check(page);
    await expect(page.locator('[data-step][data-state="right"]')).toHaveCount(4);
    await expect(page.locator("[data-format-expected]")).toHaveCount(0);
    await expect(feedback(page)).toContainText("Juste");
  });
});

test.describe("classify", () => {
  test("each statement has a labelled group of pills; one choice per statement, changed by choosing another", async ({ page }) => {
    await open(page, "practice-batch", "classify-2");
    const item = sample("classify-2");
    for (const entry of item.task.items as { id: string; text: string }[]) {
      const group = page.locator(`[data-statement="${entry.id}"]`).getByRole("group");
      await expect(group).toHaveAccessibleName(entry.text);
      await expect(group.getByRole("button")).toHaveCount(2);
      await expect(group.locator('[aria-pressed="true"]')).toHaveCount(0);
    }
    const first = page.locator(`[data-statement="${item.task.items[0].id}"]`);
    await first.getByRole("button", { name: "Obligation" }).click();
    await expect(first.getByRole("button", { name: "Obligation" })).toHaveAttribute("aria-pressed", "true");
    await first.getByRole("button", { name: "Recommandation" }).click();
    await expect(first.getByRole("button", { name: "Obligation" })).toHaveAttribute("aria-pressed", "false");
    await expect(first.locator('[aria-pressed="true"]')).toHaveCount(1);
    await expect(page.getByText("1 sur 2 classés")).toBeVisible();
    await primary(page).click();
    await expect(note(page)).toHaveText(/\S/);
    await expect(feedback(page)).toHaveCount(0);
  });

  test("the consigne stays whole: no sentence box made from the words after its colon", async ({ page }) => {
    await open(page, "practice-batch", "classify-2");
    await expect(page.locator("[data-format-sentence]")).toHaveCount(0);
    await expect(page.getByRole("main").getByRole("heading", { level: 2 })).toContainText("obligation ou recommandation");
  });

  test("wrong: each wrong statement names the right group; locked pills ignore clicks", async ({ page }) => {
    await open(page, "practice-immediate", "classify-2");
    await classifyAll(page, "classify-2", true);
    await check(page);
    await expect(page.locator('[data-statement][data-state="wrong"]')).toHaveCount(2);
    await expect(page.locator("[data-statement-expected]")).toHaveCount(2);
    await expect(page.locator("[data-statement-expected]").first()).toContainText("Bonne catégorie");
    const pill = page.locator("[data-statement]").first().getByRole("button").first();
    await expect(pill).toHaveAttribute("aria-disabled", "true");
    const before = await page.locator('[data-statement] [aria-pressed="true"]').evaluateAll((els) => els.map((el) => el.textContent));
    await pill.click({ force: true });
    expect(await page.locator('[data-statement] [aria-pressed="true"]').evaluateAll((els) => els.map((el) => el.textContent))).toEqual(before);
  });
});

test.describe("match", () => {
  test("choose a clue, then its word: both cards show the pair by number and letter", async ({ page }) => {
    await open(page, "practice-batch", "match-3");
    await expect(page.getByText("0 sur 3")).toBeVisible();
    // The first clue is the one being worked on until another is chosen.
    await expect(page.locator('[data-clue="1"] button').first()).toHaveAttribute("aria-pressed", "true");
    await page.locator('[data-word="B"] button').first().click();
    await expect(page.locator('[data-clue="1"] button').first().locator('[aria-hidden="true"]').last()).toHaveText("B");
    await expect(page.locator('[data-word="B"] button').first().locator('[aria-hidden="true"]').last()).toHaveText("1");
    await expect(page.getByText("1 sur 3")).toBeVisible();
    // The work moves on to the next clue by itself.
    await expect(page.locator('[data-clue="2"] button').first()).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('[data-clue="1"] button').first()).toHaveAttribute("aria-pressed", "false");
  });

  test("a word already used moves to the new clue, and a pair can be taken apart", async ({ page }) => {
    await open(page, "practice-batch", "match-3");
    await page.locator("[data-word] button").nth(0).click();
    await page.locator('[data-clue="2"] button').first().click();
    await page.locator('[data-word="A"] button').first().click();
    await expect(page.getByText("1 sur 3")).toBeVisible();
    await expect(page.locator('[data-word="A"] button').first().locator('[aria-hidden="true"]').last()).toHaveText("2");
    await page.getByRole("button", { name: "Dissocier l’indice 2" }).click();
    await expect(page.getByText("0 sur 3")).toBeVisible();
    await expect(page.getByRole("button", { name: "Dissocier l’indice 2" })).toHaveCount(0);
    await expect(page.locator('[data-clue="2"] button').first()).toHaveAttribute("aria-pressed", "true");
  });

  test("a matched word moves level with its clue, so a pair reads across one line (1.7.20+3)", async ({ page }) => {
    await open(page, "practice-batch", "match-3");
    const top = async (selector: string) => (await page.locator(selector).first().boundingBox())!.y;
    await page.locator('[data-word="C"] button').first().click();
    await expect(page.getByText("1 sur 3")).toBeVisible();
    await expect.poll(async () => Math.abs((await top('[data-word="C"]')) - (await top('[data-clue="1"]')))).toBeLessThan(1);
    await page.locator('[data-word="A"] button').first().click();
    await expect.poll(async () => Math.abs((await top('[data-word="A"]')) - (await top('[data-clue="2"]')))).toBeLessThan(1);
    // The letters keep their own order; the free word fills the row left.
    await expect.poll(async () => Math.abs((await top('[data-word="B"]')) - (await top('[data-clue="3"]')))).toBeLessThan(1);
    const shots = process.env.FRENCHPREP_ROW_SHOTS_DIR;
    if (shots) await page.locator("[data-format=match]").screenshot({ path: `${shots}/match-pairs.png`, animations: "disabled" });
    // Taken apart, the word goes back among the free ones.
    await page.getByRole("button", { name: "Dissocier l’indice 1" }).click();
    await expect(page.getByText("1 sur 3")).toBeVisible();
    await expect.poll(async () => Math.abs((await top('[data-word="A"]')) - (await top('[data-clue="2"]')))).toBeLessThan(1);
  });

  test("by keyboard: Enter or Space chooses a card", async ({ page }) => {
    await open(page, "practice-batch", "match-3");
    await page.locator('[data-clue="2"] button').first().focus();
    await page.keyboard.press("Enter");
    await expect(page.locator('[data-clue="2"] button').first()).toHaveAttribute("aria-pressed", "true");
    await page.locator('[data-word="C"] button').first().focus();
    await page.keyboard.press("Space");
    await expect(page.getByText("1 sur 3")).toBeVisible();
    await expect(page.locator('[data-clue="2"] button').first().locator('[aria-hidden="true"]').last()).toHaveText("C");
  });

  test("a card is named with its number, text and pair, for a screen reader", async ({ page }) => {
    await open(page, "practice-batch", "match-3");
    await page.locator('[data-word="A"] button').first().click();
    expect(await page.locator('[data-clue="1"] button').first().getAttribute("aria-label")).toMatch(/^Indice 1 : .+, avec .+$/);
    await expect(page.locator('[data-word="A"] button').first()).toHaveAccessibleName(/^Mot A : .+, avec l’indice 1$/);
  });

  test("wrong: each wrong clue says the right word; cards lock", async ({ page }) => {
    await open(page, "practice-immediate", "match-5");
    await matchAll(page, "match-5", true);
    await check(page);
    await expect(page.locator("[data-clue-expected]")).toHaveCount(5);
    await expect(page.locator('[data-clue] button[data-state="wrong"]')).toHaveCount(5);
    await expect(page.getByRole("button", { name: /^Dissocier/ })).toHaveCount(0);
    const before = await page.locator("[data-clue] button").first().getAttribute("aria-label");
    await page.locator("[data-word] button").nth(0).click({ force: true });
    expect(await page.locator("[data-clue] button").first().getAttribute("aria-label")).toBe(before);
  });

  test("sound and word hover stay on French: a French-to-English match has sound only on the clues", async ({ page }) => {
    await open(page, "practice-batch", "match-fr-en");
    await expect(page.getByRole("button", { name: /^Écouter l’indice/ })).toHaveCount(3);
    await expect(page.getByRole("button", { name: /^Écouter le mot/ })).toHaveCount(0);
    await expect(page.locator("[data-clue] .interactive-word").first()).toBeVisible();
    await expect(page.locator("[data-word] .interactive-word")).toHaveCount(0);
    await expect(page.locator("[data-word] [lang=en]").first()).toBeVisible();
  });
});

test.describe("gap text", () => {
  test("the gaps are named buttons; the choices appear for the one being worked on, as radios", async ({ page }) => {
    await open(page, "practice-batch", "gap-conversation-named");
    const item = sample("gap-conversation-named");
    await expect(page.getByRole("button", { name: "Lacune 1", exact: true })).toHaveAttribute("aria-current", "step");
    const panel = page.locator("[data-gap-panel]");
    await expect(panel.getByRole("radiogroup")).toHaveAccessibleName(`Lacune 1 sur ${item.gaps.length}`);
    await expect(panel.getByRole("radio")).toHaveCount(item.gaps[0].options.length);
    await expect(page.getByText(`0 sur ${item.gaps.length} lacunes complétées`)).toBeVisible();
    await panel.getByRole("radio").nth(1).click();
    await expect(page.getByRole("button", { name: `Lacune 1 : ${item.gaps[0].options[1]}` })).toBeVisible();
    // The panel moved to the next gap and the keyboard went with it.
    await expect(panel.getByRole("radiogroup")).toHaveAccessibleName(`Lacune 2 sur ${item.gaps.length}`);
    expect(await page.evaluate(() => document.activeElement?.getAttribute("role"))).toBe("radio");
    await expect(page.getByText(`1 sur ${item.gaps.length} lacunes complétées`)).toBeVisible();
  });

  test("digits 1 to 4 choose inside the choices, and nowhere else", async ({ page }) => {
    await open(page, "practice-batch", "gap-conversation-named");
    const item = sample("gap-conversation-named");
    await page.locator("[data-gap-panel]").getByRole("radio").first().focus();
    await page.keyboard.press("3");
    await expect(page.getByRole("button", { name: `Lacune 1 : ${item.gaps[0].options[2]}` })).toBeVisible();
    await page.keyboard.press("2");
    await expect(page.getByRole("button", { name: `Lacune 2 : ${item.gaps[1].options[1]}` })).toBeVisible();
    // Focus on a gap button, not in the choices: the digit does nothing.
    await page.getByRole("button", { name: "Lacune 3", exact: true }).focus();
    await page.keyboard.press("1");
    await expect(page.getByRole("button", { name: /^Lacune 3 :/ })).toHaveCount(0);
  });

  test("up and down move between the choices without choosing", async ({ page }) => {
    await open(page, "practice-batch", "gap-conversation-named");
    const radios = page.locator("[data-gap-panel]").getByRole("radio");
    await radios.first().focus();
    await page.keyboard.press("ArrowDown");
    await expect(radios.nth(1)).toBeFocused();
    await expect(page.getByRole("button", { name: /^Lacune 1 :/ })).toHaveCount(0);
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowUp");
    await expect(radios.last()).toBeFocused();
  });

  test("a filled gap can be changed; when all are filled the choices stay for the one chosen", async ({ page }) => {
    await open(page, "practice-batch", "gap-message");
    const item = sample("gap-message");
    await fillGaps(page, "gap-message");
    await expect(page.getByText(/Toutes les lacunes sont remplies/)).toBeVisible();
    await page.getByRole("button", { name: /^Lacune 1 :/ }).click();
    await expect(page.locator("[data-gap-panel]").getByRole("radiogroup")).toHaveAccessibleName(`Lacune 1 sur ${item.gaps.length}`);
    const right = item.gaps[0].correctIndex as number;
    await expect(page.locator("[data-gap-panel]").getByRole("radio").nth(right)).toHaveAttribute("aria-checked", "true");
    const other = (right + 1) % item.gaps[0].options.length;
    await page.locator("[data-gap-panel]").getByRole("radio").nth(other).click();
    await expect(page.getByRole("button", { name: `Lacune 1 : ${item.gaps[0].options[other]}` })).toBeVisible();
  });

  test("a message and a text keep their layouts", async ({ page }) => {
    await open(page, "practice-batch", "gap-message");
    await expect(page.getByRole("article", { name: "Le message" })).toBeVisible();
    await expect(page.locator("[data-turn]")).toHaveCount(0);
    await open(page, "practice-batch", "gap-text-title");
    await expect(page.getByRole("article", { name: sample("gap-text-title").textTitle })).toBeVisible();
    await open(page, "practice-batch", "gap-conversation-plain");
    await expect(page.locator("[data-turn]")).toHaveCount(sample("gap-conversation-plain").turns.length);
  });

  test("one translation button opens the question's and every line's English, with a number where each gap is", async ({ page }) => {
    await open(page, "practice-batch", "gap-conversation-plain");
    const item = sample("gap-conversation-plain");
    await expect(page.locator("[lang=en]")).toHaveCount(0);
    await page.getByRole("button", { name: "Afficher la traduction" }).click();
    await expect(page.locator("[data-turn] [lang=en]")).toHaveCount(item.turns.length);
    await expect(page.locator("[data-format-english]")).toHaveCount(1);
    const english = (await page.locator("[data-turn] [lang=en]").allInnerTexts()).join(" ");
    expect(english).toMatch(/\(1\)/);
    expect(english).not.toMatch(/\{\{/);
    await page.getByRole("button", { name: "Masquer la traduction" }).click();
    await expect(page.locator("[lang=en]")).toHaveCount(0);
  });

  test("sound only on lines with no gap in them; French words keep their hover", async ({ page }) => {
    await page.route("**/api/vocabulary/**", (route) => route.fulfill({ json: { entries: [], word: null } }));
    await open(page, "practice-batch", "gap-conversation-named");
    const item = sample("gap-conversation-named");
    const whole = item.turns.filter((turn: { french: string }) => !/\{\{/.test(turn.french)).length;
    await expect(page.getByRole("button", { name: /^Écouter la réplique/ })).toHaveCount(whole);
    const word = page.locator("[data-turn] .interactive-word").first();
    await expect(word).toBeVisible();
    await word.hover();
    await expect(page.locator(".interactive-word-hover-tooltip")).toBeVisible({ timeout: 10_000 });
  });

  test("wrong: each wrong gap shows the right option", async ({ page }) => {
    await open(page, "practice-immediate", "gap-conversation-named");
    const item = sample("gap-conversation-named");
    await fillGaps(page, "gap-conversation-named", true);
    await check(page);
    await expect(page.locator("[data-gap-corrections] li")).toHaveCount(item.gaps.length);
    await expect(page.locator('[data-gap-corrections] li[data-state="wrong"]')).toHaveCount(item.gaps.length);
    await expect(page.locator("[data-gap-panel]")).toHaveCount(0);
    for (const [index, gap] of (item.gaps as { options: string[]; correctIndex: number }[]).entries())
      await expect(page.locator("[data-gap-corrections] li").nth(index)).toContainText(`Bonne réponse : ${gap.options[gap.correctIndex]}`);
  });

  test("right: marks right, nothing to correct", async ({ page }) => {
    await open(page, "practice-immediate", "gap-message");
    await fillGaps(page, "gap-message");
    await check(page);
    await expect(page.locator('[data-gap-corrections] li[data-state="right"]')).toHaveCount(sample("gap-message").gaps.length);
    await expect(page.locator("[data-gap-corrections]")).not.toContainText("Bonne réponse");
  });
});

test.describe("build", () => {
  test("choose words to place them, choose a placed word to take it back; used words stay but go quiet", async ({ page }) => {
    await open(page, "practice-batch", "build-plain");
    const tiles = sample("build-plain").tokens as string[];
    await expect(page.getByText(`0 sur ${tiles.length}`)).toBeVisible();
    await page.locator('[data-pool-index="2"]').click();
    await page.locator('[data-pool-index="0"]').click();
    await expect(page.getByText(`2 sur ${tiles.length}`)).toBeVisible();
    await expect(page.locator('[data-pool-index="2"]')).toHaveAttribute("aria-disabled", "true");
    const placed = page.locator("[data-sentence-position]");
    await expect(placed).toHaveText([tiles[2], tiles[0]]);
    await placed.first().click();
    await expect(placed).toHaveText([tiles[0]]);
    await expect(page.locator('[data-pool-index="2"]')).not.toHaveAttribute("aria-disabled", "true");
    await page.getByRole("button", { name: "Recommencer la phrase" }).click();
    await expect(placed).toHaveCount(0);
    await expect(page.getByText("Choisissez les mots dans l’ordre…")).toBeVisible();
  });

  test("a used word does nothing when pressed again", async ({ page }) => {
    await open(page, "practice-batch", "build-plain");
    await page.locator('[data-pool-index="1"]').click();
    await page.locator('[data-pool-index="1"]').click({ force: true });
    await expect(page.locator("[data-sentence-position]")).toHaveCount(1);
  });

  test("the keyboard goes to the next free word after one is placed, and Backspace takes back the last", async ({ page }) => {
    await open(page, "practice-batch", "build-plain");
    await page.locator('[data-pool-index="0"]').focus();
    await page.keyboard.press("Enter");
    expect(await page.evaluate(() => document.activeElement?.getAttribute("data-pool-index"))).toBe("1");
    await page.keyboard.press("Space");
    expect(await page.evaluate(() => document.activeElement?.getAttribute("data-pool-index"))).toBe("2");
    await expect(page.locator("[data-sentence-position]")).toHaveCount(2);
    await page.keyboard.press("Backspace");
    await expect(page.locator("[data-sentence-position]")).toHaveCount(1);
    // A placed word, chosen from the keyboard, goes back to the words.
    await page.locator('[data-sentence-position="0"]').focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("[data-sentence-position]")).toHaveCount(0);
  });

  test("a complete sentence is an answer; a half one is not", async ({ page }) => {
    await open(page, "practice-batch", "build-plain");
    await page.locator('[data-pool-index="0"]').click();
    await primary(page).click();
    await expect(note(page)).toHaveText(/\S/);
    await expect(feedback(page)).toHaveCount(0);
    await page.getByRole("button", { name: "Recommencer la phrase" }).click();
    await buildSentence(page, "build-plain");
    await primary(page).click();
    await expect(page.locator("[data-quiz-results]")).toBeVisible();
  });

  test("right: marked right; wrong: the sentence is shown with its slips and the right one under it", async ({ page }) => {
    await open(page, "practice-immediate", "build-plain");
    await buildSentence(page, "build-plain");
    await check(page);
    await expect(page.locator('[data-build-sentence][data-state="right"]')).toHaveCount(1);
    await expect(page.locator("[data-format-expected]")).toHaveCount(0);
    // The first attempt is saved; start a fresh one.
    await page.evaluate(() => localStorage.clear());
    await open(page, "practice-immediate", "build-plain");
    await buildSentence(page, "build-plain", true);
    await check(page);
    await expect(page.locator('[data-build-sentence][data-state="wrong"]')).toHaveCount(1);
    await expect(page.locator("[data-format-expected]")).toContainText(sample("build-plain").expectedAnswer.slice(0, 20));
    // The learner's words are shown plainly, in the order placed, with no crossed-out diff; the right sentence has the right state.
    const tokens = sample("build-plain").tokens as string[];
    const placed = tokens.map((_, index) => tokens[tokens.length - 1 - index]).join(" ").replace(/\s+([,.])/g, "$1");
    await expect(page.locator("[data-build-sentence]")).toHaveText(placed);
    await expect(page.locator("[data-build-sentence] mark, [data-build-sentence] del, [data-build-sentence] s")).toHaveCount(0);
    await expect(page.locator("[data-format-expected]")).toHaveAttribute("data-state", "right");
    await expect(page.locator("[data-format-expected]")).toContainText("Phrase attendue");
    await expect(page.locator("[data-build-pool]")).toHaveCount(0);
  });

  test("a listening build has one labelled listen button and the sentence isn't written out", async ({ page }) => {
    await open(page, "practice-batch", "build-listen");
    await expect(page.getByRole("button", { name: "Écouter la phrase" })).toBeVisible();
    expect(await page.locator("[data-format]").innerText()).not.toContain(sample("build-listen").audioText as string);
  });
});

test.describe("repeat", () => {
  test("a toggle button says the learner repeated it; it can be taken back; the voice isn't judged", async ({ page }) => {
    await open(page, "practice-batch", "repeat");
    const done = page.locator("[data-repeat-done]");
    await expect(done).toHaveAttribute("aria-pressed", "false");
    await primary(page).click();
    await expect(feedback(page)).toHaveCount(0);
    await done.click();
    await expect(done).toHaveAttribute("aria-pressed", "true");
    await expect(done).toHaveText("Phrase répétée");
    await done.click();
    await expect(done).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByText(/n’est pas évaluée automatiquement/)).toBeVisible();
    await expect(page.locator("[data-repeat-phrase]")).toHaveText(sample("repeat").audioText);
    await expect(page.getByRole("button", { name: "Écouter la phrase" })).toBeVisible();
  });

  test("the sentence is shown once: in its own card, not again in a box", async ({ page }) => {
    await open(page, "practice-immediate", "repeat");
    await expect(page.locator("[data-format-sentence]")).toHaveCount(0);
  });

  test("marking it says right, and the button locks", async ({ page }) => {
    await open(page, "practice-immediate", "repeat");
    await page.locator("[data-repeat-done]").click();
    await check(page);
    await expect(feedback(page)).toContainText("Juste");
    await expect(page.locator("[data-repeat-done]")).toHaveAttribute("aria-disabled", "true");
    await page.locator("[data-repeat-done]").click({ force: true });
    await expect(page.locator("[data-repeat-done]")).toHaveAttribute("aria-pressed", "true");
  });
});

test.describe("old typed answers", () => {
  test("shown for reading only: the typed words, the right ones beside them, and no field anywhere", async ({ page }) => {
    await open(page, "review", "legacy-gaps", "", "light", "legacy");
    await expect(page.locator("[data-format] input, [data-format] textarea, [data-format] [contenteditable=true]")).toHaveCount(0);
    await expect(page.locator('[data-review="legacyTyped"]')).toBeVisible();
    await expect(page.getByText("Votre réponse").first()).toBeVisible();
    await expect(page.getByText("Question à réponse écrite")).toBeVisible();
    await expect(page.locator('[data-review="legacyTyped"] li')).toHaveCount(2);
    await expect(page.locator('[data-review="legacyTyped"] li[data-state="wrong"] mark').first()).toBeVisible();
  });

  test("a plain typed answer reads with its slip marked, and a missing one says so", async ({ page }) => {
    await open(page, "review", ["legacy-repair", "legacy-text"], "", "light", "legacy");
    await expect(page.locator('[data-review="legacyTyped"] li')).toHaveCount(1);
    await expect(page.locator('[data-review="legacyTyped"]')).not.toContainText("Sans réponse");
    await page.keyboard.press("ArrowRight");
    await expect(page.locator('[data-review="legacyTyped"]')).toContainText("Sans réponse");
  });
});

test.describe("results: a read-only view for every format", () => {
  const cases: [string, (page: Page) => Promise<void>, string][] = [
    ["order-4", (page) => arrangeOrder(page, "order-4", true), "order"],
    ["classify-2", (page) => classifyAll(page, "classify-2", true), "classify"],
    ["match-3", (page) => matchAll(page, "match-3", true), "match"],
    ["gap-message", (page) => fillGaps(page, "gap-message", true), "gapText"],
    ["build-plain", (page) => buildSentence(page, "build-plain", true), "build"],
    ["repeat", (page) => page.locator("[data-repeat-done]").click(), "repeat"],
  ];
  for (const [key, act, kind] of cases)
    test(`${kind}: your answer beside the right one`, async ({ page }) => {
      await open(page, "practice-batch", key);
      await act(page);
      await primary(page).click();
      const view = page.locator(`[data-review-item="${key}"]`);
      await expect(view.locator(`[data-review="${kind}"]`)).toBeVisible();
      await expect(view).toContainText("Votre réponse");
      if (kind !== "repeat") await expect(view).toContainText("Bonne réponse");
      if (kind === "build") await expect(view.locator("mark")).toHaveCount(0);
      expect(await view.locator("input, textarea").count()).toBe(0);
    });

  test("a right answer shows no second 'right answer' line", async ({ page }) => {
    await open(page, "practice-batch", "order-4");
    await arrangeOrder(page, "order-4");
    await primary(page).click();
    const view = page.locator('[data-review-item="order-4"]');
    await expect(view).toContainText("Votre réponse");
    await expect(view).not.toContainText("Bonne réponse");
  });

  test("an unanswered question in a review says so", async ({ page }) => {
    await open(page, "review", ["order-4", "match-3", "gap-message", "build-plain"]);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(feedback(page)).toContainText("Sans réponse");
  });
});

test.describe("keys", () => {
  test("left and right still change question, and a number picks nothing outside the gap choices", async ({ page }) => {
    await open(page, "practice-batch", ["order-4", "classify-2", "match-3"]);
    await expect(page.getByText("Question 1 sur 3")).toBeVisible();
    await page.keyboard.press("1");
    await page.keyboard.press("ArrowRight");
    await expect(page.getByText("Question 2 sur 3")).toBeVisible();
    await page.keyboard.press("ArrowLeft");
    await expect(page.getByText("Question 1 sur 3")).toBeVisible();
    await expect(page.locator('[data-format] [aria-pressed="true"]')).toHaveCount(0);
  });

  test("every control of every format can be reached with Tab", async ({ page }) => {
    for (const key of ["order-4", "classify-2", "match-3", "build-plain", "repeat", "gap-message"]) {
      await open(page, "practice-batch", key);
      const expected = await page.locator("[data-format] button, [data-format] [tabindex='0']").evaluateAll((els) =>
        els
          .filter((el) => !(el as HTMLButtonElement).disabled && el.getAttribute("tabindex") !== "-1" && (el as HTMLElement).offsetParent !== null)
          .map((el) => el.getAttribute("aria-label") ?? el.textContent?.trim() ?? ""),
      );
      expect(expected.length, key).toBeGreaterThan(2);
      const seen = new Set<string>();
      await page.locator("[data-format]").first().evaluate((el) => {
        const before = el.previousElementSibling as HTMLElement | null;
        (before ?? (document.querySelector("[data-quiz-mode]") as HTMLElement))?.focus?.();
      });
      for (let press = 0; press < 80; press++) {
        await page.keyboard.press("Tab");
        const name = await focusedName(page);
        seen.add(name);
        if (/^(Vérifier|Corriger|Terminer)/.test(name)) break;
      }
      for (const name of expected) expect(seen.has(name), `${key}: ${name}`).toBeTruthy();
    }
  });
});

test.describe("motion and space", () => {
  /** Where the first step sits, frame by frame, from just before the correction for a second. */
  async function stepsLeftEdge(page: Page) {
    await arrangeOrder(page, "order-4", true);
    const sampling = page.evaluate(async () => {
      const step = document.querySelector("[data-step]")!;
      const seen: number[] = [];
      const end = performance.now() + 1200;
      while (performance.now() < end) {
        const box = step.getBoundingClientRect();
        seen.push(Math.round(box.left * 100) / 100, Math.round(box.top * 100) / 100);
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
      return seen;
    });
    await check(page);
    return sampling;
  }

  test("a wrong step moves a little, so the test below can tell stillness from movement", async ({ page }) => {
    await open(page, "practice-immediate", "order-4");
    const seen = await stepsLeftEdge(page);
    expect(new Set(seen).size).toBeGreaterThan(2);
  });

  test("movement respects reduced motion: nothing moves when a step is marked wrong", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, "practice-immediate", "order-4");
    const seen = await stepsLeftEdge(page);
    // The marks arrive and the page may settle once, but no step sways or slides.
    const lefts = seen.filter((_, index) => index % 2 === 0);
    expect(new Set(lefts).size).toBe(1);
  });

  for (const theme of ["light", "dark"])
    test(`phone width, ${theme}: nothing overflows or hides, on every real shape, answering and reviewing`, async ({ page }) => {
      test.setTimeout(400_000);
      await page.setViewportSize({ width: 390, height: 844 });
      for (const mode of ["practice-batch", "review"]) {
        await open(page, mode, clickKeys, "&english=1", theme);
        for (const key of clickKeys) {
          await page.evaluate(() => Promise.all(document.getAnimations().filter((one) => one.effect?.getTiming().iterations !== Infinity).map((animation) => animation.finished.catch(() => {}))));
          const wide = await page.evaluate(() => {
            const box = document.querySelector("[data-format]")!.getBoundingClientRect();
            return {
              page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
              past: Array.from(document.querySelectorAll("[data-format] *"))
                .filter((el) => {
                  const rect = el.getBoundingClientRect();
                  return rect.width > 0 && rect.right > box.right + 1;
                })
                .map((el) => `${el.tagName}.${String(el.className).slice(0, 30)}`)
                .slice(0, 6),
              small: Array.from(document.querySelectorAll("[data-format] button, [data-format] [role=radio]"))
                .filter((el) => {
                  const rect = el.getBoundingClientRect();
                  return rect.width > 0 && (rect.height < 28 || rect.width < 28);
                })
                .map((el) => el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 20) ?? "")
                .slice(0, 6),
            };
          });
          expect(wide.page, `${mode} ${key}`).toBeLessThanOrEqual(0);
          expect(wide.past, `${mode} ${key}`).toEqual([]);
          expect(wide.small, `${mode} ${key} small targets`).toEqual([]);
          expect(await lowContrast(page), `${theme} ${mode} ${key}`).toEqual([]);
          await page.keyboard.press("ArrowRight");
        }
      }
    });
});

test.describe("saving and restoring", () => {
  test("an answer survives a reload, as the shell saves it", async ({ page }) => {
    await open(page, "practice-batch", "match-3");
    await page.locator('[data-word="C"] button').first().click();
    await expect(page.getByText("1 sur 3")).toBeVisible();
    await expect.poll(async () => (await calls(page))?.save.length).toBeGreaterThan(0);
    await page.reload();
    await expect(page.locator("[data-quiz-mode]")).not.toHaveAttribute("data-quiz-phase", "loading");
    await expect(page.getByText("1 sur 3")).toBeVisible();
    await open(page, "practice-batch", "build-plain");
    await page.locator('[data-pool-index="3"]').click();
    await page.locator('[data-pool-index="1"]').click();
    await expect.poll(async () => (await calls(page))?.save.length).toBeGreaterThan(1);
    await page.reload();
    await expect(page.locator("[data-quiz-mode]")).not.toHaveAttribute("data-quiz-phase", "loading");
    const tokens = sample("build-plain").tokens as string[];
    await expect(page.locator("[data-sentence-position]")).toHaveText([tokens[3], tokens[1]]);
  });
});
