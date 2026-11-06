"use client";

import { PREMIUM_VOICE } from "@/lib/audio/config";
import { CheckCircle2, Eye, EyeOff, KeyRound, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useSettingsLanguage } from "./useSettingsLanguage";

const providers = [
  { id: "gemini", name: "Google Gemini", model: "gemini-3.1-flash-lite" },
  { id: "anthropic", name: "Anthropic Claude", model: "claude-sonnet" },
  { id: "openai", name: "OpenAI API", model: "gpt-5.6-luna" },
  { id: "openrouter", name: "OpenRouter", model: "openai/gpt-5.6-luna" },
  { id: "elevenlabs", name: "ElevenLabs", model: PREMIUM_VOICE.modelId },
] as const;
type Status = Record<string, { configured: boolean; modelConfigured: boolean }>;

export default function APIKeyVault() {
  const language = useSettingsLanguage();
  const en = language === "en";
  const [status, setStatus] = useState<Status>({});
  const [active, setActive] = useState<string | null>(null);
  const [key, setKey] = useState("");
  const [model, setModel] = useState("");
  const [visible, setVisible] = useState(false);
  const [message, setMessage] = useState("");
  const refresh = () =>
    fetch("/api/settings/keys", { cache: "no-store" })
      .then((response) => response.json())
      .then(setStatus);
  useEffect(() => {
    void refresh();
  }, []);
  async function save() {
    if (!active) return;
    try {
      const response = await fetch("/api/settings/keys", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ provider: active, key, model }),
      });
      if (!response.ok) {
        setMessage(
          en
            ? "The key could not be saved. Check the provider, key, and model."
            : "La clé n’a pas pu être enregistrée. Vérifiez le fournisseur, la clé et le modèle.",
        );
        return;
      }
      const result = await response.json();
      setKey("");
      setActive(null);
      setVisible(false);
      setMessage(
        !result.restartRequired
          ? en
            ? "Key saved. ElevenLabs is ready to test in Audio Lab."
            : "Clé enregistrée. Testez ElevenLabs dans l’atelier audio."
          : en
            ? "Key saved without displaying it. Restart FrenchPrep to use it."
            : "Clé enregistrée sans l’afficher. Redémarrez FrenchPrep pour l’utiliser.",
      );
      await refresh();
    } catch {
      setMessage(
        en
          ? "The key could not be saved because FrenchPrep could not be reached."
          : "La clé n’a pas pu être enregistrée, car FrenchPrep est inaccessible.",
      );
    }
  }
  async function remove(id: string) {
    try {
      const response = await fetch("/api/settings/keys", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ provider: id }),
      });
      if (!response.ok) throw new Error();
      setMessage(
        id === "elevenlabs"
          ? en ? "Connection removed. Saved recordings are kept." : "Connexion supprimée. Les enregistrements sont conservés."
          : en
          ? "Connection removed. Restart FrenchPrep."
          : "Connexion supprimée. Redémarrez FrenchPrep.",
      );
      await refresh();
    } catch {
      setMessage(
        en
          ? "The connection could not be removed."
          : "La connexion n’a pas pu être supprimée.",
      );
    }
  }
  return (
    <section className="panel api-vault">
      <div>
        <span className="eyebrow">
          {en ? "API KEYS · OPTIONAL" : "CLÉS API · FACULTATIF"}
        </span>
        <h2>{en ? "Protected API connections" : "Connexions API protégées"}</h2>
        <p className="muted">
          {en
            ? "Keys are stored in the local configuration file. FrenchPrep shows only their status, never their value."
            : "Les clés sont enregistrées dans le fichier local de configuration. FrenchPrep affiche uniquement leur état, jamais leur valeur."}
        </p>
      </div>
      <div className="api-provider-list">
        {providers.map((provider) => (
          <div key={provider.id} className="api-provider-row">
            <span className="api-provider-icon">
              <KeyRound size={17} />
            </span>
            <div>
              <b>{provider.name}</b>
              <small>
                {status[provider.id]?.configured
                  ? en
                    ? "Key configured · value hidden"
                    : "Clé configurée · valeur masquée"
                  : en
                    ? "Not configured"
                    : "Non configuré"}
              </small>
            </div>
            {status[provider.id]?.configured ? (
              <>
                <span className="connected-label">
                  <CheckCircle2 size={14} /> {en ? "Connected" : "Connecté"}
                </span>
                <button
                  className="icon-button"
                  aria-label={`${en ? "Remove" : "Supprimer"} ${provider.name}`}
                  onClick={() => remove(provider.id)}
                >
                  <Trash2 size={15} />
                </button>
              </>
            ) : (
              <button
                className="button small"
                onClick={() => {
                  setActive(provider.id);
                  setModel(provider.model);
                  setMessage("");
                }}
              >
                {en ? "Configure" : "Configurer"}
              </button>
            )}
          </div>
        ))}
      </div>
      {message && <p className="notice">{message}</p>}
      {active && (
        <div className="modal-backdrop">
          <div className="customize-modal">
            <span className="eyebrow">
              {en ? "API CONNECTION" : "CONNEXION API"}
            </span>
            <h2>
              {providers.find((provider) => provider.id === active)?.name}
            </h2>
            <label className="field">
              {en ? "API key" : "Clé API"}
              <div className="secret-input">
                <input
                  type={visible ? "text" : "password"}
                  value={key}
                  autoComplete="off"
                  onChange={(event) => setKey(event.target.value)}
                  placeholder="••••••••••••••••"
                  autoFocus
                />
                <button
                  onClick={() => setVisible((value) => !value)}
                  aria-label={
                    visible
                      ? en
                        ? "Hide"
                        : "Masquer"
                      : en
                        ? "Show"
                        : "Afficher"
                  }
                >
                  {visible ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </label>
            {active !== "elevenlabs" && (
              <label className="field">
                {en ? "Model" : "Modèle"}
                <input
                  value={model}
                  onChange={(event) => setModel(event.target.value)}
                />
              </label>
            )}
            <p className="small muted">
              {en
                ? "The key will never be returned to the browser after it is saved."
                : "La clé ne sera jamais renvoyée au navigateur après cet enregistrement."}
            </p>
            <div className="row between">
              <button
                className="button"
                onClick={() => {
                  setActive(null);
                  setKey("");
                }}
              >
                {en ? "Cancel" : "Annuler"}
              </button>
              <button
                className="button primary"
                disabled={key.length < 8}
                onClick={save}
              >
                {en ? "Save connection" : "Enregistrer la connexion"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
