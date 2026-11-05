"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import AccountConnections from "@/components/AccountConnections";
import AIConcurrencySettings from "@/components/settings/AIConcurrencySettings";
import AIProviderSettings from "@/components/AIProviderSettings";
import APIKeyVault from "@/components/settings/APIKeyVault";
import AudioSettingsPanel from "@/components/settings/AudioSettingsPanel";
import DataControls from "@/components/settings/DataControls";
import MCPWizard from "@/components/settings/MCPWizard";
import SettingsLanguage from "@/components/settings/SettingsLanguage";
import { useSettingsLanguage } from "@/components/settings/useSettingsLanguage";
import AppearanceSettings from "@/components/settings/AppearanceSettings";
import LearningPreferences from "@/components/settings/LearningPreferences";
import ExperimentalSettings from "@/components/settings/ExperimentalSettings";
import DiagnosticSettings from "@/components/settings/DiagnosticSettings";
import {
  BookOpen,
  Brain,
  Cpu,
  Database,
  Palette,
  Volume2,
  FlaskConical,
  Stethoscope,
} from "lucide-react";

export type SettingsTab =
  | "appearance"
  | "learning"
  | "ai"
  | "audio"
  | "data"
  | "guides"
  | "experimental"
  | "diagnostic";
interface ProviderStatusItem {
  id: string;
  configured: boolean;
  model: string;
}
interface SettingsTabsViewProps {
  initialStatus: ProviderStatusItem[];
  defaultTab?: SettingsTab;
}

const tabs: {
  id: SettingsTab;
  icon: typeof Palette;
  fr: string;
  en: string;
  aliases: string[];
}[] = [
  {
    id: "appearance",
    icon: Palette,
    fr: "Apparence",
    en: "Appearance",
    aliases: ["appearance", "display", "theme"],
  },
  {
    id: "learning",
    icon: Brain,
    fr: "Apprentissage et accessibilité",
    en: "Learning & accessibility",
    aliases: ["learning", "preferences", "accessibility"],
  },
  {
    id: "ai",
    icon: Cpu,
    fr: "IA et connexions",
    en: "AI & connections",
    aliases: ["ai", "models", "connections"],
  },
  {
    id: "audio",
    icon: Volume2,
    fr: "Audio et voix",
    en: "Audio & speech",
    aliases: ["audio", "tts", "speech"],
  },
  {
    id: "data",
    icon: Database,
    fr: "Données et sauvegardes",
    en: "Data & backups",
    aliases: ["data", "backup", "privacy"],
  },
  {
    id: "guides",
    icon: BookOpen,
    fr: "Guides",
    en: "Guides",
    aliases: ["guides", "help"],
  },
  {
    id: "experimental",
    icon: FlaskConical,
    fr: "Expérimental",
    en: "Experimental",
    aliases: ["experiments", "labs", "shortcuts"],
  },
  {
    id: "diagnostic",
    icon: Stethoscope,
    fr: "Diagnostic",
    en: "Diagnostic",
    aliases: ["diagnostic", "diagnostics", "hardware", "errors"],
  },
];

