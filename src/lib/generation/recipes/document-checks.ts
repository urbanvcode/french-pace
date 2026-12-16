// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { analyzeFrenchForm } from "@/lib/french-morphology";
import { listeningChannel, type ListeningChannel } from "@/lib/listening-scene";
import type { Activity } from "@/lib/schedule/planner";
import type { DefectDraft } from "../engine/defects";

/**
 * Chunk 6.5b: what code can check on a document, with no AI call and no added time. Each rule
 * says what it does and why. A block costs a repair call, and reading and listening are already
 * at or over their call and time targets, so a rule blocks only when nothing else would do.
 * Vocabulary level and writing's French aren't here: no word list checks them reliably.
 */

// ---------- the day's words ----------

const TERM_LITTLE_WORDS = new Set(["un", "une", "le", "la", "les", "des", "du", "de", "l", "d", "se", "s"]);
const wordsIn = (text: string) => text.normalize("NFC").toLocaleLowerCase("fr").replace(/[’‘]/gu, "'").match(/\p{L}[\p{L}-]*/gu) ?? [];

/**
 * The day's words the document never says (6.5c, user: code only, no call). An input day's document
 * must use each of them "sous cette forme exacte (… un verbe pouvant être conjugué ; pas un dérivé)"
 * (`briefFormatRules`), so the lexicon decides: a form counts if it is the word or an inflection of
 * it, and `protection` doesn't count for `protéger`. A word the lexicon doesn't know counts only as
 * written. A remark, never a repair: 6.6 saw words forced where they don't fit, and a repair pays for
 * that in calls. Other days' documents aren't asked to use them, so they aren't checked.
 */
export async function missingDayWords(document: { turns: { text: string }[] }, activity: Pick<Activity, "brief">) {
  const brief = activity.brief;
  if (brief?.dayRole !== "input" || !brief.targets?.words?.length) return [];
  const heard = new Set(document.turns.flatMap((turn) => wordsIn(turn.text)));
  const lemmas = new Map<string, Set<string>>();
  const lemmasOf = async (word: string) => {
    const known = lemmas.get(word);
    if (known) return known;
    const found = new Set((await analyzeFrenchForm(word)).map((analysis) => analysis.lemma.toLocaleLowerCase("fr")));
    lemmas.set(word, found);
    return found;
  };
  const heardLemmas = new Set<string>();
  for (const word of heard) for (const lemma of await lemmasOf(word)) heardLemmas.add(lemma);
  const missing: string[] = [];
  for (const term of brief.targets.words) {
    const own = wordsIn(term).filter((word) => !TERM_LITTLE_WORDS.has(word));
    let found = own.length > 0;
    for (const word of own) {
      if (heard.has(word) || heardLemmas.has(word)) continue;
      if (![...(await lemmasOf(word))].some((lemma) => heardLemmas.has(lemma))) found = false;
    }
    if (!found) missing.push(term);
  }
  return missing;
}

export async function dayWordDefects(document: { turns: { text: string }[] }, activity: Pick<Activity, "brief">): Promise<DefectDraft[]> {
  const missing = await missingDayWords(document, activity);
  return missing.length ? [{ code: "day_word_missing", severity: "note", message: `Mots du jour absents du document : ${missing.join(", ")}.` }] : [];
}

// ---------- length ----------

/**
 * How far a length may run over before it blocks. Writing's rule (6.4): critical above 130% of
 * the range, a note just outside. Between the range and that limit it ships with a remark, because
 * a repair would cost more than a document a little long. Too short never blocks: a real
 * announcement can be under a minute, and neither report has a text far under its range.
 */
const BLOCK_ABOVE = 1.3;

/**
 * Listening's outer range. The only length any older prompt asks for is the old path's "1 à 4
 * minutes d’audio" (`listeningGenerationPrompt`, kept in `listeningDocumentPrompt`) and 6.2's
 * reading of it, "quatre minutes font environ 3 500 caractères", so one minute is 875.
 */
export const LISTENING_CHARS = { min: 875, max: 3500 } as const;

/**
 * Listening's cap per level: a new target (user, 2026-11-06), reading's ladder scaled to the
 * 3,500 above (160, 230, 300 and 380 words). Over it is a remark, never a block or a repair.
 */
export function listeningLevelCap(level: string) {
  if (/^A/iu.test(level)) return { chars: 1470, words: 260 };
  if (/^B1/iu.test(level)) return { chars: 2120, words: 370 };
  if (/^B2/iu.test(level)) return { chars: 2760, words: 480 };
  return { chars: 3500, words: 600 };
}

