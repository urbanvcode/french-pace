// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";

// Tests run on an empty isolated database: give the workspace one generated
// prompt of its own instead of relying on whatever the learner saved.
let promptId = "";
test.beforeAll(async () => {
  const prompt = await db.writingPrompt.create({
    data: {
      promptType: "tcf_task1",
      title: "Signaler des retards de bus",
      instructions:
        "Vous écrivez au service des transports de votre ville pour signaler des retards répétés sur votre ligne de bus. Décrivez la situation, expliquez ses conséquences et demandez une solution.",
      englishInstructions:
        "You are writing to your city's transport department to report repeated delays on your bus line. Describe the situation, explain its consequences and ask for a solution.",
      examType: "tcf",
      generated: true,
      minWords: 60,
      maxWords: 120,
      suggestedWords: 90,
      targetCefr: "B1",
    },
  });
  promptId = prompt.id;
});
test.afterAll(async () => {
  if (promptId) await db.writingPrompt.delete({ where: { id: promptId } }).catch(() => {});
  await db.$disconnect();
});
const text="Madame, Monsieur,\n\nJe vous écris pour signaler des retards de bus. En effet, ces retards perturbent mon travail. Je vous demande de rétablir des horaires réguliers.\n\nBien cordialement.";
const example={englishTranslation:"Dear Sir or Madam,\n\nI am writing to report bus delays. These delays affect my work. I would like to request regular timetables.\n\nKind regards.",title:"Un message clair et adapté",content:text,tips:["Précisez les conséquences concrètes des retards."],plan:[],analysis:{sections:[{label:"Ouverture",purpose:"S’adresser poliment au destinataire.",excerpt:"Madame, Monsieur"},{label:"Situation et demande",purpose:"Présenter les faits et demander une solution.",excerpt:"Je vous écris"},{label:"Conclusion",purpose:"Terminer le message poliment.",excerpt:"Bien cordialement"}],connectors:[{term:"En effet",role:"Introduit une explication concrète."}],languageChoices:["Le vouvoiement convient à un service public."],importantWords:[{term:"rétablir",reason:"Exprime précisément le retour à un service normal."}]}};
async function fixture(page:Page){
 let draft={text,revision:0,snapshotsJson:"[]",updatedAt:new Date().toISOString()};let calls=0;const versions:any[]=[];
 await page.route("**/api/writing/assist**",async route=>{if(route.request().method()==="GET")return route.fulfill({json:{versions}});const body=route.request().postDataJSON();if(body.mode!=="import")calls++;const result=body.action==="ideas"?{...example,title:"Des pistes pour votre message",content:"1. Décrivez les retards.\n2. Expliquez leur conséquence.\n3. Demandez une solution."}:body.action==="outline"?{...example,title:"Votre plan de rédaction",plan:[{title:"Présenter la situation",purpose:"Donner un contexte précis.",guidance:"Mentionnez la ligne et la durée des retards.",example:"Je vous écris au sujet de la ligne 12.",connectors:["Depuis"]}]}:body.action==="formulas"?{...example,title:"Les réflexes du message",content:"Adaptez ces formules au destinataire et à votre objectif.",formulas:[{label:"Présenter une demande",template:"Je vous écris pour [objectif].",usage:"Pour annoncer poliment votre objectif dans un message professionnel.",example:"Je vous écris pour signaler un retard.",caution:"Adaptez le ton au destinataire."}],structures:[{title:"Une demande claire",mnemonic:"Situation → conséquence → demande",steps:["Présentez les faits.","Demandez une solution."]}]}:example;const version={id:`version-${versions.length}`,action:body.action,sourceText:body.userText,provider:"test",createdAt:new Date().toISOString(),result};versions.unshift(version);return route.fulfill({json:version});});
 await page.route("**/api/writing/draft**",async route=>{if(route.request().method()==="PUT"){const body=route.request().postDataJSON();draft={...draft,text:body.text,revision:draft.revision+1};}return route.fulfill({json:{draft}});});
 await page.route("**/api/writing/history**",async route=>route.fulfill({json:{items:[],total:0}}));
 await page.route("**/api/writing/submissions/**",route=>route.fulfill({status:500,json:{error:"Deletion disabled in browser checks"}}));
 await page.route("**/api/writing",route=>route.fulfill({status:500,json:{error:"No real AI calls in browser checks"}}));
 await page.goto("/writing");
 const exercise=page.locator('a[href^="/writing?prompt="]').first();await expect(exercise).toBeVisible();await exercise.click();
 await expect(page.getByRole("textbox",{name:"Votre réponse",exact:true})).toBeEnabled();
 return {calls:()=>calls};
}
/** The panel beside the text; one of its doors opened by name. */
const panelOf = (page: Page) => page.getByRole("complementary", { name: "Consigne et aides de rédaction", exact: true });
const openDoor = (page: Page, name: string) => panelOf(page).getByRole("list", { name: "Consigne et aides de rédaction" }).getByRole("button", { name }).click();
const fits = (page: Page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
const pick = async (page: Page, menu: string, item: string) => {
  await panelOf(page).getByRole("button", { name: menu, exact: true }).click();
  await page.getByRole("menuitem", { name: item, exact: true }).click();
};
const AID_MENU = "Autre version, versions gardées, copier";

test("the consigne reads point by point, in English or whole, and its ticks are kept", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await fixture(page);
  const panel = panelOf(page);
  const points = panel.getByRole("list", { name: "Les points à traiter" });
  await expect(points.getByRole("button")).toHaveCount(3);
  await points.getByRole("button", { name: "Décrivez la situation" }).click();
  await panel.getByRole("list", { name: "À vérifier avant l’envoi" }).getByRole("button", { name: "Le ton convient au destinataire" }).click();
  await expect(panel.getByLabel("1 points sur 3")).toHaveText("1/3");
  await page.reload();
  await expect(points.getByRole("button", { name: "Décrivez la situation" })).toHaveAttribute("aria-pressed", "true");
  await pick(page, "En anglais, texte complet", "En anglais");
  await expect(panel).toContainText("You are writing to your city's transport department");
  await pick(page, "En anglais, texte complet", "Texte complet");
  await expect(panel).toContainText("expliquez ses conséquences et demandez une solution");
  await page.setViewportSize({ width: 390, height: 844 });
  await fits(page);
});

