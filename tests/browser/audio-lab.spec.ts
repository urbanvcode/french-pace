// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, type Page } from "./fixtures";
import { randomUUID } from "node:crypto";
import {
  emptyLabRating,
  labCast,
  labDirection,
  labMetrics,
  labProfiles,
  labScenarios,
  type LabRun,
} from "../../src/lib/audio-lab";
import { listeningWav } from "../../src/lib/server/listening-audio";
import { expectConformance } from "./design-conformance";
import { measureTextContrast, type Reading } from "./text-contrast";

function makeRun(profileId = "edge"): LabRun {
  const profile = labProfiles.find((p) => p.id === profileId)!,
    scenario = labScenarios.find((s) => s.id === "pronunciation")!;
  return {
    id: randomUUID(),
    profile,
    scenario,
    cast: labCast(profile, scenario),
    order: "speaker",
    direction: labDirection,
    createdAt: "2026-10-23T00:00:00Z",
    status: "ready",
    progress: { completed: 4, total: 4, stage: "Prêt à écouter" },
    rating: emptyLabRating(),
    generationSeconds: 2,
    audio: {
      url: "/api/audio-lab/audio/mock",
      duration: 4,
      segments: scenario.turns.map((turn, i) => ({
        turnIndex: i,
        speakerId: turn.speakerId,
        start: i,
        end: i + 1,
      })),
    },
  };
}
async function setup(page: Page, existing = true) {
  await page.route("**/api/audio-lab/elevenlabs", (route) =>
    route.fulfill({ json: { configured: false } }),
  );
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({
      json: {
        jobs: [],
        words: [],
        settings: { paused: false, autoClose: false },
      },
    }),
  );
  await page.route("**/api/audio-lab/audio/**", (route) =>
    route.fulfill({
      contentType: "audio/wav",
      body: listeningWav(Buffer.alloc(48000 * 4)),
    }),
  );
  let runs: LabRun[] = existing ? [makeRun()] : [];
  const requests: Record<string, unknown>[] = [];
  await page.route(/\/api\/audio-lab(?:\?|$)/, async (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({
        json: {
          runs,
          availability: labProfiles.map((p) => ({
            id: p.id,
            available: [
              "edge",
              "qwen-custom",
              "qwen-custom-natural",
              "qwen-design-anchored",
            ].includes(p.id),
            reason: "Modèle à préparer",
          })),
        },
      });
    const input = route.request().postDataJSON();
    requests.push(input);
    if (input.action === "rate") {
      runs = runs.map((run) =>
        run.id === input.id ? { ...run, rating: input.rating } : run,
      );
      return route.fulfill({
        json: { run: runs.find((run) => run.id === input.id) },
      });
    }
    if (input.action === "delete") {
      runs = runs.filter((run) => run.id !== input.id);
      return route.fulfill({ json: { ok: true } });
    }
    const run = makeRun(
      input.profileId || runs.find((run) => run.id === input.id)!.profile.id,
    );
    if (input.action === "regenerate")
      runs = runs.filter((item) => item.id !== input.id);
    runs.unshift(run);
    return route.fulfill({ json: { run } });
  });
  return {
    requests,
    get runs() {
      return runs;
    },
  };
}

