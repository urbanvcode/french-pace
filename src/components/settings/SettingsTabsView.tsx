// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import AccountConnections from "@/components/AccountConnections";
import AIConcurrencySettings from "@/components/settings/AIConcurrencySettings";
import ScriptWriterSetting from "@/components/settings/ScriptWriterSetting";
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
import SettingsGuides from "@/components/settings/SettingsGuides";
import Badge from "@/components/ui/Badge";
import PageWash from "@/components/ui/PageWash";
import SettingsPanel, { SettingNote, SettingRow } from "@/components/ui/SettingsPanel";
import Tabs from "@/components/ui/Tabs";
import t from "@/components/ui/Type.module.css";
import {
  AppearanceIcon,
  ChartIcon,
  ConnectionIcon,
  DataIcon,
  DiagnosticIcon,
  ExperimentalIcon,
  GuideIcon,
  LearningIcon,
  ListenIcon,
  iconSize,
} from "@/components/ui/icons";
import s from "./SettingsPage.module.css";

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
  icon: typeof AppearanceIcon;
  fr: string;
  en: string;
  aliases: string[];
}[] = [
  { id: "appearance", icon: AppearanceIcon, fr: "Apparence", en: "Appearance", aliases: ["appearance", "display", "theme"] },
  { id: "learning", icon: LearningIcon, fr: "Apprentissage", en: "Learning", aliases: ["learning", "preferences", "accessibility"] },
  { id: "ai", icon: ConnectionIcon, fr: "IA et connexions", en: "AI & connections", aliases: ["ai", "models", "connections"] },
  { id: "audio", icon: ListenIcon, fr: "Audio et voix", en: "Audio & speech", aliases: ["audio", "tts", "speech"] },
  { id: "data", icon: DataIcon, fr: "Données", en: "Data", aliases: ["data", "backup", "privacy"] },
  { id: "guides", icon: GuideIcon, fr: "Guides", en: "Guides", aliases: ["guides", "help"] },
  { id: "experimental", icon: ExperimentalIcon, fr: "Expérimental", en: "Experimental", aliases: ["experiments", "labs", "shortcuts"] },
  { id: "diagnostic", icon: DiagnosticIcon, fr: "Diagnostic", en: "Diagnostic", aliases: ["diagnostic", "diagnostics", "hardware", "errors"] },
];

export default function SettingsTabsView({
  initialStatus,
  defaultTab = "ai",
}: SettingsTabsViewProps) {
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<SettingsTab>(defaultTab);
  const en = useSettingsLanguage() === "en";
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
  const current = tabs.find((tab) => tab.id === activeTab)!;
  return (
    <div className={s.page} data-page="settings">
      <PageWash />
      <header className={s.head}>
        <div className={s.headText}>
          <h1 className={t.pageTitle}>{en ? "Settings" : "Réglages"}</h1>
          <p className={t.meta}>
            {en
              ? "How FrenchPace looks, sounds and supports your learning."
              : "L’apparence, le son et les outils de votre apprentissage."}
          </p>
        </div>
        <SettingsLanguage />
      </header>
      <Tabs
        className={s.nav}
        label={en ? "Settings categories" : "Catégories des réglages"}
        idPrefix="settings"
        scrollLabels={en ? ["Scroll left", "Scroll right"] : undefined}
        value={activeTab}
        onChange={selectTab}
        items={tabs.map(({ id, icon: Icon, fr, en: english }) => ({
          id,
          label: en ? english : fr,
          icon: <Icon size={iconSize.md} aria-hidden="true" />,
        }))}
      />
      <div
        key={activeTab}
        role="tabpanel"
        id={`settings-panel-${activeTab}`}
        aria-labelledby={`settings-tab-${activeTab}`}
        aria-label={en ? current.en : current.fr}
        className={`${s.sections} motion-fade-in`}
        data-settings-section={activeTab}
      >
        {activeTab === "appearance" && <AppearanceSettings />}
        {activeTab === "learning" && <LearningPreferences />}
        {activeTab === "experimental" && <ExperimentalSettings />}
        {activeTab === "diagnostic" && <DiagnosticSettings />}
        {activeTab === "ai" && (
          <>
            <AIProviderSettings />
            <ScriptWriterSetting en={en} />
            <AIConcurrencySettings />
            <APIKeyVault />
            <SettingsPanel
      icon={<ChartIcon size={iconSize.md} />}
              title={en ? "Provider status" : "État des fournisseurs"}
              meta={
                en
                  ? "API keys stay on this device. Only the selected provider is used."
                  : "Les clés API restent sur cet appareil. Seul le fournisseur sélectionné est utilisé."
              }
            >
              {initialStatus.map((item) => (
                <SettingRow
                  key={item.id}
                  label={item.id === "anthropic" ? "Claude" : item.id[0].toUpperCase() + item.id.slice(1)}
                  control={
                    <Badge tone={item.configured ? "neutral" : "warn"}>
                      {item.configured
                        ? en ? "Available" : "Disponible"
                        : en ? "Not configured" : "Non configuré"}
                    </Badge>
                  }
                />
              ))}
              {initialStatus.length === 0 && (
                <SettingNote>{en ? "No provider found." : "Aucun fournisseur trouvé."}</SettingNote>
              )}
            </SettingsPanel>
            <AccountConnections />
            <MCPWizard />
          </>
        )}
        {activeTab === "audio" && <AudioSettingsPanel />}
        {activeTab === "data" && <DataControls />}
        {activeTab === "guides" && <SettingsGuides en={en} />}
      </div>
    </div>
  );
}
