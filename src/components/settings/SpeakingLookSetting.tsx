// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useLooks, type Look } from "@/components/flashcards/speaking/Looks";
import SettingsPanel, { SettingRow } from "@/components/ui/SettingsPanel";
import Tabs from "@/components/ui/Tabs";
import { RecordIcon, iconSize } from "@/components/ui/icons";

/** How a speaking activity shows its two long steps: the same choice as « Affichage » in the activity. */
export default function SpeakingLookSetting({ en }: { en: boolean }) {
  const { looks, set } = useLooks();
  const items = [{ id: "prompter", label: en ? "Prompter" : "Prompteur" }, { id: "duo", label: en ? "Two sides" : "Deux côtés" }] as const;
  const rows = [
    { id: "learn", label: "Apprendre", meta: en ? "One line at a time across the width, or the conversation on the left and your answer on the right." : "Une réplique à la fois sur toute la largeur, ou la conversation à gauche et votre réponse à droite." },
    { id: "repeat", label: "Répéter", meta: en ? "Large lines that scroll with the voices, or the whole script beside the current line." : "De grandes lignes qui défilent au rythme des voix, ou tout le script à côté de la réplique." },
  ] as const;
  return (
    <SettingsPanel icon={<RecordIcon size={iconSize.md} />} title={en ? "Speaking activities" : "Activités orales"} meta={en ? "Kept on this device, for all of them. You can also change it inside an activity." : "Gardé sur cet appareil, pour toutes. Vous pouvez aussi le changer dans une activité."} data-speaking-look-setting>
      {rows.map(({ id, label, meta }) => <SettingRow key={id} label={label} meta={meta} control={<Tabs label={label} value={looks[id]} onChange={(next: Look) => set(id, next)} items={[...items]} />} />)}
    </SettingsPanel>
  );
}
