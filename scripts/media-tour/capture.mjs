// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { chromium } from "@playwright/test";
import { PrismaClient } from "@prisma/client-frenchprep-v4";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

// Capture-only changes never alter application styles or saved study material.
const root = process.cwd();
const out = path.join(root, "tmp", "cinematic-tour");
await mkdir(out, { recursive: true });
const db = new PrismaClient();
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--autoplay-policy=no-user-gesture-required"],
});
const only = process.argv[2];
const captures = only
  ? JSON.parse(await readFile(path.join(out, "captures.json"), "utf8"))
  : [];
// The name to hide comes from FRENCHPREP_PRIVATE_NAME, so no real name is stored here.
const privateName = (process.env.FRENCHPREP_PRIVATE_NAME || "").trim();
const base = process.env.TOUR_BASE_URL || "http://127.0.0.1:3000";
const css =
  "nextjs-portal,.speech-hardware-status,.ai-job-bar,[data-tutor-launcher],.footer-version{display:none!important}html{scroll-behavior:auto!important}";
const pause = (p, ms) => p.waitForTimeout(ms);
async function scroll(p, amount, ms = 1100) {
  await p.evaluate(
    ({ amount, ms }) =>
      new Promise((resolve) => {
        const y = scrollY,
          start = performance.now();
        function frame(now) {
          const t = Math.min(1, (now - start) / ms);
          window.scrollTo(0, y + amount * (t * t * (3 - 2 * t)));
          if (t < 1) requestAnimationFrame(frame);
          else resolve();
        }
        requestAnimationFrame(frame);
      }),
    { amount, ms },
  );
}
async function capture(key, route, setup, action) {
  if (only && only !== key) return;
  const dir = path.join(out, "raw", key);
  await mkdir(dir, { recursive: true });
  const ctx = await browser.newContext({
    viewport: { width: 1920, height: 1200 },
    deviceScaleFactor: 1,
    colorScheme: "light",
    recordVideo: { dir, size: { width: 1920, height: 1200 } },
  });
  await ctx.route("**/api/ai/queue", (r) =>
    r.fulfill({
      json: {
        jobs: [],
        words: [],
        settings: { paused: false, autoClose: true },
      },
    }),
  );
  const p = await ctx.newPage();
  await p.addInitScript((name) => {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // With no name set, the pattern matches nothing.
    window.tourNameRe = (flags) =>
      escaped ? new RegExp(`\\b${escaped}\\b`, flags) : /(?!)/;
  }, privateName);
  await p.addInitScript(() => {
    const nameRe = window.tourNameRe;
    // Alter presentation only. Never dispatch input/change events or save edits.
    window.tourPrivacyReplacements = 0;
    const scrub = () => {
      if (!document.body) return;
      const walker = document.createTreeWalker(
        document.body,
        NodeFilter.SHOW_TEXT,
      );
      let node;
      while ((node = walker.nextNode())) {
        if (["SCRIPT", "STYLE"].includes(node.parentElement?.tagName)) continue;
        if (nameRe("i").test(node.nodeValue || "")) {
          node.nodeValue = node.nodeValue.replace(nameRe("gi"), "Alex");
          window.tourPrivacyReplacements++;
        }
      }
      document.querySelectorAll("input,textarea").forEach((el) => {
        if (nameRe("i").test(el.value || "")) {
          el.value = el.value.replace(nameRe("gi"), "Alex");
          window.tourPrivacyReplacements++;
        }
      });
    };
    document.addEventListener("DOMContentLoaded", () => {
      scrub();
      new MutationObserver(scrub).observe(document.body, {
        subtree: true,
        childList: true,
        characterData: true,
      });
      setInterval(scrub, 150);
    });
  });
  const video = p.video();
  try {
    const response = await p.goto(base + route, {
      waitUntil: "networkidle",
      timeout: 90000,
    });
    if (!response?.ok()) throw Error(`${key}: HTTP ${response?.status()}`);
    await p.addStyleTag({ content: css });
    await p.evaluate(() => document.fonts.ready);
    if (setup) await setup(p);
    if (key === "word-journey")
      await p.evaluate(() => {
        const style = document.createElement("style");
        style.textContent =
          "@keyframes tourClick{from{transform:translate(-50%,-50%) scale(.35);opacity:1}to{transform:translate(-50%,-50%) scale(1.7);opacity:0}}";
        document.head.append(style);
        const cursor = document.createElement("div");
        cursor.style.cssText =
          "position:fixed;left:-100px;top:-100px;width:25px;height:31px;z-index:2147483647;pointer-events:none;filter:drop-shadow(0 2px 3px #0005)";
        cursor.innerHTML =
          '<svg viewBox="0 0 25 31"><path d="M3 2v23l6-6 5 10 5-3-5-9h9Z" fill="white" stroke="#142337" stroke-width="2"/></svg>';
        document.body.append(cursor);
        // Put overlays in the top layer as well while the real word dialog is open.
        document.addEventListener("mousemove", (event) => {
          const dialog = document.querySelector("dialog[open]");
          if (dialog && cursor.parentElement !== dialog) dialog.append(cursor);
          cursor.style.left = event.clientX + "px";
          cursor.style.top = event.clientY + "px";
        });
        document.addEventListener("mousedown", (event) => {
          const ring = document.createElement("div");
          ring.style.cssText = `position:fixed;left:${event.clientX}px;top:${event.clientY}px;width:40px;height:40px;border:3px solid #eb9964;border-radius:50%;pointer-events:none;z-index:2147483647;animation:tourClick .5s ease-out forwards`;
          (document.querySelector("dialog[open]") || document.body).append(
            ring,
          );
          setTimeout(() => ring.remove(), 550);
        });
      });
    await p.mouse.move(1900, 1180);
    await pause(p, 400);
    await p.screenshot({ path: path.join(out, `${key}-ready.png`) });
    if (key === "writing")
      await p.screenshot({
        path: path.join(root, "docs/media/screenshots/writing-formulas.png"),
      });
    await p.evaluate(() => {
      const marker = document.createElement("div");
      marker.id = "tour-start-marker";
      marker.style.cssText =
        "position:fixed;left:0;top:0;width:24px;height:24px;background:rgb(255,0,255);z-index:2147483647;pointer-events:none";
      document.body.append(marker);
    });
    const start = performance.now();
    await pause(p, 350);
    await action(p);
    await pause(p, 250);
    const privacy = await p.evaluate(() => ({
      nameFound: window
        .tourNameRe("i")
        .test(
          document.body.innerText +
            [...document.querySelectorAll("input,textarea")]
              .map((el) => el.value)
              .join(" "),
        ),
      replacements: window.tourPrivacyReplacements,
    }));
    if (privacy.nameFound)
      throw Error(`${key}: personal name remains in capture`);
    const seconds = (performance.now() - start) / 1000;
    await ctx.close();
    const prior = captures.findIndex((c) => c.key === key);
    if (prior >= 0) captures.splice(prior, 1);
    captures.push({
      key,
      source: path.relative(root, await video.path()).replaceAll("\\", "/"),
      seconds,
      privacy,
    });
    await writeFile(
      path.join(out, "captures.json"),
      JSON.stringify(captures, null, 2),
      "utf8",
    );
    console.log(`Captured ${key}: ${seconds.toFixed(2)}s`);
  } catch (error) {
    await ctx.close();
    throw error;
  }
}
const routeFor = (a) =>
  `/flashcards?tab=activities&schedule=${a.scheduleId}&activity=${a.activityId}&attempt=${a.id}`;