export default function SettingsTabsView({
  initialStatus,
  defaultTab = "ai",
}: SettingsTabsViewProps) {
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<SettingsTab>(defaultTab);
  const language = useSettingsLanguage();
  const en = language === "en";
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const raw =
      params.get("tab") ||
      window.location.hash.slice(1) ||
      localStorage.getItem("frenchprep_settings_active_tab");
    const found = tabs.find(
      (tab) => tab.id === raw || tab.aliases.includes(raw || ""),
    );
    if (found) setActiveTab(found.id);
  }, [searchParams]);
  function selectTab(tab: SettingsTab) {
    setActiveTab(tab);
    localStorage.setItem("frenchprep_settings_active_tab", tab);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);
    url.hash = "";
    window.history.replaceState({}, "", url);
  }
  return (
    <>
      <div
        className="page-heading row between align-center"
        style={{ flexWrap: "wrap", gap: "1rem" }}
      >
        <div>
          <span className="eyebrow">
            {en ? "YOUR LEARNING SPACE" : "VOTRE ESPACE D’APPRENTISSAGE"}
          </span>
          <h1>{en ? "Settings" : "Paramètres"}</h1>
          <p className="muted">
            {en
              ? "Shape how FrenchPrep looks, sounds, and supports your learning."
              : "Personnalisez l’apparence et les outils de votre apprentissage."}
          </p>
        </div>
        <SettingsLanguage />
      </div>
      <nav
        className="settings-category-nav"
        role="tablist"
        aria-label={en ? "Settings categories" : "Catégories des paramètres"}
      >
        {tabs.map(({ id, icon: Icon, fr, en: label }) => (
          <button
            key={id}
            role="tab"
            aria-selected={activeTab === id}
            className={`button ${activeTab === id ? "primary" : ""}`}
            onClick={() => selectTab(id)}
          >
            <Icon size={16} />
            <span>{en ? label : fr}</span>
          </button>
        ))}
      </nav>

      {activeTab === "appearance" && <AppearanceSettings />}
      {activeTab === "learning" && <LearningPreferences />}
      {activeTab === "experimental" && <ExperimentalSettings />}
      {activeTab === "diagnostic" && <DiagnosticSettings />}
      {activeTab === "ai" && (
        <div className="stack settings-content">
          <section className="panel settings-intro">
            <span className="eyebrow">{en ? "CONNECTIONS" : "CONNEXIONS"}</span>
            <h2>
              {en ? "AI providers and accounts" : "Fournisseurs IA et comptes"}
            </h2>
            <p>
              {en
                ? "Choose how FrenchPrep generates lessons and connects to your assistant tools."
                : "Choisissez comment FrenchPrep génère des leçons et se connecte à vos assistants."}
            </p>
          </section>
          <AIProviderSettings />
          <AIConcurrencySettings />
          <AccountConnections />
          <MCPWizard />
          <APIKeyVault />
          <section className="panel stack">
            <h2>{en ? "Provider status" : "État des fournisseurs"}</h2>
            {initialStatus.map((item) => (
              <div className="row between align-center" key={item.id}>
                <span style={{ textTransform: "capitalize" }}>
                  {item.id === "anthropic" ? "Claude" : item.id}
                </span>
                <span className={`badge ${item.configured ? "" : "orange"}`}>
                  {item.configured
                    ? en
                      ? "Available"
                      : "Disponible"
                    : en
                      ? "Not configured"
                      : "Non configuré"}
                </span>
              </div>
            ))}
            <p className="small muted">
              {en
                ? "API keys stay on this device. Only the selected provider is used."
                : "Les clés API restent sur cet appareil. Seul le fournisseur sélectionné est utilisé."}
            </p>
          </section>
        </div>
      )}
      {activeTab === "audio" && (
        <div className="settings-content">
          <AudioSettingsPanel />
        </div>
      )}
      {activeTab === "data" && <DataControls />}
      {activeTab === "guides" && (
        <div className="settings-grid settings-guides">
          <section className="panel stack">
            <span className="eyebrow">{en ? "GET STARTED" : "DÉMARRAGE"}</span>
            <h2>
              {en ? "Run FrenchPrep locally" : "Lancer FrenchPrep en local"}
            </h2>
            <p>
              {en
                ? "Start FrenchPrep.cmd installs missing dependencies, prepares the database, starts the app, and opens your browser."
                : "Start FrenchPrep.cmd installe les dépendances manquantes, prépare la base, démarre l’application et ouvre le navigateur."}
            </p>
            <p className="small muted">
              {en
                ? "For Codex MCP, run Connect Codex MCP.cmd once, then restart Codex."
                : "Pour Codex MCP, lancez Connect Codex MCP.cmd une fois, puis redémarrez Codex."}
            </p>
            <pre>
              E:\\Generation\\french-prep\\Start FrenchPrep.cmd{"\n"}
              E:\\Generation\\french-prep\\Connect Codex MCP.cmd
            </pre>
          </section>
          <section className="panel stack">
            <h2>
              {en ? "Your existing AI accounts" : "Vos comptes IA existants"}
            </h2>
            <p>
              {en
                ? "Use ChatGPT, Gemini, or Claude manually: copy a prompt and paste the generated response back into FrenchPrep."
                : "Utilisez ChatGPT, Gemini ou Claude manuellement : copiez une demande puis collez la réponse générée dans FrenchPrep."}
            </p>
            <div className="row gap-sm" style={{ flexWrap: "wrap" }}>
              {[
                ["ChatGPT", "https://chatgpt.com"],
                ["Gemini", "https://gemini.google.com"],
                ["Claude", "https://claude.ai"],
              ].map(([name, url]) => (
                <a
                  className="button small"
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  key={name}
                >
                  {name} ↗
                </a>
              ))}
            </div>
          </section>
          <section className="panel stack">
            <h2>
              {en
                ? "YouTube and audio extraction"
                : "YouTube et extraction audio"}
            </h2>
            <p>
              {en
                ? "Install yt-dlp and FFmpeg to extract subtitles and authentic audio."
                : "Installez yt-dlp et FFmpeg pour extraire les sous-titres et l’audio authentique."}
            </p>
            <pre>YT_DLP_PATH=yt-dlp{"\n"}FFMPEG_PATH=ffmpeg</pre>
          </section>
          <section className="panel stack">
            <h2>
              {en ? "TCF Canada and TEF Canada" : "TCF Canada et TEF Canada"}
            </h2>
            <p>
              {en
                ? "Prepare for listening, reading, and writing with authentic resources from A1 to C2."
                : "Préparez les épreuves de compréhension orale, de compréhension écrite et d’expression écrite avec des ressources authentiques du niveau A1 au C2."}
            </p>
            <div className="row gap-sm" style={{ flexWrap: "wrap" }}>
              <a
                className="source-link"
                href="https://www.france-education-international.fr/test/tcf-canada"
                target="_blank"
                rel="noreferrer"
              >
                {en ? "TCF Canada format ↗" : "Format du TCF Canada ↗"}
              </a>
              <a
                className="source-link"
                href="https://www.lefrancaisdesaffaires.fr/en/candidate/test-evaluation-francais/tef-canada/examination/"
                target="_blank"
                rel="noreferrer"
              >
                {en ? "TEF Canada format ↗" : "Format du TEF Canada ↗"}
              </a>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
