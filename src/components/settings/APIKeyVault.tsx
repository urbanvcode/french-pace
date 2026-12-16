// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { PREMIUM_VOICE } from "@/lib/audio/config";
import { useEffect, useState } from "react";
import Badge from "@/components/ui/Badge";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import ControlButton from "@/components/ui/ControlButton";
import Dialog from "@/components/ui/Dialog";
import SettingsPanel, { SettingNote, SettingRow } from "@/components/ui/SettingsPanel";
import TextField from "@/components/ui/TextField";
import {
  CancelIcon,
  ConcealIcon,
  DeleteIcon,
  KeyIcon,
  RevealIcon,
  SaveIcon,
  iconSize,
} from "@/components/ui/icons";
import { useSettingsLanguage } from "./useSettingsLanguage";

const providers = [
  { id: "gemini", name: "Google Gemini", model: "gemini-3.1-flash-lite" },
  { id: "anthropic", name: "Anthropic Claude", model: "claude-sonnet" },
  { id: "openai", name: "OpenAI API", model: "gpt-5.6-luna" },
  { id: "openrouter", name: "OpenRouter", model: "openai/gpt-5.6-luna" },
  { id: "elevenlabs", name: "ElevenLabs", model: PREMIUM_VOICE.modelId },
] as const;
type Status = Record<string, { configured: boolean; modelConfigured: boolean }>;

/** Réglages, IA: the protected API keys. Only their state is ever shown, never their value. */
export default function APIKeyVault() {
  const en = useSettingsLanguage() === "en";
  const [status, setStatus] = useState<Status>({});
  const [active, setActive] = useState<string | null>(null);
  const [key, setKey] = useState("");
  const [model, setModel] = useState("");
  const [visible, setVisible] = useState(false);
  const [message, setMessage] = useState("");
  const { confirm, confirmDialog } = useConfirmDialog();
  const refresh = () =>
    fetch("/api/settings/keys", { cache: "no-store" })
      .then((response) => response.json())
      .then(setStatus)
      .catch(() => {});
  useEffect(() => {
    void refresh();
  }, []);
  function close() {
    setActive(null);
    setKey("");
    setVisible(false);
  }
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
      close();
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
  async function remove(id: string, name: string) {
    const yes = await confirm({
      title: en ? `Remove ${name}?` : `Supprimer ${name} ?`,
      message: en
        ? "The key is removed from this computer. You can add it again later."
        : "La clé est retirée de cet ordinateur. Vous pourrez l’ajouter de nouveau.",
      confirmLabel: en ? "Remove" : "Supprimer",
      destructive: true,
      cancelLabel: en ? "Cancel" : "Annuler",
      choiceLabel: en ? "Confirm your choice" : "Confirmer votre choix",
    });
    if (!yes) return;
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
          : en ? "Connection removed. Restart FrenchPrep." : "Connexion supprimée. Redémarrez FrenchPrep.",
      );
      await refresh();
    } catch {
      setMessage(en ? "The connection could not be removed." : "La connexion n’a pas pu être supprimée.");
    }
  }
  const current = providers.find((provider) => provider.id === active);
  return (
    <SettingsPanel
      icon={<KeyIcon size={iconSize.md} />}
      title={en ? "Protected API connections" : "Connexions API protégées"}
      meta={
        en
          ? "Optional. Only their state is shown, never their value."
          : "Facultatif. Seul leur état est affiché, jamais leur valeur."
      }
    >
      {providers.map((provider) => {
        const configured = status[provider.id]?.configured;
        return (
          <SettingRow
            key={provider.id}
            label={provider.name}
            meta={
              configured
                ? en ? "Key configured · value hidden" : "Clé configurée · valeur masquée"
                : en ? "Not configured" : "Non configuré"
            }
            control={
              configured ? (
                <>
                  <Badge>{en ? "Connected" : "Connecté"}</Badge>
                  <ControlButton
                    variant="icon"
                    danger
                    tooltip={`${en ? "Remove" : "Supprimer"} ${provider.name}`}
                    onClick={() => void remove(provider.id, provider.name)}
                  >
                    <DeleteIcon size={iconSize.md} />
                  </ControlButton>
                </>
              ) : (
                <ControlButton
                  size="row"
                  variant="secondary"
                  icon={<KeyIcon size={iconSize.md} />}
                  aria-label={`${en ? "Configure" : "Configurer"} ${provider.name}`}
                  onClick={() => {
                    setActive(provider.id);
                    setModel(provider.model);
                    setMessage("");
                  }}
                >
                  {en ? "Configure" : "Configurer"}
                </ControlButton>
              )
            }
          />
        );
      })}
      {message && <SettingNote role="status">{message}</SettingNote>}
      <Dialog
        open={Boolean(active)}
        onClose={close}
        title={current?.name ?? ""}
        description={
          en
            ? "The key will never be returned to the browser after it is saved."
            : "La clé ne sera jamais renvoyée au navigateur après cet enregistrement."
        }
        icon={<KeyIcon size={iconSize.lg} />}
        actions={
          <>
            <ControlButton size="comfortable" variant="secondary" icon={<CancelIcon size={iconSize.md} />} onClick={close}>
              {en ? "Cancel" : "Annuler"}
            </ControlButton>
            <ControlButton
              size="comfortable"
              variant="primary"
              icon={<SaveIcon size={iconSize.md} />}
              disabled={key.length < 8}
              onClick={() => void save()}
            >
              {en ? "Save connection" : "Enregistrer la connexion"}
            </ControlButton>
          </>
        }
      >
        <TextField
          label={en ? "API key" : "Clé API"}
          type={visible ? "text" : "password"}
          value={key}
          autoComplete="off"
          onChange={(event) => setKey(event.target.value)}
          placeholder="••••••••••••••••"
          autoFocus
          end={
            <ControlButton
              variant="icon"
              tooltip={visible ? (en ? "Hide" : "Masquer") : en ? "Show" : "Afficher"}
              onClick={(event) => {
                event.preventDefault();
                setVisible((value) => !value);
              }}
            >
              {visible ? <ConcealIcon size={iconSize.md} /> : <RevealIcon size={iconSize.md} />}
            </ControlButton>
          }
        />
        {active !== "elevenlabs" && (
          <TextField label={en ? "Model" : "Modèle"} value={model} onChange={(event) => setModel(event.target.value)} />
        )}
      </Dialog>
      {confirmDialog}
    </SettingsPanel>
  );
}
