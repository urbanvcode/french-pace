// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0

/**
 * Repairs that send back only what changes. A listening repair used to rewrite the whole activity,
 * about a minute each time, and half of its lines and questions came back identical (22 Dec 2026).
 * The app merges the pieces; the whole activity then goes through every check again.
 */
type Loose = Record<string, unknown>;
const isObject = (value: unknown): value is Loose => !!value && typeof value === "object" && !Array.isArray(value);
const questionsOf = (value: Loose) => (Array.isArray(value.questions) ? value.questions : []);

/** A draft whose questions can be named: anything else is still sent back whole. */
export function canRepairInParts(draft: unknown): draft is Loose {
  if (!isObject(draft)) return false;
  const questions = questionsOf(draft);
  const ids = questions.map((question) => (isObject(question) && typeof question.id === "string" ? question.id : ""));
  return ids.length > 0 && ids.every(Boolean) && new Set(ids).size === ids.length;
}

export const partialRepairRule = (listening: boolean, again = false) =>
  `RÉPONSE COURTE OBLIGATOIRE (elle remplace toute consigne demandant l’objet complet) : renvoie SEULEMENT ce qui change, l’application le replace dans le brouillon et garde le reste tel quel. Forme : {"repair":{"questions":[…],"removeQuestions":[…]${listening ? ',"turns":[…]' : ""},"fields":{…}}}. N’écris que les clés utiles.
- questions : chaque question corrigée ou ajoutée, COMPLÈTE avec tous ses champs, sous son id actuel (un nouvel id pour une question ajoutée).
- removeQuestions : les id des questions à retirer.
${listening ? `- turns : chaque réplique corrigée, avec index (son champ index dans le brouillon ci-dessus, qui commence à zéro) et tous ses champs. Vérifie que speakerId est bien celui de cette réplique : une correction qui change la personne est ignorée. Si une réplique est ajoutée ou retirée, mets plutôt la liste turns entière dans fields, avec dialoguePlan, et redonne chaque question dont evidenceTurnIndex change.
- Si le texte d’une réplique change, redonne aussi les questions qui s’appuient dessus.
- Relis la réplique qui suit chaque réplique changée : elle doit encore lui répondre (« Non, … » ou « Pas au début » ne répond qu’à une question). Sinon, redonne-la aussi, ajustée.
` : ""}- fields : les autres champs de premier niveau à remplacer, chacun en entier (par exemple title, instructions, ${listening ? "dialoguePlan, scene" : "passages, story"}).
Quand une question porte sur un mot ou un fait que le document ne contient pas, corrige d’abord le document : fais dire ce mot ou ce fait naturellement (${listening ? "dans la réplique la plus proche du sujet" : "dans le passage concerné"}), puis réaligne la question. Un mot du jour ne disparaît jamais.
${again ? "UN DÉFAUT DÉJÀ SIGNALÉ REVIENT : la correction précédente n’a pas suffi, alors change de méthode. Remplace la question concernée par une autre, sur un fait dit clairement, ou retire-la s’il en reste au moins six.\n" : ""}Corrige TOUS les défauts signalés en une fois, et rien d’autre : une question ou une réplique que tu redonnerais sans changement utile ne doit pas figurer dans la réponse.`;

/** The draft as the repairer reads it: its lines carry the numbers it must answer with. */
export const draftForPartialRepair = (draft: Loose) =>
  Array.isArray(draft.turns) ? { ...draft, turns: draft.turns.map((turn, index) => (isObject(turn) ? { index, ...turn } : turn)) } : draft;

/** The whole draft with a repair's pieces in place, or null when the reply holds nothing usable. */
export function mergePartialRepair(draft: Loose, reply: unknown): Loose | null {
  if (!isObject(reply)) return null;
  if (!isObject(reply.repair)) {
    // A model that sends the whole activity anyway is taken at its word.
    const whole = Array.isArray(reply.questions) && (typeof reply.title === "string" || typeof reply.format === "string");
    if (whole) return reply;
  }
  const repair = isObject(reply.repair) ? reply.repair : reply;
  const next: Loose = { ...draft };
  let changed = false;
  const fields = isObject(repair.fields) ? repair.fields : {};
  for (const [key, value] of Object.entries(fields)) {
    // Questions have their own place; a partial list here would drop the others.
    if (key === "questions" || key === "format" || value === undefined || value === null) continue;
    next[key] = value;
    changed = true;
  }
  if (Array.isArray(repair.turns) && Array.isArray(next.turns)) {
    const turns = [...next.turns];
    for (const given of repair.turns) {
      if (!isObject(given) || !Number.isInteger(given.index)) continue;
      const { index, ...turn } = given;
      const old = turns[index as number];
      // Another person's words here mean the numbers were mixed up: the line stays as it was.
      if (!isObject(old) || (turn.speakerId !== undefined && turn.speakerId !== old.speakerId)) continue;
      turns[index as number] = { ...old, ...turn };
      changed = true;
    }
    next.turns = turns;
  }
  if (Array.isArray(next.turns))
    next.turns = next.turns.map((turn) => {
      if (!isObject(turn) || !("index" in turn)) return turn;
      const { index: _index, ...rest } = turn;
      return rest;
    });
  const removed = new Set(Array.isArray(repair.removeQuestions) ? repair.removeQuestions.map(String) : []);
  let questions = questionsOf(next);
  if (removed.size && questions.some((question) => isObject(question) && removed.has(String(question.id)))) {
    questions = questions.filter((question) => !(isObject(question) && removed.has(String(question.id))));
    changed = true;
  }
  const loose = Array.isArray(repair.questions) ? repair.questions : Array.isArray(fields.questions) ? fields.questions : [];
  for (const given of loose) {
    if (!isObject(given) || typeof given.id !== "string") continue;
    const at = questions.findIndex((question) => isObject(question) && question.id === given.id);
    // A question sent whole replaces the old one, so nothing stale stays with it; a few fields are laid over it.
    const complete = typeof given.question === "string" && typeof given.explanation === "string";
    if (at < 0) {
      if (!complete) continue;
      questions = [...questions, given];
    } else questions = questions.map((question, index) => (index === at ? (complete ? given : { ...(question as Loose), ...given }) : question));
    changed = true;
  }
  next.questions = questions;
  return changed ? next : null;
}
