// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, whenHydrated, type Page } from "./fixtures";
import { openAtelier } from "./atelier-page";

/**
 * The workshop question card (the user, 21 Dec 2026: « the top portion its plain … hover is not
 * working »): its own icon, the goal in a strip, a face for whoever speaks, a mission told as a
 * conversation, and every French word on it answering to the pointer. Prepared answers, no AI.
 */
const SHOTS = process.env.FRENCHPREP_CARD_SHOTS_DIR;
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  await page.mouse.move(2, 2);
  await page.waitForTimeout(500);
  await page.locator("[data-atelier]").screenshot({ path: `${SHOTS}/${name}.png`, animations: "disabled" });
};
const OPTIONS = ["Vous pouvez recruter dès aujourd’hui ; je vous envoie le formulaire.", "Vous pouvez vous former dès aujourd’hui ; je vous envoie le formulaire.", "Vous pouvez postuler dès aujourd’hui ; je vous envoie le formulaire."];
const RESULT = "Vous pouvez postuler dès aujourd’hui ; je vous envoie le formulaire et j’ajoute votre dossier à la sélection.";
const talk = (id: string, label: string, text: string, done = false) => ({
  id, point: "p0", label, text,
  moves: [{ kind: "choice", ask: "Que répondez-vous ?", options: OPTIONS, ...(done ? { correct: 2, why: "Vous présentez votre candidature et Laure accepte de l’ajouter à la sélection." } : {}) }],
  ...(done ? { result: RESULT } : {}),
});
const START = "Obtenir une place dans la formation et faire accepter le dossier de Dylan.";
const LINES = ["Le dossier est presque complet, mais je ne vois pas encore de candidature officielle.", "Très bien. Votre expérience correspond-elle au poste ?", "Et quel salaire demandez-vous ?"];
const mission = (done: number) => ({ play: { start: START, steps: LINES.map((line, i) => talk(`p${i + 1}`, "Laure", line, i < done)) } });
const play = (exercise: object) => exercise as Record<string, unknown>;

test("a mission reads as a conversation, and an answer joins it", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1200 });
  await openAtelier(page, { skill: "vocabulary", exercise: mission(1), answered: ["p1.0"], onPlay: ({ answer }) => ({ exercise: mission(2), right: answer === "2" }) });
  const card = page.getByRole("article", { name: "Mission à débloquer" }).or(page.locator("[data-atelier] article")).first();
  await expect(card).toContainText("Votre mission");
  await expect(card).toContainText(START);
  // The exchange before stays above the line to answer, both with Laure's face, the reply on the learner's side.
  await expect(card).toContainText(LINES[0]);
  await expect(card.locator("[data-reply]")).toHaveCount(1);
  await expect(card).toContainText(LINES[1]);
  await shot(page, "mission-asked");
  await card.getByRole("radio").nth(0).click();
  await expect(card).toContainText("À revoir");
  // Marked at once, heard at once.
  const sounds = () => page.evaluate(() => (window as unknown as { __frenchpaceSounds?: string[] }).__frenchpaceSounds ?? []);
  expect(await sounds()).toContain("wrong");
  await expect(card.locator("[data-reply]")).toHaveCount(2);
  await shot(page, "mission-answered");
  // Answered rows can't be changed, and their words can still be looked up.
  await expect(card.getByRole("radio").nth(1)).toBeDisabled();
  const word = card.getByRole("radio").nth(2).locator(".interactive-word", { hasText: "formulaire" });
  await word.hover();
  await expect(page.locator(".interactive-word-hover-tooltip")).toBeVisible();
  await word.click({ force: true });
  await expect(page.getByRole("dialog", { name: /Actions pour .*formulaire/ })).toBeVisible();
});

test("every French word at the top of the card answers to the pointer", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1200 });
  await openAtelier(page, { skill: "vocabulary", exercise: mission(0), answered: [], onPlay: undefined });
  await page.getByRole("button", { name: /^Jouer(?! : (à faire|\d))/u }).click();
  const card = page.locator("[data-atelier] article").first();
  // How to play, the goal, and what Laure says.
  for (const text of ["réplique", "formation", "candidature"]) {
    const word = card.locator(".interactive-word", { hasText: text }).first();
    await whenHydrated(word);
    await word.hover();
    await expect(page.locator(".interactive-word-hover-tooltip")).toBeVisible();
    await page.mouse.move(2, 2);
    await expect(page.locator(".interactive-word-hover-tooltip")).toHaveCount(0);
  }
  await card.locator(".interactive-word", { hasText: "formation" }).first().click();
  await expect(page.getByRole("dialog", { name: /Actions pour .*formation/ })).toBeVisible();
});

