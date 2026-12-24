// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { CSSProperties } from "react";
import { skillColors } from "@/lib/skill-appearance";
import type { ScriptArea } from "@/lib/spoken-script/choice";
import ControlButton from "@/components/ui/ControlButton";
import Surface from "@/components/ui/Surface";
import { ConfirmIcon, DialogueIcon, iconSize } from "@/components/ui/icons";
import { useScriptWriter } from "@/lib/spoken-script/use-script-writer";
import { useAIProvider } from "@/lib/use-ai-provider";
import s from "./ScriptWriterNotice.module.css";

const md = { size: iconSize.md, "aria-hidden": true } as const;

/** Said once, on the first listening or speaking activity: who writes the dialogues, what it took in our tests, and the choice. */
export default function ScriptWriterNotice({ skill }: { skill: Exclude<ScriptArea, "plan"> }) {
  const { provider } = useAIProvider(), { state, busy, choose } = useScriptWriter(provider === "codex-cli");
  if (!state || state.told) return null;
  return (
    <Surface as="section" padding="regular" className={`${s.notice} motion-enter`} aria-label="Qui écrit vos dialogues" style={{ "--tone": skillColors[skill] } as CSSProperties} data-script-writer-notice>
      <i><DialogueIcon size={iconSize.lg} aria-hidden="true" /></i>
      <div>
        <h2>Des dialogues plus naturels, écrits par Astra</h2>
        <p>C’est le modèle le plus naturel dans nos essais. Une semaine de scripts a pris environ 1 % de la limite hebdomadaire de Codex, avec un abonnement Plus. Votre usage peut être différent. Vous pourrez changer dans Réglages, IA.</p>
      </div>
      <footer>
        <ControlButton size="row" variant="secondary" disabled={busy} icon={<DialogueIcon {...md} />} onClick={() => void choose({ listening: "luna", speaking: "luna" })}>Utiliser Luna</ControlButton>
        <ControlButton size="row" variant="primary" disabled={busy} icon={<ConfirmIcon {...md} />} onClick={() => void choose({ listening: "astra", speaking: "astra" })}>Garder Astra</ControlButton>
      </footer>
    </Surface>
  );
}
