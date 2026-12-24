// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { grammarStage, leastSeen, plannedWords, setWords, troubleWords, vocabularyStage } from "../src/lib/atelier/planned-words";
import { atelierIssues } from "../src/lib/atelier/check";
import { ATELIER_GAMES, gameById, pickGame, secondGame } from "../src/lib/atelier/games";
import { atelierPrompt } from "../src/lib/atelier/prompt";
import type { Atelier } from "../src/lib/atelier/schema";
import type { Activity } from "../src/lib/schedule/planner";

test("an on-demand topic is the theme of a vocabulary atelier, not a word to teach", () => {
  assert.deepEqual(plannedWords({ customTopic: "La maison et les pièces", focusItems: ["La maison et les pièces"] }), []);
});

test("planned words of a study plan are kept", () => {
  assert.deepEqual(plannedWords({ focusItems: ["le loyer", "la caution"] }), ["le loyer", "la caution"]);
});

const today = ["une mission", "la reconversion", "une équipe"];
const choose = (stage: "discovery" | "practice" | "recall", more: Partial<Parameters<typeof setWords>[0]> = {}) => setWords({ stage, planned: [], today: [], earlier: [], trouble: [], seen: [], count: 6, ...more });
test("a recall takes earlier days, those that came up least first, and leaves two places for the learner's cards", () => {
  const words = choose("recall", { planned: [...today, "un salaire", "postuler"], today, earlier: ["négocier", "recruter", "Postuler"], seen: ["un salaire", "un salaire", "postuler"] });
  assert.deepEqual(words, ["négocier", "recruter", "postuler", "un salaire"]);
});
test("on a plan's first day, the recall can only ask today's words", () => {
  assert.deepEqual(choose("recall", { planned: today, today }), today);
});
test("a word that still goes wrong comes back, however often it was seen", () => {
  const seen = Array.from({ length: 9 }, () => "une réunion");
  assert.equal(choose("recall", { planned: ["postuler"], today, earlier: ["négocier", "recruter", "un bail"], trouble: ["une réunion"], seen })[0], "une réunion");
});
test("the two sets of a day share no word, even written at the same moment", () => {
  const earlier = Array.from({ length: 12 }, (_, n) => `ancien ${n}`), trouble = ["ancien 3", "un bail", "ancien 11"], both = { earlier, trouble };
  const shared = (first: string[], second: string[]) => first.filter((word) => second.includes(word));
  const fresh = ["un loyer", "un bail", "une caution"], six = [...fresh, "ancien 0", "ancien 1", "ancien 2"];
  assert.deepEqual(shared(choose("discovery", { planned: fresh, ...both }), choose("recall", { planned: fresh, today: fresh, ...both })), []);
  const practice = choose("practice", { planned: six, ...both });
  assert.equal(practice[0], "un bail", "a missed word of its own goes first");
  assert.deepEqual(shared(practice, choose("recall", { planned: six, today: six, ...both })), []);
});
test("Mise en pratique uses learned words only, taking turns", () => {
  const six = ["un contrat", "un entretien", "une compétence", "un salaire", "postuler", "se former"];
  assert.deepEqual(choose("practice", { planned: six, earlier: six, seen: ["une compétence", "un salaire"] }), ["un contrat", "un entretien", "postuler", "se former"]);
});
test("a missed word is trouble until two sets in a row go right", () => {
  const right = { asked: ["un bail"], missed: [] }, wrong = { asked: ["un bail"], missed: ["Un bail"] }, other = { asked: ["un loyer"], missed: [] };
  assert.deepEqual(troubleWords([wrong]), ["un bail"]);
  assert.deepEqual(troubleWords([right, other, wrong, right]), ["un bail"]);
  assert.deepEqual(troubleWords([right, other, right, wrong, wrong]), []);
  assert.deepEqual(troubleWords([wrong, right, right, wrong]), ["un bail"]);
  assert.deepEqual(troubleWords([{ asked: ["a", "b"], missed: ["a", "b"] }, { asked: ["b"], missed: ["b"] }]), ["b", "a"]);
});

