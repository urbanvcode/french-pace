// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { ListIcon, iconSize } from "@/components/ui/icons";

import { useEffect, useState } from "react";
import MarkLookSetting from "./MarkLookSetting";
import SettingsPanel, { SettingRow } from "@/components/ui/SettingsPanel";
import Tabs from "@/components/ui/Tabs";
import {
  readShelfSide,
  saveShelfSide,
  subscribeMenuLayout,
  type ShelfSide,
} from "@/lib/menu-layout";
import { MenuChoice, RowChoice } from "@/components/shelf/YouWindow";
import { readIconLook, saveIconLook, type IconLook } from "@/lib/icon-look";

/** Which menu, how the row looks, and the side of the window's foot the row of marks sits on. */
export default function MenuLayoutSetting({ en }: { en: boolean }) {
  const [side, setSide] = useState<ShelfSide>("left");
  const [iconLook, setIconLook] = useState<IconLook>("white");
  useEffect(() => setIconLook(readIconLook()), []);
  useEffect(() => {
    const read = () => {
      setSide(readShelfSide());
    };
    read();
    return subscribeMenuLayout(read);
  }, []);
  const menuLabel = "Menu";
  const sideLabel = en ? "Buttons at the bottom" : "Boutons en bas";
  const iconLabel = en ? "Round buttons" : "Boutons ronds";
  return (
    <SettingsPanel
      icon={<ListIcon size={iconSize.md} />}
      title={en ? "Menu and buttons" : "Menu et boutons"}
      meta={
        en
          ? "On a computer. A phone always has the grid, and the row in the middle."
          : "Sur un ordinateur. Un téléphone a toujours la grille, et la rangée au milieu."
      }
      data-menu-layout-setting
    >
      <SettingRow
        label={menuLabel}
        meta={en ? "Always there, a grid from one circle, or a slim rail." : "Toujours là, une grille depuis un cercle, ou un rail mince."}
        info={en ? "A small window folds the full menu to its circle." : "Une petite fenêtre replie le menu complet en cercle."}
        control={<MenuChoice label={menuLabel} names={en ? ["Full", "Grid", "Rail"] : undefined} />}
      />
      <SettingRow
        label={en ? "The bottom row" : "La rangée du bas"}
        meta={en ? "A capsule of marks, one button that unfolds, or a bar in words." : "Une capsule de marques, un seul bouton qui se déplie, ou une barre en mots."}
        control={<RowChoice label={en ? "The bottom row" : "La rangée du bas"} names={en ? ["Capsule", "One button", "Bar"] : undefined} />}
      />
      <SettingRow
        label={sideLabel}
        meta={
          en
            ? "The tutor, jobs, sound, notifications, messages and profile."
            : "Le tuteur, les travaux, le son, les notifications, les messages et le profil."
        }
        control={
          <Tabs
            label={sideLabel}
            value={side}
            onChange={(next: ShelfSide) => {
              setSide(next);
              saveShelfSide(next);
            }}
            items={[
              { id: "left", label: en ? "Left" : "Gauche" },
              { id: "center", label: "Centre" },
              { id: "right", label: en ? "Right" : "Droite" },
            ]}
          />
        }
      />
      <SettingRow
        label={iconLabel}
        meta={
          en
            ? "White: a white circle, the icon in colour. Circle: a soft coloured circle, as in the compact menu."
            : "Blanc : un cercle blanc, l’icône en couleur. Cercle : un cercle doux de couleur, comme dans le menu compact."
        }
        control={
          <Tabs
            label={iconLabel}
            value={iconLook}
            onChange={(next: IconLook) => {
              setIconLook(next);
              saveIconLook(next);
            }}
            items={[
              { id: "white", label: en ? "White" : "Blanc" },
              { id: "tinted", label: en ? "Circle" : "Cercle" },
            ]}
          />
        }
        data-icon-look-setting
      />
      <MarkLookSetting en={en} />
    </SettingsPanel>
  );
}
