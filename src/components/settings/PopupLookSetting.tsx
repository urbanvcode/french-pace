// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import ControlButton from "@/components/ui/ControlButton";
import Dialog from "@/components/ui/Dialog";
import SettingsPanel, { SettingRow } from "@/components/ui/SettingsPanel";
import Tabs from "@/components/ui/Tabs";
import { PlayIcon, ScreenIcon, iconSize } from "@/components/ui/icons";
import { readPopupLook, savePopupLook, type PopupLook } from "@/lib/popup-look";

/** How popups open, with a button to see one. */
export default function PopupLookSetting({ en }: { en: boolean }) {
  const [look, setLook] = useState<PopupLook>("band"), [open, setOpen] = useState(false);
  useEffect(() => setLook(readPopupLook()), []);
  const label = en ? "How they open" : "Leur ouverture";
  return (
    <SettingsPanel icon={<ScreenIcon size={iconSize.md} />} title={en ? "Popups" : "Fenêtres"} meta={en ? "What opens over a page: a preparation, a question, a choice." : "Ce qui s’ouvre par-dessus une page : une préparation, une question, un choix."} data-popup-look-setting>
      <SettingRow
        label={label}
        meta={en ? "A band from the foot of the screen, a window in the middle, or no box at all. On this device." : "Une bande qui monte du bas, une fenêtre au milieu, ou sans cadre du tout. Sur cet appareil."}
        control={
          <Tabs
            label={label}
            value={look}
            onChange={(next: PopupLook) => { setLook(next); savePopupLook(next); }}
            items={[
              { id: "band", label: en ? "The band" : "La bande" },
              { id: "window", label: en ? "The window" : "La fenêtre" },
              { id: "open", label: en ? "No box" : "Sans cadre" },
            ]}
          />
        }
      />
      <SettingRow
        label={en ? "See it" : "La voir"}
        meta={en ? "An example. « Réduire » puts it aside, beside the row at the foot." : "Un exemple. « Réduire » la met de côté, près de la rangée du bas."}
        control={<ControlButton icon={<PlayIcon size={iconSize.md} aria-hidden="true" />} onClick={() => setOpen(true)}>{en ? "Try it" : "Essayer"}</ControlButton>}
      />
      <Dialog open={open} onClose={() => setOpen(false)} closeButton title={en ? "This is how it opens" : "Elle s’ouvre comme ça"} description={en ? "Every popup of the app follows this choice." : "Toutes les fenêtres de l’application suivent ce choix."}>
        <p>{en ? "Put it aside with « Réduire »: it waits at the foot of the page, as you left it." : "Mettez-la de côté avec « Réduire » : elle attend en bas de la page, comme vous l’avez laissée."}</p>
      </Dialog>
    </SettingsPanel>
  );
}
