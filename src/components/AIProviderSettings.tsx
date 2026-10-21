"use client";
import { useEffect, useState } from "react";
import {
  Bot,
  Sparkles,
  KeyRound,
  Network,
  Globe,
  Check,
  Save,
  Terminal,
  CircleCheck,
  CircleDashed,
} from "lucide-react";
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
  const { provider, setProvider, ready } = useAIProvider();
  const [items, setItems] = useState<
    { id: string; configured: boolean }[] | null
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
  function card(item: (typeof accounts)[number], manual = false) {
    const selected = ready && provider === item.id;
    const configured =
      manual || items?.find((value) => value.id === item.id)?.configured;
    const Icon = item.icon;
    return (
      <button
        key={item.id}
        type="button"
        disabled={!ready}
        className={`${s.card} ${selected ? s.selected : ""}`}
        aria-pressed={selected}
        aria-label={`${en ? item.english : item.name} · ${item.detail}`}
        onClick={() => setProvider(item.id)}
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
          {manual
            ? en
              ? "Copy and paste"
              : "Copier-coller"
            : !items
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
      </button>
    );
  }
  return (
    <section
      className={`panel ${s.panel}`}
      aria-label={en ? "Default AI connection" : "Connexion IA par défaut"}
    >
      <header className={s.header}>
        <span className="eyebrow">
          {en ? "DEFAULT PROVIDER" : "FOURNISSEUR PAR DÉFAUT"}
        </span>
        <h2>
          {en
            ? "Your connection, across the app"
            : "Votre connexion, dans toute l’application"}
        </h2>
        <p>
          {en
            ? "Choose the account or API used for your lessons and practice."
            : "Choisissez le compte ou l’API utilisé pour vos leçons et vos activités."}
        </p>
      </header>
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
          <div className={s.accounts}>{accounts.map((item) => card(item))}</div>
        </div>
        <div className={s.group}>
          <div className={s.groupTitle}>
            <KeyRound size={16} />
            <h3>{en ? "API connections" : "Connexions API"}</h3>
            <small>{en ? "Personal API key" : "Clé personnelle"}</small>
          </div>
          <div className={s.apis}>{apis.map((item) => card(item))}</div>
        </div>
        <div className={s.manual}>
          {card(
            {
              id: "manual",
              name: "Mon compte web",
              english: "My web account",
              detail: en ? "Manual exchange" : "Échange manuel",
              icon: Globe,
            },
            true,
          )}
        </div>
      </div>
      <footer className={s.footer}>
        <Save size={15} />
        <span>
          {en
            ? "Saved on this browser. Your choice stays selected until you change it."
            : "Enregistré dans ce navigateur. Votre choix reste sélectionné tant que vous ne le changez pas."}
        </span>
      </footer>
    </section>
  );
}
