// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import QuotedText from "@/components/ui/QuotedText";
import { ReportFailureButton } from "@/components/ui/ProblemReport";

import { serviceError, serviceErrorDetail } from "@/lib/service-error";
import { recordDiagnostic } from "@/lib/diagnostic-log";
import {
  assertAutomaticResponse,
  AUTOMATIC_RESPONSE_ERROR,
} from "@/lib/ai/automatic-providers";
import VisualSelect from "@/components/ui/VisualSelect";
import { invalidateExpressionCatalog } from "@/lib/expression-catalog-client";
import { useEffect, useState } from "react";
export async function post<T = any>(
  url: string,
  body: unknown,
  /** `keepalive` lets a request sent as the page is hidden or closed still arrive; `signal` stops waiting for it. */
  init: { keepalive?: boolean; signal?: AbortSignal } = {},
): Promise<T> {
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    keepalive: init.keepalive,
    signal: init.signal,
  });
  const raw = await r.text();
  let result: any = {};
  if (raw) {
    try {
      result = JSON.parse(raw);
    } catch {
      recordDiagnostic(url, serviceErrorDetail(raw.slice(0, 400), r.status) || `HTTP ${r.status}`);
      throw new Error(
        r.ok
          ? serviceError("vide ou invalide")
          : serviceError(raw, r.status),
      );
    }
  }
  if (!r.ok) {
    recordDiagnostic(url, serviceErrorDetail(result.error, r.status) || `HTTP ${r.status}`);
    throw new Error(serviceError(result.error, r.status));
  }
  assertAutomaticResponse(result);
  if (
    !result.prompt &&
    [
      "/api/vocabulary/quick-add",
      "/api/vocabulary/search",
      "/api/lookup",
      "/api/vocabulary/pack",
      "/api/vocabulary/daily",
    ].includes(url)
  )
    invalidateExpressionCatalog();
  return result;
}
export async function patch<T = any>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const raw = await r.text();
  let result: any = {};
  if (raw) {
    try {
      result = JSON.parse(raw);
    } catch {
      recordDiagnostic(url, serviceErrorDetail(raw.slice(0, 400), r.status) || `HTTP ${r.status}`);
      throw new Error(
        r.ok
          ? serviceError("vide ou invalide")
          : serviceError(raw, r.status),
      );
    }
  }
  if (!r.ok) {
    recordDiagnostic(url, serviceErrorDetail(result.error, r.status) || `HTTP ${r.status}`);
    throw new Error(serviceError(result.error, r.status));
  }
  assertAutomaticResponse(result);
  return result;
}
export function ProviderSelect({
  value,
  onChange,
  renderText = (text: string) => text,
}: {
  value: string;
  onChange: (s: string) => void;
  renderText?: (text: string) => import("react").ReactNode;
}) {
  const [items, setItems] = useState<{ id: string; configured: boolean }[]>([]);
  useEffect(() => {
    fetch("/api/providers")
      .then((r) => r.json())
      .then(setItems)
      .catch(() => {});
  }, []);
  return (
    <label className="field">
      {renderText("Connexion IA")}
      <VisualSelect
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label="Connexion IA"
      >
        {[
          "gemini-cli",
          "codex-cli",
          "gemini",
          "anthropic",
          "openai",
          "openrouter",
        ].map((id) => (
          <option key={id} value={id}>
            {id === "gemini-cli"
              ? "Compte Google"
              : id === "codex-cli"
                ? "Compte ChatGPT"
                : (id === "anthropic"
                    ? "Claude"
                    : id.charAt(0).toUpperCase() + id.slice(1)) + " · clé personnelle"}
            {items.find((x) => x.id === id)?.configured
              ? " · connecté"
              : " · configuration nécessaire"}
          </option>
        ))}
      </VisualSelect>
    </label>
  );
}
/** Compatibility notice for older saved tasks; prompt/JSON editing is retired. */
export function ManualExchange(_props: {
  prompt: string;
  response: string;
  setResponse: (s: string) => void;
  placeholder?: string;
  renderText?: (text: string) => import("react").ReactNode;
}) {
  return <ErrorMessage message={AUTOMATIC_RESPONSE_ERROR} />;
}
/**
 * An error under a form or a result. `report` names, in English, the AI work that failed
 * (« Grammar: practice »): a round button then opens the GitHub report on this error.
 */
export function ErrorMessage({ message, report }: { message: string; report?: string }) {
  if (!message) return null;
  return report ? (
    <div role="alert" className="error error-with-report">
      <span>
        <QuotedText text={message} />
      </span>
      <ReportFailureButton where={report} error={message} />
    </div>
  ) : (
    <div role="alert" className="error">
      <QuotedText text={message} />
    </div>
  );
}
