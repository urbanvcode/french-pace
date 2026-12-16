// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * The learner's side of the premium voice: what it costs in plain words, what the dialogs say,
 * the default set in Réglages, and the one rule that keeps a paid voice from being started
 * without a yes. Safe to import from a screen and from a route: nothing here reads a key or
 * touches the disk.
 */
import { PAID_AUDIO_PROVIDER_IDS } from "./config";

/** What the learner sees where an engine is named. The service behind it is never named. */
export const PREMIUM_VOICE_NAME = "Voix premium";

export const creditsWord = (credits: number) =>
  `${credits.toLocaleString("fr-FR")} ${credits === 1 ? "crédit" : "crédits"}`;

export const isPaidProvider = (id: string) =>
  (PAID_AUDIO_PROVIDER_IDS as readonly string[]).includes(id);

// ---------- The rule: no paid generation without the learner's confirmation ----------

export const PREMIUM_CONFIRMATION_MESSAGE =
  "Confirmez le coût de la voix premium avant de la générer : rien n’est dépensé sans votre accord.";

export class PremiumConfirmationRequired extends Error {
  constructor() {
    super(PREMIUM_CONFIRMATION_MESSAGE);
    this.name = "PremiumConfirmationRequired";
  }
}

/**
 * A paid version only starts when the request carries the exact amount the learner was shown
 * and confirmed (`confirmedCredits`). A missing, wrong or non-numeric amount is refused before
 * any request to the service. A free voice never needs it.
 */
export function requirePremiumConfirmation(
  version: { provider: string; estimatedCredits: number } | undefined,
  confirmedCredits: unknown,
) {
  if (!version || !isPaidProvider(version.provider)) return;
  if (
    typeof confirmedCredits !== "number" ||
    !Number.isFinite(confirmedCredits) ||
    confirmedCredits !== version.estimatedCredits
  )
    throw new PremiumConfirmationRequired();
}

/** The one line a learner asks to hear in a speaking activity: credits are its characters. */
export const chosenLinesCredits = (lines: { text: string }[]) =>
  lines.reduce((sum, line) => sum + line.text.length, 0);

/** Same rule for the chosen lines: the amount shown and confirmed must be the amount charged. */
export function requireChosenLinesConfirmation(
  lines: { text: string }[],
  confirmedCredits: unknown,
) {
  if (confirmedCredits !== chosenLinesCredits(lines))
    throw new PremiumConfirmationRequired();
}

// ---------- The words ----------

export type DialogRequest = {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
};

/** The cost of one premium version, before anything is spent. */
export function premiumSpend({
  credits,
  remaining,
  subject = "cette version",
}: {
  credits: number;
  remaining?: number;
  subject?: string;
}): { blocked: string } | { request: DialogRequest } {
  if (typeof remaining === "number" && remaining < credits)
    return {
      blocked: `Votre compte voix premium a ${creditsWord(remaining)}, et ${subject} en demande environ ${credits.toLocaleString("fr-FR")}. Ajoutez du crédit, ou choisissez une voix gratuite.`,
    };
  const left =
    typeof remaining === "number"
      ? ` Il vous en restera environ ${(remaining - credits).toLocaleString("fr-FR")}.`
      : "";
  return {
    request: {
      title: "Utiliser des crédits ?",
      message: `La voix premium va utiliser environ ${creditsWord(credits)} de votre compte pour ${subject}.${left} Les crédits dépensés ne sont pas remboursés.`,
      confirmLabel: "Utiliser les crédits",
      cancelLabel: "Pas maintenant",
    },
  };
}

/** What a retry would do, from `resume-state`. It asks in every case, and says plainly if a block may be paid twice. */
export function premiumRetryRequest({
  received,
  total,
  payAgain,
  estimatedCredits,
}: {
  received: number;
  total: number;
  payAgain: "may-be-paid" | "failed-check" | null;
  estimatedCredits: number;
}): DialogRequest {
  const block = Math.min(received + 1, Math.max(total, 1));
  const perBlock = total > 0 ? Math.round(estimatedCredits / total) : 0;
  const rest = total > 0 ? Math.round((estimatedCredits * (total - received)) / total) : 0;
  const base = { cancelLabel: "Pas maintenant", confirmLabel: "Reprendre" };
  if (payAgain === "may-be-paid")
    return {
      ...base,
      title: "Reprendre en payant peut-être deux fois ?",
      message: `Le bloc ${block} sur ${total} a été envoyé, mais la réponse n’est jamais arrivée : il a peut-être déjà été facturé. Reprendre l’enverra une nouvelle fois et vous pouvez payer ce bloc deux fois (environ ${creditsWord(perBlock)}). Si vous hésitez, regardez d’abord votre solde.`,
    };
  if (payAgain === "failed-check")
    return {
      ...base,
      title: "Reprendre en payant ce bloc à nouveau ?",
      message: `Le bloc ${block} sur ${total} a déjà été facturé, mais son audio n’a pas passé la vérification. Reprendre le redemandera et le facturera à nouveau (environ ${creditsWord(perBlock)}).`,
    };
  return {
    ...base,
    title: "Reprendre la voix premium ?",
    message:
      received > 0
        ? `Les ${received} premiers blocs sur ${total} sont conservés et ne seront pas payés une seconde fois. Il reste environ ${creditsWord(rest)} à utiliser.`
        : `Rien n’a encore été enregistré : reprendre utilisera environ ${creditsWord(estimatedCredits)}.`,
  };
}

// ---------- The default, set in Réglages ----------

/** `free` is each screen's own free voice; `premium` preselects the paid one, never spends. */
export type VoiceDefault = "free" | "premium";
export const VOICE_DEFAULT_KEY = "frenchprep:audio-default-voice";
export const VOICE_DEFAULT_EVENT = "frenchprep:audio-default-voice-changed";

export function readVoiceDefault(): VoiceDefault {
  try {
    return localStorage.getItem(VOICE_DEFAULT_KEY) === "premium" ? "premium" : "free";
  } catch {
    return "free";
  }
}

export function saveVoiceDefault(value: VoiceDefault) {
  try {
    localStorage.setItem(VOICE_DEFAULT_KEY, value);
  } catch {
    // Only a convenience: the free voice stays the default.
  }
  window.dispatchEvent(new CustomEvent(VOICE_DEFAULT_EVENT, { detail: value }));
}
