"use client";
import QuotedText from "@/components/ui/QuotedText";

import { serviceError } from "@/lib/service-error";
import {
  assertAutomaticResponse,
  AUTOMATIC_RESPONSE_ERROR,
} from "@/lib/ai/automatic-providers";
import VisualSelect from "@/components/ui/VisualSelect";
import { invalidateExpressionCatalog } from "@/lib/expression-catalog-client";
import { useEffect, useState } from "react";
export async function post<T = any>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const raw = await r.text();
  let result: any = {};
  if (raw) {
    try {
      result = JSON.parse(raw);
    } catch {
      throw new Error(
        r.ok
          ? "La réponse du service IA est vide ou invalide. Réessayez ou changez de fournisseur dans Réglages."
          : serviceError(raw, r.status),
      );
    }
  }
  if (!r.ok)
    throw new Error(result.error || `La demande a échoué (${r.status}).`);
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
      throw new Error(
        r.ok
          ? "La réponse du service est vide ou invalide. Réessayez."
          : serviceError(raw, r.status),
      );
    }
  }
  if (!r.ok)
    throw new Error(result.error || `La demande a échoué (${r.status}).`);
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
              ? "Compte Google · Gemini CLI"
              : id === "codex-cli"
                ? "Compte ChatGPT · Codex CLI"
                : (id === "anthropic"
                    ? "Claude"
                    : id.charAt(0).toUpperCase() + id.slice(1)) + " API"}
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
export function ErrorMessage({ message }: { message: string }) {
  return message ? (
    <div role="alert" className="error">
      <QuotedText text={message} />
    </div>
  ) : null;
}
