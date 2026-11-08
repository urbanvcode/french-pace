"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import { ControlLink } from "@/components/ui/ControlButton";
import SettingsPanel, { SettingNote, SettingRow } from "@/components/ui/SettingsPanel";
import { OpenIcon, iconSize } from "@/components/ui/icons";
import { useSettingsLanguage } from "./settings/useSettingsLanguage";
import p from "./settings/SettingsPage.module.css";

/** Réglages, IA: using Gemini CLI or Codex CLI signed in on this computer, with no API key. */
export default function AccountConnections() {
  const en = useSettingsLanguage() === "en";
  const open = <OpenIcon size={iconSize.sm} aria-hidden="true" />;
  return formatQuotedNodes(
    <SettingsPanel
      title={en ? "Use a local AI account" : "Utiliser un compte IA local"}
      meta={
        en
          ? "Automatic, no API key. FrenchPrep can use Gemini CLI or Codex CLI installed on your computer; sign-in stays with the official tool."
          : "Automatique, sans clé API. FrenchPrep peut utiliser Gemini CLI ou Codex CLI installé sur votre ordinateur ; la connexion reste gérée par l’outil officiel."
      }
    >
      <SettingRow
        stack
        label={en ? "Google account · Gemini CLI" : "Compte Google · Gemini CLI"}
        meta={
          en
            ? "Choose “Sign in with Google”, finish signing in, then restart FrenchPrep. Account quotas apply."
            : "Choisissez « Sign in with Google », terminez la connexion, puis redémarrez FrenchPrep. Les quotas du compte s’appliquent."
        }
      >
        <pre className={p.code}>npm install -g @google/gemini-cli{"\n"}gemini</pre>
        <div className={p.links}>
          <ControlLink href="https://geminicli.com/docs/get-started/authentication/" target="_blank" rel="noreferrer" icon={open}>
            {en ? "Official Google instructions" : "Instructions officielles Google"}
          </ControlLink>
        </div>
      </SettingRow>
      <SettingRow
        stack
        label={en ? "ChatGPT account · Codex CLI" : "Compte ChatGPT · Codex CLI"}
        meta={
          en
            ? "Sign in with ChatGPT, then restart FrenchPrep. The app uses the Codex access and limits of your plan."
            : "Connectez-vous avec ChatGPT, puis redémarrez FrenchPrep. L’application utilisera l’accès Codex et les limites associés à votre offre."
        }
      >
        <pre className={p.code}>npm install -g @openai/codex{"\n"}codex login</pre>
        <div className={p.links}>
          <ControlLink href="https://learn.chatgpt.com/docs/auth" target="_blank" rel="noreferrer" icon={open}>
            {en ? "Official ChatGPT instructions" : "Instructions officielles ChatGPT"}
          </ControlLink>
        </div>
      </SettingRow>
      <SettingRow
        label={en ? "MCP connection from Codex" : "Connexion MCP depuis Codex"}
        meta={
          en
            ? "Double-click “Connect Codex MCP.cmd” in the project root, then restart Codex. The MCP server can read lessons and save analyses. No FrenchPrep key is needed."
            : "Double-cliquez sur « Connect Codex MCP.cmd » à la racine du projet, puis redémarrez Codex. Le serveur MCP peut lire les leçons et enregistrer les analyses. Aucune clé FrenchPrep n’est nécessaire."
        }
      />
      <SettingNote>
        {en
          ? "Local connections are optional. FrenchPrep does not read sign-in tokens. API keys are removed from CLI processes to prevent unintended API billing."
          : "Connexions locales facultatives. FrenchPrep ne lit pas les jetons de connexion. Les clés API sont retirées des processus CLI pour éviter une facturation API involontaire."}
      </SettingNote>
    </SettingsPanel>,
  );
}
