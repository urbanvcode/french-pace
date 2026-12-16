// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Technical details of failed requests, kept on this device so Réglages > Diagnostic can show
 * them. Learning screens show only the French message from `service-error.ts`.
 */
const KEY = "frenchprep_diagnostic_log";
const LIMIT = 30;

export type DiagnosticEntry = { at: string; where: string; detail: string };

export function readDiagnosticLog(): DiagnosticEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const value = JSON.parse(window.localStorage.getItem(KEY) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

export function recordDiagnostic(where: string, detail: string) {
  if (typeof window === "undefined" || !detail) return;
  try {
    const next = [{ at: new Date().toISOString(), where, detail: detail.slice(0, 600) }, ...readDiagnosticLog()].slice(0, LIMIT);
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* Diagnostics are optional. */
  }
}

export function clearDiagnosticLog() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** Engine and device of an audio preparation, for the Diagnostic list only. */
export function describeAudioEngine(progress: { engine?: string; device?: string; deviceName?: string }) {
  const device = progress.device === "gpu" ? `GPU · ${progress.deviceName || "CUDA"}` : progress.device || "?";
  return `${progress.engine ?? "?"} · ${device}`;
}
