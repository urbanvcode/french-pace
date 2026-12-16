// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { test, expect } from "./fixtures";
import { db } from "../../src/lib/db";
import { seedLandings } from "./landings-fixture";
import { seedActivities } from "./activites-fixture";
import { dailyFrenchSchema } from "../../src/lib/daily-french";
import { generatedGrammarSchema } from "../../src/lib/generated-content";
import { SWAP_KINDS, swapLeftovers, total, type Leftovers } from "./token-swap";

/**
 * The token swap test (14.0, private/docs/overhaul/PLAN.md): the shared tokens for colour, radius, type,
 * material and motion are each set to a sentinel, and every route is read back. Whatever keeps its
 * own value would be left behind by a redesign made from the shared system.
 *
 * Like `check:design`, it is a ratchet: `tests/browser/token-swap-baseline.json` holds what each
 * route still leaves behind (the old screens' rules in globals.css, which 14.2a moves to tokens), a
 * route may only go down, and a route not listed must leave nothing. FRENCHPREP_TOKEN_SWAP_RECORD=1
 * writes today's counts, lowering only, except when the file doesn't exist yet.
 */
type Baseline = Record<string, Partial<Record<(typeof SWAP_KINDS)[number], number>>>;
const baselineFile = path.join(process.cwd(), "tests/browser/token-swap-baseline.json");
const baseline: Baseline = fs.existsSync(baselineFile) ? JSON.parse(fs.readFileSync(baselineFile, "utf8")) : {};
const record = process.env.FRENCHPREP_TOKEN_SWAP_RECORD === "1";
const recorded: Baseline = {};
const prefix = `token-swap-${Date.now()}`;
const ids: Record<string, string> = {};

const STATIC = [
  "/",
  "/analyser",
  "/analyser/tendances",
  "/daily-french",
  "/easy-news",
  "/exams",
  "/flashcards",
  "/grammar",
  "/grammar-lab",
  "/grammar-lab/studio",
  "/grammar/legacy",
  "/import",
  "/lessons",
  "/listening",
  "/new",
  "/progress",
  "/aide",
  "/aide/planifier",
  "/reading",
  "/schedule",
  "/settings",
  "/settings/audio-lab",
  "/speaking",
  "/text-analysis",
  "/tutor",
  "/vocabulary",
  "/writing",
];
const text =
  "La ville prépare de nouveaux espaces pour les habitants. Les équipes travaillent ensemble pour améliorer les déplacements du quotidien.";

const examUnit = {
  id: "u1",
  title: "Tâche 1",
  instructions: "Écrivez un message à un ami.",
  documents: [],
  turns: [],
  spokenPrompt: "",
  visualOptions: [],
  questions: [],
  opening: "",
  facts: [],
  plan: { id: "u1", type: "task1", level: "B1", count: 0, prep: 0, seconds: 0, min: 60, max: 120, preview: 0, response: 0, presentation: "written" },
};
const dailyContent = dailyFrenchSchema.parse({
  titleFrench: "Le café du matin",
  settingFrench: "Vous entrez dans un café de quartier. Camille vous accueille et vous aide à choisir.",
  objectiveFrench: "Commander au café et échanger quelques mots avec votre interlocuteur.",
  turns: Array.from({ length: 6 }, (_, i) => ({
    speaker: "Camille",
    partnerFrench: `Bonjour ! Vous voulez une table près de la fenêtre ? (${i + 1})`,
    partnerEnglish: "A friendly line from Camille.",
    promptFrench: "Comment accepter la proposition poliment ?",
    promptEnglish: "Choose the most natural reply.",
    correctIndex: 0,
    options: [
      { french: "Oui, avec plaisir. Merci !", english: "A natural and polite reply.", feedbackFrench: "Cette formulation convient au contexte." },
      { french: "Je ne comprends pas cette proposition.", english: "I don't understand.", feedbackFrench: "Vous pouvez répondre plus directement." },
      { french: "Je vais réfléchir à votre demande.", english: "I will consider your request.", feedbackFrench: "Le ton est un peu trop formel." },
    ],
    coach: [
      {
        type: "word",
        target: "Bonjour",
        title: "Une salutation naturelle",
        explanationFrench: "Bonjour ouvre l’échange avec une formule simple et polie.",
        explanationEnglish: "A simple greeting starts the conversation politely.",
        english: "Hello",
        definitionFrench: "Une salutation.",
        simplifiedPronunciation: "bon-zhoor",
      },
    ],
  })),
});
const grammarLesson = {
  titleFrench: "Comprendre les temps du récit",
  titleEnglish: "Narrative tenses",
  level: "B1",
  tags: ["temps"],
  summaryFrench: "Comprendre une action passée.",
  summaryEnglish: "Understand a past event.",
  ruleFrench: "Pour comprendre un récit, comparez les actions terminées et les habitudes passées.",
  ruleEnglish: "Compare completed actions and past habits.",
  examples: [
    { french: "Je suis parti hier.", english: "I left yesterday." },
    { french: "Je marchais chaque jour.", english: "I walked every day." },
    { french: "Nous avons compris le texte.", english: "We understood the text." },
  ],
  pitfalls: [{ french: "Comparez le contexte avant de choisir le temps.", english: "Compare the context first." }],
  questions: Array.from({ length: 4 }, (_, i) => ({
    id: `q${i}`,
    question: "Quel temps convient à une action terminée ?",
    options: ["passé composé", "présent", "futur", "impératif"],
    correctIndex: 0,
    explanation: "Le passé composé présente une action terminée.",
  })),
};
// The grammar lesson is created only after the static routes have been read, so the empty-state
// routes (/grammar, /grammar-lab, /grammar/legacy) still see an empty library.
async function createGrammar() {
  if (ids.grammar) return;
  ids.grammar = (
    await db.grammarLesson.create({
      data: {
        concept: `${prefix} narrative tenses`,
        titleFrench: grammarLesson.titleFrench,
        level: "B1",
        summaryFrench: grammarLesson.summaryFrench,
        lessonJson: JSON.stringify(generatedGrammarSchema.parse(grammarLesson)),
      },
    })
  ).id;
}
async function deleteGrammar() {
  await db.grammarLesson.deleteMany({ where: { concept: { startsWith: prefix } } });
  delete ids.grammar;
}

