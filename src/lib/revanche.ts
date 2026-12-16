// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** La Revanche's rules, shared by the page and the server. */
export const WINS_TO_BEAT = 3;
export const REVANCHE_POINTS = 3;

export function dateKeyAfter(key: string, days: number) {
  const date = new Date(`${key}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