const set = (learningStage: string, dayRole: string) => ({ skill: "vocabulary", learningStage, brief: { dayRole } }) as unknown as Activity;
test("each vocabulary set of the plan knows what it is for; one made on demand has no stage", () => {
  assert.equal(vocabularyStage(set("discovery", "vocabulary")), "discovery");
  assert.equal(vocabularyStage(set("application", "vocabulary")), "practice");
  assert.equal(vocabularyStage(set("recall", "exit")), "recall");
  assert.equal(vocabularyStage({ skill: "vocabulary", learningStage: "recall" }), undefined);
});
test("the day's two sets never share a game, whatever was played before", () => {
  const every = ATELIER_GAMES.filter((game) => game.skill === "vocabulary").map((game) => game.id);
  const games = (stage: "discovery" | "practice" | "recall") => new Set(every.map((game) => pickGame({ skill: "vocabulary", topic: "Travail", stage, activityId: "x", played: every.filter((id) => id !== game).map((id) => ({ game: id, activityId: "y" })) }).id));
  const recall = games("recall");
  for (const stage of ["discovery", "practice"] as const) for (const game of games(stage)) assert.equal(recall.has(game), false, game);
});

const ask = (stage?: "practice" | "recall") =>
  atelierPrompt({ skill: "vocabulary", game: gameById("intrus")!, level: "B1", title: "t", guidance: "", theme: "", topic: "", words: { theme: today, saved: [], pick: 0, invent: 0 }, size: { discover: 3, play: 3, use: 3 }, recall: stage === "recall", stage, weak: [], used: [], cast: "" });
test("only the first meeting asks what a word means", () => {
  assert.match(ask(), /VÉRIFICATION RAPIDE/u);
  for (const [stage, title] of [["practice", /LE MOT EN SITUATION/u], ["recall", /RETROUVER LE MOT/u]] as const) {
    assert.match(ask(stage), title);
    assert.doesNotMatch(ask(stage), /VÉRIFICATION RAPIDE|text de discover emploie le mot demandé/u);
  }
});

const firstRound = (stage: "practice" | "recall" | undefined, text: string, question: string, options: string[]) => {
  const atelier = { skill: "vocabulary", stage, game: "intrus", points: [{ id: "a", label: "une équipe", rule: "Un groupe.", example: "…" }], discover: { steps: [{ id: "d1", point: "a", text, result: "Une équipe accueille les visiteurs.", moves: [{ kind: "choice", ask: question, options, correct: 0, why: "Une raison." }] }] }, play: { steps: [] }, use: { steps: [], bank: [] } } as unknown as Atelier;
  return atelierIssues(atelier, { discover: 1, play: 0, use: 0 }).issues.filter((issue) => issue.startsWith("d1"));
};
test("a recall that shows its word, or asks what it means, is written again", () => {
  const words = ["une équipe", "une salle", "une liste"];
  assert.deepEqual(firstRound("recall", "Six collègues se partagent le travail et l’équipement.", "Quel mot cherchez-vous ?", words), []);
  assert.match(firstRound("recall", "Les équipes se partagent le travail.", "Quel mot cherchez-vous ?", words).join(), /montrent le mot/u);
  assert.match(firstRound("recall", "Six collègues.", "Que veut dire « une équipe » ici ?", words).join(), /ne demande pas le sens/u);
  assert.match(firstRound("recall", "Six collègues.", "Quel mot cherchez-vous ?", ["une salle", "une équipe", "une liste"]).join(), /bonne option/u);
});
test("words used again are compared in their own constructions", () => {
  const said = ["Je travaille en équipe.", "Je travaille dans équipe.", "Je travaille à l’équipe."];
  assert.deepEqual(firstRound("practice", "Vous aimez partager les tâches.", "Laquelle se dit vraiment ?", said), []);
  assert.match(firstRound("practice", "Vous aimez partager.", "Laquelle se dit vraiment ?", [said[0], "Je travaille seul.", said[2]]).join(), /toutes les options/u);
});

