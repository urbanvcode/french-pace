"use client";

import { useEffect, useState } from "react";
import { SettingRow } from "@/components/ui/SettingsPanel";
import Tabs from "@/components/ui/Tabs";
import { readMarkLook, saveMarkLook, subscribeMarkLook, type MarkLookName } from "@/lib/mark-look";

const TITLE = "Animations de la file, du son et du tuteur";

/**
 * The look of the job, sound and tutor marks (U.8): the colourful set, or the ring and bars. It
 * lives in the queue's Réglages, in its panel and in the app's Réglages, and the shelf's marks
 * read it as soon as it changes, in this tab and in the others.
 */
export default function MarkLookSetting() {
  const [look, setLook] = useState<MarkLookName>("lottie");
  useEffect(() => {
    setLook(readMarkLook());
    return subscribeMarkLook(setLook);
  }, []);
  return (
    <SettingRow
      data-mark-look-setting
      label={TITLE}
      meta="Sur cet appareil."
      info="Les deux restent immobiles quand rien ne se passe, et s’arrêtent si vous réduisez les animations."
      control={
        <Tabs
          label={TITLE}
          value={look}
          onChange={(next: MarkLookName) => {
            setLook(next);
            saveMarkLook(next);
          }}
          items={[
            { id: "lottie", label: "Colorées" },
            { id: "drawn", label: "Anneau et barres" },
          ]}
        />
      }
    />
  );
}
