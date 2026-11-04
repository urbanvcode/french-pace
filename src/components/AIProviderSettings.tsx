"use client";
import { useEffect, useState } from "react";
import {
  Bot,
  Sparkles,
  KeyRound,
  Network,
  Check,
  Save,
  Terminal,
  CircleCheck,
  CircleDashed,
  PlugZap,
  Settings2,
  RefreshCw,
} from "lucide-react";
import ControlButton, { ControlGroup } from "./ui/ControlButton";
import { useAIProvider } from "@/lib/use-ai-provider";
import { useSettingsLanguage } from "./settings/useSettingsLanguage";
import s from "./AIProviderSettings.module.css";

const accounts = [
  {
    id: "codex-cli",
    name: "Compte ChatGPT",
    english: "ChatGPT account",
    detail: "Codex CLI",
    icon: Bot,
  },
  {
    id: "gemini-cli",
    name: "Compte Google",
    english: "Google account",
    detail: "Gemini CLI",
    icon: Sparkles,
  },
];
const apis = [
  {
    id: "gemini",
    name: "Gemini",
    english: "Gemini",
    detail: "Google API",
    icon: Sparkles,
  },
  {
    id: "anthropic",
    name: "Claude",
    english: "Claude",
    detail: "Anthropic API",
    icon: Bot,
  },
  {
    id: "openai",
    name: "OpenAI",
    english: "OpenAI",
    detail: "OpenAI API",
    icon: KeyRound,
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    english: "OpenRouter",
    detail: "OpenRouter API",
    icon: Network,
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
        throw new Error(data.error || "La connexion n’a pas répondu.");
      setTestResult(data);
    } catch (error) {
      setTestResult({ provider, error: (error as Error).message });
    } finally {
      setTesting(false);
    }
  }
  function card(item: (typeof accounts)[number]) {
    const selected = ready && provider === item.id;
    const configured = items?.find((value) => value.id === item.id)?.configured;
    const Icon = item.icon;
    return (
      <ControlButton
        key={item.id}
        type="button"
        disabled={!ready || testing}
        className={`${s.card} ${selected ? s.selected : ""}`}
        aria-pressed={selected}
        aria-label={`${en ? item.english : item.name} · ${item.detail}`}
        onClick={() => {
          setProvider(item.id);
          setTestResult(null);
        }}
      >
        <span className={s.icon}>
          <Icon size={23} />
        </span>
        <span className={s.cardText}>
          <strong>{en ? item.english : item.name}</strong>
          <small>{item.detail}</small>
        </span>
        <span className={s.selection}>
          {selected ? <Check size={15} /> : null}
        </span>
        <span className={s.status}>
          {configured ? <CircleCheck size={13} /> : <CircleDashed size={13} />}
          {!items
            ? en
              ? "Checking availability…"
              : "Vérification…"
            : configured
              ? en
                ? "Available"
                : "Disponible"
              : en
                ? "Setup required"
                : "À configurer"}
        </span>
      </ControlButton>
    );
  }
  return (
    <section
      className={`panel ${s.panel}`}
      aria-label={en ? "Current AI connection" : "Connexion IA actuelle"}
    >
      <header className={s.header}>
        <span className="eyebrow">{en ? "AI CONNECTION" : "CONNEXION IA"}</span>
        <h2>{en ? "Current AI connection" : "Connexion IA actuelle"}</h2>
        <p>
          {en
            ? "The account or API used for new lessons and practice, on all your browsers."
            : "Le compte ou l’API utilisé pour vos nouvelles leçons et activités, dans tous vos navigateurs."}
        </p>
      </header>
      <div className={s.current}>
        <strong data-testid="current-ai-connection">
          {ready && current
            ? en
              ? current.english
              : current.name
            : error
              ? en
                ? "Connection unavailable"
                : "Connexion indisponible"
              : en
                ? "Loading…"
                : "Chargement…"}
        </strong>
        <span>
          {ready
            ? result?.ok
              ? en
                ? "Connection confirmed"
                : "Connexion confirmée"
              : status?.configured
                ? en
                  ? "Configured · not yet tested"
                  : "Configurée · pas encore testée"
                : en
                  ? "Setup required"
                  : "À configurer"
            : ""}
        </span>
        {ready && (
          <p>
            {provider.endsWith("-cli")
              ? en
                ? "Uses the account signed in on this computer."
                : "Utilise le compte connecté sur cet ordinateur."
              : en
                ? "Uses your API key; usage may be billed by the provider."
                : "Utilise votre clé API ; l’utilisation peut être facturée par le fournisseur."}
          </p>
        )}
      </div>
      <ControlGroup
        className={s.actions}
        aria-label={en ? "Connection actions" : "Actions de connexion"}
      >
        {!ready && error && (
          <ControlButton variant="primary" onClick={() => void retry()}>
            <RefreshCw size={16} />
            {en ? "Retry" : "Réessayer"}
          </ControlButton>
        )}
        <ControlButton
          variant="primary"
          disabled={!ready || testing}
          onClick={() => void testConnection()}
        >
          <PlugZap size={16} />
          {testing
            ? en
              ? "Testing…"
              : "Test en cours…"
            : en
              ? "Test connection"
              : "Tester la connexion"}
        </ControlButton>
        <ControlButton
          disabled={!ready || testing}
          aria-expanded={changing}
          aria-controls="ai-connection-options"
          onClick={() => setChanging(!changing)}
        >
          <Settings2 size={16} />
          {en ? "Change" : "Changer"}
        </ControlButton>
      </ControlGroup>
      <p className={s.notice}>
        {en
          ? "Testing sends a short AI request using this connection."
          : "Le test envoie une courte requête IA avec cette connexion."}
      </p>
      <div role="status" aria-live="polite" className={s.notice}>
        {error ||
          (result?.ok
            ? en
              ? "Connection confirmed."
              : "Connexion confirmée."
            : result?.error
              ? `${en ? "Connection test failed" : "Échec du test de connexion"} : ${result.error}`
              : "")}
      </div>
      <details className={s.diagnostic}>
        <summary>Diagnostic</summary>
        <dl>
          <dt>{en ? "Connection" : "Connexion"}</dt>
          <dd>{ready ? provider : "—"}</dd>
          <dt>{en ? "Model" : "Modèle"}</dt>
          <dd>{result?.model || status?.model || "—"}</dd>
          <dt>{en ? "Test duration" : "Durée du test"}</dt>
          <dd>
            {result?.timingMs == null
              ? "—"
              : `${(result.timingMs / 1000).toFixed(1)} s`}
          </dd>
        </dl>
      </details>
      {changing && (
        <div id="ai-connection-options">
          <div
            role="group"
            aria-label={en ? "AI connection" : "Connexion IA"}
            className={s.options}
          >
            <div className={s.group}>
              <div className={s.groupTitle}>
                <Terminal size={16} />
                <h3>{en ? "Your accounts" : "Vos comptes"}</h3>
                <small>{en ? "No API key" : "Sans clé API"}</small>
              </div>
              <div className={s.accounts}>
                {accounts.map((item) => card(item))}
              </div>
            </div>
            <div className={s.group}>
              <div className={s.groupTitle}>
                <KeyRound size={16} />
                <h3>{en ? "API connections" : "Connexions API"}</h3>
                <small>{en ? "Personal API key" : "Clé personnelle"}</small>
              </div>
              <div className={s.apis}>{apis.map((item) => card(item))}</div>
            </div>
          </div>
        </div>
      )}
      <footer className={s.footer}>
        <Save size={15} />
        <span>
          {en
            ? "Saved on the server. Jobs already created keep their original connection."
            : "Enregistré sur le serveur. Les tâches déjà créées gardent leur connexion d’origine."}
        </span>
      </footer>
    </section>
  );
}