test("ideas and plan: everything in sight, one open at a time", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await fixture(page);
  const versions: any[] = [];
  await page.route("**/api/writing/assist**", async (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { versions } });
    const { action } = route.request().postDataJSON();
    const result = {
      ...example,
      ideas: action === "ideas" ? Array.from({ length: 5 }, (_, i) => ({ title: `Une piste ${i + 1}`, proposal: `Proposition concrète ${i + 1}.`, benefit: `Un bénéfice utile ${i + 1}.`, example: `Une formulation possible ${i + 1}.` })) : [],
      plan: action === "outline" ? [{ title: "Étape 1 : Présenter le projet", purpose: "Introduire la proposition.", guidance: "Choisissez un projet concret.", example: "Nous proposons de planter des arbres.", connectors: [] }, { title: "Étape 2 : Conclure", purpose: "Terminer poliment.", guidance: "Demandez une réponse.", example: "Dans l’attente de votre réponse.", connectors: ["Dans l’attente"] }] : [],
    };
    const version = { id: `learning-${versions.length}`, action, provider: "test", sourceText: text, createdAt: new Date().toISOString(), result };
    versions.unshift(version);
    return route.fulfill({ json: version });
  });
  const panel = panelOf(page);
  await openDoor(page, "Idées");
  await panel.getByRole("button", { name: "Préparer", exact: true }).click();
  const ideas = panel.getByRole("list", { name: "Les idées" });
  await expect(ideas.getByRole("button", { name: /^Une piste/ })).toHaveCount(5);
  for (const said of ["Proposition concrète 1.", "Une formulation possible 1.", "Un bénéfice utile 1."]) await expect(ideas.getByText(said)).toBeVisible();
  await expect(ideas.getByText("Proposition concrète 2.")).toHaveCount(0);
  await ideas.getByRole("button", { name: "Une piste 2", exact: true }).click();
  await expect(ideas.getByText("Un bénéfice utile 2.")).toBeVisible();
  await expect(ideas.getByText("Un bénéfice utile 1.")).toHaveCount(0);
  await openDoor(page, "Plan");
  await panel.getByRole("button", { name: "Préparer", exact: true }).click();
  const plan = panel.getByRole("list", { name: "Les étapes" });
  await plan.getByRole("button", { name: /Conclure/ }).click();
  await expect(plan.getByText("Terminer poliment.")).toBeVisible();
  await expect(plan.getByText("Dans l’attente", { exact: true })).toBeVisible();
});

