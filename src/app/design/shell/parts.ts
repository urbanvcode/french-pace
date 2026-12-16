// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** The pieces of the shell the sample page can show alone with `?part=`. */
export const parts = {
  landing: "Page d’accueil",
  setup: "Préparation",
  progress: "Progression",
  partial: "Partie prête",
  history: "Historique",
} as const;
export type ShellPartName = keyof typeof parts;