test("ElevenLabs key stays private, connection is free and generation requires a fresh estimate", async ({
  page,
}) => {
  const state = await setup(page, false);
  let connected = false,
    quotes = 0;
  const keyPosts: unknown[] = [];
  await page.route("**/api/settings/keys", async (route) => {
    keyPosts.push(route.request().postDataJSON());
    connected = true;
    await route.fulfill({ json: { configured: true, restartRequired: false } });
  });
  await page.route("**/api/audio-lab/elevenlabs", async (route) => {
    if (route.request().method() === "POST") {
      quotes++;
      return route.fulfill({
        json: {
          estimatedCredits: 400,
          characters: 400,
          remaining: 12800,
          inputs: [{ text: "Parfait.", voiceId: "femaleFr" }],
          cues: [],
        },
      });
    }
    return route.fulfill({
      json: connected
        ? {
            configured: true,
            remaining: 12800,
            models: [{ id: "eleven_v4", name: "Eleven v4", rate: 1 }],
            voices: [
              {
                id: "femaleFr",
                name: "Aurore",
                gender: "female",
                language: "fr",
                accent: "parisian",
              },
              {
                id: "maleFr",
                name: "Steve",
                gender: "male",
                language: "fr",
                accent: "parisian",
              },
            ],
          }
        : { configured: false },
    });
  });
  await page.goto("/settings/audio-lab");
  const field = page.getByRole("textbox", {
    name: "Clé API ElevenLabs",
    exact: true,
  });
  await expect(field).toHaveAttribute("type", "password");
  await expect(
    page.getByText("Collez votre clé ici pour connecter l’atelier.", {
      exact: true,
    }),
  ).toBeVisible();
  await field.fill("sk_fake_key_for_browser_test");
  await page
    .getByRole("button", { name: "Enregistrer la clé ElevenLabs", exact: true })
    .click();
  await expect(
    page.getByText("12 800 crédits disponibles", { exact: true }),
  ).toBeVisible();
  expect(keyPosts).toEqual([
    { provider: "elevenlabs", key: "sk_fake_key_for_browser_test" },
  ]);
  expect(quotes).toBe(0);
  expect(state.requests).toHaveLength(0);
  await expect(field).toHaveCount(0);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    "sk_fake_key",
  );
  const engine = page.getByRole("checkbox", {
    name: "ElevenLabs · Eleven v4",
    exact: true,
  });
  await expect(engine).toBeDisabled();
  await page
    .getByRole("button", {
      name: "Estimer les crédits ElevenLabs",
      exact: true,
    })
    .click();
  await expect(
    page.getByText("≈ 400 crédits · 400 caractères", { exact: true }),
  ).toBeVisible();
  expect(state.requests).toHaveLength(0);
  await engine.click();
  await page
    .getByRole("checkbox", { name: "Edge · Français", exact: true })
    .click();
  await page
    .getByRole("button", {
      name: "Préparer les échantillons sélectionnés",
      exact: true,
    })
    .click();
  // A paid trial asks first: nothing is sent until the check is pressed, then the amount goes along.
  const ask = page.getByRole("alertdialog");
  await expect(ask).toContainText("environ 400 crédits");
  expect(state.requests).toHaveLength(0);
  await ask.getByRole("button", { name: "Pas maintenant" }).click();
  expect(state.requests).toHaveLength(0);
  await page
    .getByRole("button", {
      name: "Préparer les échantillons sélectionnés",
      exact: true,
    })
    .click();
  await ask.getByRole("button", { name: "Utiliser les crédits" }).click();
  await expect.poll(() => state.requests.length).toBe(1);
  expect(state.requests[0]).toMatchObject({
    confirmedCredits: 400,
    profileId: "elevenlabs-v4",
    elevenlabs: {
      modelId: "eleven_v4",
      voices: { lea: "femaleFr", marc: "maleFr" },
    },
  });
  await page.getByRole("button", { name: /Le sac oublié au café/ }).click();
  await expect(engine).toBeDisabled();
  await page.setViewportSize({ width: 390, height: 844 });
  // The sidebar animates its margin when crossing the mobile breakpoint.
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true);
});