test("a set fills the time its plan gives it: a second half joins it from 28 minutes", async () => {
  const { atelierSize, moreFor } = await import("../src/lib/server/ateliers");
  const size = (minutes: number, game: string) => Object.values(atelierSize({ minutes, skill: gameById(game)!.skill }, gameById(game)!).size);
  assert.deepEqual(size(10, "intrus"), [4, 4, 4]);
  assert.deepEqual(size(25, "traduire"), [6, 6, 6]);
  const more = (minutes: number) => moreFor({ minutes }, gameById("dictee"));
  assert.equal(more(25), undefined);
  assert.deepEqual([more(34)!.play, more(34)!.use], [6, 6]);
  assert.deepEqual([more(42)!.play, more(42)!.use], [9, 6]);
});
test("a long set's second game is another one of its kind, whose turns stand alone", () => {
  for (const first of ATELIER_GAMES) for (const stage of ["discovery", "practice", "correction", "recall"] as const) {
    if (first.skill === "vocabulary" && stage === "correction") continue;
    const second = secondGame({ first, stage, played: [] });
    assert.ok(second, `${first.id} ${stage}`);
    assert.notEqual(second.id, first.id);
    assert.equal(second.skill, first.skill);
    assert.equal(["grow", "locks", "case", "film", "witnesses"].includes(second.board), false);
  }
  const step = (id: string, game?: string) => ({ id, point: "a", game, text: "Il ___.", result: "Il dort.", moves: [{ kind: "type", ask: "?", answer: "dort", accepted: [], choices: ["dort", "dormait"], why: "x" }] });
  const kinds = (steps: object[]) => atelierIssues({ skill: "grammar", game: "pourquoi", points: [{ id: "a", label: "x", rule: "x", example: "x" }], discover: { steps: [] }, play: { steps }, use: { steps: [] } } as unknown as Atelier, { discover: 0, play: 0, use: 0 }).issues.filter((issue) => /ce jeu demande/u.test(issue));
  assert.equal(kinds([step("p1", "dictee")]).length, 0, "judged by its own game");
  assert.equal(kinds([step("p1")]).length, 1);
});

test("tonight's recall is asked for the words of earlier days", async () => {
  const { db } = await import("../src/lib/db");
  const { generateActivityAttempt } = await import("../src/lib/server/scheduled-activities");
  const one = (id: string, learningStage: string, dayRole: string, words: string[]) => ({ id, skill: "vocabulary", title: "Mots", minutes: 25, learningStage, focusItems: words, brief: { version: "brief-v1", threadId: "t", dayRole, theme: "Travail", targets: { words }, operation: "retrieve", sourceActivityIds: [], successEvidence: "x" } });
  const day = (dateKey: string, sets: object[]) => ({ dateKey, weekNumber: 1, dayLabel: "Jour", totalMinutes: 60, activitiesJson: JSON.stringify(sets) });
  const schedule = await db.studySchedule.create({
    data: {
      title: "P", track: "learning", currentLevel: "B1", targetLevel: "B2", planMode: "pace", hoursPerDay: 1, startDate: "2026-12-21", endDate: "2027-01-10", profileJson: "{}", summaryJson: "{}",
      days: { create: [
        day("2026-12-22", [one("a2", "discovery", "vocabulary", ["un salaire", "postuler", "se former"])]),
        day("2026-12-23", [one("b2", "discovery", "vocabulary", ["négocier", "recruter", "les horaires"])]),
        day("2026-12-24", [one("c2", "discovery", "vocabulary", today), one("c5", "recall", "exit", [...today, "un salaire", "postuler", "se former"])]),
        day("2026-12-25", [one("d2", "discovery", "vocabulary", ["demain"])]),
      ] },
    },
  });
  const prompts: string[] = [];
  const listen = (activityId: string) => generateActivityAttempt({ scheduleId: schedule.id, activityId, requestId: crypto.randomUUID(), provider: "gemini", atelier: async (prompt) => { prompts.push(prompt); throw new Error("stop"); } }).catch(() => undefined);
  await listen("c5");
  const asked = JSON.parse(/source "theme" : (\[[^\]]*\])/u.exec(prompts[0])![1]) as string[];
  assert.deepEqual(asked, ["un salaire", "postuler", "se former", "négocier"]);
  assert.match(prompts[0], /RETROUVER LE MOT/u);
  await listen("c2");
  assert.match(prompts.at(-1)!, /VÉRIFICATION RAPIDE/u);
});

test("the words that came up least go first", () => {
  assert.deepEqual(leastSeen(["un salaire", "postuler", "un bail"], ["Postuler", "un salaire", "postuler"]), ["un bail", "un salaire", "postuler"]);
});

