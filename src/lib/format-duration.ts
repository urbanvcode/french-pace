// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
export function formatDuration(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  return `${minutes} min ${String(total % 60).padStart(2, "0")} s`;
}
