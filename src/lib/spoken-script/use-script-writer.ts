// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import type { ScriptWriter, WriterState } from "./choice";

/** The learner's choice of who writes the scripts, kept with the app. `on` false asks nothing. */
export function useScriptWriter(on = true) {
  const [state, setState] = useState<WriterState | null>(null), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!on) return;
    const request = new AbortController();
    fetch("/api/script-writer", { signal: request.signal, cache: "no-store" })
      .then(async (response) => { if (!response.ok) throw new Error(); setState(await response.json()); })
      .catch(() => { if (!request.signal.aborted) setFailed(true); });
    return () => request.abort();
  }, [on]);
  const choose = async (writer: ScriptWriter) => {
    setBusy(true);
    setFailed(false);
    try {
      const response = await fetch("/api/script-writer", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ writer }) });
      if (!response.ok) throw new Error();
      setState(await response.json());
    } catch { setFailed(true); } finally { setBusy(false); }
  };
  return { state, busy, failed, choose };
}