test("a long mission folds its start, and stays inside a phone in both themes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 1100 });
  await openAtelier(page, { skill: "vocabulary", exercise: mission(2), answered: ["p1.0", "p2.0"] });
  const card = page.locator("[data-atelier] article").first();
  const start = card.locator("details", { hasText: "Le début de la conversation" });
  await expect(start).not.toHaveAttribute("open");
  await expect(card).toContainText(LINES[2]);
  await start.locator("summary").click();
  await expect(start.getByText(LINES[0].split(",")[0])).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await shot(page, "mission-phone");
  await page.setViewportSize({ width: 1440, height: 1200 });
  await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
  await shot(page, "mission-dark");
});

const choice = (ask: string, options: string[], done = false) => ({ kind: "choice", ask, options, ...(done ? { correct: 0, why: "La phrase le montre." } : {}) });
const GAMES: [string, "grammar" | "vocabulary", object][] = [
  ["temoins", "grammar", { start: "Agathe | Bilal", steps: [
    { id: "p1", point: "p0", text: "Quand je suis arrivée, ils parlaient.", result: "Quand je suis arrivée, ils parlaient.", moves: [choice("Qui peut dire cela ?", ["Agathe", "Bilal"], true)] },
    { id: "p2", point: "p0", text: "Ils ont parlé pendant deux heures.", moves: [choice("Qui peut dire cela ?", ["Agathe", "Bilal"])] },
  ] }],
  ["enquete", "grammar", { steps: [
    { id: "p1", point: "p0", label: "Indice 1 : déposition de Céline", text: "Je rangeais la cuisine.", result: "Céline était encore dans la cuisine.", moves: [choice("Qu’est-ce que cela prouve ?", ["Elle était là.", "Elle est partie."], true)] },
    { id: "p2", point: "p0", label: "Indice 2 : déposition de Brice", text: "J’avais déjà fermé la porte.", moves: [choice("Qu’est-ce que cela prouve ?", ["La porte était fermée avant.", "Il ferme la porte ensuite."])] },
  ] }],
  ["deux-sens", "grammar", { steps: [{ id: "p1", point: "p0", text: "Jade avait ouvert le dossier.\nJade ouvrait le dossier.", moves: [choice("Qu’est-ce qui change dans le sens ?", ["L’ouverture est finie.", "L’ouverture est en cours."])] }] }],
  ["dictee", "grammar", { steps: [{ id: "p1", point: "p0", text: "Quand le car est parti, les amis ___ (attendre) devant l’entrée.", audio: "Quand le car est parti, les amis attendaient devant l’entrée.", moves: [{ kind: "type", ask: "Choisissez la forme qui convient.", choices: ["attendaient", "attendait", "attendu"] }] }] }],
  ["ensemble", "vocabulary", { steps: [{ id: "p1", point: "p0", text: "", moves: [{ kind: "multi", ask: "Lesquels vont avec « un tarif » ?", options: ["négocier un tarif", "construire un tarif", "fixer un tarif", "recruter un tarif", "appliquer un tarif"], count: 3 }] }] }],
  ["sans-le-mot", "vocabulary", { steps: [
    { id: "p1", point: "p0", label: "Brice", text: "On le signe avant de commencer un travail. Il dit combien on gagne.", moves: [{ kind: "type", ask: "De quoi parle Brice ?", choices: ["un contrat", "un entretien", "un salaire"] }] },
  ] }],
  ["phrase-grandit", "vocabulary", { start: "Dylan cherche un travail.", steps: [
    { id: "p1", point: "p0", text: "Dylan cherche un travail ___.", moves: [choice("Dites pourquoi.", ["parce qu’il veut gagner un salaire", "bien qu’il gagne un salaire"])] },
  ] }],
  ["film", "grammar", { lanes: ["Le décor, en cours", "Ce qui arrive"], steps: [
    { id: "p1", point: "p0", text: "Il ___ (pleuvoir) depuis le matin.", moves: [choice("Où va ce plan ?", ["Le décor, en cours", "Ce qui arrive"])] },
  ] }],
];
for (const [game, skill, turns] of GAMES)
  test(`the card's new top on « ${game} »`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1100 });
    const two = game === "temoins" || game === "enquete";
    await openAtelier(page, { skill, exercise: play({ game, play: turns }), answered: two ? ["p1.0"] : [] });
    if (!two) await page.getByRole("button", { name: /^Jouer(?! : (à faire|\d))/u }).click();
    const card = page.locator("[data-atelier] article").first();
    await expect(card.locator("[data-icon-mark]").first()).toBeVisible();
    await shot(page, `game-${game}`);
    expect(await card.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  });

