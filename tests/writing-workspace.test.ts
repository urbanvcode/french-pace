// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { applySafeCorrection, finalizeEvaluation, lengthStatus, readEvaluation, textDiff } from "../src/lib/writing/evaluation";
const testPath=path.join(mkdtempSync(path.join(tmpdir(),"frenchprep-writing-")),"test.db");
Object.assign(process.env, { NODE_ENV: "test" });
process.env.FRENCHPREP_TEST_DATABASE_URL=`file:${testPath.replaceAll("\\","/")}`;
const source=new DatabaseSync(process.env.FRENCHPREP_TEST_TEMPLATE_DATABASE!,{readOnly:true}), target=new DatabaseSync(testPath);
for(const row of source.prepare("SELECT sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY CASE type WHEN 'table' THEN 0 ELSE 1 END").all() as Array<{sql:string}>) target.exec(row.sql);
source.close();target.close();
let db: typeof import("../src/lib/db").db;
let draft: typeof import("../src/app/api/writing/draft/route");
let assist: typeof import("../src/app/api/writing/assist/route");
let evaluate: typeof import("../src/app/api/writing/route");
const promptId="writing-test", otherId="writing-other";
const original="Bonjour Madame, je vous écris pour signaler des retards de bus. Merci de rétablir un service régulier.";
const task={instructions:"Signalez les retards de bus à la mairie.",targetCefr:"B1",examType:"tcf",promptType:"tcf_task1",minWords:10,maxWords:120};
const modern={schemaVersion:2,estimatedCefr:"B1",estimatedNclc:5,scoreGrammar:99,scoreVocabulary:99,scoreCoherence:99,taskAchievement:"La demande est claire.",summary:"Le message est clair mais les conséquences méritent d’être précisées.",criteria:Object.fromEntries(["task","register","coherence","vocabulary","accuracy"].map(key=>[key,{score:16,explanation:"La réponse est claire et adaptée.",evidence:"je vous écris"}])),requirements:[{requirement:"Signaler les retards",status:"met",evidence:"retards de bus"}],corrections:[{original:"Bonjour Madame",corrected:"Madame",explanation:"Une formule plus concise est possible, sans obligation.",kind:"suggestion"}],connectorAudit:"La progression est simple.",nextSteps:["Précisez une conséquence des retards."],rewrite:original};
const request=(body:unknown,method="POST")=>new Request("http://localhost/api/writing",{method,headers:{"content-type":"application/json"},body:JSON.stringify(body)});
before(async()=>{({db}=await import("../src/lib/db"));draft=await import("../src/app/api/writing/draft/route");assist=await import("../src/app/api/writing/assist/route");evaluate=await import("../src/app/api/writing/route");for(const id of [promptId,otherId])await db.writingPrompt.create({data:{id,...task,title:id,generated:true}});});
after(async()=>{await db.$disconnect();});
test("rubric totals are computed from evidence criteria, preserve suggestions and reject invented excerpts",()=>{
 const result=finalizeEvaluation(modern,original,task);assert.equal(result.totalScore,80);assert.equal(result.scoreGrammar,80);assert.equal(result.corrections[0].kind,"suggestion");assert.equal(readEvaluation(JSON.stringify(result))?.corrections[0].kind,"suggestion");assert.throws(()=>finalizeEvaluation({...modern,corrections:[{...modern.corrections[0],original:"Not in the source"}]},original,task));
});
test("word bounds and safe corrections handle edges and ambiguous occurrences",()=>{assert.equal(lengthStatus("un deux trois",3,3).status,"within");assert.equal(lengthStatus("un deux",3,4).status,"short");assert.equal(lengthStatus("un deux trois",null,2).status,"long");assert.equal(applySafeCorrection("mot mot","mot","texte"),"mot mot");assert.equal(applySafeCorrection("un mot","mot","texte"),"un texte");const diff=textDiff("bonjour\nancien","bonjour\nnouveau");assert.equal(diff.filter(p=>p.kind!=="added").map(p=>p.text).join(""),"bonjour\nancien");assert.equal(diff.filter(p=>p.kind!=="removed").map(p=>p.text).join(""),"bonjour\nnouveau");});
test("draft persistence rejects stale writes and snapshots replaced text",async()=>{let response=await draft.PUT(request({promptId,text:original,revision:0},"PUT"));assert.equal(response.status,200);response=await draft.PUT(request({promptId,text:"stale",revision:0},"PUT"));assert.equal(response.status,409);response=await draft.PUT(request({promptId,text:"Revised draft",revision:1,snapshot:true},"PUT"));assert.equal(response.status,200);const body=await response.json();assert.equal(JSON.parse(body.draft.snapshotsJson)[0].text,original);});
test("saved AI assistance survives retrieval and provider changes without generation",async()=>{const imported={title:"Idées enregistrées",content:"1. Décrivez les retards.\n2. Proposez une amélioration.",tips:[]};let response=await assist.POST(request({promptId,action:"ideas",provider:"manual",mode:"import",imported}));assert.equal(response.status,200);const first=await response.json();response=await assist.POST(request({promptId,action:"ideas",provider:"manual",userText:"A changed draft"}));assert.equal(response.status,200);assert.equal((await response.json()).id,first.id);const get=await assist.GET(new Request(`http://localhost/api/writing/assist?promptId=${promptId}`));assert.equal((await get.json()).versions.length,1);});
test("generation lock calls loader once, shares completed results and preserves failures",async()=>{const {writingRequest}=await import("../src/lib/writing/requests");let calls=0;let release!:()=>void;const gate=new Promise<void>(resolve=>release=resolve);const first=writingRequest("test-lock",promptId,"assist",async()=>{calls++;await gate;return {saved:true};});while(!await db.writingAIRequest.findUnique({where:{key:"test-lock"}}))await new Promise(resolve=>setTimeout(resolve,10));await assert.rejects(writingRequest("test-lock",promptId,"assist",async()=>{calls++;return {saved:false};}));release();assert.deepEqual(await first,{saved:true});assert.deepEqual(await writingRequest("test-lock",promptId,"assist",async()=>{calls++;return {saved:false};}),{saved:true});assert.equal(calls,1);await assert.rejects(writingRequest("failed-lock",promptId,"assist",async()=>{throw new Error("provider unavailable");}));assert.equal((await db.writingAIRequest.findUnique({where:{key:"failed-lock"}}))?.status,"failed");});
test("manual evaluation persists and identical text reuses its saved result",async()=>{const body={promptId,userText:original,provider:"manual",response:JSON.stringify(modern)};let response=await evaluate.POST(request(body));assert.equal(response.status,200);const first=await response.json();assert.equal(first.result.totalScore,80);response=await evaluate.POST(request({promptId,userText:original,provider:"manual"}));assert.equal((await response.json()).id,first.id);assert.equal(await db.writingSubmission.count({where:{promptId,userText:original}}),1);response=await evaluate.POST(request({...body,force:true,requestId:"explicit-reevaluation"}));assert.equal(response.status,200);assert.equal(await db.writingSubmission.count({where:{promptId,userText:original}}),2);});
test("history filters the lesson before pagination and returns all counts",async()=>{const base={userText:original,wordCount:20,estimatedCefr:"B1",estimatedNclc:5,scoreGrammar:80,scoreVocabulary:80,scoreCoherence:80,feedbackJson:JSON.stringify(modern)};await db.writingSubmission.createMany({data:[...Array.from({length:23},()=>({...base,promptId})),...Array.from({length:12},()=>({...base,promptId:otherId}))]});const {GET}=await import("../src/app/api/writing/history/route");const first=await (await GET(new Request(`http://localhost/api/writing/history?promptId=${promptId}`))).json();assert.equal(first.total,25);assert.equal(first.items.length,20);assert.ok(first.items.every((item:{promptId:string})=>item.promptId===promptId));const second=await (await GET(new Request(`http://localhost/api/writing/history?promptId=${promptId}&offset=20`))).json();assert.equal(second.items.length,5);});
test("backup v6 includes durable writing, scheduled activity and grammar lab data",async()=>{const {GET}=await import("../src/app/api/data/backup/route");const response=await GET();assert.equal(response.status,200);const body=await response.json();assert.equal(body.version,6);assert.ok(body.database.writingDraft.length);assert.ok(body.database.writingAssistVersion.length);assert.ok(Array.isArray(body.database.writingAIRequest));assert.ok(Array.isArray(body.database.scheduledActivityAttempt));assert.ok(Array.isArray(body.database.scheduledActivityResource));for(const name of ["grammarLabLesson","grammarLabRevision","grammarLabSession"])assert.ok(Array.isArray(body.database[name]));});