test.describe.configure({ mode: "serial" });
test.skip(!process.env.FRENCHPREP_TEST_DATABASE_URL, "Requires an isolated database.");

test.beforeAll(async () => {
  await seedLandings("many");
  await seedActivities("many");
  ids.study = (
    await db.lesson.create({ data: { title: `${prefix} lecture`, sourceType: "text", primarySkill: "reading", rawText: text, cefrLevel: "B1" } })
  ).id;
  ids.news = (
    await db.newsStory.create({
      data: {
        sourceKey: "franceinfo",
        sourceName: "franceinfo",
        sourceUrl: `https://www.franceinfo.fr/${prefix}.html`,
        title: "La ville prépare la suite",
        category: "Société",
        excerpt: text.slice(0, 120),
        rawText: text,
        publishedAt: new Date(),
      },
    })
  ).id;
  ids.exam = (
    await db.practiceSession.create({
      data: {
        kind: "competency_exam_set",
        status: "completed",
        questionsJson: JSON.stringify([examUnit]),
        questionCount: 1,
        metaJson: JSON.stringify({
          title: `${prefix} Expression écrite`,
          config: { exam: "tcf", skill: "writing", scope: "full", level: "B1", theme: "", instructions: "" },
        }),
      },
    })
  ).id;
  ids.daily = (
    await db.dailyConversation.create({
      data: {
        seriesKey: prefix,
        titleFrench: dailyContent.titleFrench,
        topic: "Commander au café",
        category: "Sorties",
        level: "B1",
        version: 1,
        settingFrench: dailyContent.settingFrench,
        objectiveFrench: dailyContent.objectiveFrench,
        conversationJson: JSON.stringify(dailyContent),
      },
    })
  ).id;
});

test.afterAll(async () => {
  await deleteGrammar();
  await db.practiceSession.deleteMany({ where: { id: ids.exam } });
  await db.dailyConversation.deleteMany({ where: { seriesKey: prefix } });
  await db.lesson.deleteMany({ where: { title: { startsWith: prefix } } });
  await db.newsStory.deleteMany({ where: { sourceUrl: { contains: prefix } } });
  if (!record) return;
  const next: Baseline = {};
  for (const route of new Set([...Object.keys(baseline), ...Object.keys(recorded)])) {
    for (const kind of SWAP_KINDS) {
      const now = recorded[route]?.[kind];
      const was = baseline[route]?.[kind];
      const value = now === undefined ? was : fs.existsSync(baselineFile) ? Math.min(was ?? 0, now) : now;
      if (value) (next[route] ??= {})[kind] = value;
    }
  }
  fs.writeFileSync(baselineFile, `${JSON.stringify(next, null, 1)}\n`);
});

// Routes that need a row created or listed after the static ones; "/grammar-lab/past-contrast" is a
// built-in reference lesson and needs no row.
const dynamicRoutes = () => [
  `/study/${ids.study}`,
  `/easy-news/${ids.news}`,
  `/exams/${ids.exam}`,
  `/daily-french/${ids.daily}`,
  `/grammar/${ids.grammar}`,
  "/grammar-lab/past-contrast",
  `/grammar/legacy?focus=${ids.grammar}`,
];
const routeKey = (route: string) =>
  route
    .replace(/^\/grammar\/legacy\?.*$/, "/grammar/legacy (lessons)")
    .replace(/^\/grammar-lab\/(?!studio$)[^/]+$/, "/grammar-lab/[id]")
    .replace(/^\/(study|easy-news|exams|daily-french|grammar)\/(?!legacy)[^/]+$/, "/$1/[id]");

for (const theme of ["light", "dark"] as const) {
  test(`token swap: every route follows the shared tokens (${theme})`, async ({ page }) => {
    test.setTimeout(20 * 60_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript((t) => localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: t })), theme);
    const failures: string[] = [];
    const queue: string[] = [...STATIC];
    for (let i = 0; i < queue.length; i++) {
      if (i === STATIC.length) {
        await createGrammar();
        queue.push(...dynamicRoutes());
      }
      const route = queue[i];
      const response = await page.goto(route, { waitUntil: "networkidle" });
      if (!response || response.status() >= 400 || (await page.getByText("This page could not be found").count()))
        failures.push(`${route} did not load (${response?.status()})`);
      await page.waitForTimeout(400);
      const key = routeKey(route);
      for (const kind of SWAP_KINDS) {
        // Colour reads both themes; the other kinds don't change with the theme.
        if (kind !== "colour" && theme === "dark") continue;
        const left: Leftovers = await swapLeftovers(page, kind);
        const count = total(left);
        const name = kind === "colour" ? `${key} (${theme})` : key;
        const allowed = baseline[name]?.[kind] ?? 0;
        (recorded[name] ??= {})[kind] = count;
        if (count > allowed)
          failures.push(
            `${name} ${kind}: ${count} left behind, ${allowed} allowed\n    ` +
              Object.entries(left)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 8)
                .map(([what, n]) => `${n}× ${what}`)
                .join("\n    "),
          );
      }
    }
    await deleteGrammar();
    if (!record) expect(failures, failures.join("\n")).toEqual([]);
  });
}
