// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ListeningAudio, ListeningAudioProgress } from "./listening-audio";

export async function readListeningAudioResponse(
  response: Response,
  onProgress: (progress: ListeningAudioProgress) => void,
): Promise<ListeningAudio> {
  if (!response.ok || !response.headers.get("content-type")?.includes("application/x-ndjson")) {
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Impossible de préparer les voix. Réessayez.");
    return data;
  }
  if (!response.body) throw new Error("La préparation audio n’a pas envoyé de résultat.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      if (done && buffer.trim()) { lines.push(buffer); buffer = ""; }
      for (const line of lines) {
        if (!line.trim()) continue;
        const event = JSON.parse(line);
        if (event.type === "progress") onProgress(event.progress);
        else if (event.type === "ready") return event.audio;
        else if (event.type === "error") throw new Error(event.error || "La préparation audio a échoué.");
      }
      if (done) break;
    }
    throw new Error("La préparation audio a été interrompue. Réessayez pour reprendre les passages déjà préparés.");
  } finally { await reader.cancel().catch(() => {}); }
}

export function listeningPreparationPercent(progress: ListeningAudioProgress) {
  // Two remaining units are real work: assembly and loading the complete file.
  const assembled = ["ready", "downloading"].includes(progress.stage) ? 1 : 0;
  return Math.max(0, Math.min(99, Math.floor((progress.completed + assembled) / (progress.total + 2) * 100)));
}

export function listeningPreparationLabel(progress: ListeningAudioProgress) {
  return {
    checking: "Vérification des passages en mémoire",
    queued: "En attente du moteur vocal",
    loading_model: "Chargement du modèle vocal",
    synthesizing: "Création de la voix",
    processing: "Traitement du passage sonore",
    assembling: "Assemblage et enregistrement de l’audio",
    ready: "Audio préparé",
    downloading: "Chargement de l’enregistrement pour la lecture",
  }[progress.stage];
}