try {
  await capture("home", "/", null, async (p) => {
    await pause(p, 1100);
    await scroll(p, 410);
    await pause(p, 850);
  });
  await capture(
    "plan",
    "/schedule",
    async (p) => {
      await p.getByRole("button", { name: "Semaine", exact: true }).click();
      const populated = p
        .locator(".pl-week-strip button.has-activities")
        .first();
      await populated.waitFor();
      await populated.click();
      await pause(p, 400);
      if (
        await p
          .getByText("Une pause fait partie du programme.", { exact: true })
          .isVisible()
      )
        throw Error("Planner demo still shows a rest day");
    },
    async (p) => {
      await pause(p, 700);
      await scroll(p, 280, 1100);
      await pause(p, 700);
    },
  );
  const listening = await db.scheduledActivityAttempt.findUniqueOrThrow({
    where: { id: "cmvl03lcq001kk6qgtyri7l3f" },
  });
  await capture(
    "listen",
    routeFor(listening),
    async (p) => {
      const player = p.getByRole("region", { name: "Document sonore" });
      await player
        .getByRole("button", { name: "Écouter le document", exact: true })
        .waitFor({ timeout: 60000 });
      await player.evaluate((el) =>
        window.scrollTo(0, scrollY + el.getBoundingClientRect().top - 32),
      );
    },
    async (p) => {
      const player = p.getByRole("region", { name: "Document sonore" });
      await player
        .getByRole("button", { name: "Écouter le document", exact: true })
        .click();
      await pause(p, 5500);
      await player
        .getByRole("button", { name: "Afficher la transcription", exact: true })
        .click();
      await pause(p, 3000);
      await player.getByRole("button", { name: "Pause", exact: true }).click();
    },
  );
  await capture(
    "create",
    "/flashcards?tab=activities",
    async (p) => {
      await p
        .getByRole("button", {
          name: "Créer une activité pour aujourd’hui",
          exact: true,
        })
        .click();
      await p
        .getByRole("dialog")
        .getByRole("button", { name: /Écoute Écouter et comprendre/ })
        .click();
    },
    async (p) => {
      const d = p.getByRole("dialog");
      await pause(p, 500);
      await d
        .getByRole("button", { name: /Comprendre les intentions/ })
        .click();
      await pause(p, 700);
      await d.getByRole("button", { name: /Comparer deux options/ }).click();
      await pause(p, 1000);
    },
  );
  await capture(
    "dictionary",
    "/vocabulary?mode=dictionary&view=collection&layout=cards",
    (p) =>
      p
        .locator(".dictionary-collection")
        .evaluate((el) =>
          window.scrollTo(0, scrollY + el.getBoundingClientRect().top - 24),
        ),
    async (p) => {
      await pause(p, 700);
      await scroll(p, 330);
      await pause(p, 800);
    },
  );
  await capture(
    "word-tools",
    "/study/sample-city",
    async (p) => {
      await p
        .locator(".transcript .interactive-word")
        .filter({ hasText: /^permettre$/ })
        .first()
        .scrollIntoViewIfNeeded();
    },
    async (p) => {
      const word = p
        .locator(".transcript .interactive-word")
        .filter({ hasText: /^permettre$/ })
        .first();
      await word.hover();
      await p
        .locator(".interactive-word-hover-tooltip")
        .waitFor({ state: "visible" });
      await pause(p, 1200);
      await word.click();
      await p.locator(".global-word-menu").waitFor();
      await pause(p, 1400);
      await p.mouse.click(1870, 90);
      const line = p
        .locator(".transcript .sentence")
        .nth(1)
        .locator(".interactive-text-container")
        .first();
      const box = await line.boundingBox();
      if (!box) throw Error("Phrase selection target missing");
      await p.mouse.move(box.x + 2, box.y + 10);
      await p.mouse.down();
      await p.mouse.move(
        Math.min(box.x + 480, box.x + box.width - 4),
        box.y + 10,
        { steps: 28 },
      );
      await p.mouse.up();
      await pause(p, 1400);
    },
  );
  const journeyVerb = "être";
  const orderedWords = await db.vocabularyItem.findMany({
    where: { saved: true },
    select: { french: true },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  });
  const journeyIndex = orderedWords.findIndex(
    (word) => word.french === journeyVerb,
  );
  if (journeyIndex < 0)
    throw Error("The reference verb is not in the saved collection");
  const journeyPage = Math.floor(journeyIndex / 36) + 1;
  await capture(
    "word-journey",
    `/vocabulary?mode=dictionary&view=collection&layout=cards&page=${journeyPage}`,
    async (p) => {
      const word = p
        .locator(".word-tile")
        .filter({
          has: p.getByRole("heading", { name: journeyVerb, exact: true }),
        })
        .first();
      await word.scrollIntoViewIfNeeded();
      await word.evaluate((el) =>
        window.scrollTo(0, scrollY + el.getBoundingClientRect().top - 145),
      );
    },
    async (p) => {
      const word = p
        .locator(".word-tile")
        .filter({
          has: p.getByRole("heading", { name: journeyVerb, exact: true }),
        })
        .first();
      await p.screenshot({ path: path.join(out, "journey-01-grid.png") });
      await pause(p, 650);
      const button = word.getByRole("button", {
        name: "Ouvrir la fiche",
        exact: true,
      });
      const box = await button.boundingBox();
      if (!box) throw Error("Single-card target missing");
      await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2, {
        steps: 14,
      });
      await pause(p, 200);
      await button.click();
      await p.getByRole("dialog").waitFor();
      await p.screenshot({ path: path.join(out, "journey-02-open.png") });
      await p.mouse.move(1860, 1150);
      await pause(p, 2300);
      await p.getByRole("tab", { name: "Exemples", exact: true }).click();
      await p.mouse.move(1860, 1150);
      await pause(p, 250);
      await p.screenshot({ path: path.join(out, "journey-03-examples.png") });
      await pause(p, 3000);
      await p.getByRole("tab", { name: "Conjugaison", exact: true }).click();
      await p.mouse.move(1860, 1150);
      await pause(p, 250);
      await p.screenshot({
        path: path.join(out, "journey-04-conjugation.png"),
      });
      await pause(p, 2300);
    },
  );
  await capture(
    "word-card",
    "/vocabulary?q=aller",
    async (p) => {
      await p
        .locator(".word-tile")
        .filter({ has: p.getByRole("heading", { name: "aller", exact: true }) })
        .first()
        .click();
      await p.getByRole("dialog").waitFor();
    },
    async (p) => {
      await pause(p, 500);
      await p.getByRole("tab", { name: "Exemples", exact: true }).click();
      await pause(p, 1100);
      await p.getByRole("tab", { name: "Conjugaison", exact: true }).click();
      await pause(p, 1100);
    },
  );
  await capture(
    "grammar",
    "/grammar/cmvkv0b100000k6qg986jax3x",
    null,
    async (p) => {
      await pause(p, 800);
      await scroll(p, 310);
      await pause(p, 900);
    },
  );
  const reading = await db.scheduledActivityAttempt.findUniqueOrThrow({
    where: { id: "cmvkphoa2000nk6984peq18x4" },
  });
  await capture(
    "reading",
    routeFor(reading),
    async (p) => {
      await p
        .getByRole("button", { name: "Revoir les questions", exact: true })
        .click();
      await p
        .getByText("VOS TEXTES · LISEZ AVANT DE RÉPONDRE", { exact: true })
        .scrollIntoViewIfNeeded();
    },
    async (p) => {
      await pause(p, 800);
      await scroll(p, 360);
      await pause(p, 900);
    },
  );
  const vocab = await db.scheduledActivityAttempt.findUniqueOrThrow({
    where: { id: "cmvja6ijy000vk6bc34p7o2oz" },
  });
  await capture("assess", routeFor(vocab), null, async (p) => {
    await pause(p, 1100);
    const review = p.getByRole("button", {
      name: "Revoir les questions",
      exact: true,
    });
    if (await review.count()) await review.click();
    await pause(p, 1400);
  });
  const questions = await db.quizQuestion.findMany({
    where: { lessonId: "sample-city" },
    orderBy: { id: "asc" },
  });
  await capture(
    "quiz",
    "/study/sample-city",
    async (p) => {
      await p.route("**/api/quiz", (r) => {
        const input = r.request().postDataJSON();
        return r.fulfill({
          json: input.questionId
            ? { question: questions.find((q) => q.id === input.questionId) }
            : {
                score: questions.length - 1,
                total: questions.length,
                questions,
              },
        });
      });
      await p.locator(".quiz-question-card").scrollIntoViewIfNeeded();
    },
    async (p) => {
      await pause(p, 600);
      await p
        .locator(".revision-answer-options .revision-answer-option")
        .first()
        .click();
      await pause(p, 1800);
    },
  );
  await capture(
    "writing",
    "/writing?prompt=cmvjdm2b70039k6bcf9pcboc8",
    async (p) => {
      await p.getByRole("tab", { name: "Formules", exact: true }).click();
      await p
        .getByRole("tabpanel", { name: "Formules", exact: true })
        .waitFor();
      await p
        .getByRole("region", { name: "Rédiger votre réponse" })
        .scrollIntoViewIfNeeded();
    },
    async (p) => {
      await pause(p, 1100);
      for (const name of ["Idées", "Plan", "Exemple"]) {
        await p.getByRole("tab", { name, exact: true }).click();
        await pause(p, 1300);
        if (name === "Plan")
          await p.screenshot({
            path: path.join(
              root,
              "docs/media/screenshots/writing-assistance.png",
            ),
          });
      }
    },
  );
  await capture(
    "feedback",
    "/writing?prompt=cmvjdm2b70039k6bcf9pcboc8",
    async (p) => {
      await p.getByRole("tab", { name: "Mon évaluation", exact: true }).click();
    },
    async (p) => {
      await pause(p, 900);
      await scroll(p, 340);
      await pause(p, 1000);
    },
  );
  await capture("news", "/easy-news", null, async (p) => {
    await pause(p, 700);
    await scroll(p, 290);
    await pause(p, 900);
  });
} finally {
  await browser.close();
  await db.$disconnect();
}
