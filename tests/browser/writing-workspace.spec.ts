import { test, expect, Page } from "@playwright/test";
const text="Madame, Monsieur,\n\nJe vous écris pour signaler des retards de bus. En effet, ces retards perturbent mon travail. Je vous demande de rétablir des horaires réguliers.\n\nBien cordialement.";
const example={title:"Un message clair et adapté",content:text,tips:["Précisez les conséquences concrètes des retards."],plan:[],analysis:{sections:[{label:"Ouverture",purpose:"S’adresser poliment au destinataire.",excerpt:"Madame, Monsieur"},{label:"Situation et demande",purpose:"Présenter les faits et demander une solution.",excerpt:"Je vous écris"},{label:"Conclusion",purpose:"Terminer le message poliment.",excerpt:"Bien cordialement"}],connectors:[{term:"En effet",role:"Introduit une explication concrète."}],languageChoices:["Le vouvoiement convient à un service public."],importantWords:[{term:"rétablir",reason:"Exprime précisément le retour à un service normal."}]}};
async function fixture(page:Page){
 let draft={text,revision:0,snapshotsJson:"[]",updatedAt:new Date().toISOString()};let calls=0;const versions:any[]=[];
 await page.route("**/api/writing/assist**",async route=>{if(route.request().method()==="GET")return route.fulfill({json:{versions}});const body=route.request().postDataJSON();if(body.mode!=="import")calls++;const result=body.action==="ideas"?{...example,title:"Des pistes pour votre message",content:"1. Décrivez les retards.\n2. Expliquez leur conséquence.\n3. Demandez une solution."}:body.action==="outline"?{...example,title:"Votre plan de rédaction",plan:[{title:"Présenter la situation",purpose:"Donner un contexte précis.",guidance:"Mentionnez la ligne et la durée des retards.",example:"Je vous écris au sujet de la ligne 12.",connectors:["Depuis"]}]}:example;const version={id:`version-${versions.length}`,action:body.action,sourceText:body.userText,provider:"test",createdAt:new Date().toISOString(),result};versions.unshift(version);return route.fulfill({json:version});});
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
 await page.getByRole("tab",{name:"Plan",exact:true}).click();await page.getByRole("button",{name:"Générer un plan",exact:true}).click();await page.getByText("Exemple et connecteurs",{exact:true}).click();await expect(page.getByText("Je vous écris au sujet de la ligne 12.",{exact:false})).toBeVisible();
 await page.getByRole("tab",{name:"Exemple",exact:true}).click();await page.getByRole("button",{name:"Générer un exemple",exact:true}).click();await page.getByRole("button",{name:"Afficher les annotations",exact:true}).click();
 const highlighted=page.getByRole("button",{name:"rétablir",exact:true});await highlighted.hover();await expect(page.getByRole("dialog",{name:"Pourquoi utiliser « rétablir »"})).toBeVisible();await expect(highlighted).not.toHaveAttribute("title");
 await page.getByRole("button",{name:"Fermer l’explication",exact:true}).click();
 for(const name of ["Idées","Plan","Exemple","Idées"]){await page.getByRole("tab",{name,exact:true}).click();}
 expect(model.calls()).toBe(3);await page.reload();await page.getByRole("tab",{name:"Exemple",exact:true}).click();await expect(page.getByText("Un message clair et adapté",{exact:true})).toBeVisible();expect(model.calls()).toBe(3);
 await page.getByRole("tab",{name:"Consigne",exact:true}).click();await page.screenshot({path:"C:/Users/you/Documents/Codex/2026-10-03/p/outputs/writing-workspace.png",fullPage:true});
});
test("history stays below writing and expands to readable saved feedback",async({page})=>{
 await page.setViewportSize({width:1440,height:1000});await fixture(page);
 const history=page.getByRole("region",{name:"Historique de vos essais"});await expect(history).toBeVisible();const toggle=history.getByRole("button",{expanded:false}).first();await toggle.click();await expect(history.getByRole("heading",{name:"Votre texte, annoté"})).toBeVisible();await expect(history.getByRole("heading",{name:"Respect de la consigne"})).toBeVisible();
 await page.screenshot({path:"C:/Users/you/Documents/Codex/2026-10-03/p/outputs/writing-history-expanded.png",fullPage:true});
 await toggle.click();await expect(history.getByRole("heading",{name:"Votre texte, annoté"})).not.toBeVisible();
});
test("mobile workspace and assistance dialog fit viewport",async({page})=>{
 await page.setViewportSize({width:390,height:844});await fixture(page);
 await page.getByRole("button",{name:"Consigne & aides à la rédaction",exact:true}).click();await expect(page.getByRole("dialog")).toBeVisible();await page.getByRole("tab",{name:"Idées",exact:true}).click();await page.getByRole("button",{name:"Générer des idées",exact:true}).click();await expect(page.getByText("Des pistes pour votre message",{exact:true})).toBeVisible();await page.getByRole("button",{name:"Fermer l’aide",exact:true}).click();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 await page.screenshot({path:"C:/Users/you/Documents/Codex/2026-10-03/p/outputs/writing-mobile.png",fullPage:true});
});
