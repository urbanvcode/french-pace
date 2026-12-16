// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Learner-facing messages for service failures. Raw provider payloads, proxy HTML, stack
 * traces and English technical text never reach a learning screen: they are classified into
 * a code here, and the learner sees the French message for that code. The original text stays
 * available to Réglages > Diagnostic through `serviceErrorDetail`.
 */
export type ServiceErrorCode =
  | "busy"
  | "limit"
  | "interrupted"
  | "empty"
  | "timeout"
  | "auth"
  | "offline"
  | "failed";

export const SERVICE_ERROR_MESSAGES: Record<ServiceErrorCode, string> = {
  busy: "Le service est très sollicité en ce moment. Réessayez dans un instant ; le travail déjà terminé est conservé.",
  limit: "La limite d’utilisation de votre connexion est atteinte. Réessayez plus tard ou choisissez une autre connexion dans Réglages.",
  interrupted: "Le serveur a interrompu la demande. Reprenez pour continuer depuis la dernière étape enregistrée.",
  empty: "La réponse reçue est vide ou incomplète. Réessayez, ou choisissez une autre connexion dans Réglages.",
  timeout: "La demande a pris trop de temps. Réessayez : ce qui est déjà prêt est conservé.",
  auth: "Votre connexion IA doit être vérifiée. Ouvrez Réglages pour la reconnecter.",
  offline: "Le service est injoignable pour le moment. Vérifiez votre connexion puis réessayez.",
  failed: "La demande n’a pas abouti. Réessayez dans un instant.",
};

/** Text that looks like a provider payload, a stack trace or developer English, not a sentence for a learner. */
const TECHNICAL =
  /^\s*[\[{]|<!doctype|<\/?(?:html|head|body)|\bat\s+\S+\s+\(|\b(?:undefined|null|NaN)\b|\bTypeError\b|\bSyntaxError\b|\bECONN\w*|\bENOTFOUND\b|\bfetch failed\b|\bJSON\b|\bprovider\b|\bGemini\b|\bCodex\b|\bOpenAI\b|\bAnthropic\b|\bClaude\b|\bOpenRouter\b|\bElevenLabs\b|\bCUDA\b|\bGPU\b|\bAPI\b|\btoken|\bHTTP\b|Cannot read|Local AI|did not reply|could not|returned an empty|ran out of time/i;

export function serviceErrorCode(message: unknown, status?: number): ServiceErrorCode | null {
  const text = typeof message === "string" ? message : "";
  if (status === 401 || status === 403 || /\b(?:401|403)\b|unauthori[sz]ed|forbidden|invalid api key|api key/i.test(text)) return "auth";
  if (status === 429 || /RESOURCE_EXHAUSTED|quota|rate.?limit|\b429\b/i.test(text)) return "limit";
  if (status === 408 || status === 504 || /timed? ?out|timeout|\b504\b|a pris trop de temps|did not reply|ran out of time|no reply/i.test(text)) return "timeout";
  if (status === 503 || /\b503\b|high demand|UNAVAILABLE|overloaded|surchargé/i.test(text)) return "busy";
  if (/<!doctype|<html|<head|<body/i.test(text)) return "interrupted";
  // Codex CLI words an unreachable network its own way (14.2c, real outage: "workspace routing discovery failed").
  if (/ECONNREFUSED|ENOTFOUND|ECONNRESET|fetch failed|network|Failed to fetch|routing discovery failed|error sending request|stream disconnected|dns error|connection (?:refused|reset)/i.test(text)) return "offline";
  if (/empty (?:reply|response)|aucune réponse|vide ou invalide|returned an empty/i.test(text)) return "empty";
  if (!text && (status ?? 0) >= 400) return "failed";
  if (text && TECHNICAL.test(text)) return "failed";
  return null;
}

export function serviceError(message: unknown, status?: number): string {
  const text = typeof message === "string" ? message.trim() : "";
  // One of the app's own French sentences keeps its wording even when the HTTP status was 503 or 429.
  if (text && !TECHNICAL.test(text) && serviceErrorCode(text) === null) return text;
  const code = serviceErrorCode(message, status);
  return code ? SERVICE_ERROR_MESSAGES[code] : text || SERVICE_ERROR_MESSAGES.failed;
}

/** The original text for Réglages > Diagnostic; empty when the learner message already says it all. */
export function serviceErrorDetail(message: unknown, status?: number): string {
  const text = typeof message === "string" ? message.trim() : "";
  const status_ = status ? `HTTP ${status}` : "";
  const detail = [status_, text].filter(Boolean).join(" · ");
  return serviceError(message, status) === text ? "" : detail;
}
