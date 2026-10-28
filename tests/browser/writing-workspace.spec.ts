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
test("brief and example translations open beside the icon without moving the reading position", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const model = await fixture(page);
  const brief = page.getByRole("tabpanel", { name: "Consigne", exact: true });
  const button = brief.getByRole("button", { name: "Afficher la traduction anglaise", exact: true });
  await button.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => ({ y: scrollY, positions: [...document.querySelectorAll('*')].filter(el => el.scrollTop > 0).map(el => el.scrollTop) }));
  await button.click();
  const translation = page.getByRole("dialog", { name: "Traduction anglaise", exact: true });
  await expect(translation).toBeVisible();
  expect(await translation.evaluate(el => el.matches(":popover-open"))).toBe(true);
  expect(await page.evaluate(() => ({ y: scrollY, positions: [...document.querySelectorAll('*')].filter(el => el.scrollTop > 0).map(el => el.scrollTop) }))).toEqual(before);
  await translation.evaluate(el => { el.scrollTop = 20; });
  await expect(translation).toBeVisible();
  await page.screenshot({ path: "test-results/writing-brief-translation.png" });
  await translation.getByRole("button", { name: "Fermer la traduction", exact: true }).click();
  await expect(translation).not.toBeVisible();
  await page.getByRole("tab", { name: "Exemple", exact: true }).click();
  await page.getByRole("button", { name: "Générer un exemple", exact: true }).click();
  const sample = page.getByRole("tabpanel", { name: "Exemple", exact: true });
  await sample.getByRole("button", { name: "Afficher la traduction anglaise", exact: true }).click();
  await expect(translation.getByText("Dear Sir or Madam,", { exact: true })).toBeVisible();
  await expect(translation.locator('[lang="en"] > p')).toHaveCount(3);
  await expect(translation.getByText("Kind regards.", { exact: true })).toBeVisible();
  await page.screenshot({ path: "test-results/writing-example-translation.png" });
  await page.keyboard.press("Escape");
  await expect(translation).not.toBeVisible();
  await page.reload();
  await page.getByRole("tab", { name: "Exemple", exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await sample.getByRole("button", { name: "Afficher la traduction anglaise", exact: true }).click();
  await expect(translation.getByText("Kind regards.", { exact: true })).toBeVisible();
  const rect = await translation.boundingBox();
  expect(rect!.x).toBeGreaterThanOrEqual(12);
  expect(rect!.x + rect!.width).toBeLessThanOrEqual(378);
  expect(rect!.y).toBeGreaterThanOrEqual(12);
  expect(rect!.y + rect!.height).toBeLessThanOrEqual(832);
  expect(model.calls()).toBe(1);
  await page.screenshot({ path: "test-results/writing-example-translation-mobile.png" });
});
test("writing aids teach one idea or step at a time and anchor model explanations to passages", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await fixture(page);
  const versions: any[] = [];
  const content = "Monsieur le Maire,\n\nNous proposons de planter des arbres dans le quartier.\n\nCes arbres apporteront de l’ombre aux habitants.\n\nDans l’attente de votre réponse, veuillez agréer nos salutations.";
  await page.route("**/api/writing/assist**", async route => {
    if (route.request().method() === "GET") return route.fulfill({ json: { versions } });
    const { action } = route.request().postDataJSON();
    const result = {
      ...example, content,
      ideas: action === "ideas" ? Array.from({ length: 5 }, (_, i) => ({ title: `Une piste ${i + 1}`, proposal: `Proposition concrète ${i + 1}.`, benefit: `Un bénéfice utile ${i + 1}.`, example: `Une formulation possible ${i + 1}.` })) : [],
      plan: action === "outline" ? [{ title: "Étape 1 : Présenter le projet", purpose: "Introduire la proposition.", guidance: "Choisissez un projet concret.", example: "Nous proposons de planter des arbres.", connectors: [] }, { title: "Étape 2 : Terminer", purpose: "Clore le message.", guidance: "Adaptez la conclusion au destinataire.", example: "Dans l’attente de votre réponse.", connectors: ["Dans l'attente", "Je vous prie de"] }] : [],
      analysis: { ...example.analysis, sections: [{ label: "Clore le message", purpose: "Cette formule termine la lettre.", excerpt: "Dans l’attente de votre réponse" }, { label: "Présenter le projet", purpose: "Cette phrase annonce la proposition.", excerpt: "Nous proposons de planter" }, { label: "Expliquer le bénéfice", purpose: "Cette phrase explique l’effet concret du projet.", excerpt: "Ces arbres apporteront" }] },
    };
    const version = { id: `learning-${versions.length}`, action, provider: "test", sourceText: text, createdAt: new Date().toISOString(), result };
    versions.unshift(version);
    return route.fulfill({ json: version });
  });
  await page.getByRole("tab", { name: "Idées", exact: true }).click();
  await page.getByRole("button", { name: "Générer des idées", exact: true }).click();
  const ideas = page.getByRole("tabpanel", { name: "Idées", exact: true });
  await expect(ideas.getByText("Un bénéfice utile 1.", { exact: true })).toBeVisible();
  await expect(ideas.getByText("Proposition concrète 2.", { exact: true })).not.toBeVisible();
  await ideas.getByRole("button", { name: "Voir une formulation possible", exact: true }).click();
  await expect(ideas.getByText("Une formulation possible 1.", { exact: true })).toBeVisible();
  await ideas.screenshot({ path: "test-results/writing-learning-ideas.png" });
  await ideas.getByRole("button", { name: "Idée 2", exact: true }).click();
  await expect(ideas.getByText("Un bénéfice utile 2.", { exact: true })).toBeVisible();
  await expect(ideas.getByText("Une formulation possible 2.", { exact: true })).not.toBeVisible();
  await page.getByRole("tab", { name: "Plan", exact: true }).click();
  await page.getByRole("button", { name: "Générer un plan", exact: true }).click();
  const plan = page.getByRole("tabpanel", { name: "Plan", exact: true });
  await plan.getByRole("button", { name: "Étape 2", exact: true }).click();
  await plan.getByRole("button", { name: "Formulation et connecteurs", exact: true }).click();
  const connector = plan.locator("span").filter({ has: page.locator(".interactive-text-container") }).filter({ hasText: /^Dans l'attente$/ }).first();
  const word = plan.locator(".interactive-word").filter({ hasText: /attente/ }).last();
  expect(await word.evaluate(el => getComputedStyle(el).borderWidth)).toBe("0px");
  await expect(connector).toBeVisible();
  await plan.screenshot({ path: "test-results/writing-learning-plan.png" });
  await page.getByRole("tab", { name: "Exemple", exact: true }).click();
  await page.getByRole("button", { name: "Générer un exemple", exact: true }).click();
  const model = page.getByRole("tabpanel", { name: "Exemple", exact: true });
  await expect(model.getByText("Clore le message", { exact: true })).not.toBeVisible();
  await model.screenshot({ path: "test-results/writing-learning-example-clean.png" });
  await model.getByRole("button", { name: "Afficher les repères linguistiques", exact: true }).click();
  const lastPassage = model.locator("section").filter({ has: page.getByRole("button", { name: "Expliquer le passage 4", exact: true }) }).last();
  await expect(lastPassage.getByText("Clore le message", { exact: true })).toBeVisible();
  await expect(lastPassage.getByText("Dans l’attente de votre réponse, veuillez agréer nos salutations.", { exact: true })).toBeVisible();
  await expect(model.getByRole("button", { name: "Expliquer le passage 1", exact: true })).toHaveCount(0);
  await model.getByRole("button", { name: "Expliquer le passage 4", exact: true }).click();
  await expect(model.getByText("Cette formule termine la lettre.", { exact: true })).toBeVisible();
  await model.getByRole("button", { name: "Expliquer le passage 2", exact: true }).click();
  await expect(model.getByText("Cette formule termine la lettre.", { exact: true })).not.toBeVisible();
  await expect(model.getByText("Cette phrase annonce la proposition.", { exact: true })).toBeVisible();
  await model.screenshot({ path: "test-results/writing-learning-example-guided.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await model.screenshot({ path: "test-results/writing-learning-example-mobile.png" });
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
test("saved ideas, plans and annotated example reopen without another generation",async({page})=>{
 await page.setViewportSize({width:1440,height:1000});const model=await fixture(page);
 await page.getByRole("tab",{name:"Idées",exact:true}).click();await page.getByRole("button",{name:"Générer des idées",exact:true}).click();await expect(page.getByText("Décrivez les retards.",{exact:true})).toBeVisible();
 await page.getByRole("tab",{name:"Plan",exact:true}).click();await page.getByRole("button",{name:"Générer un plan",exact:true}).click();await page.getByRole("button",{name:"Formulation et connecteurs",exact:true}).click();await expect(page.getByText("Je vous écris au sujet de la ligne 12.",{exact:false})).toBeVisible();
 await page.getByRole("tab",{name:"Exemple",exact:true}).click();await page.getByRole("button",{name:"Générer un exemple",exact:true}).click();await page.getByRole("button",{name:"Afficher les repères linguistiques",exact:true}).click();
 const highlighted=page.getByRole("button",{name:"rétablir",exact:true});await highlighted.scrollIntoViewIfNeeded();await page.waitForTimeout(150);await highlighted.hover();await expect(page.getByRole("dialog",{name:"Pourquoi utiliser « rétablir »"})).toBeVisible();await expect(highlighted).not.toHaveAttribute("title");
 await page.getByRole("button",{name:"Fermer l’explication",exact:true}).click();
 for(const name of ["Idées","Plan","Exemple","Idées"]){await page.getByRole("tab",{name,exact:true}).click();}
 expect(model.calls()).toBe(3);await page.reload();await page.getByRole("tab",{name:"Exemple",exact:true}).click();await expect(page.getByRole("tabpanel",{name:"Exemple",exact:true}).getByText("Bien cordialement.",{exact:true})).toBeVisible();expect(model.calls()).toBe(3);
 await page.getByRole("tab",{name:"Consigne",exact:true}).click();await page.screenshot({path:"test-results/writing-workspace.png",fullPage:true});
});
test("history stays below writing and expands to readable saved feedback",async({page})=>{
 await page.setViewportSize({width:1440,height:1000});await fixture(page);
 await page.route("**/api/writing/history**",route=>route.fulfill({json:{items:[sampleAttempt()],total:1}}));await page.getByRole("button",{name:"Actualiser l’historique",exact:true}).click();
 const history=page.getByRole("region",{name:"Historique de vos essais"});await expect(history).toBeVisible();const toggle=history.locator("button[aria-expanded]").first();await toggle.click();await expect(history.getByRole("heading",{name:"Votre texte, annoté"})).toBeVisible();await expect(history.getByRole("heading",{name:"Respect de la consigne"})).toBeVisible();
 await page.screenshot({path:"test-results/writing-history-expanded.png",fullPage:true});
 await toggle.click();await expect(history.getByRole("heading",{name:"Votre texte, annoté"})).not.toBeVisible();
});
test("mobile workspace and assistance fit viewport",async({page})=>{
 await page.setViewportSize({width:390,height:844});await fixture(page);
 await expect(page.getByRole("region",{name:"Consigne et aides de rédaction",exact:true})).toBeVisible();await page.getByRole("tab",{name:"Idées",exact:true}).click();await page.getByRole("button",{name:"Générer des idées",exact:true}).click();await expect(page.getByText("Décrivez les retards.",{exact:true})).toBeVisible();
 // The sidebar animates its margin when crossing the mobile breakpoint.
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true);
 await page.screenshot({path:"test-results/writing-mobile.png",fullPage:true});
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

 test("formulas support recall and persist without another AI call",async({page})=>{
 await page.setViewportSize({width:1440,height:1000});const model=await fixture(page);
 await page.getByRole("tab",{name:"Formules",exact:true}).click();
 await page.getByRole("button",{name:"Générer des formules",exact:true}).click();
 const panel=page.getByRole("tabpanel",{name:"Formules",exact:true});
 await expect(panel.getByText("Je vous écris pour [objectif].",{exact:true})).toBeVisible();
 await panel.getByRole("button",{name:"Structures à retenir",exact:true}).click();await expect(panel.getByText("Situation → conséquence → demande",{exact:true})).toBeVisible();await panel.getByRole("button",{name:"Structures à retenir",exact:true}).click();
 await panel.getByRole("button",{name:"M’entraîner de mémoire",exact:true}).click();
 await expect(panel.getByText("Je vous écris pour [objectif].",{exact:true})).not.toBeVisible();
 await panel.getByRole("button",{name:"Révéler la formule 1",exact:true}).click();
 await expect(panel.getByText("Je vous écris pour [objectif].",{exact:true})).toBeVisible();
 await panel.getByRole("button",{name:"Quand l’utiliser · exemple",exact:true}).click();
 await expect(panel.getByText("Adaptez le ton au destinataire.",{exact:true})).toBeVisible();
 await page.screenshot({path:"test-results/writing-formulas.png",fullPage:true});
 await page.reload();await page.getByRole("tab",{name:"Formules",exact:true}).click();
 await expect(panel.getByRole("heading",{name:"Présenter une demande",exact:true})).toBeVisible();expect(model.calls()).toBe(1);
 await page.setViewportSize({width:390,height:844});
 await page.getByRole("tab",{name:"Formules",exact:true}).click();
 await expect(panel.getByRole("heading",{name:"Présenter une demande",exact:true})).toBeVisible();
 // The sidebar animates its margin when crossing the mobile breakpoint.
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true);
 await page.screenshot({path:"test-results/writing-formulas-mobile.png",fullPage:true});
 });

 test("writing aid icons stay on one line with accessible labels",async({page})=>{
 await page.setViewportSize({width:1440,height:1000});await fixture(page);
 const tabs=page.getByRole("tablist",{name:"Aides de rédaction"});await expect(tabs.getByRole("tab")).toHaveCount(5);
 const rows=await tabs.getByRole("tab").evaluateAll(nodes=>nodes.map(n=>Math.round(n.getBoundingClientRect().top)));expect(new Set(rows).size).toBe(1);
 const ideas=tabs.getByRole("tab",{name:"Idées",exact:true});await ideas.hover();await expect(page.getByRole("tooltip")).toHaveText("Idées");
 expect(await page.getByRole("tooltip").evaluate(el=>el.matches(":popover-open"))).toBe(true);
 await ideas.focus();await page.keyboard.press("End");await expect(tabs.getByRole("tab",{name:"Formules",exact:true})).toBeFocused();
 await page.setViewportSize({width:390,height:844});
 const mobileRows=await tabs.getByRole("tab").evaluateAll(nodes=>nodes.map(n=>Math.round(n.getBoundingClientRect().top)));expect(new Set(mobileRows).size).toBe(1);
 });
 test("highlighted corrections open on hover, focus and tap and stay within the viewport",async({page})=>{
 await page.setViewportSize({width:1440,height:1000});await fixture(page);
 const attempt=sampleAttempt();
 await page.route("**/api/writing/history**",route=>route.fulfill({json:{items:[attempt],total:1}}));
 await page.getByRole("button",{name:"Actualiser l’historique",exact:true}).click();
 const history=page.getByRole("region",{name:"Historique de vos essais"});await history.getByRole("button",{expanded:false}).first().click();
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
 });

 test("formula cards paginate and aid actions share a compact icon toolbar",async({page})=>{
 await page.setViewportSize({width:1440,height:1000});await fixture(page);
 const content={...example,title:"Une fiche claire",content:"Adaptez les formules à votre destinataire.",formulas:[{label:"Commencer",template:"Je vous écris pour [votre demande].",usage:"Pour présenter l’événement principal. « Assister à » met l’accent sur le fait d’être spectateur ; « participer à » indique une implication active.",example:"Je vous écris pour demander un rendez-vous.",caution:"On dit « assister à un festival », mais <<participer à un festival>>. Un festival peut durer plusieurs jours."},{label:"Terminer",template:"Bien cordialement.",usage:"Pour terminer un message professionnel.",example:"Bien cordialement, Julie.",caution:"Pour une lettre très formelle, adaptez la formule."}],structures:[{title:"Une demande claire",mnemonic:"Contexte → demande",steps:["Présentez le contexte.","Exprimez votre demande."]}]};
 let versions:any[]=[];let calls=0;
 await page.route("**/api/writing/assist**",async route=>{if(route.request().method()==="GET")return route.fulfill({json:{versions}});calls++;const body=route.request().postDataJSON();const version={id:`compact-${calls}`,action:body.action,sourceText:text,provider:"test",createdAt:new Date().toISOString(),result:content};versions.unshift(version);return route.fulfill({json:version});});
 await page.getByRole("tab",{name:"Formules",exact:true}).click();await page.getByRole("button",{name:"Générer des formules",exact:true}).click();
 const panel=page.getByRole("tabpanel",{name:"Formules",exact:true});
 await expect(panel.getByRole("heading",{name:"Commencer",exact:true})).toBeVisible();await expect(panel.getByRole("heading",{name:"Terminer",exact:true})).not.toBeVisible();
 await panel.getByRole("button",{name:"Formule suivante",exact:true}).click();await expect(panel.getByRole("heading",{name:"Terminer",exact:true})).toBeVisible();await expect(panel.getByRole("heading",{name:"Commencer",exact:true})).not.toBeVisible();
 await panel.getByRole("button",{name:"Formule 1 : Commencer",exact:true}).click();await expect(panel.getByRole("heading",{name:"Commencer",exact:true})).toBeVisible();
 const toolbar=panel.getByRole("group",{name:"Actions de l’aide"});await expect(toolbar.getByRole("button")).toHaveCount(4);expect(await toolbar.innerText()).toBe("");
 await toolbar.getByRole("button",{name:"Conseils du coach",exact:true}).click();await expect(panel.getByRole("region",{name:"Conseils du coach"})).toBeVisible();
 await toolbar.getByRole("button",{name:"Créer ou affiner une version",exact:true}).click();await expect(panel.getByRole("region",{name:"Conseils du coach"})).not.toBeVisible();
 await panel.getByRole("textbox",{name:"Précisez votre demande (facultatif)"}).fill("Plus simple");await panel.getByRole("button",{name:"Affiner cette version",exact:true}).click();await expect.poll(()=>calls).toBe(2);
 await toolbar.getByRole("button",{name:"Aide enregistrée",exact:true}).click();await expect(panel.getByRole("heading",{name:"2 versions enregistrées",exact:true})).toBeVisible();
 await toolbar.getByRole("button",{name:"Aide enregistrée",exact:true}).click();
 await panel.getByRole("button",{name:"Quand l’utiliser · exemple",exact:true}).click();
 const terms=panel.locator("p .inline-quoted-term");
 expect(await terms.count()).toBeGreaterThan(0);
 for (const term of await terms.all()) {
   await expect(term).toHaveCSS("display","inline");
   const paragraph=term.locator("xpath=ancestor::p");
   await expect(term).toHaveCSS("font-size",await paragraph.evaluate(el=>getComputedStyle(el).fontSize));
 }
 await panel.getByRole("button",{name:"Structures à retenir",exact:true}).click();
 expect(await panel.getByRole("button",{name:"Formule 1 : Commencer",exact:true}).evaluate(el=>getComputedStyle(el).boxShadow)).toBe("none");
 await page.screenshot({path:"test-results/writing-formulas-compact.png",fullPage:true});
 await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 for (const name of ["Conseils du coach","Copier le texte","Créer ou affiner une version","Aide enregistrée"]) {
 const button=toolbar.getByRole("button",{name,exact:true});await button.hover();
 const tip=page.getByRole("tooltip");await expect(tip).toHaveCount(1);await expect(tip).toHaveText(name);
 const rect=await tip.boundingBox();expect(rect!.x).toBeGreaterThanOrEqual(8);expect(rect!.x+rect!.width).toBeLessThanOrEqual(382);expect(rect!.y).toBeGreaterThanOrEqual(8);expect(rect!.y+rect!.height).toBeLessThanOrEqual(836);
 expect(await tip.evaluate(el=>el.matches(":popover-open"))).toBe(true);
 }
 await page.screenshot({path:"test-results/writing-aid-tooltip-mobile.png"});
 await panel.getByRole("button",{name:"Formule 1 : Commencer",exact:true}).hover();await expect(page.getByRole("tooltip")).toHaveText("Commencer");await expect(page.getByRole("tooltip")).toHaveCount(1);
 await page.mouse.move(0,0);await expect(page.getByRole("tooltip")).toHaveCount(0);
 await page.screenshot({path:"test-results/writing-formulas-compact-mobile.png",fullPage:true});
 });

 test("word lookup covers formula headings, usage and structures without changing text spacing",async({page})=>{
 await page.setViewportSize({width:1440,height:1000});await fixture(page);
 await page.route("**/api/vocabulary/search?**",route=>route.fulfill({json:{word:null,matches:[]}}));
 await page.getByRole("tab",{name:"Formules",exact:true}).click();await page.getByRole("button",{name:"Générer des formules",exact:true}).click();
 const panel=page.getByRole("tabpanel",{name:"Formules",exact:true});
 const title=panel.getByRole("heading",{name:"Présenter une demande",exact:true});
 const word=title.locator(".interactive-word").filter({hasText:/^demande$/});
 await expect(word).toHaveCount(1);await word.hover();await expect(page.locator(".interactive-word-hover-tooltip")).toBeVisible();await word.click();
 const actions=page.getByRole("dialog",{name:"Actions pour demande",exact:true});await expect(actions).toBeVisible();await expect(actions.getByRole("button",{name:/Ajouter/})).toBeEnabled();await actions.getByRole("button",{name:"Fermer les actions du mot",exact:true}).click();
 const typography=await word.evaluate(el=>({padding:getComputedStyle(el).padding,underline:getComputedStyle(el).textDecorationLine,border:getComputedStyle(el).borderBottomWidth,font:getComputedStyle(el).fontWeight,heading:getComputedStyle(el.closest("h4")!).fontWeight}));expect(typography.padding).toBe("0px");expect(typography.underline).toBe("none");expect(typography.border).toBe("0px");expect(typography.font).toBe(typography.heading);
 await panel.getByRole("button",{name:"Quand l’utiliser · exemple",exact:true}).click();
 const usage=panel.getByText("Pour annoncer poliment votre objectif dans un message professionnel.",{exact:true});await expect(usage.locator(".interactive-word").filter({hasText:/^objectif$/})).toHaveCount(1);
 await panel.getByRole("button",{name:"Structures à retenir",exact:true}).click();await expect(panel.getByRole("heading",{name:"Une demande claire",exact:true}).locator(".interactive-word").filter({hasText:/^demande$/})).toHaveCount(1);
 for(const name of ["Quand l’utiliser · exemple","Structures à retenir"]){const btn=panel.getByRole("button",{name,exact:true});expect(await btn.innerText()).toBe("");const geometry=await btn.evaluate(el=>{const rect=el.getBoundingClientRect();const heading=el.previousElementSibling!.getBoundingClientRect();return {button:rect.top+rect.height/2,heading:heading.top+heading.height/2};});expect(Math.abs(geometry.button-geometry.heading)).toBeLessThan(2);}
 await page.screenshot({path:"test-results/writing-lookup-spacing.png"});
 await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:"test-results/writing-lookup-spacing-mobile.png",fullPage:true});
 });

test("saved writing ideas render quoted expressions as interactive emphasis", async ({ page }) => {
  await fixture(page);
  await page.route("**/api/writing/assist**", async route => {
    if (route.request().method() === "GET") return route.fulfill({ json: { versions: [] } });
    return route.fulfill({ json: { id: "quoted-ideas", action: "ideas", provider: "test", sourceText: text, createdAt: new Date().toISOString(), result: { ...example, ideas: [{ title: "Relier les priorités", proposal: "Expliquez les priorités de l’association.", benefit: "Réemployez « y penser », « y accorder » et <<en dépendre>>.", example: "La date en dépend." }] } } });
  });
  await page.getByRole("tab",{name:"Idées",exact:true}).click();
  await page.getByRole("button",{name:"Générer des idées",exact:true}).click();
  const ideas = page.getByRole("tabpanel",{name:"Idées",exact:true});
  await expect(ideas).toContainText("Réemployez y penser, y accorder et en dépendre.");
  await expect(ideas).not.toContainText("«"); await expect(ideas).not.toContainText(">>");
  expect(await ideas.locator(".inline-quoted-term").count()).toBeGreaterThanOrEqual(3);
  const term = ideas.locator(".interactive-word").filter({hasText:/penser/}).first();
  await expect(term).toBeVisible();
  await term.click();
  await expect(page.getByRole("dialog",{name:"Actions pour penser",exact:true})).toBeVisible();
  await page.screenshot({path:"test-results/writing-quoted-emphasis.png",fullPage:true});
});

/** A saved, corrected attempt shown in the history panel. */
function sampleAttempt(){
  const source="Je suis content. Je veux une rendez-vous.";
  const corrections=[{original:"une rendez-vous",corrected:"un rendez-vous",explanation:"Le nom rendez-vous est masculin.",kind:"error"},{original:"Je veux",corrected:"Je souhaiterais",explanation:"Le conditionnel rend la demande plus polie.",kind:"suggestion"}];
  const feedback={schemaVersion:2,estimatedCefr:"B1",estimatedNclc:5,scoreGrammar:70,scoreVocabulary:70,scoreCoherence:70,taskAchievement:"Une demande claire.",summary:"Quelques points à revoir.",criteria:Object.fromEntries(["task","register","coherence","vocabulary","accuracy"].map(key=>[key,{score:14,explanation:"La demande est claire.",evidence:"rendez-vous"}])),requirements:[{requirement:"Demander un rendez-vous",status:"met",evidence:"rendez-vous"}],corrections,connectorAudit:"Une progression simple.",nextSteps:["Relisez les accords."],rewrite:"Je souhaiterais un rendez-vous."};
  const attempt={id:"correction-fixture",promptId:"fixture",userText:source,wordCount:8,estimatedCefr:"B1",scoreGrammar:70,scoreVocabulary:70,scoreCoherence:70,feedbackJson:JSON.stringify(feedback),submittedAt:new Date().toISOString()};
  return attempt;
}