test("two of the learner's own cards join a set, those that came up least, never a series the app wrote", async () => {
  const { db } = await import("../src/lib/db");
  const { wordsForAtelier } = await import("../src/lib/server/weak-points");
  const add = (french: string, more = {}) => db.vocabularyItem.create({ data: { french, english: "x", normalizedKey: `test-${french}`, saved: true, cefrLevel: "B1", ...more } });
  await add("un mot courant", { saved: false });
  const series = await add("un mot de série");
  await db.dailyWordSet.create({ data: { dateKey: "2026-01-01", cefrLevel: "B1", theme: "x", wordIdsJson: JSON.stringify([series.id]) } });
  for (let n = 0; n < 60; n++) await add(`mot neuf ${n}`);
  const picked = async () => (await wordsForAtelier(["une mission", "un poste", "un bail", "un loyer"], 6, { elsewhere: ["mot neuf 1"], seen: ["mot neuf 0", "une compétence"], exact: true }));
  const offered = new Set<string>();
  for (let n = 0; n < 700; n++) {
    const { cards, pick, invent } = await picked();
    if (!n) assert.deepEqual([cards!.length, pick, invent], [2, 0, 0], "the app chose them all: nothing is left to the writer");
    for (const word of cards!) offered.add(word);
    if (offered.size === 58) break;
  }
  for (const word of ["un mot courant", "un mot de série", "mot neuf 0", "mot neuf 1"]) assert.equal(offered.has(word), false, word);
  assert.equal(offered.size, 58, "every card is offered sooner or later, not only the newest");
});

test("the writer is told the learner's cards by name, and on demand it still picks those that suit the topic", async () => {
  const { wordsForAtelier } = await import("../src/lib/server/weak-points");
  const told = atelierPrompt({ skill: "vocabulary", game: gameById("intrus")!, level: "B1", title: "t", guidance: "", theme: "", topic: "", words: { theme: today, cards: ["un souci"], saved: [], pick: 0, invent: 0 }, size: { discover: 4, play: 4, use: 4 }, recall: false, weak: [], used: [], cast: "" });
  assert.match(told, /exactement 4 mots/u);
  assert.match(told, /recopiés exactement : \["un souci"\]/u);
  const own = await wordsForAtelier([], 6);
  assert.deepEqual([own.pick, own.invent], [2, 4]);
});

test("grammar's four stages open differently, and only a correction plays the games about mistakes", () => {
  const plan = (learningStage: string, dayRole = "grammar") => grammarStage({ skill: "grammar", learningStage, brief: { dayRole } } as unknown as Activity);
  assert.deepEqual([plan("discovery"), plan("application"), plan("correction"), plan("recall", "review")], ["discovery", "practice", "correction", "recall"]);
  const told = (stage?: "practice" | "correction" | "recall") => atelierPrompt({ skill: "grammar", game: gameById("dictee")!, level: "B1", title: "t", guidance: "", theme: "", topic: "Le passé", words: { theme: [], saved: [], pick: 0, invent: 0 }, size: { discover: 3, play: 6, use: 6 }, recall: stage === "recall", stage, weak: [], used: [], cast: "" });
  const titles = [/REMARQUER, PUIS LA RÈGLE/u, /LA BONNE PHRASE/u, /REPÉRER LA FAUTE/u, /POURQUOI CETTE FORME/u];
  [undefined, "practice" as const, "correction" as const, "recall" as const].forEach((stage, at) => titles.forEach((title, other) => assert.equal(title.test(told(stage)), at === other, `${stage} ${title}`)));
  for (const stage of ["discovery", "practice", "correction", "recall"] as const) for (const topic of ["Le passé composé", "Les pronoms relatifs"]) {
    const played: { game: string; activityId: string }[] = [];
    for (let n = 0; n < 6; n++) played.unshift({ game: pickGame({ skill: "grammar", topic, stage, played, activityId: "x" }).id, activityId: "x" });
    for (const { game } of played) assert.equal(["reparer", "pourquoi"].includes(game), stage === "correction", `${stage} ${game}`);
  }
});

