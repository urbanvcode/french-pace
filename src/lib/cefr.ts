// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * The CEFR levels with the French names of the Cadre européen (CECRL). One place, so a filter or a
 * label never repeats « B1 » where it can say what B1 is. Data only: server and client both read it.
 */
export const cefrLevels = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
export type CefrLevel = (typeof cefrLevels)[number];

export const cefrNames: Record<CefrLevel, string> = {
  A1: "Découverte",
  A2: "Survie",
  B1: "Seuil",
  B2: "Avancé",
  C1: "Autonome",
  C2: "Maîtrise",
};

/** A level's name (« Seuil »), or nothing for a value that isn't one level, such as « Niveaux variés ». */
export const cefrName = (level: string) => cefrNames[level.toUpperCase() as CefrLevel] as string | undefined;
