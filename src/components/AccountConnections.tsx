"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import { useSettingsLanguage } from "./settings/useSettingsLanguage";
export default function AccountConnections() {
  const language=useSettingsLanguage(); const en=language==="en";
  return formatQuotedNodes((
    <section className="panel stack" style={{ marginBottom: 22 }}>
      <span className="eyebrow">{en?"AUTOMATIC · NO API KEY":"AUTOMATIQUE · SANS CLÉ API"}</span>
      <h2>{en?"Use a local AI account":"Utiliser un compte IA local"}</h2>
      <p>
        {en?"FrenchPrep can use Gemini CLI or Codex CLI installed on your computer. Sign-in remains managed by the official tool.":"FrenchPrep peut utiliser Gemini CLI ou Codex CLI installé sur votre ordinateur. La connexion reste gérée par l’outil officiel."}
      </p>
      <div className="form-grid">
        <div>
          <h3>{en?"Google account · Gemini CLI":"Compte Google · Gemini CLI"}</h3>
          <pre style={{ whiteSpace: "pre-wrap", fontSize: 12 }}>
            npm install -g @google/gemini-cli{"\n"}gemini
          </pre>
          <p className="small muted">{en?'Choose “Sign in with Google,” finish signing in, then restart FrenchPrep. Account quotas apply.':'Choisissez « Sign in with Google », terminez la connexion, puis redémarrez FrenchPrep. Les quotas du compte s’appliquent.'}</p>
          <a
            className="source-link"
            href="https://geminicli.com/docs/get-started/authentication/"
            target="_blank"
            rel="noreferrer"
          >
            {en?"Official Google instructions ↗":"Instructions officielles Google ↗"}
          </a>
        </div>
        <div>
          <h3>{en?"ChatGPT account · Codex CLI":"Compte ChatGPT · Codex CLI"}</h3>
          <pre style={{ whiteSpace: "pre-wrap", fontSize: 12 }}>
            npm install -g @openai/codex{"\n"}codex login
          </pre>
          <p className="small muted">{en?"Sign in with ChatGPT, then restart FrenchPrep. The application uses the Codex access and limits included with your plan.":"Connectez-vous avec ChatGPT, puis redémarrez FrenchPrep. L’application utilisera l’accès Codex et les limites associés à votre offre."}</p>
          <a
            className="source-link"
            href="https://learn.chatgpt.com/docs/auth"
            target="_blank"
            rel="noreferrer"
          >
            {en?"Official ChatGPT instructions ↗":"Instructions officielles ChatGPT ↗"}
          </a>
        </div>
      </div>
      <details>
        <summary>{en?"MCP connection from Codex":"Connexion MCP depuis Codex"}</summary>
        <p className="small muted">
          {en?'Double-click “Connect Codex MCP.cmd” in the project root, then restart Codex. The MCP server can read lessons and save analyses. No FrenchPrep key is required.':'Double-cliquez sur « Connect Codex MCP.cmd » à la racine du projet, puis redémarrez Codex. Le serveur MCP peut lire les leçons et enregistrer les analyses. Aucune clé FrenchPrep n’est nécessaire.'}
        </p>
      </details>
      <p className="notice">
        {en?"Local connections are optional. FrenchPrep does not read sign-in tokens. API keys are removed from CLI processes to prevent unintended API billing.":"Connexions locales facultatives. FrenchPrep ne lit pas les jetons de connexion. Les clés API sont retirées des processus CLI pour éviter une facturation API involontaire."}
      </p>
    </section>
  ));
}