test("starting again erases a set, never which words it showed or which went wrong", async () => {
  const { db } = await import("../src/lib/db");
  const { keepWords } = await import("../src/lib/server/ateliers");
  const { generateActivityAttempt } = await import("../src/lib/server/scheduled-activities");
  const label = ["un devis", "un acompte"];
  const step = (id: string, point: string) => ({ id, point, text: "Elle demande ___.", result: "Elle demande un devis.", moves: [{ kind: "type", ask: "Quel mot ?", answer: "un devis", accepted: [], choices: ["un devis", "un reçu", "un acompte"], why: "Une raison." }] });
  const pick = (id: string, point: string) => ({ ...step(id, point), text: "Elle compare.", moves: [{ kind: "choice", ask: "Que veut dire ce mot ?", options: ["a", "b", "c"], correct: 0, why: "Une raison." }] });
  const atelier = {
    format: "atelier", explains: true, skill: "vocabulary", game: "dire-mieux", title: "Les travaux", instructions: "Inès fait refaire sa cuisine et compare les prix.",
    points: label.map((word, n) => ({ id: `w${n}`, label: word, rule: "Une définition.", example: "Un exemple." })),
    discover: { steps: [pick("d1", "w0"), pick("d2", "w1")] }, play: { steps: [step("p1", "w0"), step("p2", "w1"), step("p3", "w0")] },
    use: { steps: [step("u1", "w0"), step("u2", "w1")], production: { prompt: "Racontez.", checklist: ["Un.", "Deux."], model: "Un exemple." } },
  };
  const day = { dateKey: "2026-12-29", weekNumber: 1, dayLabel: "Jour", totalMinutes: 60, activitiesJson: JSON.stringify([{ id: "z5", skill: "vocabulary", title: "Mots", minutes: 25, learningStage: "recall", focusItems: ["un crédit"], brief: { version: "brief-v1", threadId: "t", dayRole: "exit", theme: "x", targets: { words: ["un crédit"] }, operation: "retrieve", sourceActivityIds: [], successEvidence: "x" } }]) };
  const schedule = await db.studySchedule.create({ data: { title: "P", track: "learning", currentLevel: "B1", targetLevel: "B2", planMode: "pace", hoursPerDay: 1, startDate: "2026-12-21", endDate: "2027-01-10", profileJson: "{}", summaryJson: "{}", days: { create: [day] } } });
  const { emptyProgress } = await import("../src/lib/atelier/engine");
  const answers = { "p1.0": { answer: "un devis", right: true, helped: false }, "p2.0": { answer: "un reçu", right: false, helped: false } };
  const row = await db.scheduledActivityAttempt.create({ data: { requestId: crypto.randomUUID(), scheduleId: schedule.id, activityId: "y2", activityJson: JSON.stringify({ id: "y2", skill: "vocabulary", title: "Mots", minutes: 25 }), format: "atelier", generatedJson: JSON.stringify(atelier), schemaVersion: 1, responseJson: JSON.stringify({ ...emptyProgress(), answers }), status: "in_progress", provider: "gemini" } });
  await keepWords([row]);
  await db.scheduledActivityAttempt.delete({ where: { id: row.id } });
  let prompt = "";
  await generateActivityAttempt({ scheduleId: schedule.id, activityId: "z5", requestId: crypto.randomUUID(), provider: "gemini", atelier: async (text) => { prompt ||= text; throw new Error("stop"); } }).catch(() => undefined);
  const asked = JSON.parse(/source "theme" : (\[[^\]]*\])/u.exec(prompt)![1]) as string[];
  assert.equal(asked[0], "un acompte", "the word that went wrong still comes back");
  assert.ok(asked.includes("un crédit"));
});

test("a grammar round never prints the right sentence above its choices", () => {
  const issues = (text: string) => {
    const atelier = { skill: "grammar", stage: "correction", game: "reparer", points: [{ id: "a", label: "Le décor", rule: "Une règle.", example: "…" }], discover: { steps: [{ id: "d1", point: "a", text, result: "La salle était calme quand le chef est entré.", moves: [{ kind: "choice", ask: "Laquelle est juste ?", options: ["La salle était calme quand le chef est entré.", "La salle a été calme quand le chef est entré."], correct: 0, why: "Une raison." }] }] }, play: { steps: [] }, use: { steps: [] } } as unknown as Atelier;
    return atelierIssues(atelier, { discover: 1, play: 0, use: 0 }).issues.filter((issue) => /contient déjà/u.test(issue)).length;
  };
  assert.equal(issues("Hier soir, la salle était calme quand le chef est entré."), 1);
  assert.equal(issues("19 h : arrivée du chef. Dans la salle, grand calme depuis une heure."), 0);
});

