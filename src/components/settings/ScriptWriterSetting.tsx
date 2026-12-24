// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import SettingsPanel, { SettingNote, SettingRow } from "@/components/ui/SettingsPanel";
import Tabs from "@/components/ui/Tabs";
import { DialogueIcon, iconSize } from "@/components/ui/icons";
import { LEAST_WEEK_LEFT, type WriterState } from "@/lib/spoken-script/choice";
import { useScriptWriter } from "@/lib/spoken-script/use-script-writer";
import { useAIProvider } from "@/lib/use-ai-provider";

const WHY: Record<NonNullable<WriterState["last"]>["reason"], [string, string]> = {
  cap: ["The last dialogue was written by Luna: Astra had reached its limit for the week.", "Le dernier dialogue a été écrit par Luna : Astra avait atteint sa limite de la semaine."],
  allowance: [`The last dialogue was written by Luna: less than ${LEAST_WEEK_LEFT}% of your weekly Codex allowance was left.`, `Le dernier dialogue a été écrit par Luna : il restait moins de ${LEAST_WEEK_LEFT} % de votre limite Codex de la semaine.`],
  refused: ["The last dialogue was written by Luna: Astra did not answer. Your Codex plan may not include it.", "Le dernier dialogue a été écrit par Luna : Astra n’a pas répondu. Votre abonnement Codex ne le comprend peut-être pas."],
};

/** Who writes what people say in the listening activities. Only a Codex connection has the choice. */
export default function ScriptWriterSetting({ en }: { en: boolean }) {
  const { provider } = useAIProvider(), on = provider === "codex-cli", { state, busy, failed, choose } = useScriptWriter(on);
  if (!on) return null;
  const say = (english: string, french: string) => (en ? english : french);
  return (
    <SettingsPanel icon={<DialogueIcon size={iconSize.md} />} title={say("Writing the dialogues", "Écriture des dialogues")} meta={say("What people say in your listening activities. The questions and the checks stay with Luna.", "Ce que disent les gens dans vos écoutes. Les questions et les vérifications restent à Luna.")} data-script-writer>
      <SettingRow
        label={say("Model", "Modèle")}
        meta={state?.writer === "luna" ? say("Luna: a little faster, less natural in our tests.", "Luna : un peu plus rapide, moins naturel dans nos essais.") : say("Astra: the most natural in our tests. A week of scripts took about 1% of the weekly limit on a Plus plan; yours may differ.", "Astra : le plus naturel dans nos essais. Une semaine de scripts a pris environ 1 % de la limite hebdomadaire, avec un abonnement Plus ; votre usage peut être différent.")}
        control={<Tabs label={say("Writing the dialogues", "Écriture des dialogues")} value={state?.writer ?? "astra"} onChange={(next) => void choose(next)} items={[{ id: "astra", label: say("Astra (recommended)", "Astra (recommandé)"), disabled: busy || !state }, { id: "luna", label: "Luna", disabled: busy || !state }]} />}
      />
      {state?.writer === "astra" && <SettingRow label={say("Astra this week", "Astra cette semaine")} meta={say("Past that, Luna writes until the week moves on.", "Au-delà, Luna écrit en attendant.")} control={<b data-astra-used>{state.used} / {state.cap}</b>} />}
      {state?.last && <SettingNote role="status">{say(...WHY[state.last.reason])}</SettingNote>}
      {failed && <SettingNote role="alert">{say("This choice could not be read or saved.", "Ce choix n’a pas pu être lu ou enregistré.")}</SettingNote>}
    </SettingsPanel>
  );
}
