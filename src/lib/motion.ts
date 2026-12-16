// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * A duration in milliseconds from text. The CSS minifier may write 150ms as .15s in custom
 * properties, so the unit has to be read, not assumed.
 */
export function parseDuration(value: string) {
  const amount = parseFloat(value);
  if (!Number.isFinite(amount)) return 0;
  return /\d\s*s$/.test(value.trim()) && !/ms$/.test(value.trim())
    ? amount * 1000
    : amount;
}

/** The current value of a --motion-* duration token, in milliseconds. */
export function motionMs(
  token: "--motion-enter" | "--motion-exit" | "--motion-emphasis" | "--motion-moment" | "--motion-disperse",
) {
  return parseDuration(
    getComputedStyle(document.documentElement).getPropertyValue(token),
  );
}
