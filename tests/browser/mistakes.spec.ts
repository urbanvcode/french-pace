// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { DatabaseSync } from "node:sqlite";
import { test, expect, whenHydrated, type Page } from "./fixtures";

/** « Mes erreurs »: today first, weak points, every mistake to read, and a round of the real questions. No AI. */
const SHOTS = process.env.FRENCHPREP_MISTAKES_SHOTS_DIR;
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  await page.mouse.move(2, 2);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true, animations: "disabled" });
};
const open = () => new DatabaseSync(process.env.FRENCHPREP_TEST_DATABASE_URL!.replace("file:", ""), { enableForeignKeyConstraints: false });
const day = (offset: number) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
const base = { link: "/flashcards?tab=activities&schedule=s&activity=a", dateKey: day(-1), point: "", context: [], misses: 1, wins: 0, lastWinKey: "", lastMissKey: day(-1), dueKey: day(0) };
const choice = (ask: string, options: string[], why: string, text = "", result = text) => ({ id: "q", point: "q", text, result, moves: [{ kind: "choice", ask, options, correct: 0, why }] });
const MISTAKES = [
  {
    step: { id: "u1", point: "w", text: "Louise veut venir plusieurs fois par semaine ; elle cherche un ___ qui donne accès aux machines.", result: "Louise veut venir plusieurs fois par semaine ; elle cherche un abonnement qui donne accès aux machines.", moves: [{ kind: "type", ask: "Choisissez le mot qui manque.", answer: "abonnement", accepted: [], choices: ["abonnement", "compétence", "contrat", "tarif"], why: "Un abonnement se paie pour profiter d’un service pendant une période." }] },
    meta: { skill: "vocabulary", title: "Choisir les mots dans une salle de sport", ask: "Choisissez le mot qui manque.", sentence: "Louise veut venir plusieurs fois par semaine ; elle cherche un abonnement qui donne accès aux machines.", given: "compétence", answer: "abonnement", why: "Un abonnement se paie pour profiter d’un service pendant une période.", point: "un abonnement", misses: 2 },
  },
  {
    step: choice("Que révèle la forme verbale sur la signature ?", ["Un événement achevé qui fait avancer le récit.", "Un état qui se prolonge."], "« A signé » est au passé composé : la signature a eu lieu.", "Un jour, elle a signé un contrat avec une entreprise partenaire."),
    meta: { skill: "grammar", title: "Découvrir les deux temps du récit", ask: "Que révèle la forme verbale sur la signature ?", sentence: "Un jour, elle a signé un contrat avec une entreprise partenaire.", given: "Un état qui se prolonge.", answer: "Un événement achevé qui fait avancer le récit.", why: "« A signé » est au passé composé : la signature a eu lieu.", point: "Passé composé ou imparfait" },
  },
  {
    step: choice("Dans cette annonce, que signifie « compétence en orientation » ?", ["La capacité à trouver son chemin.", "L’habitude de marcher longtemps."], "Aucune compétence en orientation n’est demandée : une personne du club accompagne chaque sortie."),
    meta: { skill: "reading", title: "Lire l’annonce du club de randonnée", ask: "Dans cette annonce, que signifie « compétence en orientation » ?", sentence: "", given: "L’habitude de marcher longtemps.", answer: "La capacité à trouver son chemin.", why: "Aucune compétence en orientation n’est demandée.", context: [{ kind: "text", title: "Annonce du club", text: "Le club propose des sorties chaque samedi.\nAucune compétence particulière en orientation n’est demandée : une personne du club accompagne le groupe." }] },
  },
  {
    step: choice("Dans la phrase de Malik, que signifie « un trajet » ?", ["Un déplacement d’un endroit à un autre.", "Une rue réservée aux vélos."], "Malik parle de son déplacement à vélo."),
    meta: { skill: "listening", title: "Comprendre une aide au vélo", ask: "Dans la phrase de Malik, que signifie « un trajet » ?", sentence: "", given: "Une rue réservée aux vélos.", answer: "Un déplacement d’un endroit à un autre.", why: "Malik parle de son déplacement à vélo.", context: [{ kind: "audio", title: "Malik", text: "Mon trajet comprend une côte assez longue." }] },
  },
];
function seed() {
  const db = open();
  db.exec("PRAGMA busy_timeout = 8000");
  db.exec("DELETE FROM PracticeSession WHERE kind LIKE 'mistake%'; DELETE FROM WeakPoint;");
  const add = db.prepare("INSERT INTO PracticeSession (id, kind, reference, questionsJson, metaJson, status, questionCount, score, searchText, createdAt) VALUES (?, ?, ?, ?, ?, ?, 0, 0, '', ?)");
  add.run("seed", "mistake_seed", null, "[]", null, "done", Date.now());
  MISTAKES.forEach(({ step, meta }, index) => add.run(`mist-${index}`, "mistake", `key-${index}`, JSON.stringify(step), JSON.stringify({ ...base, ...meta }), "active", Date.now() - index));
  const point = db.prepare("INSERT INTO WeakPoint (id, skill, key, label, rule, topic, examplesJson, misses, wins, lastWinKey, dueKey, status, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, '', '[]', ?, ?, '', ?, 'active', ?, ?)");
  point.run("wp-1", "grammar", "passe compose ou imparfait", "Passé composé ou imparfait", "L’imparfait décrit une situation qui sert de cadre. Le passé composé raconte un événement achevé qui fait avancer le récit.", 3, 1, day(0), Date.now(), Date.now());
  point.run("wp-2", "vocabulary", "un abonnement", "un abonnement", "Une formule payée pour accéder régulièrement à un service.", 2, 0, day(0), Date.now(), Date.now());
  db.close();
}

