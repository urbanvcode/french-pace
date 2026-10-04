"use client";
import { ProviderSelect } from "./ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import { useSettingsLanguage } from "./settings/useSettingsLanguage";

export default function AIProviderSettings() {
  const language=useSettingsLanguage(); const en=language==="en";
  const { provider, setProvider, ready } = useAIProvider();
  return (
    <section className="panel stack" style={{ marginBottom: 22 }}>
      <span className="eyebrow">{en?"DEFAULT PROVIDER":"FOURNISSEUR PAR DÉFAUT"}</span>
      <h2>{en?"One connection for the whole application":"Une seule connexion pour toute l’application"}</h2>
      <p className="small muted">{en?"This choice applies to listening, reading, writing, grammar, and vocabulary.":"Ce choix s’applique à l’écoute, la lecture, l’écriture, la grammaire et le vocabulaire."}</p>
      {ready ? <ProviderSelect value={provider} onChange={setProvider} /> : <p className="muted">{en?"Detecting connections…":"Détection des connexions…"}</p>}
      <span className="badge">{en?"Saved on this device":"Choix enregistré sur cet appareil"}</span>
    </section>
  );
}