test("lab generates only explicitly selected tests, supports blind listening and remains usable on mobile", async ({
  page,
}, info) => {
  const state = await setup(page, false);
  await page.addInitScript(() =>
    localStorage.setItem(
      "frenchprep_audio_settings",
      JSON.stringify({ engine: "edge", voice: "fr-FR-HenriNeural" }),
    ),
  );
  await page.goto("/settings/audio-lab");
  await expect(
    page.getByRole("heading", { name: "Trouver des voix qui sonnent juste." }),
  ).toBeVisible();
  await expect(
    page.getByRole("checkbox", { name: "Edge · Français", exact: true }),
  ).toBeChecked();
  await expect(
    page.getByRole("checkbox", {
      name: "Bark Small · Préréglages français",
      exact: true,
    }),
  ).toBeDisabled();
  expect(state.requests).toHaveLength(0);
  await page
    .getByRole("button", {
      name: "Préparer les échantillons sélectionnés",
      exact: true,
    })
    .click();
  await expect(
    page
      .getByRole("region", { name: "Comparaison des enregistrements" })
      .getByRole("article"),
  ).toHaveCount(1);
  expect(state.requests[0]).toMatchObject({
    action: "generate",
    profileId: "edge",
    scenarioId: "pronunciation",
    order: "speaker",
  });
  const comparison = page.getByRole("region", {
    name: "Comparaison des enregistrements",
  });
  await page
    .getByRole("button", { name: "Comparer à l’aveugle", exact: true })
    .click();
  await expect(
    comparison.getByRole("article", { name: "Échantillon 1" }),
  ).toBeVisible();
  await expect(
    comparison.getByText("Edge · Français", { exact: true }),
  ).toHaveCount(0);
  await comparison
    .getByRole("button", { name: "Écouter l’échantillon 1", exact: true })
    .click();
  await expect(
    comparison.getByRole("button", {
      name: "Pause de l’échantillon",
      exact: true,
    }),
  ).toBeVisible();
  await comparison
    .getByRole("button", { name: "Pause de l’échantillon", exact: true })
    .click();
  await page.screenshot({
    path: info.outputPath("audio-lab-desktop.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await expect(page.locator("select")).toHaveCount(0);
  await page.screenshot({
    path: info.outputPath("audio-lab-mobile.png"),
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("frenchprep_audio_settings")!).engine,
    ),
  ).toBe("edge");
});

test("the restrained cafe scene is reviewable before explicit generation", async ({
  page,
}) => {
  const state = await setup(page, false);
  await page.goto("/settings/audio-lab");
  await page.getByRole("button", { name: /Le sac oublié au café/ }).click();
  await expect(page.getByText("La scène", { exact: true })).toBeVisible();
  await expect(
    page.getByText(
      /Un échange quotidien posé, avec une légère chaleur humaine/,
    ),
  ).toBeVisible();
  const script = page.getByLabel("Texte commun aux moteurs");
  await expect(script.locator("p")).toHaveCount(8);
  await expect(script).toContainText("un carnet rouge");
  await expect(script).toContainText("nous fermons à dix-neuf heures");
  expect(state.requests).toHaveLength(0);
  await page
    .getByRole("checkbox", { name: "Edge · Français", exact: true })
    .click();
  await page
    .getByRole("checkbox", { name: "Qwen · Expressif", exact: true })
    .click();
  await page
    .getByRole("button", {
      name: "Préparer les échantillons sélectionnés",
      exact: true,
    })
    .click();
  expect(state.requests[0]).toMatchObject({
    action: "generate",
    scenarioId: "forgotten-bag",
    profileId: "qwen-custom",
    order: "speaker",
  });
});

test("anchored and natural comparisons are explicit choices alongside the originals", async ({
  page,
}) => {
  const state = await setup(page, false);
  await page.goto("/settings/audio-lab");
  await page.getByRole("button", { name: /Le sac oublié au café/ }).click();
  await page
    .getByRole("checkbox", { name: "Edge · Français", exact: true })
    .click();
  await page
    .getByRole("checkbox", { name: "Qwen · Expressif · Naturel", exact: true })
    .click();
  await page
    .getByRole("checkbox", {
      name: "Qwen · VoiceDesign · Voix ancrées",
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("checkbox", { name: "Qwen · Expressif", exact: true }),
  ).not.toBeChecked();
  await page
    .getByRole("button", {
      name: "Préparer les échantillons sélectionnés",
      exact: true,
    })
    .click();
  await expect.poll(() => state.requests.length).toBe(2);
  expect(state.requests.map((request) => request.profileId).sort()).toEqual([
    "qwen-custom-natural",
    "qwen-design-anchored",
  ]);
  expect(
    state.requests.every((request) => request.scenarioId === "forgotten-bag"),
  ).toBe(true);
});

test("the conversation plan exposes motivated expression without putting directions in spoken text", async ({
  page,
}) => {
  const state = await setup(page, false);
  await page.goto("/settings/audio-lab");
  await page
    .getByRole("button")
    .filter({
      has: page.getByText("De la bibliothèque au cinéma", { exact: true }),
    })
    .click();
  const script = page.getByLabel("Texte commun aux moteurs");
  await expect(script.locator("p")).toHaveCount(10);
  await expect(script).not.toContainText(
    "Un petit rire bref au début seulement",
  );
  await page
    .getByRole("button", {
      name: "Afficher le plan d’interprétation",
      exact: true,
    })
    .click();
  await expect(script).toContainText("Un petit rire bref au début seulement");
  await expect(script.locator("p").nth(4)).toContainText("Calme et pratique");
  await expect(script.locator("p").nth(9)).toContainText(
    "Voix parlée à volume ordinaire",
  );
  await page
    .getByRole("checkbox", { name: "Edge · Français", exact: true })
    .click();
  await page
    .getByRole("checkbox", { name: "Qwen · Expressif · Naturel", exact: true })
    .click();
  await page
    .getByRole("button", {
      name: "Préparer les échantillons sélectionnés",
      exact: true,
    })
    .click();
  expect(state.requests[0]).toMatchObject({
    profileId: "qwen-custom-natural",
    scenarioId: "library-cinema",
  });
});

test("guided phrasing exposes the reason and length of selected internal pauses", async ({
  page,
}) => {
  const state = await setup(page, false);
  await page.goto("/settings/audio-lab");
  await page
    .getByRole("button", {
      name: /De la bibliothèque au cinéma · Phrasé guidé/,
    })
    .click();
  await page
    .getByRole("button", {
      name: "Afficher le plan d’interprétation",
      exact: true,
    })
    .click();
  const script = page.getByLabel("Texte commun aux moteurs");
  await expect(script).toContainText("Pause prévue : 450 ms");
  await expect(script).toContainText("Laisser le temps de constater l’erreur");
  await page
    .getByRole("checkbox", { name: "Edge · Français", exact: true })
    .click();
  await page
    .getByRole("checkbox", { name: "Qwen · Expressif · Naturel", exact: true })
    .click();
  await page
    .getByRole("button", {
      name: "Préparer les échantillons sélectionnés",
      exact: true,
    })
    .click();
  expect(state.requests[0]).toMatchObject({
    profileId: "qwen-custom-natural",
    scenarioId: "library-cinema-phrased",
  });
});

test("remaining pace outliers are identified for listening rather than silently marked as solved", async ({
  page,
}) => {
  const state = await setup(page);
  state.runs[0].pacing = [
    { turnIndex: 2, unitIndex: 0, wpm: 255, attempts: 2, review: true },
  ];
  await page.goto("/settings/audio-lab");
  await expect(page.getByRole("note")).toContainText(
    "Rythme à vérifier à l’écoute · passages : 3",
  );
});

test("human listening scores and accent findings persist after refresh; regeneration and deletion are explicit", async ({
  page,
}) => {
  const state = await setup(page);
  await page.goto("/settings/audio-lab");
  const review = page.getByRole("region", {
    name: "Votre évaluation à l’écoute",
  });
  await expect(review).toBeVisible();
  for (const metric of labMetrics)
    await review
      .getByRole("button", { name: `${metric.label} : 4 sur 5`, exact: true })
      .click();
  // 12.10b: the accent finding is the shared Toggle, a switch.
  await review
    .getByRole("switch", {
      name: "J’entends un accent anglais dans le français",
      exact: true,
    })
    .check();
  await expect(
    review.getByRole("button", {
      name: "Retenir cet échantillon",
      exact: true,
    }),
  ).toBeDisabled();
  await review
    .getByRole("textbox", { name: "Notes d’écoute", exact: true })
    .fill("Parfait sonne anglais, surtout à la fin.");
  await review
    .getByRole("button", { name: "Enregistrer l’avis", exact: true })
    .click();
  await expect(review.getByRole("status")).toHaveText("Avis enregistré");
  await page.reload();
  await expect(
    review.getByRole("textbox", { name: "Notes d’écoute", exact: true }),
  ).toHaveValue("Parfait sonne anglais, surtout à la fin.");
  expect(state.runs[0].rating.verdict).toBe("reject");
  const original = state.runs[0].id;
  await page
    .getByRole("button", { name: "Régénérer l’échantillon 1", exact: true })
    .click();
  await expect.poll(() => state.runs[0].id).not.toBe(original);
  await page
    .getByRole("button", { name: "Supprimer l’échantillon 1", exact: true })
    .click();
  await expect(
    page.getByText("Préparez un premier échantillon pour commencer l’écoute."),
  ).toBeVisible();
  expect(state.requests.filter((r) => r.action === "regenerate")).toHaveLength(
    1,
  );
});

test("French voice library browses both genders and pages, previews existing audio and selects a new voice", async ({
  page,
}) => {
  const state = await setup(page, false);
  await page.route("**/api/audio-lab/elevenlabs", (route) =>
    route.fulfill({
      json: {
        configured: true,
        remaining: 12800,
        models: [{ id: "eleven_v4", name: "Eleven v4", rate: 1 }],
        voices: [
          {
            id: "femaleFr",
            name: "Aurore",
            gender: "female",
            language: "fr",
            accent: "parisian",
          },
          {
            id: "maleFr",
            name: "Steve",
            gender: "male",
            language: "fr",
            accent: "parisian",
          },
        ],
      },
    }),
  );
  const requests: URL[] = [];
  await page.route("**/api/audio-lab/elevenlabs/voices?*", (route) => {
    const url = new URL(route.request().url());
    requests.push(url);
    const gender = url.searchParams.get("gender")!,
      index = url.searchParams.get("page")!;
    return route.fulfill({
      json: {
        hasMore: index === "0",
        total: 40,
        voices: [
          {
            id: gender + index,
            name: gender === "female" ? `Camille ${index}` : `Julien ${index}`,
            gender,
            language: "fr",
            accent: "parisian",
            preview: "https://example.com/voice.mp3",
          },
        ],
      },
    });
  });
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = async function () {
      this.dataset.played = "yes";
    };
    HTMLMediaElement.prototype.pause = function () {};
  });
  await page.goto("/settings/audio-lab");
  await page
    .getByRole("button", { name: "Parcourir les voix pour Léa", exact: true })
    .click();
  const browser = page.getByRole("region", {
    name: "Bibliothèque de voix françaises",
  });
  await expect(browser.getByText("Camille 0", { exact: true })).toBeVisible();
  await browser
    .getByRole("button", {
      name: "Écouter l’extrait de Camille 0",
      exact: true,
    })
    .click();
  await expect(
    browser.getByRole("button", {
      name: "Mettre en pause l’extrait de Camille 0",
      exact: true,
    }),
  ).toBeVisible();
  await browser
    .getByRole("button", { name: "Voix suivantes", exact: true })
    .click();
  await expect(browser.getByText("Camille 1", { exact: true })).toBeVisible();
  await browser
    .getByRole("button", { name: "Voix masculines", exact: true })
    .click();
  await expect(browser.getByText("Julien 0", { exact: true })).toBeVisible();
  await expect(
    browser.getByRole("button", { name: "Choisir Julien 0", exact: true }),
  ).toBeDisabled();
  await browser
    .getByRole("button", { name: "Voix féminines", exact: true })
    .click();
  await browser
    .getByRole("button", { name: "Choisir Camille 0", exact: true })
    .click();
  await expect(browser).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /Camille 0 Français/ }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(requests.some((url) => url.searchParams.get("page") === "1")).toBe(
    true,
  );
  expect(state.requests).toHaveLength(0);
});

