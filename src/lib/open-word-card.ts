// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Open a saved card without changing the current route or activity. */
export function openWordCard(id: string) {
  window.dispatchEvent(
    new CustomEvent("frenchprep:open-word-card", { detail: { id } }),
  );
}
