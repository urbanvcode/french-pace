import { mkdirSync } from "node:fs";
import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { listeningWav } from "../../src/lib/server/listening-audio";

// Chunk 8.4: a lesson reaching a voice. The lesson route is answered here, so no voice engine
// runs and nothing can be paid for. Shots only when FRENCHPREP_VOICE_SHOTS names a folder.

const created: string[] = [];
test.afterAll(async () => {
  await db.lesson.deleteMany({ where: { id: { in: created } } });
});
const sentences = [
  "La ville a ouvert une nouvelle bibliothèque.",
  "Les habitants peuvent y emprunter des livres.",
  "Elle reste ouverte jusqu’à vingt heures.",
];
async function lesson(data: { audioUrl?: string; analysisStatus?: string } = {}) {
  const row = await db.lesson.create({
    data: {
      title: "Une nouvelle bibliothèque",
      sourceType: "text",
      rawText: sentences.join("\n\n"),
      analysisStatus: "ready",
      timingSource: data.audioUrl ? "subtitles" : "none",
      ...data,
      sentences: {
        create: sentences.map((frenchText, orderIndex) => ({
          orderIndex,
          frenchText,
          englishText: "",
          ...(data.audioUrl
            ? { startTimeMs: 50000 + orderIndex * 1000, endTimeMs: 51000 + orderIndex * 1000 }
            : {}),
        })),
      },
    },
  });
  created.push(row.id);
  return row.id;
}
const AUDIO_ID = "a".repeat(64);
const version = (id: string, status: string, extra: object = {}) => ({
  id,
  lessonId: "x",
  provider: "standard",
  status,
  createdAt: "2026-11-06T10:00:00.000Z",
  stage: status === "running" ? "Création de la voix · 2/3" : "Prêt à écouter",
  completed: 1,
  total: 3,
  estimatedCredits: 0,
  voiceNames: { narrator: "Denise" },
  cues: [],
  ...extra,
});
const readyVoice = (id = "11111111-1111-4111-8111-111111111111", extra: object = {}) =>
  version(id, "ready", {
    audio: {
      id: AUDIO_ID,
      url: `/api/scheduled-activities/audio/${AUDIO_ID}`,
      duration: 6,
      segments: [0, 1, 2].map((turnIndex) => ({
        turnIndex,
        speakerId: "narrator",
        start: turnIndex * 2,
        end: turnIndex * 2 + 1.5,
      })),
    },
    ...extra,
  });
type Answer = { versions: object[]; blocker: string | null };
async function answer(page: Page, get: () => Answer, posts: object[] = []) {
  await page.route("**/api/lessons/*/audio", (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON();
      posts.push(body);
      return route.fulfill({
        json:
          body.action === "quote"
            ? { version: version("22222222-2222-4222-8222-222222222222", "quoted") }
            : { version: version("22222222-2222-4222-8222-222222222222", "queued") },
      });
    }
    return route.fulfill({ json: get() });
  });
  await page.route(`**/api/scheduled-activities/audio/${AUDIO_ID}`, (route) =>
    route.fulfill({
      contentType: "audio/wav",
      body: Buffer.from(listeningWav(Buffer.alloc(48000 * 6))),
    }),
  );
}
const open = async (page: Page, id: string) => {
  await page.goto(`/study/${id}?mode=listening`);
  await page.waitForLoadState("networkidle").catch(() => {});
};
const panel = (page: Page) => page.getByRole("region", { name: "Voix de la leçon" });

test("a lesson with no media can be given a free voice, and then plays it, timed to the voice", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const id = await lesson();
  let current: Answer = { versions: [], blocker: null };
  const posts: Record<string, unknown>[] = [];
  await answer(page, () => current, posts);
  await open(page, id);
  await expect(panel(page).getByText("Cette leçon n’a pas d’audio")).toBeVisible();
  await expect(page.locator("audio")).toHaveCount(0);

  current = {
    versions: [version("22222222-2222-4222-8222-222222222222", "running")],
    blocker: null,
  };
  await panel(page).getByRole("button", { name: "Créer une voix" }).click();
  await expect(panel(page).getByRole("status")).toHaveText("Création de la voix · 2/3");
  expect(posts.map((post) => post.action)).toEqual(["quote", "generate"]);
  // Only ever the free voice from this screen, and no yes to paying again.
  expect((posts[0].choice as { provider: string }).provider).toBe("standard");
  expect(posts[1].payAgain).toBeUndefined();

  current = {
    versions: [readyVoice("22222222-2222-4222-8222-222222222222")],
    blocker: null,
  };
  await expect(page.locator("audio")).toHaveAttribute(
    "src",
    `/api/scheduled-activities/audio/${AUDIO_ID}`,
  );
  await expect(page.getByText("Minutage issu de la voix.")).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Afficher le texte" }).click();
  await expect(page.getByRole("button", { name: "Repeat sentence 3" })).toBeVisible();
  // Sentence 3 starts four seconds into the voice.
  await expect(page.locator("#sentence-list, .sentence").nth(2).getByText("0:04")).toBeVisible();
  expect(errors).toEqual([]);
});