test("a round's opening card: its title, its facts and its text all answer to the pointer", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1200 });
  await openAtelier(page, { skill: "vocabulary", exercise: mission(3), answered: ["p1.0", "p2.0", "p3.0"] });
  const card = page.getByRole("article", { name: "Manche 3" }).or(page.locator("[data-atelier] [aria-label='Manche 3']")).first();
  await expect(card.getByRole("heading", { name: "De mémoire" })).toBeVisible();
  for (const text of ["Manche", "mémoire", "nouvelles", "règle", "revient"]) {
    const word = card.locator(".interactive-word", { hasText: text }).first();
    await whenHydrated(word);
    await word.hover();
    await expect(page.locator(".interactive-word-hover-tooltip"), text).toBeVisible();
    await page.mouse.move(2, 2);
    await expect(page.locator(".interactive-word-hover-tooltip")).toHaveCount(0);
  }
  await shot(page, "round-opening");
});

test("the writing example can be replaced by another, in its own tab", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1500 });
  let asked = 0;
  await openAtelier(page, {
    skill: "vocabulary",
    exercise: mission(3),
    answered: ["p1.0", "p2.0", "p3.0", "u1.0", "u2.0"],
    onExample: ({ provider }) => {
      if (!provider) return "Je voudrais postuler à une formation. Je lirai le contrat avant de signer.";
      asked += 1;
      return "Mon frère cherche un poste dans un hôtel. Il prépare son entretien avec une amie.";
    },
  });
  await page.getByRole("button", { name: "Passer à l’écriture" }).click();
  await page.getByRole("tab", { name: "Exemple" }).click();
  const example = page.getByRole("region", { name: "Un exemple possible" });
  await expect(example).toContainText("Je voudrais postuler");
  expect(asked).toBe(0);
  await example.getByRole("button", { name: "Un autre exemple" }).click();
  await expect(example).toContainText("Mon frère cherche un poste");
  await expect(example).not.toContainText("Je voudrais postuler");
  expect(asked).toBe(1);
  await shot(page, "writing-example");
});

