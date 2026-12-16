// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import ControlButton from "@/components/ui/ControlButton";
import SettingsPanel, { SettingNote, SettingRow } from "@/components/ui/SettingsPanel";
import { AddIcon, DeleteIcon, DemoIcon, PremiumVoiceIcon, iconSize } from "@/components/ui/icons";

type State = { available: boolean; installed: boolean; activities: number; premiumVoice: number };

/**
 * Réglages › Données: the starter pack (« Démo »). A new install adds it on the first visit; here
 * it can be taken away, or added again.
 */
export default function StarterPackPanel({ en }: { en: boolean }) {
  const [state, setState] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const { confirm, confirmDialog } = useConfirmDialog();
  useEffect(() => {
    void fetch("/api/starter-pack", { cache: "no-store" })
      .then((r) => r.json())
      .then(setState)
      .catch(() => undefined);
  }, []);
  if (!state?.available) return null;
  async function run(action: "install" | "remove") {
    if (action === "remove") {
      const yes = await confirm({
        title: en ? "Remove the demo pack?" : "Retirer le pack de démo ?",
        message: en
          ? "Its activities, lessons and recordings are removed, with any answers you gave in them. Your own work stays."
          : "Ses activités, leçons et enregistrements sont retirés, avec les réponses données dedans. Votre propre travail reste.",
        confirmLabel: en ? "Remove" : "Retirer",
        cancelLabel: en ? "Cancel" : "Annuler",
        destructive: true,
      });
      if (!yes) return;
    }
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/starter-pack", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setState(data);
      setMessage(
        action === "install"
          ? en ? "The demo pack is in Activités & révision." : "Le pack de démo est dans Activités & révision."
          : en ? "The demo pack was removed." : "Le pack de démo a été retiré.",
      );
    } catch (error) {
      setMessage(error instanceof Error && error.message ? error.message : en ? "That did not work." : "Cela n’a pas fonctionné.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <SettingsPanel
      icon={<DemoIcon size={iconSize.md} />}
      title={en ? "Demo pack" : "Pack de démo"}
      meta={
        en
          ? `${state.activities} ready activities, grammar lessons, a reading lesson, a TCF series and a Daily French scene, all marked « Démo ». No AI needed.`
          : `${state.activities} activités prêtes, des leçons de grammaire, une leçon de lecture, une série TCF et une scène Daily French, toutes marquées « Démo ». Sans IA.`
      }
    >
      <SettingRow
        icon={<PremiumVoiceIcon size={iconSize.md} />}
        label={en ? "Premium voices" : "Voix premium"}
        meta={
          en
            ? `${state.premiumVoice} listening and speaking activities were recorded with ElevenLabs voices: they say « Voix premium ». Playing them uses no credits.`
            : `${state.premiumVoice} activités d’écoute et d’oral ont été enregistrées avec des voix ElevenLabs : elles portent « Voix premium ». Les écouter ne coûte aucun crédit.`
        }
        control={
          state.installed ? (
            <ControlButton size="row" variant="secondary" icon={<DeleteIcon size={iconSize.md} />} disabled={busy} onClick={() => void run("remove")} data-starter-remove>
              {en ? "Remove the pack" : "Retirer le pack"}
            </ControlButton>
          ) : (
            <ControlButton size="row" variant="primary" icon={<AddIcon size={iconSize.md} />} disabled={busy} onClick={() => void run("install")} data-starter-install>
              {en ? "Add the pack" : "Ajouter le pack"}
            </ControlButton>
          )
        }
      />
      {message && <SettingNote role="status">{message}</SettingNote>}
      {confirmDialog}
    </SettingsPanel>
  );
}