/**
 * 12.10b, the lab on the design language: every state through the shared conformance check, text
 * contrast at 4.5 on the real page, and no sideways scroll from phone to desktop. The ElevenLabs
 * account, its library and every sample are fakes: nothing paid runs.
 */
const SCOPE = ["[data-page=audio-lab]"];
async function connectedLab(page: Page, theme: string) {
  await page.addInitScript((theme) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
  }, theme);
  const state = await setup(page);
  state.runs[0].pacing = [{ turnIndex: 2, unitIndex: 0, wpm: 255, attempts: 2, review: true }];
  const voices = [
    { id: "femaleFr", name: "Aurore", gender: "female", language: "fr", accent: "parisian", preview: "/api/audio-lab/audio/preview" },
    { id: "femaleFr2", name: "Camille", gender: "female", language: "fr", accent: "standard", preview: "/api/audio-lab/audio/preview" },
    { id: "maleFr", name: "Steve", gender: "male", language: "fr", accent: "canadian", preview: "/api/audio-lab/audio/preview" },
  ];
  await page.route("**/api/audio-lab/elevenlabs", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({
          json: { estimatedCredits: 400, characters: 400, remaining: 12800, inputs: [{ text: "Parfait.", voiceId: "femaleFr" }], cues: [{ turn: 0, reason: "Une demande simple, ton posé." }] },
        })
      : route.fulfill({
          json: { configured: true, remaining: 12800, models: [{ id: "eleven_v4", name: "Eleven v4", rate: 1 }], voices },
        }),
  );
  await page.route("**/api/audio-lab/elevenlabs/voices?*", (route) =>
    route.fulfill({
      json: {
        hasMore: true,
        total: 40,
        voices: [
          { id: "lib1", name: "Margaux", gender: "female", language: "fr", accent: "belgian", description: "A warm, calm narrator.", preview: "/api/audio-lab/audio/preview" },
          { id: "lib2", name: "Paul", gender: "male", language: "fr", accent: "standard", description: "A deep, steady voice.", preview: "/api/audio-lab/audio/preview" },
        ],
      },
    }),
  );
  await page.goto("/settings/audio-lab");
  await expect(page.getByText("12 800 crédits disponibles", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Votre évaluation à l’écoute" })).toBeVisible();
  return state;
}
const report = (readings: Reading[]) => {
  expect(readings.length, "text was found to measure").toBeGreaterThanOrEqual(20);
  expect(readings.filter((r) => r.ratio < 4.5), "text below 4.5").toEqual([]);
};

for (const theme of ["light", "dark"]) {
  test(`the lab is on the design language in every state: ${theme}`, async ({ page }) => {
    test.setTimeout(180_000);
    page.setDefaultTimeout(15_000);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await connectedLab(page, theme);
    await expectConformance(page, SCOPE, [
      { name: "connected, one sample" },
      {
        name: "voice library",
        open: async (p) => {
          await p.getByRole("button", { name: "Parcourir les voix pour Léa", exact: true }).click();
          await expect(p.getByText("Margaux", { exact: true })).toBeVisible();
        },
        close: async (p) => void (await p.getByRole("button", { name: "Fermer la bibliothèque", exact: true }).click()),
      },
      {
        name: "estimate and text sent",
        open: async (p) => {
          await p.getByRole("button", { name: "Estimer les crédits ElevenLabs", exact: true }).click();
          await p.getByRole("button", { name: "Texte envoyé et balises" }).click();
        },
      },
      {
        name: "plan of interpretation",
        open: async (p) => {
          await p
            .getByRole("button")
            .filter({ has: p.getByText("De la bibliothèque au cinéma", { exact: true }) })
            .click();
          await p.getByRole("button", { name: "Afficher le plan d’interprétation", exact: true }).click();
        },
      },
      {
        name: "a sample playing",
        open: async (p) => {
          await p.getByRole("button", { name: "Écouter l’échantillon 1", exact: true }).click();
          await expect(p.getByRole("button", { name: "Pause de l’échantillon", exact: true })).toBeVisible();
        },
        close: async (p) => void (await p.getByRole("button", { name: "Pause de l’échantillon", exact: true }).click()),
      },
      {
        name: "not connected",
        open: async (p) => {
          await p.route("**/api/audio-lab/elevenlabs", (route) => route.fulfill({ json: { configured: false } }));
          await p.getByRole("button", { name: "Vérifier ElevenLabs", exact: true }).click();
          await expect(p.getByRole("textbox", { name: "Clé API ElevenLabs", exact: true })).toBeVisible();
        },
      },
    ]);
  });

  test(`text reads at 4.5 or more, in every part: ${theme}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1440, height: 5600 });
    await connectedLab(page, theme);
    await page.waitForTimeout(1200);
    report(await measureTextContrast(page, SCOPE));
    await page.getByRole("button", { name: "Parcourir les voix pour Léa", exact: true }).click();
    await expect(page.getByText("Margaux", { exact: true })).toBeVisible();
    await page.waitForTimeout(800);
    report(await measureTextContrast(page, SCOPE));
  });

  test(`no sideways scroll from phone to desktop: ${theme}`, async ({ page }) => {
    test.setTimeout(120_000);
    await connectedLab(page, theme);
    for (const width of [1440, 1024, 768, 664, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), { message: `${width}` })
        .toBe(true);
    }
  });
}
