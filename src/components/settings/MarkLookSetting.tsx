// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import { SettingRow } from "@/components/ui/SettingsPanel";
import Tabs from "@/components/ui/Tabs";
import { readMarkLook, saveMarkLook, subscribeMarkLook, type MarkLookName } from "@/lib/mark-look";


/**
 * How the skills' emblems are drawn on their pages: the colourful set, or plain lines. Read as soon
 * as it changes, in this tab and in the others. (The row's own marks have one look since 23 Dec 2026.)
 */
export default function MarkLookSetting({ en = false }: { en?: boolean }) {
  const TITLE = en ? "Skill emblems" : "Emblèmes des compétences";
  const [look, setLook] = useState<MarkLookName>("lottie");
  useEffect(() => {
    setLook(readMarkLook());
    return subscribeMarkLook(setLook);
  }, []);
  return (
    <SettingRow
      data-mark-look-setting
      label={TITLE}
      meta={en ? "On this device." : "Sur cet appareil."}
      info={
        en
          ? "Both stay still when nothing happens, and stop if you reduce motion."
          : "Les deux restent immobiles quand rien ne se passe, et s’arrêtent si vous réduisez les animations."
      }
      control={
        <Tabs
          label={TITLE}
          value={look}
          onChange={(next: MarkLookName) => {
            setLook(next);
            saveMarkLook(next);
          }}
          items={[
            { id: "lottie", label: en ? "Colourful" : "Colorés" },
            { id: "drawn", label: en ? "Plain lines" : "En traits simples" },
          ]}
        />
      }
    />
  );
}
