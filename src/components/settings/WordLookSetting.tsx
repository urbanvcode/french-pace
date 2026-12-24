// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import SettingsPanel, { SettingRow } from "@/components/ui/SettingsPanel";
import Tabs from "@/components/ui/Tabs";
import { DictionaryIcon, iconSize } from "@/components/ui/icons";
import { CardLookChoice } from "@/components/vocabulary/words/CardLooks";
import { setWordLooks, useWordLooks, type WordView } from "@/lib/word-looks";

/** How words are shown everywhere: the word card's layout, the view of a list, the small card. */
export default function WordLookSetting({ en }: { en: boolean }) {
  const { view, mini } = useWordLooks();
  const list = en ? "Word lists" : "Listes de mots", small = en ? "Small card" : "Petite carte";
  return (
    <SettingsPanel icon={<DictionaryIcon size={iconSize.md} />} title={en ? "Word cards" : "Fiches de mots"} meta={en ? "Kept on this device, in every place a word opens." : "Gardé sur cet appareil, partout où un mot s’ouvre."} data-word-look-setting>
      <CardLookChoice />
      <SettingRow label={list} meta={en ? "In the dictionary, a series or a list." : "Dans le dictionnaire, une série ou une liste."} control={<Tabs label={list} value={view} onChange={(next: WordView) => setWordLooks({ view: next })} items={[{ id: "cards", label: en ? "Cards" : "Cartes" }, { id: "book", label: en ? "Book" : "Livre" }, { id: "table", label: en ? "Table" : "Tableau" }]} />} />
      <SettingRow label={small} control={<Tabs label={small} value={String(mini) as "1" | "2"} onChange={(next: "1" | "2") => setWordLooks({ mini: next === "2" ? 2 : 1 })} items={[{ id: "1", label: en ? "Plain" : "Claire" }, { id: "2", label: en ? "Pink" : "Fond rose" }]} />} />
    </SettingsPanel>
  );
}
