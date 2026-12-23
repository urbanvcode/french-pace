// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import ControlButton from "@/components/ui/ControlButton";
import SettingsPanel, { SettingRow } from "@/components/ui/SettingsPanel";
import Tabs from "@/components/ui/Tabs";
import { PlayIcon, StreakIcon, iconSize } from "@/components/ui/icons";
import { WON_TRY_EVENT, readWonLook, saveWonLook, type WonLook } from "@/lib/won-look";

/** How a badge, a stamp or a day of the streak arrives, with a button to see it. */
export default function WonLookSetting({ en }: { en: boolean }) {
  const [look, setLook] = useState<WonLook>("band");
  useEffect(() => setLook(readWonLook()), []);
  const label = en ? "How they arrive" : "Leur arrivée";
  return (
    <SettingsPanel icon={<StreakIcon size={iconSize.md} />} title={en ? "Badges and stamps" : "Badges et timbres"} meta={en ? "The moment you win one, or your day counts." : "Le moment où vous en gagnez un, ou où votre jour compte."} data-won-look-setting>
      <SettingRow
        label={label}
        meta={
          en
            ? "A band over the page, the badge’s stages passing by, or its place on the wall. On this device."
            : "Un bandeau sur la page, les étapes du badge qui défilent, ou sa place sur le mur. Sur cet appareil."
        }
        control={
          <Tabs
            label={label}
            value={look}
            onChange={(next: WonLook) => {
              setLook(next);
              saveWonLook(next);
            }}
            items={[
              { id: "band", label: en ? "The band" : "Le bandeau" },
              { id: "travel", label: en ? "The journey" : "Le voyage" },
              { id: "wall", label: en ? "The wall" : "Le mur" },
            ]}
          />
        }
      />
      <SettingRow
        label={en ? "See it" : "Le voir"}
        meta={en ? "An example: nothing is counted." : "Un exemple : rien n’est compté."}
        control={<ControlButton icon={<PlayIcon size={iconSize.md} aria-hidden="true" />} onClick={() => window.dispatchEvent(new Event(WON_TRY_EVENT))}>{en ? "Try it" : "Essayer"}</ControlButton>}
      />
    </SettingsPanel>
  );
}
