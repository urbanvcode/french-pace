// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

/** The /design samples are for development and review only; a production build answers 404. */
export default function DesignLayout({ children }: { children: ReactNode }) {
  if (process.env.NODE_ENV === "production") notFound();
  return children;
}
