"use client";

import { useEffect, useState } from "react";
import Badge from "@/components/ui/Badge";
import ControlButton from "@/components/ui/ControlButton";
import SettingsPanel, { SettingNote, SettingRow } from "@/components/ui/SettingsPanel";
import Toggle from "@/components/ui/Toggle";
import { LinkIcon, RefreshIcon, UnlinkIcon, iconSize } from "@/components/ui/icons";
import { useSettingsLanguage } from "./useSettingsLanguage";

type Connection = { id: string; name: string; detected: boolean; connected: boolean; file: string };

/** Réglages, IA: connect FrenchPrep's MCP server to the assistants found on this computer. */
export default function MCPWizard() {
  const en = useSettingsLanguage() === "en";
  const [connections, setConnections] = useState<Connection[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const refresh = () =>
    fetch("/api/mcp-connections", { cache: "no-store" })
      .then((response) => response.json())
      .then((items: Connection[]) => {
        setConnections(items);
        setSelected(items.filter((item) => item.detected && !item.connected).map((item) => item.id));
      })
      .catch(() => {});
  useEffect(() => {
    void refresh();
  }, []);
  async function connect() {
    setBusy(true);
    try {
      const response = await fetch("/api/mcp-connections", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ clients: selected }),
      });
      const body = await response.json();
      if (response.ok) {
        setConnections(body);
        setSelected([]);
        setMessage(en ? "Connections saved. Restart the affected applications." : "Connexions enregistrées. Redémarrez les applications concernées.");
      } else
        setMessage(en ? "The connection settings could not be saved." : "Les paramètres de connexion n’ont pas pu être enregistrés.");
    } catch {
      setMessage(en ? "FrenchPrep could not be reached." : "FrenchPrep est inaccessible.");
    } finally {
      setBusy(false);
    }
  }
  async function disconnect(client: string) {
    setBusy(true);
    const response = await fetch("/api/mcp-connections", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ client }),
    });
    if (response.ok) setConnections(await response.json());
    setBusy(false);
  }
  return (
    <SettingsPanel
      title={en ? "Connect FrenchPrep to your assistants" : "Connecter FrenchPrep à vos assistants"}
      meta={
        en
          ? "Model Context Protocol. Detect, connect or remove each client. No API key is needed. The server uses Node, tsx and scripts/mcp-server.ts in this project."
          : "Model Context Protocol. Détectez, connectez ou retirez chaque client. Aucune clé API n’est nécessaire. Le serveur utilise Node, tsx et scripts/mcp-server.ts dans ce projet."
      }
      actions={
        <ControlButton variant="icon" tooltip={en ? "Refresh" : "Actualiser"} onClick={() => void refresh()}>
          <RefreshIcon size={iconSize.md} />
        </ControlButton>
      }
    >
      {connections.map((item) =>
        item.connected ? (
          <SettingRow
            key={item.id}
            label={item.name}
            meta={en ? "FrenchPrep connected" : "FrenchPrep connecté"}
            control={
              <>
                <Badge>{en ? "Connected" : "Connecté"}</Badge>
                <ControlButton
                  variant="icon"
                  danger
                  disabled={busy}
                  tooltip={`${en ? "Disconnect" : "Déconnecter"} ${item.name}`}
                  onClick={() => void disconnect(item.id)}
                >
                  <UnlinkIcon size={iconSize.md} />
                </ControlButton>
              </>
            }
          />
        ) : (
          <Toggle
            key={item.id}
            layout="row"
            label={item.name}
            hint={
              item.detected
                ? en ? "Application detected · to connect" : "Application détectée · à connecter"
                : en ? "Configuration is available even if the app is not detected yet" : "Configuration disponible même si l’application n’est pas encore détectée"
            }
            checked={selected.includes(item.id)}
            onChange={() =>
              setSelected((values) => (values.includes(item.id) ? values.filter((value) => value !== item.id) : [...values, item.id]))
            }
          />
        ),
      )}
      <SettingRow
        label={en ? "Connect the chosen clients" : "Connecter les clients choisis"}
        meta={message || (en ? "Each one gets FrenchPrep in its local configuration." : "Chacun reçoit FrenchPrep dans sa configuration locale.")}
        control={
          <ControlButton
            size="row"
            variant="primary"
            icon={<LinkIcon size={iconSize.md} />}
            disabled={busy || !selected.length}
            onClick={() => void connect()}
          >
            {busy ? (en ? "Connecting…" : "Connexion…") : `${en ? "Connect" : "Connecter"} ${selected.length || ""}`.trim()}
          </ControlButton>
        }
      />
      {connections.length === 0 && <SettingNote>{en ? "No assistant found yet." : "Aucun assistant trouvé pour le moment."}</SettingNote>}
    </SettingsPanel>
  );
}
