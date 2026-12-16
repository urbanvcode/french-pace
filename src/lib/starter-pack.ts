// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import ids from "./starter-pack-ids.json";

/** The starter pack's lessons, grammar lessons and Daily French scene, marked « Démo » on screen. */
export function isStarterItem(kind: keyof typeof ids, id: string) {
  return (ids[kind] as string[]).includes(id);
}
