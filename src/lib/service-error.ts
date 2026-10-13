/** Keep provider payloads and proxy HTML out of learner-facing messages. */
export function serviceError(message: unknown, status?: number): string {
  const text = typeof message === "string" ? message : "";
  if (status === 503 || /503|high demand|UNAVAILABLE/i.test(text))
    return "Le fournisseur IA est temporairement surchargé. Réessayez plus tard ; les fiches terminées sont conservées.";
  if (status === 429 || /RESOURCE_EXHAUSTED|quota|429/i.test(text))
    return "La limite du fournisseur IA est atteinte. Réessayez plus tard ou changez de fournisseur.";
  if (/<!doctype|<html|<head|<body/i.test(text))
    return "Le serveur a interrompu la demande. Reprenez pour continuer depuis la dernière fiche sauvegardée.";
  return text || `La demande a échoué${status ? ` (${status})` : ""}. Réessayez.`;
}