test("the example lights one layer at a time on its own words, and reads in English", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await fixture(page);
  const content = "Monsieur le Maire,\n\nNous proposons de planter des arbres dans le quartier.\n\nDans l’attente de votre réponse, veuillez agréer nos salutations.";
  const result = { ...example, content, englishTranslation: "Dear Mayor,\n\nWe suggest planting trees.\n\nYours faithfully.", analysis: { ...example.analysis, connectors: [], importantWords: [{ term: "planter", reason: "Un verbe précis." }], languageChoices: [], sections: [{ label: "Présenter le projet", purpose: "Cette phrase annonce la proposition.", excerpt: "Nous proposons de planter des arbres" }, { label: "Clore le message", purpose: "Cette formule termine la lettre.", excerpt: "Dans l’attente de votre réponse" }] } };
  await page.route("**/api/writing/assist**", (route) => route.fulfill({ json: { versions: [{ id: "m1", action: "model_answer", provider: "test", sourceText: text, createdAt: new Date().toISOString(), result }] } }));
  await page.reload();
  await openDoor(page, "Exemple");
  const panel = panelOf(page);
  const layers = panel.getByRole("list", { name: "Ce que vous regardez dans le texte" });
  // A layer with nothing to show isn't offered.
  await expect(layers.getByRole("button")).toHaveCount(2);
  await expect(panel.getByText("Cette phrase annonce la proposition.")).toHaveCount(0);
  await layers.getByRole("button", { name: /Parties/ }).click();
  await expect(panel.getByText("Cette phrase annonce la proposition.")).toBeVisible();
  await panel.getByRole("button", { name: "Suivant", exact: true }).click();
  await expect(panel.getByText("Cette formule termine la lettre.")).toBeVisible();
  await expect(panel.locator('[data-model-text] [aria-pressed="true"]')).toHaveText("Dans l’attente de votre réponse");
  await panel.getByRole("button", { name: "Nous proposons de planter des arbres", exact: true }).click();
  await expect(panel.getByText("Cette phrase annonce la proposition.")).toBeVisible();
  await panel.getByRole("button", { name: "En anglais", exact: true }).click();
  await expect(panel.locator('[data-model-text][lang="en"]')).toContainText("We suggest planting trees.");
  await page.setViewportSize({ width: 390, height: 844 });
  await fits(page);
});

test("the formulas: seen, recalled, and their words looked up", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const model = await fixture(page);
  await page.route("**/api/vocabulary/search?**", (route) => route.fulfill({ json: { word: null, matches: [] } }));
  await openDoor(page, "Formules");
  const panel = panelOf(page);
  await panel.getByRole("button", { name: "Préparer", exact: true }).click();
  const list = panel.getByRole("list", { name: "Les formules" });
  await expect(list.locator("mark")).toHaveText("objectif");
  await expect(list.getByText("Adaptez le ton au destinataire.")).toBeVisible();
  // A word of the open title opens its card and leaves the step open.
  await list.getByRole("button", { name: "Présenter une demande" }).locator(".interactive-word").filter({ hasText: /^demande$/ }).click();
  const actions = page.getByRole("dialog", { name: "Actions pour demande", exact: true });
  await expect(actions).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(list.getByText("Adaptez le ton au destinataire.")).toBeVisible();
  await list.getByRole("button", { name: /^L’ordre/ }).click();
  await expect(list.getByText("Situation → conséquence → demande")).toBeVisible();
  await panel.getByRole("button", { name: "De mémoire", exact: true }).click();
  await expect(list.locator("mark")).toHaveCount(0);
  await panel.getByRole("button", { name: "Voir la phrase", exact: true }).click();
  await expect(list.locator("mark")).toHaveText("objectif");
  await page.reload();
  await openDoor(page, "Formules");
  await expect(list.getByRole("button", { name: "Présenter une demande" })).toBeVisible();
  expect(model.calls()).toBe(1);
});