for (const width of [1280, 390])
  test(`the rule gives each tense its own form and row at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1500 });
    const gap = (id: string, text: string, options: string[]) => ({ id, point: "a", text, result: text, moves: [{ kind: "choice", ask: "Quelle forme ?", options, correct: 0, why: "L’imparfait décrit une action en cours." }] });
    await openAtelier(page, {
      skill: "grammar",
      exercise: {
        points: [
          { id: "a", label: "L’action en cours dans le récit (imparfait)", form: "imparfait", rule: "L’imparfait présente une action en cours.", example: "Alice préparait les cartes du parcours.", highlight: "préparait", english: "Alice was preparing the route maps." },
          { id: "b", label: "L’antériorité dans le récit (plus-que-parfait)", form: "plus-que-parfait", rule: "Il présente une action antérieure.", example: "Jérémie avait réservé le refuge avant le départ.", highlight: "avait réservé", english: "Jérémie had booked the refuge before leaving." },
          { id: "c", label: "L’événement achevé dans le récit (passé composé)", form: "passé composé", rule: "Il fait avancer le récit.", example: "Noémie a trouvé le balisage près du pont.", highlight: "a trouvé", english: "Noémie found the trail marker near the bridge." },
        ],
        discover: {
          steps: ["d1", "d2"].map((id) => ({ ...gap(id, "Il marchait.", ["Le décor.", "Un fait."]), order: [0] })), summary: "", trap: "",
          formula: [{ label: "radical de nous", sample: "march-" }, { label: "terminaisons", sample: "-ait" }, { label: "auxiliaire et participe", sample: "avait préparé" }],
          trapPair: { wrong: "Pendant que nous avons marché, Alice a montré la carte.", right: "Pendant que nous marchions, Alice a montré la carte." },
          checks: [gap("c1", "Pendant que nous avancions, Axel ___ (expliquer) les consignes.", ["expliquait", "avait expliqué"])],
        },
      } as never,
    });
    const card = page.getByRole("article", { name: "La règle" });
    await expect(card.getByRole("heading", { name: "La règle", level: 2 })).toBeVisible();
    const rows = card.getByRole("region", { name: "Quand l’employer" }).getByRole("listitem");
    await expect(rows.nth(0)).toContainText("-ais, -ait, -ions, -iez, -aient");
    await expect(rows.nth(1)).toContainText("j’avais parlé");
    await expect(rows.nth(2)).toContainText("j’ai parlé");
    // Two tenses are never one sum, and the tense is not said twice.
    await expect(card).not.toContainText("march-");
    await expect(rows.nth(0)).not.toContainText("(imparfait)");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await shot(page, `rule-${width}`);
    await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
    await shot(page, `rule-dark-${width}`);
  });

const REPAIRS = [
  { id: "p1", parts: ["Salut Alice, hier, nous ", "avons marché ", "sur un sentier humide ", "quand tu nous as rejoints."], at: 1, answer: "marchions", choices: ["avions marché", "avons marché", "marchions"] },
  { id: "p2", parts: ["Avant de partir, ", "j’avais découvert ", "que Jérémie ", "a préparé ", "le parcours la veille."], at: 3, answer: "avait préparé", choices: ["avait préparé", "préparait", "a préparé"] },
];
/** One sentence of the message, as the server sends it: its keys only once each question is answered. */
const repair = ({ id, parts, at, answer, choices }: (typeof REPAIRS)[number], answered: number) => {
  const text = parts.join("");
  return {
    id, point: "p0", text, order: [0, 1], ...(answered > 1 ? { result: text.replace(parts[at].trim(), answer) } : {}),
    moves: [
      { kind: "spot", ask: "Repérez le morceau à corriger.", parts, ...(answered > 0 ? { correct: at, why: "Raison du repérage." } : {}) },
      { kind: "type", ask: "Quelle forme corrige ce morceau ?", choices, ...(answered > 1 ? { answer, why: "Le plus-que-parfait présente une action terminée avant une autre action passée." } : {}) },
    ],
  };
};
for (const width of [1280, 390])
  test(`a message is repaired inside its own sentence at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    const count = { p1: 2, p2: 0 } as Record<string, number>;
    const turns = () => ({ game: "reparer", play: { steps: REPAIRS.map((item) => repair(item, count[item.id])) } }) as never;
    await openAtelier(page, {
      skill: "grammar", exercise: turns(), answered: ["p1.0", "p1.1"],
      onPlay: ({ key, answer }) => {
        count[key.slice(0, 2)] += 1;
        return { right: key.endsWith(".0") ? answer === "3" : answer === "avait préparé", exercise: turns() };
      },
    });
    const card = page.locator("[data-atelier] article").first();
    const sentence = card.getByRole("group", { name: "Touchez les mots qui ne vont pas" });
    await expect(sentence).toHaveText("Avant de partir, j’avais découvert que Jérémie a préparé le parcours la veille.");
    await expect(card).toContainText("nous marchions sur un sentier humide");
    await shot(page, `repair-1-${width}`);
    await sentence.getByRole("button", { name: "j’avais découvert" }).click();
    await expect(card).toContainText("L’erreur est ailleurs : a préparé ne va pas ici.");
    // The mistake just shown is not offered as its own correction.
    await expect(card.getByRole("radio")).toHaveText(["avait préparé", "préparait"]);
    await shot(page, `repair-2-${width}`);
    await card.getByRole("radio", { name: "avait préparé" }).click();
    await expect(card.locator("del")).toHaveText("a préparé");
    await expect(card.locator("ins")).toHaveText("avait préparé");
    await expect(card.getByRole("status")).toContainText("l’erreur était dans a préparé, pas dans j’avais découvert");
    await expect(card.getByRole("status")).toHaveCount(1);
    await expect(card.getByRole("button", { name: "Continuer" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await shot(page, `repair-3-${width}`);
    await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
    await shot(page, `repair-dark-${width}`);
  });

for (const width of [1280, 390])
  test(`the path over the card says where you are at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const again = (id: string) => ({ id, point: "p0", text: "Il ___ (pleuvoir).", moves: [choice("Où va ce plan ?", ["Le décor", "Ce qui arrive"])] });
    await openAtelier(page, { skill: "grammar", exercise: play({ game: "film", play: { lanes: ["Le décor", "Ce qui arrive"], steps: [again("p1"), again("p2"), again("p3")] } as never }), answered: ["p1.0"] });
    const path = page.getByRole("list", { name: "Les trois manches" });
    const stops = path.getByRole("listitem");
    await expect(path.locator('[aria-current="step"]')).toHaveCount(1);
    await expect(path.getByRole("button", { name: "Jouer : 1 sur 3" })).toBeVisible();
    await expect(path.getByRole("button", { name: /^Écrire/ })).toBeDisabled();
    // One line, no wider than the card, every mark at the same height.
    const tops = await path.getByRole("button").evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(1);
    // Once the card is dealt.
    await expect(async () => {
      const [line, card] = [await path.boundingBox(), await page.locator("[data-atelier] article").first().boundingBox()];
      expect(Math.abs(line!.width - card!.width)).toBeLessThanOrEqual(1);
      expect(Math.abs(line!.x - card!.x)).toBeLessThanOrEqual(1);
    }).toPass({ timeout: 5000 });
    // The current stop shows its icon inside its ring.
    const icon = (await path.locator('[aria-current="step"] svg').last().boundingBox())!;
    expect(icon.width).toBeGreaterThan(14);
    expect(icon.width).toBeLessThan(30);
    await expect(stops.last().getByText("Écrire", { exact: true })).toBeVisible({ visible: width > 640 });
    await shot(page, `path-${width}`);
    await stops.last().hover();
    await expect(page.getByRole("tooltip")).toHaveText("Terminez d’abord les trois manches");
    await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
    await shot(page, `path-dark-${width}`);
  });

test("what to remember keeps its distance from the reason above and the button below", async ({ page }) => {
  const why = "Une condition d’entrée doit être satisfaite avant de commencer.";
  const turn = (id: string, done: boolean) => ({
    id, point: "p0", text: "Le cours demande plusieurs choses.",
    moves: [{ kind: "choice", ask: "Pourquoi ?", options: ["Ce qu’il faut avant.", "Ce qu’il faut après."], ...(done ? { correct: 0, why } : {}) }],
    ...(done ? { result: "Un niveau de français B1 est un prérequis pour le cours." } : {}),
  });
  const game = (done: boolean) => ({ game: "intrus", play: { steps: [turn("p1", done), turn("p2", false), turn("p3", false)] } });
  await openAtelier(page, { skill: "vocabulary", exercise: game(false), onPlay: () => ({ exercise: game(true), right: true }) });
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1100 });
    if (width === 1440) {
      await page.getByRole("button", { name: /^Jouer(?! : (à faire|\d))/u }).click();
      await page.locator("[data-atelier-step]").getByRole("radio").first().click();
    }
    const card = page.locator("[data-atelier-step]");
    await expect(card.getByText("À retenir")).toBeVisible();
    // The parts of the card, one under the other.
    const gaps = await card.evaluate((el) => {
      const boxes = [...el.children].map((child) => child.getBoundingClientRect()).filter((box) => box.height);
      return boxes.slice(1).map((box, i) => Math.round(box.top - boxes[i].bottom));
    });
    expect(gaps.length).toBeGreaterThanOrEqual(3);
    for (const gap of gaps) expect(gap).toBeGreaterThanOrEqual(12);
    await shot(page, `remember-${width}`);
  }
});

const BANK = ["compétence", "un diplôme", "un entretien", "une expérience", "se former", "postuler", "un prérequis", "salaire"];
for (const [width, scheme] of [[1440, "light"], [1440, "dark"], [390, "light"], [390, "dark"]] as const)
  test(`a gap has its stage, even words, and keeps only what to compare: ${width} ${scheme}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1100 });
    const text = "Le centre exige le niveau B1 avant le premier cours ; Kévin vérifie que c’est bien ___ demandé.";
    const turn = (id: string, done: boolean) => ({
      id, point: "p0", text,
      moves: [{ kind: "type", ask: "Choisissez le mot qui manque. Un mot peut revenir ; certains ne servent pas.", choices: BANK, ...(done ? { answer: "un prérequis", why: "Un prérequis est une condition exigée avant le début d’une activité." } : {}) }],
      ...(done ? { result: text.replace("___", "un prérequis") } : {}),
    });
    const use = (done: boolean) => ({ use: { steps: [turn("u1", done), turn("u2", false)], production: { prompt: "Présentez-vous.", checklist: ["Un mot.", "Un autre."], model: "" } } });
    await openAtelier(page, { skill: "vocabulary", exercise: use(false), answered: ["p1.0", "p2.0", "p3.0"], onPlay: () => ({ exercise: use(true), right: false }) });
    await page.getByRole("button", { name: "C’est parti" }).click();
    const card = page.locator("[data-atelier-step]");
    await expect(card.getByRole("heading", { name: "Quel mot manque ?" })).toBeVisible();
    if (scheme === "dark") await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
    await expect(card.getByRole("radio")).toHaveText(["compétence", "diplôme", "entretien", "expérience", "se former", "postuler", "prérequis", "salaire"]);
    await shot(page, `gap-asked-${width}-${scheme}`);
    await card.getByRole("radio", { name: "compétence" }).click();
    await expect(card).toContainText("À revoir");
    await expect(card.getByRole("radio")).toHaveCount(2);
    await expect(card.locator("[data-stage]")).toContainText("un prérequis");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await shot(page, `gap-answered-${width}-${scheme}`);
  });