test("formula assistance persists structured cards and rejects incomplete imports", async()=>{
 const imported={title:"Formules à retenir",content:"Adaptez ces formulations au destinataire de votre message.",formulas:[{label:"Demander",template:"Je vous écris pour [objectif].",usage:"Message professionnel.",example:"Je vous écris pour demander un rendez-vous.",caution:"Adaptez au registre."}],structures:[{title:"Une demande",mnemonic:"Contexte → demande",steps:["Présentez les faits.","Formulez la demande."]}]};
 let response=await assist.POST(request({promptId:otherId,action:"formulas",provider:"manual",mode:"import",imported:{...imported,structures:[]}}));assert.notEqual(response.status,200);
 assert.equal(await db.writingAssistVersion.count({where:{promptId:otherId,action:"formulas"}}),0);
 response=await assist.POST(request({promptId,action:"formulas",provider:"manual",mode:"import",imported}));assert.equal(response.status,200);const saved=await response.json();assert.equal(saved.result.formulas[0].template,imported.formulas[0].template);
 response=await assist.POST(request({promptId,action:"formulas",provider:"manual"}));assert.equal(response.status,200);assert.equal((await response.json()).id,saved.id);
 response=await assist.GET(new Request(`http://localhost/api/writing/assist?promptId=${promptId}`));assert.equal(response.status,200);assert.ok((await response.json()).versions.some((v:any)=>v.id===saved.id&&v.result.structures.length===1));
});
test("saved example translations survive API retrieval without generating again", async () => {
 const imported = { title: "Un modèle traduit", content: "Je vous écris pour proposer un rendez-vous la semaine prochaine.", englishTranslation: "I am writing to suggest an appointment next week." };
 const response = await assist.POST(request({ promptId, action: "model_answer", provider: "manual", mode: "import", imported }));
 assert.equal(response.status, 200);
 const saved = await response.json();
 const retrieved = await assist.GET(new Request(`http://localhost/api/writing/assist?promptId=${promptId}`));
 const version = (await retrieved.json()).versions.find((item: any) => item.id === saved.id);
 assert.equal(version.result.englishTranslation, imported.englishTranslation);
 const reused = await assist.POST(request({ promptId, action: "model_answer", provider: "manual" }));
 assert.equal((await reused.json()).id, saved.id);
});


