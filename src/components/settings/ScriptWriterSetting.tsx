// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState } from "react";
import ControlButton from "@/components/ui/ControlButton";
import SettingsPanel, { SettingNote, SettingRow } from "@/components/ui/SettingsPanel";
import Slider from "@/components/ui/Slider";
import Tabs from "@/components/ui/Tabs";
import { DialogueIcon, RestartIcon, iconSize } from "@/components/ui/icons";
import { CAP_RANGE, KEEP_RANGE, RECOMMENDED, SCRIPT_AREAS, isRecommended, type ScriptArea, type WriterState } from "@/lib/spoken-script/choice";
import { useScriptWriter } from "@/lib/spoken-script/use-script-writer";
import { useAIProvider } from "@/lib/use-ai-provider";

const WHY: Record<NonNullable<WriterState["last"]>["reason"], [string, string]> = {
  cap: ["The last dialogue was written by Luna: Astra had reached your limit for the week.", "Le dernier dialogue a été écrit par Luna : Astra avait atteint votre limite de la semaine."],
  allowance: ["The last dialogue was written by Luna: your weekly Codex allowance had reached the share you keep.", "Le dernier dialogue a été écrit par Luna : votre limite Codex de la semaine avait atteint la part que vous gardez."],
  refused: ["The last dialogue was written by Luna: Astra did not answer. Your Codex plan may not include it.", "Le dernier dialogue a été écrit par Luna : Astra n’a pas répondu. Votre abonnement Codex ne le comprend peut-être pas."],
};

/** Who writes what people say, and how much of the learner's Codex allowance it may use. Our choices come first, and one press brings them back. */
export default function ScriptWriterSetting({ en }: { en: boolean }) {
  const { provider } = useAIProvider(), on = provider === "codex-cli", { state, busy, failed, choose } = useScriptWriter(on);
  // What a slider shows while it is held, before it is saved.
  const [held, setHeld] = useState<{ cap?: number; keep?: number }>({});
  if (!on) return null;
  const say = (english: string, french: string) => (en ? english : french);
  const settings = { ...(state?.settings ?? RECOMMENDED), ...held }, off = busy || !state, astra = SCRIPT_AREAS.some((area) => settings[area] === "astra");
  const save = async (change: Parameters<typeof choose>[0]) => { await choose(change); setHeld({}); };
  const areas: { id: ScriptArea; label: string; meta: string }[] = [
    { id: "plan", label: say("Programme", "Parcours"), meta: say("The days of your programme: what happens, the document, the task, the expressions.", "Les jours de votre parcours : ce qui se passe, le document, la tâche, les expressions.") },
    { id: "grammar", label: say("Grammar lessons", "Leçons de grammaire"), meta: say("The explanation and the exercises, written once. New scenes come from Luna.", "L’explication et les exercices, écrits une seule fois. Les nouvelles scènes viennent de Luna.") },
    { id: "listening", label: say("Listening", "Écoutes"), meta: say("What people say in the audio.", "Ce que disent les gens dans l’audio.") },
    { id: "speaking", label: say("Speaking", "Oral"), meta: say("The other person’s lines and your model answers.", "Les répliques de l’autre et vos réponses modèles.") },
    { id: "reading", label: say("Reading", "Lectures"), meta: say("The texts you read. Their questions stay with Luna.", "Les textes à lire. Leurs questions restent avec Luna.") },
    { id: "writing", label: say("Writing", "Écrit"), meta: say("The messages and texts you read, and the model answers. Never your corrections.", "Les messages et les textes à lire, et les exemples de réponse. Jamais vos corrections.") },
  ];
  return (
    <SettingsPanel
      icon={<DialogueIcon size={iconSize.md} />}
      title={say("Dialogues and texts", "Dialogues et textes")}
      meta={say("For your plan, your own activities and the lessons you create. Astra was the most natural in our tests; exercises, questions and checks stay with Luna.", "Pour votre parcours, vos activités et les leçons que vous créez. Astra est le plus naturel dans nos essais ; exercices, questions et vérifications restent à Luna.")}
      actions={state && !isRecommended(state.settings) ? <ControlButton size="row" variant="secondary" disabled={busy} icon={<RestartIcon size={iconSize.md} aria-hidden="true" />} onClick={() => void save(RECOMMENDED)}>{say("Recommended settings", "Réglages conseillés")}</ControlButton> : undefined}
      data-script-writer
    >
      {areas.map(({ id, label, meta }) => (
        <SettingRow key={id} label={label} meta={meta} control={<Tabs label={label} value={settings[id]} onChange={(next) => void save({ [id]: next })} items={(["astra", "luna"] as const).map((writer) => ({ id: writer, label: `${writer === "astra" ? "Astra" : "Luna"}${RECOMMENDED[id] === writer ? say(" (recommended)", " (recommandé)") : ""}`, disabled: off }))} />} />
      ))}
      {astra && (
        <>
          <SettingRow label={say("Astra this week", "Astra cette semaine")} meta={say("A week of scripts took about 1% of the weekly limit on a Plus plan; yours may differ.", "Une semaine de scripts a pris environ 1 % de la limite hebdomadaire, avec un abonnement Plus ; votre usage peut être différent.")} control={<b data-astra-used>{state?.used ?? 0} / {settings.cap}</b>} />
          <Slider label={say(`Astra requests a week at most (recommended: ${RECOMMENDED.cap})`, `Requêtes Astra par semaine au plus (conseillé : ${RECOMMENDED.cap})`)} min={CAP_RANGE.min} max={CAP_RANGE.max} step={CAP_RANGE.step} value={settings.cap} disabled={off} valueLabel={String(settings.cap)} startLabel={String(CAP_RANGE.min)} endLabel={String(CAP_RANGE.max)} onChange={(cap) => setHeld((now) => ({ ...now, cap }))} onCommit={(cap) => void save({ cap })} />
          <Slider label={say(`Share of my Codex week to keep for the rest (recommended: ${RECOMMENDED.keep}%)`, `Part de ma semaine Codex à garder pour le reste (conseillé : ${RECOMMENDED.keep} %)`)} min={KEEP_RANGE.min} max={KEEP_RANGE.max} step={KEEP_RANGE.step} value={settings.keep} disabled={off} valueLabel={`${settings.keep} %`} startLabel="0 %" endLabel={`${KEEP_RANGE.max} %`} onChange={(keep) => setHeld((now) => ({ ...now, keep }))} onCommit={(keep) => void save({ keep })} />
          <SettingNote>{say("Past either limit, Luna writes in the meantime: an activity never waits for Astra.", "Au-delà d’une de ces limites, Luna écrit en attendant : une activité n’attend jamais Astra.")}</SettingNote>
        </>
      )}
      {state?.last && astra && <SettingNote role="status">{say(...WHY[state.last.reason])}</SettingNote>}
      {failed && <SettingNote role="alert">{say("This choice could not be read or saved.", "Ce choix n’a pas pu être lu ou enregistré.")}</SettingNote>}
    </SettingsPanel>
  );
}