/** Reading, per level, from `readingDocumentPrompt`: a text of two is 80% of a text alone. */
export function readingWordRange(level: string, passages: 1 | 2) {
  const [min, max] = /^A/iu.test(level) ? [100, 160] : /^B1/iu.test(level) ? [150, 230] : /^B2/iu.test(level) ? [200, 300] : [250, 380];
  return passages === 2 ? { min: Math.round(min * 0.8), max: Math.round(max * 0.8) } : { min, max };
}

export function lengthVerdict(size: number, range: { min: number; max: number }) {
  if (size >= range.min && size <= range.max) return "fits" as const;
  return size > range.max * BLOCK_ABOVE ? ("blocks" as const) : ("remark" as const);
}

export function listeningLengthDefects(document: { turns: { text: string }[] }, level = "B1"): DefectDraft[] {
  const size = document.turns.map((turn) => turn.text).join("\n").length;
  const cap = listeningLevelCap(level).chars;
  if (lengthVerdict(size, LISTENING_CHARS) === "blocks")
    return [{ code: "listening_length", severity: "critical", message: `Document trop long : ${size} caractères, pour ${LISTENING_CHARS.max} au plus (4 minutes d’audio). Supprime des répliques plutôt que d’en raccourcir beaucoup.` }];
  if (size > cap) return [{ code: "listening_length", severity: "note", message: `Document long pour le niveau ${level} : ${size} caractères pour ${cap} au plus.` }];
  if (size < LISTENING_CHARS.min) return [{ code: "listening_length", severity: "note", message: `Document court : ${size} caractères, moins d’une minute d’audio (${LISTENING_CHARS.min}).` }];
  return [];
}

export function readingLengthFindings(passages: { text: string }[], level: string, count: 1 | 2) {
  const range = readingWordRange(level, count);
  const found: { code: string; message: string }[] = [];
  const remarks: { code: string; message: string }[] = [];
  passages.forEach(({ text }, index) => {
    const size = text.trim().split(/\s+/u).length;
    const verdict = lengthVerdict(size, range);
    if (verdict === "fits") return;
    const finding = { code: "passage_words", message: `Texte ${index + 1} : ${size} mots pour ${range.min} à ${range.max} au niveau ${level}.` };
    (verdict === "blocks" ? found : remarks).push(finding);
  });
  return { found, remarks };
}

// ---------- voices against the mission ----------

/**
 * What the mission's own words ask. `listeningPresentation` is no help: "dialogue" is also the
 * default, on missions that say "une personne qui présente à voix haute". A récit or a témoignage
 * says nothing either way (a friend may be listening), nor does an announcement (people near it
 * may react), so these stay `unstated` and nothing is checked.
 */
