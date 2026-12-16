// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { ListIcon, iconSize } from "@/components/ui/icons";

import { useEffect, useState } from "react";
import SettingsPanel, { SettingRow } from "@/components/ui/SettingsPanel";
import Tabs from "@/components/ui/Tabs";
import {
  readMenuCompact,
  readShelfSide,
  saveMenuCompact,
  saveShelfSide,
  subscribeMenuLayout,
  type ShelfSide,
} from "@/lib/menu-layout";
import { readIconLook, saveIconLook, type IconLook } from "@/lib/icon-look";

type MenuForm = "full" | "compact";

/** The full or the compact menu, and the side of the window's foot the row of marks sits on. */
export default function MenuLayoutSetting({ en }: { en: boolean }) {
  const [menu, setMenu] = useState<MenuForm>("full");
  const [side, setSide] = useState<ShelfSide>("left");
  const [iconLook, setIconLook] = useState<IconLook>("white");
  useEffect(() => setIconLook(readIconLook()), []);
  useEffect(() => {
    const read = () => {
      setMenu(readMenuCompact() ? "compact" : "full");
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
          ? "On a computer. A phone keeps its drawer and its strip at the top."
          : "Sur un ordinateur. Un téléphone garde son volet et sa bande en haut."
      }
      data-menu-layout-setting
    >
      <SettingRow
        label={menuLabel}
        meta={en ? "Compact: one circle in the corner." : "Compact : un seul cercle dans le coin."}
        info={
          en
            ? "The page then takes the whole window. A small window always uses it."
            : "La page occupe alors toute la fenêtre. Une petite fenêtre l’utilise toujours."
        }
        control={
          <Tabs
            label={menuLabel}
            value={menu}
            onChange={(next: MenuForm) => {
              setMenu(next);
              saveMenuCompact(next === "compact");
            }}
            items={[
              { id: "full", label: en ? "Full" : "Complet" },
              { id: "compact", label: "Compact" },
            ]}
          />
        }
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
    </SettingsPanel>
  );
}