test("a new version takes a request, the earlier one is kept, a failure says so", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await fixture(page);
  const versions: any[] = [], asked: any[] = [];
  let fail = false;
  await page.route("**/api/writing/assist**", async (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { versions } });
    const body = route.request().postDataJSON();
    asked.push(body);
    if (fail) return route.fulfill({ status: 500, json: { error: "L’IA n’a pas répondu." } });
    const version = { id: `kept-${asked.length}`, action: body.action, provider: "test", sourceText: text, createdAt: new Date(Date.now() + asked.length * 60_000).toISOString(), result: { ...example, title: `Fiche ${asked.length}`, ideas: [{ title: "Relier", proposal: "Réemployez « y penser », « y accorder » et << en dépendre >>.", benefit: "Des liens clairs.", example: "J’y pense." }] } };
    versions.unshift(version);
    return route.fulfill({ json: version });
  });
  const panel = panelOf(page);
  await openDoor(page, "Idées");
  await panel.getByRole("button", { name: "Préparer", exact: true }).click();
  // Quoted words are emphasis, never guillemets.
  await expect(panel).toContainText("Réemployez y penser, y accorder et en dépendre.");
  await expect(panel).not.toContainText("«");
  await pick(page, AID_MENU, "Une autre version");
  await panel.getByRole("textbox", { name: /Que voulez-vous changer/ }).fill("Plus simple");
  await panel.getByRole("button", { name: "Créer", exact: true }).click();
  await expect(panel.getByRole("heading", { name: "Fiche 2" })).toBeVisible();
  expect(asked[1]).toMatchObject({ mode: "refresh", refinement: "Plus simple" });
  expect(asked[1].previousResult).toContain("Fiche 1");
  await pick(page, AID_MENU, "Versions gardées");
  const kept = panel.getByRole("group", { name: "Versions gardées" });
  await expect(kept.getByRole("button")).toHaveCount(2);
  await kept.getByRole("button").last().click();
  await expect(panel.getByRole("heading", { name: "Fiche 1" })).toBeVisible();
  fail = true;
  await openDoor(page, "Plan");
  await panel.getByRole("button", { name: "Préparer", exact: true }).click();
  await expect(panel.getByRole("alert")).toContainText("L’IA n’a pas répondu.");
  await expect(panel.getByRole("button", { name: "Réessayer", exact: true })).toBeEnabled();
});

test("the panel folds to a column of marks, stays folded, and a mark opens it", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await fixture(page);
  const editor = page.getByRole("textbox", { name: "Votre réponse", exact: true });
  const before = (await editor.boundingBox())!.width;
  await panelOf(page).getByRole("button", { name: "Replier le panneau", exact: true }).click();
  await expect.poll(async () => (await editor.boundingBox())!.width).toBeGreaterThan(before + 150);
  await page.reload();
  await expect(panelOf(page).getByRole("button", { name: "Ouvrir le panneau", exact: true })).toBeVisible();
  await openDoor(page, "Plan");
  await expect(panelOf(page).getByRole("heading", { name: "Dans quel ordre ?" })).toBeVisible();
  await expect.poll(async () => (await editor.boundingBox())!.width).toBeLessThan(before + 2);
});