test("free writing saves validated manual feedback separately and reuses identical submissions", async () => {
  const free = await import("../src/app/api/writing/free/route");
  const userText = "Je suis aller au marché.";
  const result = { estimatedCefr: "A2", estimatedNclc: 4, scoreGrammar: 65, scoreVocabulary: 75, scoreCoherence: 80, taskAchievement: "Le sens est clair.", summary: "Revoyez le participe passé.", connectorAudit: "Aucun connecteur nécessaire.", nextSteps: ["Accordez le participe passé."], rewrite: "Je suis allé au marché.", levelEvidence: "Une phrase courte ne permet qu’une estimation provisoire.", corrections: [{ original: "suis aller", corrected: "suis allé", explanation: "Il faut le participe passé.", kind: "error" }] };
  const invoke = (body: unknown) => free.POST(new Request("http://localhost/api/writing/free", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));
  const manual = await (await invoke({ provider: "manual", userText })).json();
  assert.ok(manual.prompt.includes("sans sujet imposé"));
  const saved = await (await invoke({ provider: "manual", userText, response: JSON.stringify(result) })).json();
  assert.ok(saved.id);
  const reused = await (await invoke({ provider: "manual", userText })).json();
  assert.equal(reused.id, saved.id);
  const history = await (await free.GET()).json();
  assert.equal(history.items.length, 1);
  assert.equal(history.items[0].result.corrections[0].kind, "error");
  assert.equal(history.items[0].text, userText);
  const invalid = await invoke({ provider: "manual", userText: "Un nouveau texte.", response: JSON.stringify(result) });
  assert.equal(invalid.status, 400);
  assert.equal(await db.writingSubmission.count({ where: { prompt: { promptType: "free-writing" } } }), 1);
});


