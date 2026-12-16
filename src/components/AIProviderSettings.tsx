// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useState } from "react";
import ChoiceCards from "./ui/ChoiceCards";
import ControlButton from "./ui/ControlButton";
import SettingsPanel, { SettingRow } from "./ui/SettingsPanel";
import {
  ConnectionIcon,
  DisclosureIcon,
  KeyIcon,
  OptionsIcon,
  RefreshIcon,
  iconSize,
} from "./ui/icons";
import { useAIProvider } from "@/lib/use-ai-provider";
import { useSettingsLanguage } from "./settings/useSettingsLanguage";
import s from "./AIProviderSettings.module.css";

const accounts = [
  {
    id: "codex-cli",
    name: "Compte ChatGPT",
    english: "ChatGPT account",
    detail: "Codex CLI",
    icon: ConnectionIcon,
  },
  {
    id: "gemini-cli",
    name: "Compte Google",
    english: "Google account",
    detail: "Gemini CLI",
    icon: ConnectionIcon,
  },
];
const apis = [
  {
    id: "gemini",
    name: "Gemini",
    english: "Gemini",
    detail: "Google API",
    icon: ConnectionIcon,
  },
  {
    id: "anthropic",
    name: "Claude",
    english: "Claude",
    detail: "Anthropic API",
    icon: ConnectionIcon,
  },
  {
    id: "openai",
    name: "OpenAI",
    english: "OpenAI",
    detail: "OpenAI API",
    icon: KeyIcon,
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    english: "OpenRouter",
    detail: "OpenRouter API",
    icon: KeyIcon,
  },
];
export default function AIProviderSettings() {
  const en = useSettingsLanguage() === "en";
  const { provider, setProvider, ready, error, retry } = useAIProvider();
  const [changing, setChanging] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    provider: string;
    ok?: boolean;
    model?: string;
    timingMs?: number;
    error?: string;
  } | null>(null);
  const [items, setItems] = useState<
    { id: string; configured: boolean; model?: string }[] | null
  >(null);
  useEffect(() => {
    let live = true;
    fetch("/api/providers")
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then((data) => {
        if (live) setItems(data);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  const current = [...accounts, ...apis].find((item) => item.id === provider);
  const status = items?.find((item) => item.id === provider);
  const result = testResult?.provider === provider ? testResult : null;
  async function testConnection() {
    setTesting(true);
    setTestResult(null);
    try {
      const response = await fetch("/api/settings/ai-provider/test", {
        method: "POST",
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || (en ? "The connection did not answer." : "La connexion n’a pas répondu."));
      setTestResult(data);
    } catch (error) {
      setTestResult({ provider, error: (error as Error).message });
    } finally {
      setTesting(false);
    }
  }
  const [showDiagnostic, setShowDiagnostic] = useState(false);
  const choice = (list: typeof accounts) =>
    list.map((item) => {
      const configured = items?.find((value) => value.id === item.id)?.configured;
      const state = !items
        ? en ? "Checking…" : "Vérification…"
        : configured
          ? en ? "Available" : "Disponible"
          : en ? "Setup required" : "À configurer";
      return {
        value: item.id,
        label: en ? item.english : item.name,
        detail: `${item.detail} · ${state}`,
        name: `${en ? item.english : item.name} · ${item.detail}`,
      };
    });
  const pick = (id: string) => {
    setProvider(id);
    setTestResult(null);
  };
  return (
    <SettingsPanel
      icon={<ConnectionIcon size={iconSize.md} />}
      title={en ? "Current AI connection" : "Connexion IA actuelle"}
      meta={
        en
          ? "The account or API used for new lessons and practice, on all your browsers."
          : "Le compte ou l’API utilisé pour vos nouvelles leçons et activités, dans tous vos navigateurs."
      }
    >
      <SettingRow
        label={
          <span data-testid="current-ai-connection">
            {ready && current
              ? en ? current.english : current.name
              : error
                ? en ? "Connection unavailable" : "Connexion indisponible"
                : en ? "Loading…" : "Chargement…"}
          </span>
        }
        meta={[
          ready && !result?.ok
            ? status?.configured
              ? en ? "Configured · not yet tested" : "Configurée · pas encore testée"
              : en ? "Setup required" : "À configurer"
            : "",
          ready
            ? provider.endsWith("-cli")
              ? en ? "Uses the account signed in on this computer." : "Utilise le compte connecté sur cet ordinateur."
              : en ? "Uses your API key; usage may be billed by the provider." : "Utilise votre clé API ; l’utilisation peut être facturée par le fournisseur."
            : "",
        ]
          .filter(Boolean)
          .join(" · ")}
        control={
          <>
            {!ready && error && (
              <ControlButton size="row" variant="secondary" icon={<RefreshIcon size={iconSize.md} />} onClick={() => void retry()}>
                {en ? "Retry" : "Réessayer"}
              </ControlButton>
            )}
            <ControlButton
              size="row"
              variant="primary"
              icon={<ConnectionIcon size={iconSize.md} />}
              disabled={!ready || testing}
              onClick={() => void testConnection()}
            >
              {testing ? (en ? "Testing…" : "Test en cours…") : en ? "Test connection" : "Tester la connexion"}
            </ControlButton>
            <ControlButton
              size="row"
              variant="secondary"
              icon={<OptionsIcon size={iconSize.md} />}
              disabled={!ready || testing}
              aria-expanded={changing}
              aria-controls={changing ? "ai-connection-options" : undefined}
              onClick={() => setChanging(!changing)}
            >
              {en ? "Change" : "Changer"}
            </ControlButton>
          </>
        }
      />
      <div className={s.note}>
        <span className={s.help}>
          {en ? "Testing sends a short AI request using this connection." : "Le test envoie une courte requête IA avec cette connexion."}
        </span>
        <span role="status" aria-live="polite" className={s.result}>
          {(error && (en ? "Couldn’t read or save the AI connection. Try again." : error)) ||
            (result?.ok
              ? en ? "Connection confirmed." : "Connexion confirmée."
              : result?.error
                ? `${en ? "Connection test failed" : "Échec du test de connexion"} : ${result.error}`
                : "")}
        </span>
      </div>
      {changing && (
        <SettingRow stack data-ai-options>
          <div id="ai-connection-options" className={s.options} role="group" aria-label={en ? "AI connection" : "Connexion IA"}>
            <ChoiceCards
              label={en ? "Your accounts · no API key" : "Vos comptes · sans clé API"}
              value={ready ? provider : ""}
              disabled={!ready || testing}
              onChange={pick}
              options={choice(accounts)}
            />
            <ChoiceCards
              label={en ? "API connections · personal key" : "Connexions API · clé personnelle"}
              value={ready ? provider : ""}
              disabled={!ready || testing}
              onChange={pick}
              options={choice(apis)}
            />
          </div>
        </SettingRow>
      )}
      <SettingRow
        label={ready && !error ? (en ? "Saved on the server" : "Enregistré sur le serveur") : "Diagnostic"}
        meta={
          ready && !error
            ? en
              ? "Jobs already created keep their original connection."
              : "Les tâches déjà créées gardent leur connexion d’origine."
            : undefined
        }
        control={
          <ControlButton
            size="row"
            variant="quiet"
            icon={<DisclosureIcon size={iconSize.md} />}
            aria-expanded={showDiagnostic}
            onClick={() => setShowDiagnostic(!showDiagnostic)}
          >
            Diagnostic
          </ControlButton>
        }
      >
        {showDiagnostic && (
          <dl className={s.diagnostic}>
            <dt>{en ? "Connection" : "Connexion"}</dt>
            <dd>{ready ? provider : "—"}</dd>
            <dt>{en ? "Model" : "Modèle"}</dt>
            <dd>{result?.model || status?.model || "—"}</dd>
            <dt>{en ? "Test duration" : "Durée du test"}</dt>
            <dd>{result?.timingMs == null ? "—" : `${(result.timingMs / 1000).toFixed(1)} s`}</dd>
          </dl>
        )}
      </SettingRow>
    </SettingsPanel>
  );
}
