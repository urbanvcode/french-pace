"use client";
import QuotedText from "@/components/ui/QuotedText";

import { serviceError } from "@/lib/service-error";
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
    try { result = JSON.parse(raw); }
    catch { throw new Error(r.ok ? "La réponse du service IA est vide ou invalide. Réessayez ou changez de fournisseur dans Réglages." : serviceError(raw, r.status)); }
  }
  if (!r.ok) throw new Error(result.error || `La demande a échoué (${r.status}).`);
  if (!result.prompt && ["/api/vocabulary/quick-add", "/api/vocabulary/search", "/api/lookup", "/api/vocabulary/pack", "/api/vocabulary/daily"].includes(url)) invalidateExpressionCatalog();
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
    try { result = JSON.parse(raw); }
    catch { throw new Error(r.ok ? "La réponse du service est vide ou invalide. Réessayez." : serviceError(raw, r.status)); }
  }
  if (!r.ok) throw new Error(result.error || `La demande a échoué (${r.status}).`);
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
      <VisualSelect value={value} onChange={(e) => onChange(e.target.value)} aria-label="Connexion IA">
        <option value="manual">Mon compte web · sans clé API</option>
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
export function ManualExchange({
  prompt,
  response,
  setResponse,
  placeholder,
  renderText = (text: string) => text,
}: {
  prompt: string;
  response: string;
  setResponse: (s: string) => void;
  placeholder?: string;
  renderText?: (text: string) => import("react").ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="manual-box stack">
      <div className="row between">
        <h3>{renderText("Utiliser votre compte IA actuel")}</h3>
        <button
          className="button small"
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(prompt);
              setCopied(true);
            } catch {
              setCopied(false);
            }
          }}
        >
          {copied ? "Copié" : "Copier la demande"}
        </button>
      </div>
      <p className="muted">
        {renderText("1. Copiez la demande. 2. Lancez-la dans votre chat IA. 3. Collez ci-dessous la réponse JSON complète.")}
      </p>
      <div className="row">
        <a href="https://chatgpt.com" target="_blank" rel="noreferrer">
          ChatGPT ↗
        </a>
        <a href="https://gemini.google.com" target="_blank" rel="noreferrer">
          Gemini ↗
        </a>
        <a href="https://claude.ai" target="_blank" rel="noreferrer">
          Claude ↗
        </a>
      </div>
      <details>
        <summary>{renderText("Afficher la demande")}</summary>
        <textarea
          aria-label="Exported AI prompt"
          value={prompt}
          readOnly
          rows={8}
        />
      </details>
      <label className="field">
        {renderText("Réponse de l’IA")}
        <textarea
          value={response}
          onChange={(e) => setResponse(e.target.value)}
          placeholder={placeholder || '{ "cefrLevel": ... }'}
          rows={7}
        />
      </label>
      <p className="small muted">
        {renderText("Les limites de votre compte s’appliquent. Aucun mot de passe ni cookie n’est collecté.")}
      </p>
    </div>
  );
}
export function ErrorMessage({ message }: { message: string }) {
  return message ? (
    <div role="alert" className="error">
      <QuotedText text={message} />
    </div>
  ) : null;
}