test("writing suggestions include user-added vocabulary and refresh added or removed cards", async () => {
  const suggestions = await import("../src/app/api/writing/suggestions/route");
  const invoke = async (before: string, refreshVocabulary = false) => {
    const response = await suggestions.POST(new Request("http://localhost/api/writing/suggestions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ before, refreshVocabulary }) }));
    assert.equal(response.status, 200);
    return (await response.json()).suggestions as Array<{ text: string; kind: string }>;
  };
  await invoke("un mot"); // Prime the saved-vocabulary cache.
  const word = await db.vocabularyItem.create({ data: { french: "la microforêt", english: "small urban forest", partOfSpeech: "nom", saved: true, favorite: true, status: "learning", detailsJson: JSON.stringify({ gender: "féminin", tags: ["environnement"], collocations: ["préserver la microforêt"] }) } });
  assert.ok((await invoke("la microfor", true)).some(item => item.text === "microforêt" && item.kind === "saved"));
  assert.ok((await invoke("préserver la microfor")).some(item => item.text === "microforêt" && item.kind === "saved"));
  await db.vocabularyItem.update({ where: { id: word.id }, data: { saved: false } });
  assert.ok(!(await invoke("la microfor", true)).some(item => item.kind === "saved" && item.text === "microforêt"));
  const rejected = await suggestions.POST(new Request("http://localhost/api/writing/suggestions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ before: "a".repeat(501) }) }));
  assert.equal(rejected.status, 400);
});


test("personal grammar continuations reach the API as selectable saved phrases", async () => {
  await db.vocabularyItem.create({ data: { french: "le dossier", english: "file", saved: true, partOfSpeech: "nom", detailsJson: JSON.stringify({ collocations: ["transmettre un dossier"] }) } });
  const endpoint = await import("../src/app/api/writing/suggestions/route");
  const response = await endpoint.POST(new Request("http://localhost/api/writing/suggestions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ before: "Il faut que nous transmett", refreshVocabulary: true }) }));
  assert.equal(response.status,200);
  const { suggestions } = await response.json();
  const item = suggestions.find((entry: { text: string }) => entry.text === "transmettions un dossier");
  assert.ok(item, JSON.stringify(suggestions));
  assert.equal(item.kind,"saved");
  assert.match(item.hint,/subjonctif/i);
  assert.ok(suggestions.length <= 5);
});

test("activity instructions guide the suggestions API with bounded input", async () => {
  const endpoint = await import("../src/app/api/writing/suggestions/route");
  const invoke = (activity: unknown) => endpoint.POST(new Request("http://localhost/api/writing/suggestions", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ before: "Nous organis", activity }),
  }));
  const response = await invoke({ instructions: "Employez le futur simple.", focusItems: ["organiser une exposition"] });
  assert.equal(response.status, 200);
  const { suggestions } = await response.json();
  assert.ok(suggestions.some((item: { text: string }) => item.text === "organiserons une exposition"), JSON.stringify(suggestions));
  assert.equal((await invoke({ instructions: "a".repeat(4001) })).status, 400);
});

test("paragraph suggestions and grammar formulas reach the API without rewriting completed text", async () => {
  const endpoint = await import("../src/app/api/writing/suggestions/route");
  for (const [before, expected] of [
    ["Le festival était intéressant, mais ", "son organisation pourrait être améliorée"],
    ["si nous avions le temps, nous pour", "pourrions"],
  ]) {
    const response = await endpoint.POST(new Request("http://localhost/api/writing/suggestions", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ before }),
    }));
    assert.equal(response.status, 200);
    const { suggestions } = await response.json();
    const item = suggestions.find((item: { text: string }) => item.text === expected);
    assert.ok(item, JSON.stringify(suggestions));
    assert.ok(item.deleteBefore <= (before.match(/[\p{L}\p{M}-]+$/u)?.[0].length || 0));
  }
});

test("suggestion type filtering happens before selection and accepts an all-off choice", async () => {
  const endpoint = await import("../src/app/api/writing/suggestions/route");
  for (const [before, types, category] of [
    ["Nous transmett", { word: false, expression: false, construction: true }, "construction"],
    ["Le festival était intéressant, mais ", { word: false, expression: true, construction: false }, "expression"],
    ["une mais", { word: true, expression: false, construction: false }, "word"],
    ["Nous transmett", { word: false, expression: false, construction: false }, null],
  ] as const) {
    const response = await endpoint.POST(new Request("http://localhost/api/writing/suggestions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ before, types }) }));
    assert.equal(response.status, 200);
    const { suggestions } = await response.json();
    if (!category) assert.equal(suggestions.length, 0);
    else {
      assert.ok(suggestions.length > 0);
      assert.ok(suggestions.every((item: { text: string; category?: string }) => (item.category || (/\s/.test(item.text) ? "expression" : "word")) === category), JSON.stringify(suggestions));
    }
  }
});
