// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect } from "react";

const EVERY = 3 * 3_600_000;
/** While the app is open, asks now and then whether the programme's next days are written. Nothing is shown: they are ready before they are needed. */
export default function DaysKeeper() {
  useEffect(() => {
    const ask = () => void fetch("/api/schedule/ahead", { method: "POST" }).catch(() => {});
    // After the page itself, which matters more.
    const first = setTimeout(ask, 15_000), again = setInterval(ask, EVERY);
    return () => { clearTimeout(first); clearInterval(again); };
  }, []);
  return null;
}