test("a lesson with no media opens on its newest voice, with nothing to choose", async ({ page }) => {
  const id = await lesson();
  await answer(page, () => ({ versions: [readyVoice()], blocker: null }));
  await open(page, id);
  await expect(page.locator("audio")).toHaveAttribute(
    "src",
    `/api/scheduled-activities/audio/${AUDIO_ID}`,
  );
  await expect(panel(page)).toHaveCount(0);
});

test("a lesson with real audio keeps it, and a voice is an alternative the learner chooses", async ({ page }) => {
  const id = await lesson({ audioUrl: "/uploads/audio/real-lesson.mp3" });
  await answer(page, () => ({ versions: [readyVoice()], blocker: null }));
  await open(page, id);
  const audio = page.locator("audio");
  await expect(audio).toHaveAttribute("src", "/uploads/audio/real-lesson.mp3");
  await expect(panel(page).getByRole("button", { name: "Audio d’origine" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Afficher le texte" }).click();
  await expect(page.getByText("0:50")).toBeVisible();

  await panel(page).getByRole("button", { name: "Voix Denise" }).click();
  await expect(audio).toHaveAttribute("src", `/api/scheduled-activities/audio/${AUDIO_ID}`);
  await expect(page.getByText("0:50")).toHaveCount(0);
  await expect(page.getByText("Minutage issu de la voix.")).toBeVisible();

  // The choice is remembered for this lesson, and the real audio is one click away.
  await page.reload();
  await expect(audio).toHaveAttribute("src", `/api/scheduled-activities/audio/${AUDIO_ID}`);
  await panel(page).getByRole("button", { name: "Audio d’origine" }).click();
  await expect(audio).toHaveAttribute("src", "/uploads/audio/real-lesson.mp3");
  await page.reload();
  await expect(audio).toHaveAttribute("src", "/uploads/audio/real-lesson.mp3");
});

test("a lesson with real audio and no voice yet can ask for one without losing anything", async ({ page }) => {
  const id = await lesson({ audioUrl: "/uploads/audio/real-lesson.mp3" });
  await answer(page, () => ({ versions: [], blocker: null }));
  await open(page, id);
  await expect(page.locator("audio")).toHaveAttribute("src", "/uploads/audio/real-lesson.mp3");
  await expect(panel(page).getByRole("button", { name: "Créer une voix" })).toBeVisible();
  await expect(panel(page).getByText("Cette leçon n’a pas d’audio")).toHaveCount(0);
});

test("a voice that stopped says so and can go on; a paid one is left for the premium flow", async ({ page }) => {
  const id = await lesson();
  const posts: Record<string, unknown>[] = [];
  let current: Answer = {
    versions: [
      version("33333333-3333-4333-8333-333333333333", "failed", {
        error: "Moteur indisponible.",
      }),
    ],
    blocker: null,
  };
  await answer(page, () => current, posts);
  await open(page, id);
  await expect(panel(page).getByText("Moteur indisponible.")).toBeVisible();
  await panel(page).getByRole("button", { name: "Reprendre la voix" }).click();
  await expect.poll(() => posts.map((post) => post.action)).toEqual(["generate"]);
  expect(posts[0].id).toBe("33333333-3333-4333-8333-333333333333");
  expect(posts[0].payAgain).toBeUndefined();

  current = {
    versions: [
      version("44444444-4444-4444-8444-444444444444", "failed", {
        provider: "elevenlabs",
        error: "Coupure.",
      }),
    ],
    blocker: null,
  };
  await page.reload();
  await expect(panel(page).getByRole("button", { name: "Créer une voix" })).toBeVisible();
  await expect(panel(page).getByRole("button", { name: "Reprendre la voix" })).toHaveCount(0);
});

test("a lesson not ready for a voice says why and offers nothing", async ({ page }) => {
  const id = await lesson();
  await answer(page, () => ({ versions: [], blocker: "Attendez que la leçon soit prête pour lui donner une voix." }));
  await open(page, id);
  await expect(panel(page).getByText("Attendez que la leçon soit prête")).toBeVisible();
  await expect(panel(page).getByRole("button")).toHaveCount(0);
});

test("on a phone the voice control is usable, with the tools panel open", async ({ page }) => {
  const id = await lesson();
  await answer(page, () => ({ versions: [], blocker: null }));
  await page.setViewportSize({ width: 390, height: 900 });
  await open(page, id);
  const button = panel(page).getByRole("button", { name: "Créer une voix" });
  await expect(button).toBeVisible();
  const box = (await panel(page).boundingBox())!;
  expect(box.width).toBeGreaterThan(300);
  const side = (await page.locator("#study-tools-panel").boundingBox())!;
  expect(side.y).toBeGreaterThanOrEqual(box.y + box.height);
  const topElement = await button.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
    return !!hit && (element === hit || element.contains(hit));
  });
  expect(topElement).toBe(true);
});

test("reading mode shows none of this", async ({ page }) => {
  const id = await lesson();
  await answer(page, () => ({ versions: [readyVoice()], blocker: null }));
  await page.goto(`/study/${id}?mode=reading`);
  await page.waitForLoadState("networkidle").catch(() => {});
  await expect(panel(page)).toHaveCount(0);
  await expect(page.locator("audio")).toHaveCount(0);
});

test("the real free voice, from the button to jumping to a sentence", async ({ page }) => {
  test.skip(!process.env.FRENCHPREP_VOICE_REAL, "Needs the free voice engine and a connection.");
  test.setTimeout(180000);
  const id = await lesson();
  await open(page, id);
  await panel(page).getByRole("button", { name: "Créer une voix" }).click();
  const audio = page.locator("audio");
  await expect(audio).toHaveAttribute("src", /scheduled-activities\/audio/, { timeout: 150000 });
  await page.getByRole("button", { name: "Afficher le texte" }).click();
  await page.getByRole("button", { name: "Repeat sentence 3" }).click();
  await expect
    .poll(() => audio.evaluate((element: HTMLAudioElement) => element.currentTime), { timeout: 15000 })
    .toBeGreaterThan(1);
  // The jump can land before the file's length is known; it comes as the file loads.
  await expect
    .poll(() => audio.evaluate((element: HTMLAudioElement) => element.duration || 0), { timeout: 15000 })
    .toBeGreaterThan(2);
  await expect
    .poll(() =>
      audio.evaluate((element: HTMLAudioElement) =>
        element.seekable.length ? element.seekable.end(0) : 0,
      ),
    )
    .toBeGreaterThan(2);
});

const shots = process.env.FRENCHPREP_VOICE_SHOTS;
test("shots for review", async ({ page }) => {
  test.skip(!shots, "Only when FRENCHPREP_VOICE_SHOTS names a folder.");
  test.setTimeout(240000);
  mkdirSync(shots!, { recursive: true });
  const noMedia = await lesson();
  const real = await lesson({ audioUrl: "/uploads/audio/real-lesson.mp3" });
  let current: Answer = { versions: [], blocker: null };
  await answer(page, () => current);
  const states: [string, string, Answer][] = [
    ["no-media", noMedia, { versions: [], blocker: null }],
    ["working", noMedia, { versions: [version("22222222-2222-4222-8222-222222222222", "running")], blocker: null }],
    ["stopped", noMedia, { versions: [version("33333333-3333-4333-8333-333333333333", "failed", { error: "Le moteur de voix ne répond pas. Réessayez dans un instant." })], blocker: null }],
    ["voice-ready", noMedia, { versions: [readyVoice()], blocker: null }],
    ["real-audio-no-voice", real, { versions: [], blocker: null }],
    ["real-audio-with-voices", real, { versions: [readyVoice(), readyVoice("55555555-5555-4555-8555-555555555555", { provider: "elevenlabs", voiceNames: { narrator: "Claire" } })], blocker: null }],
    ["not-ready", noMedia, { versions: [], blocker: "Attendez que la leçon soit prête pour lui donner une voix." }],
  ];
  for (const theme of ["light", "dark"]) {
    await page.addInitScript(
      (value) => localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value })),
      theme,
    );
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      for (const [name, id, state] of states) {
        current = state;
        await open(page, id);
        await page.locator("html").evaluate(() => document.fonts.ready);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(overflow, `${name} at ${width} scrolls sideways`).toBeLessThanOrEqual(0);
        await page.screenshot({ path: `${shots}/${name}-${width}-${theme}.png` });
      }
    }
  }
});
