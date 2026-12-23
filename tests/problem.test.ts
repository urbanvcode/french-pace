// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import { test } from "node:test";
import { problemOf, type ProblemKind } from "../src/lib/problem";

const SAID: [string, ProblemKind][] = [
  ["L’activité n’a pas pu être validée après 6 essais de rédaction et de correction. Dernier problème : missionFit : variez", "quality"],
  ["Cet exercice répète une pratique récente.", "quality"],
  ["Provider quota or rate limit reached. Retry later or choose another connection in IA et réglages.", "limit"],
  ["Le service d’IA a atteint sa limite d’utilisation. Réessayez plus tard : le travail déjà validé est conservé.", "limit"],
  ["Le service IA met trop de temps à répondre. La préparation a été arrêtée pour éviter une attente prolongée.", "slow"],
  ["503 UNAVAILABLE: high demand", "busy"],
  ["Failed to fetch", "offline"],
  ["Choisissez un fournisseur IA pour commencer.", "connection"],
  ["L’IA a renvoyé une série invalide ou incomplète après trois essais. Détail : format", "reply"],
  ["Génération arrêtée.", "stopped"],
  ["La correction a été interrompue.", "interrupted"],
  ["Cette pratique est déjà en préparation. Reprenez-la dans quelques instants.", "elsewhere"],
  ["Quelque chose", "other"],
];
test("each failure the app has really given is told as what it is", () => {
  for (const [message, kind] of SAID) assert.equal(problemOf(message).kind, kind, message);
});