const ONE_VOICE = /(?<!\p{L})(?:à|d[’'])\s*une\s+(?:seule\s+)?voix\b|\bune\s+personne\s+(?:qui\s+)?(?:présente|lit)\b|\bprésentation\s+(?:orale|à\s+voix\s+haute)\b|\bmonologue\b/iu;
const EXCHANGE = /\b(?:un|une|l[’']|cet|cette|le|la|d[’']un|d[’']une|du)\s*(?:échange|dialogue|conversation|discussion)\b(?!\s+(?:scolaire|linguistique|universitaire|de\s+maison|publique))/iu;

export type VoiceDemand = "exchange" | "one" | "unstated";

const demandIn = (text: string): VoiceDemand | "conflict" => {
  const one = ONE_VOICE.test(text);
  const exchange = EXCHANGE.test(text);
  return one && exchange ? "conflict" : one ? "one" : exchange ? "exchange" : "unstated";
};

type MissionWords = Pick<Activity, "brief" | "title" | "guidance" | "objective" | "listeningPresentation">;

/** The planner's sentence about the document first; the title and guidance for what it leaves open. */
export function missionVoices(activity: MissionWords): { demand: VoiceDemand; conflict: boolean } {
  const planned = demandIn(activity.brief?.mission?.input ?? "");
  const written = demandIn([activity.title, activity.guidance, activity.objective].filter(Boolean).join(" . "));
  const said = [planned, written].filter((demand) => demand !== "unstated");
  if (said.includes("conflict") || new Set(said).size > 1) return { demand: "unstated", conflict: true };
  // Only "dialogue" can be a mere default. A talk was chosen as a talk, and it may have a host.
  if (said[0] === "exchange" && (activity.listeningPresentation ?? "dialogue") !== "dialogue") return { demand: "unstated", conflict: true };
  return { demand: (said[0] as VoiceDemand | undefined) ?? "unstated", conflict: false };
}

/** Blocks, on the plan: code can't add or remove a person, and here it costs one short plan repair, before any line is written. */
export function voicesAgainstMission(voices: number, activity: MissionWords): DefectDraft[] {
  const { demand } = missionVoices(activity);
  if (demand === "exchange" && voices < 2)
    return [{ code: "voices_mission", severity: "critical", message: "La mission parle d’un échange : il faut au moins deux personnes qui se parlent, chacune avec son id, son rôle et son objectif, en direct ou au téléphone." }];
  if (demand === "one" && voices > 1)
    return [{ code: "voices_mission", severity: "critical", message: "La mission demande une seule voix : garde une seule personne, sans animateur ni interlocuteur, et réécris les temps du plan pour elle seule." }];
  return [];
}

// ---------- scene against mode ----------

type DeliveryDocument = {
  speakers: { id: string; name: string; channel?: ListeningChannel }[];
  turns: { speakerId: string; text: string; channel?: ListeningChannel }[];
  scene?: { description: string };
  dialoguePlan?: { communicationMode?: string; listeningPerspective?: string; situation?: string };
};

const isBroadcast = (channel: ListeningChannel) => channel === "loudspeaker" || channel === "voicemail";

function modeOf(channels: Set<ListeningChannel>) {
  const broadcast = [...channels].filter(isBroadcast);
  if (broadcast.length && broadcast.length < channels.size) return "mixed";
  if (broadcast.length > 1) return "mixed";
  if (broadcast[0] === "loudspeaker") return "announcement";
  if (broadcast[0] === "voicemail") return "voicemail";
  return channels.has("phone") ? "phone_call" : "in_person";
}

/** Who is heard how, from the channels the audio really uses. Can't disagree with them. */
function perspectiveOf(document: DeliveryDocument) {
  const heard = (wanted: ListeningChannel) =>
    document.speakers
      .filter((speaker) => document.turns.some((turn) => turn.speakerId === speaker.id && listeningChannel(speaker, turn) === wanted))
      .map((speaker) => speaker.name)
      .join(" et ");
  return [
    heard("direct") && `On entend ${heard("direct")} de près`,
    heard("phone") && `${heard("phone")} au téléphone`,
    heard("voicemail") && `${heard("voicemail")} dans un message enregistré`,
    heard("loudspeaker") && `${heard("loudspeaker")} au haut-parleur`,
  ]
    .filter(Boolean)
    .join(", ") + ".";
}

const RECORDED_WORDS = /\benregistr/iu;

/**
 * Makes the mode and the channels agree, in code: the channels are what the audio uses, the mode
 * and the perspective are only metadata (the learner sees `scene.description`). Lists what it
 * changed, for `adjustments`, and what it can't settle by itself, for `remarks`.
 */
export function settleDelivery<T extends DeliveryDocument>(document: T, presentation: string) {
  const adjustments: string[] = [];
  const remarks: { code: string; message: string }[] = [];
  const voiced = presentation !== "dialogue";
  const plan = document.dialoguePlan;
  let speakers = document.speakers;
  let turns = document.turns;

  // The plan prompt fixes this for a one-voice talk: direct, whoever it is meant for.
  if (voiced && (speakers.some((speaker) => (speaker.channel ?? "direct") !== "direct") || turns.some((turn) => (turn.channel ?? "direct") !== "direct"))) {
    adjustments.push("Exposé à voix principale : canal remis sur direct.");
    speakers = speakers.map((speaker) => ({ ...speaker, channel: "direct" as const }));
    turns = turns.map(({ channel: _channel, ...turn }) => turn);
  }

  // Two people, and the voice on the loudspeaker answers what the other just asked: that voice
  // is someone present, from then on. With more people the question may be for someone else.
  if (speakers.length === 2 && !voiced) {
    const speakerOf = new Map(speakers.map((speaker) => [speaker.id, speaker]));
    const live = new Set<string>();
    let moved = 0;
    turns = turns.map((turn, index) => {
      const speaker = speakerOf.get(turn.speakerId);
      if (!speaker || !isBroadcast(listeningChannel(speaker, turn))) return turn;
      const previous = turns[index - 1];
      const answers = !!previous && previous.speakerId !== turn.speakerId && /\?\s*$/u.test(previous.text) && !isBroadcast(listeningChannel(speakerOf.get(previous.speakerId) ?? {}, previous));
      if (answers) live.add(turn.speakerId);
      if (!live.has(turn.speakerId)) return turn;
      moved += 1;
      return { ...turn, channel: "direct" as const };
    });
    if (moved) adjustments.push(`${moved} réplique(s) d’une voix diffusée répondai(en)t à une question : canal remis sur direct.`);
  }

  const speakerOf = new Map(speakers.map((speaker) => [speaker.id, speaker]));
  const channels = () => new Set(turns.map((turn) => listeningChannel(speakerOf.get(turn.speakerId) ?? {}, turn)));

  // A plan that says how it is heard while every voice is left on direct: the plan is the
  // intent, the channel a default. Otherwise the channels decide.
  const stated = plan?.communicationMode;
  if (!voiced && [...channels()].every((channel) => channel === "direct") && speakers.length === 1 && (stated === "voicemail" || stated === "announcement")) {
    const channel = stated === "voicemail" ? ("voicemail" as const) : ("loudspeaker" as const);
    speakers = speakers.map((speaker) => ({ ...speaker, channel }));
    speakerOf.set(speakers[0].id, speakers[0]);
    adjustments.push(`Mode ${stated} : canal de la voix réglé sur ${channel}.`);
  } else if (!voiced && [...channels()].every((channel) => channel === "direct") && speakers.length > 1 && stated === "phone_call") {
    speakers = speakers.map((speaker, index) => (index ? { ...speaker, channel: "phone" as const } : speaker));
    speakers.forEach((speaker) => speakerOf.set(speaker.id, speaker));
    turns = turns.map(({ channel: _channel, ...turn }) => turn);
    adjustments.push("Appel téléphonique : les voix à distance passent au téléphone.");
  }
  const mode = modeOf(channels());
  if (plan && stated !== mode) adjustments.push(`Mode ${stated ?? "absent"} corrigé en ${mode}, d’après les canaux.`);

  // A line that names what isn't heard is rewritten from the channels.
  const now = channels();
  const contradicts = (text: string) =>
    (/haut-parleur/iu.test(text) && !now.has("loudspeaker")) ||
    (/t[ée]l[ée]phon|au bout du fil/iu.test(text) && !now.has("phone")) ||
    (voiced && (RECORDED_WORDS.test(text) || /\b(?:auditoire|casque|m[êe]me pi[èe]ce)\b/iu.test(text)));
  const settled = { ...document, speakers, turns };
  const perspective = plan?.listeningPerspective;
  const perspectiveFixed = !!perspective && contradicts(perspective) ? perspectiveOf(settled) : perspective;
  if (perspectiveFixed !== perspective) adjustments.push("Point d’écoute réécrit d’après les canaux.");
  let scene = document.scene;
  if (voiced && scene && contradicts(scene.description)) {
    scene = { ...scene, description: "Une pièce calme : on entend la personne de près." };
    adjustments.push("Description de la scène réécrite : elle parlait d’un enregistrement ou d’un public.");
  }
  if (!now.has("voicemail") && RECORDED_WORDS.test(`${plan?.situation ?? ""} ${scene?.description ?? ""}`))
    remarks.push({ code: "scene_wording", message: "Le plan ou la scène parle d’un enregistrement alors que la voix est entendue en direct." });

  return {
    document: {
      ...settled,
      ...(scene ? { scene } : {}),
      ...(plan ? { dialoguePlan: { ...plan, communicationMode: mode, ...(perspectiveFixed ? { listeningPerspective: perspectiveFixed } : {}) } } : {}),
    } as T,
    adjustments,
    remarks,
  };
}

// ---------- the speaking partner stays in role ----------

/**
 * TCF task 1 only: an examiner asks. Every other partner may rightly give prices and hours. Only
 * the sentences that aren't questions are read, and only for words a person working there would
 * say, so a question that picks up a fact from the scene stays fine. Narrow on purpose: it catches
 * the plain slip, not an examiner who drifts in other words. Blocks that moment alone (5.7), since
 * no code can write the examiner's line.
 */
const STAFF_WORDS =
  /\b(?:nos|notre)\s+(?:heures?|horaires?|tarifs?|prix|offres?|services?|boutique|magasin|salle|club|centre|atelier|ateliers|agence|entreprise|équipe)\b|\ble\s+tarif\s+est\b|\bbienvenue\s+(?:à|au|aux|chez|dans)(?!\p{L})|\bde\s+\d{1,2}\s*h(?:\s*\d{2})?\s+à\s+\d{1,2}\s*h\b|\d\s*(?:euros?\b|€)|\b(?:coûte(?:nt)?|ouvre\s+à|ferme\s+à|nous\s+proposons|je\s+peux\s+vous\s+proposer)(?!\p{L})/iu;

export function examinerOutOfRole(line: string) {
  const statements = line.split(/(?<=[.!?…])\s+/u).filter((sentence) => !/\?\s*$/u.test(sentence));
  return statements.find((sentence) => STAFF_WORDS.test(sentence)) ?? null;
}