test("French accent keys insert at the cursor, replace selections and save the draft", async ({ page }) => {
  await fixture(page);
  const editor = page.getByRole("textbox", { name: "Votre réponse", exact: true });
  await editor.fill("Bonjour ami");
  await editor.evaluate((el: HTMLTextAreaElement) => { el.focus(); el.setSelectionRange(8, 11); });
  await page.getByRole("button", { name: "Insérer é", exact: true }).click();
  await expect(editor).toHaveValue("Bonjour é");
  await expect(editor).toBeFocused();
  await page.keyboard.down("Shift");
  await page.getByRole("button", { name: "Insérer À", exact: true }).click({ modifiers: ["Shift"] });
  await page.keyboard.up("Shift");
  await expect(editor).toHaveValue("Bonjour éÀ");
  await expect(page.getByRole("group", { name: "Caractères accentués" })).toBeVisible();
  await expect(page.getByText("Enregistré avec cet exercice", { exact: true }).first()).toBeVisible();
  await page.reload();
  await expect(editor).toHaveValue("Bonjour éÀ");
});

 test("highlighted corrections open on hover, focus and tap and stay within the viewport",async({page})=>{
 await page.setViewportSize({width:1440,height:1000});
 const { feedbackJson, userText } = sampleAttempt();
 const saved=await db.writingSubmission.create({data:{promptId,userText,wordCount:8,estimatedCefr:"B1",estimatedNclc:5,scoreGrammar:70,scoreVocabulary:70,scoreCoherence:70,feedbackJson}});
 try{
 await fixture(page);
 await page.getByRole("tab",{name:"Mon évaluation",exact:true}).click();
 const history=page.getByRole("region",{name:"Votre texte, annoté"});
 const highlight=history.getByRole("button",{name:"Voir le point 1 : une rendez-vous",exact:true});await highlight.hover();
 const popover=page.getByRole("dialog",{name:"Correction 1",exact:true});await expect(popover).toBeVisible();await expect(popover.getByText("un rendez-vous",{exact:true})).toBeVisible();await expect(popover.getByText("Le nom rendez-vous est masculin.",{exact:true})).toBeVisible();
 await popover.hover();await expect(popover).toBeVisible();
 await page.mouse.move(10,10);await expect(popover).not.toBeVisible();
 await highlight.hover();await expect(popover).toBeVisible();
 const other=history.getByRole("button",{name:"Voir le point 2 : Je veux",exact:true});
 await other.hover();await expect(page.getByRole("dialog",{name:"Correction 2",exact:true})).toBeVisible();await expect(popover).not.toBeVisible();
 await highlight.hover();await expect(popover).toBeVisible();await expect(page.getByRole("dialog",{name:/^Correction /})).toHaveCount(1);
 await highlight.click();await other.hover();await expect(popover).not.toBeVisible();await expect(page.getByRole("dialog",{name:/^Correction /})).toHaveCount(1);
 await highlight.hover();await popover.hover();await page.screenshot({path:"test-results/writing-correction-popover.png"});
 await page.keyboard.press("Escape");await expect(popover).not.toBeVisible();
 await highlight.blur();await highlight.focus();await expect(popover).toBeVisible();
 await popover.getByRole("button",{name:"Fermer la correction",exact:true}).click();await expect(popover).not.toBeVisible();
 await history.getByRole("button",{name:"Voir le point 2 : Je veux",exact:true}).hover();await expect(page.getByRole("dialog",{name:"Correction 2"}).getByText("Suggestion facultative · 2",{exact:true})).toBeVisible();
 await page.keyboard.press("Escape");await page.setViewportSize({width:390,height:844});await highlight.click();await expect(popover).toBeVisible();
 const box=await popover.boundingBox();expect(box!.x).toBeGreaterThanOrEqual(0);expect(box!.x+box!.width).toBeLessThanOrEqual(390);expect(box!.y).toBeGreaterThanOrEqual(0);expect(box!.y+box!.height).toBeLessThanOrEqual(844);
 await page.screenshot({path:"test-results/writing-correction-popover-mobile.png"});
 }finally{await db.writingSubmission.delete({where:{id:saved.id}});}
 });

/** A saved, corrected attempt shown in the history panel. */
function sampleAttempt(){
  const source="Je suis content. Je veux une rendez-vous.";
  const corrections=[{original:"une rendez-vous",corrected:"un rendez-vous",explanation:"Le nom rendez-vous est masculin.",kind:"error"},{original:"Je veux",corrected:"Je souhaiterais",explanation:"Le conditionnel rend la demande plus polie.",kind:"suggestion"}];
  const feedback={schemaVersion:2,estimatedCefr:"B1",estimatedNclc:5,scoreGrammar:70,scoreVocabulary:70,scoreCoherence:70,taskAchievement:"Une demande claire.",summary:"Quelques points à revoir.",criteria:Object.fromEntries(["task","register","coherence","vocabulary","accuracy"].map(key=>[key,{score:14,explanation:"La demande est claire.",evidence:"rendez-vous"}])),requirements:[{requirement:"Demander un rendez-vous",status:"met",evidence:"rendez-vous"}],corrections,connectorAudit:"Une progression simple.",nextSteps:["Relisez les accords."],rewrite:"Je souhaiterais un rendez-vous."};
  const attempt={id:"correction-fixture",promptId:"fixture",userText:source,wordCount:8,estimatedCefr:"B1",scoreGrammar:70,scoreVocabulary:70,scoreCoherence:70,feedbackJson:JSON.stringify(feedback),submittedAt:new Date().toISOString()};
  return attempt;
}
