// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * What went wrong, told to the learner (23 Dec 2026): the message behind it is kept for the details, and
 * read here into one of ten cases, each with its drawing, what is safe, and what to do next.
 */
export type ProblemKind = "quality" | "limit" | "slow" | "busy" | "connection" | "offline" | "reply" | "stopped" | "interrupted" | "elsewhere" | "other";
/** Waiting mends it; something has to be done; or nothing is wrong at all. */
export type ProblemMood = "wait" | "act" | "calm";
export type Problem = { kind: ProblemKind; mood: ProblemMood; title: string; text: string; /** Where to mend it, when it isn't by trying again. */ settings?: boolean };

/** Amber waits, rose asks for something, blue is no problem at all. */
export const PROBLEM_TONES: Record<ProblemMood, string> = { wait: "var(--state-partial)", act: "var(--state-incorrect)", calm: "var(--tint-flag-a)" };
const CASES: (Problem & { test: RegExp })[] = [
  { kind: "slow", mood: "wait", test: /trop de temps|timed? ?out|deadline|délai (?:dépassé|d[’']attente)/iu, title: "C’était trop long", text: "L’IA n’a pas répondu à temps, alors la demande a été arrêtée." },
  { kind: "stopped", mood: "calm", test: /(?:génération|préparation|correction) (?:a été )?(?:arrêtée|annulée)|arrêtée à votre demande/iu, title: "Vous l’avez arrêtée", text: "Relancez-la quand vous voulez." },
  { kind: "quality", mood: "act", test: /n[’']a pas pu être validée|contrôle qualité|editorialQuality|missionFit|answerSupport|factualSupport|relecture|répète une pratique/iu, title: "Elle n’était pas assez bonne", text: "Le contrôle a écarté les versions proposées : une réponse douteuse ou une consigne peu claire. Une nouvelle demande en écrit une autre." },
  { kind: "limit", mood: "wait", test: /limite d[’']utilisation|quota|rate limit|usage limit|\b429\b|crédits? (?:insuffisants?|épuisés?)/iu, title: "Votre IA a atteint sa limite", text: "Elle se libère toute seule après un moment. Vous pouvez aussi en choisir une autre.", settings: true },
  { kind: "offline", mood: "act", test: /failed to fetch|networkerror|load failed|hors ligne|network request failed/iu, title: "Pas de connexion", text: "L’application ne répond plus. Vérifiez qu’elle est lancée et que vous êtes en ligne." },
  { kind: "busy", mood: "wait", test: /très sollicité|\b50[234]\b|unavailable|high demand|surchargé/iu, title: "L’IA est très demandée", text: "Le service est débordé en ce moment. Réessayez dans quelques minutes." },
  { kind: "connection", mood: "act", test: /choisissez un fournisseur|login|api[_ ]?key|clé|injoignable|ECONN|ENOTFOUND|connexion à (?:l[’']ia|votre)|doit être vérifiée/iu, title: "Votre IA n’est pas connectée", text: "L’application n’arrive pas à lui parler. Vérifiez son compte ou sa clé.", settings: true },
  { kind: "elsewhere", mood: "act", test: /autre (?:onglet|fenêtre)|conflit|déjà en préparation|déjà en cours/iu, title: "C’est ouvert ailleurs", text: "Une autre fenêtre travaille sur la même activité. Gardez-en une seule, puis réessayez." },
  { kind: "interrupted", mood: "calm", test: /interrompue?|application (?:a été )?(?:fermée|redémarrée)/iu, title: "Elle a été interrompue", text: "L’application s’est fermée avant la fin. Il suffit de relancer." },
  { kind: "reply", mood: "act", test: /invalide|incompl[eè]te?|json|invalid|vide ou|unexpected end|too (?:big|small)/iu, title: "La réponse de l’IA était inutilisable", text: "Elle est arrivée incomplète ou dans le désordre. Un nouvel essai suffit souvent." },
];
export function problemOf(message: string): Problem {
  const found = CASES.find(({ test }) => test.test(message));
  return found ? { kind: found.kind, mood: found.mood, title: found.title, text: found.text, settings: found.settings } : { kind: "other", mood: "act", title: "Ça n’a pas marché", text: "Quelque chose d’inattendu s’est passé. Réessayez, et signalez-le si cela revient." };
}
/** What was going on when it happened, and so what is safe. */
export type During = "making" | "correcting" | "saving";
export const SAFE: Record<During, string> = {
  making: "Rien n’est perdu : votre programme et vos anciennes versions sont intacts.",
  correcting: "Toutes vos réponses sont gardées.",
  saving: "Ce que vous avez écrit reste sur cet appareil.",
};
