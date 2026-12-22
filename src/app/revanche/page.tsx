// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { redirect } from "next/navigation";

/** La Revanche became « Mes erreurs » on 22 Dec 2026: old links and bookmarks still arrive. */
export default function Revanche() {
  redirect("/mes-erreurs");
}