for (const [width, theme] of [[1440, "light"], [1440, "dark"], [390, "light"]] as const)
  test(`the page: today, weak points, every mistake: ${width} ${theme}`, async ({ page }) => {
    seed();
    await page.addInitScript((value) => localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value })), theme);
    await page.setViewportSize({ width, height: 1000 });
    // The old address still arrives.
    await page.goto("/revanche");
    await expect(page).toHaveURL(/\/mes-erreurs$/u);
    await expect(page.getByRole("heading", { name: "Mes erreurs", level: 1 })).toBeVisible();
    await expect(page.getByRole("region", { name: "Aujourd’hui" })).toContainText("4 à revoir aujourd’hui");
    const decks = page.locator("[data-theme-deck]");
    await expect(decks).toHaveCount(4);
    // However many mistakes there are, the page is one screen on a computer.
    if (width > 1000) expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(80);
    await shot(page, `page-${width}-${theme}`);
    // A theme opens on one card at a time.
    const words = page.getByRole("button", { name: /^Mots à retrouver/u });
    await whenHydrated(words);
    await words.click();
    const card = page.locator("[data-mistake]").last();
    await expect(card.getByRole("deletion")).toHaveText("compétence");
    await expect(page.getByRole("button", { name: "M’entraîner : un abonnement" })).toBeVisible();
    await shot(page, `deck-${width}-${theme}`);
    // Understood goes to the other side of the deck, and comes back.
    await card.getByRole("button", { name: "Je l’ai compris" }).click();
    await expect(page.getByText("Tout est réussi dans ce thème.")).toBeVisible();
    await page.getByRole("tab", { name: /Réussies/u }).click();
    await card.getByRole("button", { name: "Remettre à revoir" }).click();
    await page.getByRole("button", { name: "Tous les thèmes" }).click();
    // A search opens as a deck too.
    await page.getByRole("searchbox").fill("velo");
    await page.getByRole("button", { name: "1 erreur", exact: true }).click();
    await expect(card).toContainText("Une rue réservée aux vélos.");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });

test("a round asks the real questions with their text, then says when each comes back", async ({ page }) => {
  seed();
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.goto("/mes-erreurs");
  const start = page.getByRole("button", { name: "Commencer" });
  await whenHydrated(start);
  await start.click();
  const round = page.locator("[data-review-round]");
  for (let turn = 1; turn <= 4; turn++) {
    await expect(round.getByRole("list", { name: `Révision du jour : question ${turn} sur 4` })).toBeVisible();
    const id = await round.locator("[data-review-item]").getAttribute("data-review-item");
    const about = MISTAKES[Number(id!.split("-")[1])];
    if (about.meta.skill === "reading") await expect(round.getByText("une personne du club accompagne le groupe")).toBeVisible();
    if (about.meta.skill === "listening") await expect(round.getByRole("button", { name: /Réécouter/u })).toBeVisible();
    await shot(page, `round-${about.meta.skill}-asked`);
    // All right but the grammar one.
    const wanted = about.meta.skill === "grammar" ? about.meta.given : about.meta.answer;
    await round.getByRole("radio").filter({ hasText: wanted }).click();
    await expect(round.getByText("La dernière fois")).toBeVisible();
    await shot(page, `round-${about.meta.skill}-answered`);
    await round.getByRole("button", { name: /Continuer|Voir le résultat/u }).click();
  }
  const result = page.getByRole("region", { name: "Résultat" });
  await expect(result).toContainText("3 sur 4 réussies");
  await expect(result).toContainText("Revient dans 3 jours");
  await expect(result).toContainText("Revient demain");
  await shot(page, "round-result");
  // Only the one missed again.
  await result.getByRole("button", { name: "Reprendre mon erreur" }).click();
  await expect(round.getByRole("list", { name: "Révision du jour : question 1 sur 1" })).toBeVisible();
  // Left halfway, it waits; put aside, it never comes back.
  await round.getByRole("button", { name: /^Faire une pause/u }).click();
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await round.getByRole("radio").first().click();
  await round.getByRole("button", { name: "Question injuste" }).click();
  await expect(round).toContainText("Elle ne reviendra plus");
  await round.getByRole("button", { name: "Voir le résultat" }).click();
  await page.getByRole("button", { name: "Terminer" }).click();
  await expect(page.locator("[data-theme-deck]")).toHaveCount(3);
});

test("Home says when mistakes wait, and leads there", async ({ page }) => {
  seed();
  await page.goto("/");
  const link = page.getByRole("region", { name: "Cinq minutes ?" }).getByRole("link", { name: /Revoir vos erreurs/ });
  await expect(link).toContainText("4 questions déjà ratées");
  await link.click();
  await expect(page).toHaveURL(/\/mes-erreurs$/u);
});
