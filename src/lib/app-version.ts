// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Version numbers as FrenchPrep writes them: 2.0.10 for a release, 2.0.10+3 while in development
 * (the footer shows 2.0.10.3). Release tags on GitHub are v2.0.10.
 */
export function versionParts(version: string): number[] {
  const [core, build = "0"] = version.trim().replace(/^v/i, "").split("+");
  const parts = core.split(".").map((n) => Number.parseInt(n, 10) || 0);
  while (parts.length < 3) parts.push(0);
  return [...parts.slice(0, 3), Number.parseInt(build, 10) || 0];
}

/** Positive when `a` is newer than `b`. */
export function compareVersions(a: string, b: string): number {
  const x = versionParts(a);
  const y = versionParts(b);
  for (let i = 0; i < 4; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

/**
 * A release is newer than a development build of the same patch only when its patch is higher:
 * 2.0.10 is not news to someone on 2.0.10+3, who already has everything in it.
 */
export function isNewerRelease(release: string, current: string): boolean {
  const r = versionParts(release);
  const c = versionParts(current);
  for (let i = 0; i < 3; i++) if (r[i] !== c[i]) return r[i] > c[i];
  return false;
}
