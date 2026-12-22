// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Sends one change and gives back the answer, or throws with the server's own words. */
export async function post<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error((data as { error?: string }).error || "Une erreur est survenue.");
  return data as T;
}
