// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ListeningExercise } from "./listening-content";

type Speaker = ListeningExercise["speakers"][number];

const key = (name: string) =>
  name.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr").trim();

/** Everyone who has appeared in the story so far, most recent first: a
 * character can leave a scene and come back later as the same person. */
export function listeningRoster(versions: ListeningExercise[]) {
  const roster = new Map<string, Speaker>();
  for (const version of versions)
    for (const speaker of version.speakers)
      if (!roster.has(key(speaker.name))) roster.set(key(speaker.name), speaker);
  return [...roster.values()];
}

/** A new version of a planned listening continues the story the learner
 * already heard instead of starting an unrelated one. */
export function listeningContinuationGuidance(versions: ListeningExercise[]) {
  const roster = listeningRoster(versions);
  const story = versions
    .slice(0, 3)
    .reverse()
    .map((version, index) => ({
      episode: index + 1,
      title: version.title,
      scene: version.scene?.description,
      speakers: version.speakers.map((speaker) => speaker.name),
      facts: version.turns.map((turn) => turn.text).join(" ").slice(0, 900),
    }));
  return `
SUITE DE L’HISTOIRE (épisode ${versions.length + 1}) : cette nouvelle version continue l’écoute que l’élève a déjà travaillée, elle ne la remplace pas. Épisodes précédents (données) : ${JSON.stringify(story)}.
- Écris la scène suivante du même fil : plus tard, une étape d’après, une réaction, une difficulté ou une décision nouvelle sur le même sujet. Apporte des faits nouveaux et concrets ; ne répète aucune réplique et ne résume pas l’épisode précédent, sauf une brève allusion naturelle.
- PERSONNAGES DE L’HISTOIRE (données) : ${JSON.stringify(roster.map(({ id, name, gender, role }) => ({ id, name, gender, role })))}. Choisis selon l’histoire qui apparaît dans cette scène : tu peux garder tout le monde, en laisser certains de côté, faire revenir quelqu’un d’un épisode plus ancien ou ajouter une nouvelle personne si la scène le justifie. Une personne qui revient garde exactement le même id, le même prénom (name) et le même genre ; son rôle peut évoluer avec l’histoire. Au moins une personne de l’histoire revient. Une nouvelle personne reçoit un prénom différent de tous ceux de la liste.
- Garde les mots et notions du jour, réemployés dans ce nouveau moment.
- La mise en scène reste cohérente : une conversation se déroule en direct (ou au téléphone si quelqu’un est absent), jamais comme un « message enregistré » joué à plusieurs voix.`;
}

/** Returning characters must stay the same people. */
export function checkListeningContinuation(
  exercise: ListeningExercise,
  versions: ListeningExercise[],
) {
  const roster = listeningRoster(versions);
  const byName = new Map(roster.map((speaker) => [key(speaker.name), speaker]));
  const returning = exercise.speakers.filter((speaker) =>
    byName.has(key(speaker.name)),
  );
  if (!returning.length)
    throw new Error(
      `Cette version continue l’histoire : faites revenir au moins une personne parmi ${roster.map((speaker) => speaker.name).join(", ")}, avec le même id, le même prénom et le même genre.`,
    );
  for (const speaker of returning) {
    const before = byName.get(key(speaker.name))!;
    if (speaker.id !== before.id || speaker.gender !== before.gender)
      throw new Error(
        `${speaker.name} revient dans l’histoire : gardez id="${before.id}" et gender="${before.gender}".`,
      );
  }
}

/** Two voices alternating on a recording or a loudspeaker is not a
 * conversation: that framing made a dialogue sound like a recorded message. */
export function checkConversationChannels(
  exercise: ListeningExercise,
  presentation = "dialogue",
) {
  if (presentation !== "dialogue") return;
  const speaking = new Set(exercise.turns.map((turn) => turn.speakerId));
  const recorded = exercise.speakers.filter(
    (speaker) =>
      speaking.has(speaker.id) &&
      (speaker.channel === "voicemail" || speaker.channel === "loudspeaker"),
  );
  if (recorded.length >= 2)
    throw new Error(
      "deliveryFit : une conversation se déroule en direct ou au téléphone. Plusieurs personnes qui se répondent ne sont pas un message enregistré ni une annonce diffusée : mettez les canaux sur direct (ou phone pour une personne absente) et décrivez une vraie scène d’échange.",
    );
}