test("the last round never says the game's sentence again", async () => {
  const { repeatedSteps } = await import("../src/lib/atelier/write");
  const step = (id: string, result: string, game?: string) => ({ id, point: "a", game, text: "", result, moves: [] });
  const found = repeatedSteps({
    play: { steps: [step("p1", "L’offre dépasse son budget ; Jade veut négocier le montant avec la directrice."), step("p2", "Après la réunion, Jade doit transmettre à Victor les consignes exactes pour qu’il les explique à l’équipe.")] },
    use: { steps: [step("u1", "L’offre dépasse son budget ; Jade veut négocier le montant avec la directrice."), step("u2", "Après la réunion, Jade doit transmettre à Victor les consignes exactes, pour qu’il les explique aux nouveaux."), step("u3", "Le syndicat va négocier de meilleurs congés cet automne.")] },
  } as unknown as Atelier);
  assert.deepEqual(found.map(({ id }) => id), ["u1", "u2"]);
});

test("a story game that can't be made fair gives way to another game", async () => {
  const { db } = await import("../src/lib/db");
  const { generateActivityAttempt } = await import("../src/lib/server/scheduled-activities");
  const activity = { id: "k1", skill: "grammar", title: "Le passé", minutes: 20, learningStage: "application", grammarTopicId: "passe-compose-imparfait", brief: { version: "brief-v1", threadId: "t", dayRole: "grammar", theme: "x", targets: { words: [] }, operation: "apply", sourceActivityIds: [], successEvidence: "x" } };
  const day = { dateKey: "2026-12-30", weekNumber: 1, dayLabel: "Jour", totalMinutes: 60, activitiesJson: JSON.stringify([activity]) };
  const schedule = await db.studySchedule.create({ data: { title: "P", track: "learning", currentLevel: "B1", targetLevel: "B2", planMode: "pace", hoursPerDay: 1, startDate: "2026-12-21", endDate: "2027-01-10", profileJson: "{}", summaryJson: "{}", days: { create: [day] } } });
  // Every other practice game was played, so the investigation comes up.
  for (const game of ["film", "deux-sens", "dictee", "temoins"]) await db.atelierPlay.create({ data: { scheduleId: "old", activityId: "old", skill: "grammar", game } });
  const games = new Set<string>();
  await generateActivityAttempt({ scheduleId: schedule.id, activityId: "k1", requestId: crypto.randomUUID(), provider: "gemini", atelier: async (prompt) => { games.add(/"game":"([a-z-]+)"/u.exec(prompt)![1]); return "{}"; } }).catch(() => undefined);
  assert.equal([...games][0], "enquete");
  assert.equal(games.size, 2);
});

test("two sentences side by side ask which one says it, never only what changes", () => {
  const pair = (ask: string, options: string[], correct = 0, id = "d1") => ({ id, point: "a", text: "Quand Sonia est entrée, Basile avait préparé les supports.\nQuand Sonia est entrée, Basile préparait les supports.", result: "Quand Sonia est entrée, Basile avait préparé les supports.", moves: [{ kind: "choice", ask, options, correct, why: "Une raison." }] });
  const found = (...steps: object[]) => atelierIssues({ skill: "grammar", game: "pourquoi", points: [{ id: "a", label: "x", rule: "x", example: "x" }], discover: { steps }, play: { steps: [] }, use: { steps: [] } } as unknown as Atelier, { discover: 0, play: 0, use: 0 }).issues.filter((issue) => /Quelle phrase dit que|au même endroit/u.test(issue));
  const which = "Quelle phrase dit que Sonia a trouvé les supports prêts ?";
  assert.equal(found(pair("Qu’est-ce qui change dans le sens ?", ["Basile a préparé les supports après.", "Basile terminait les supports.", "Les supports étaient prêts."])).length, 1);
  assert.equal(found(pair(which, ["La phrase 1", "La phrase 2", "Les deux"]), pair(which, ["La phrase 1", "La phrase 2", "Les deux"], 1, "d2")).length, 0);
  assert.equal(found(pair(which, ["La phrase 1", "La phrase 2", "Les deux"]), pair(which, ["La phrase 1", "La phrase 2", "Les deux"], 0, "d2")).length, 1, "the same place each time could be guessed too");
  const prompt = atelierPrompt({ skill: "grammar", game: gameById("film")!, level: "B1", title: "t", guidance: "", theme: "", topic: "Le passé", words: { theme: [], saved: [], pick: 0, invent: 0 }, size: { discover: 3, play: 6, use: 6 }, recall: false, weak: [], used: [], cast: "" });
  assert.match(prompt, /\["La phrase 1","La phrase 2","Les deux"\]/u);
});
