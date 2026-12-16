// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { notFound } from "next/navigation";

/**
 * Development only: a page that fails while it renders, so the app's error page can be seen and
 * tested (12.18). Rendered per request, never at build time, and absent in production.
 */
export const dynamic = "force-dynamic";

export default function Problem() {
  if (process.env.NODE_ENV === "production") notFound();
  throw new Error("Échec volontaire pour voir la page d’erreur.");
}
