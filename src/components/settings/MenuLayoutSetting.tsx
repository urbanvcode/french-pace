"use client";

import { useEffect, useState } from "react";
import Tabs from "@/components/ui/Tabs";
import {
  readMenuCompact,
  readShelfSide,
  saveMenuCompact,
  saveShelfSide,
  subscribeMenuLayout,
  type ShelfSide,
} from "@/lib/menu-layout";
import s from "./MenuLayoutSetting.module.css";

type MenuForm = "full" | "compact";

/** The full or the compact menu, and the side of the window's foot the row of marks sits on. */
export default function MenuLayoutSetting({ en }: { en: boolean }) {
  const [menu, setMenu] = useState<MenuForm>("full");
  const [side, setSide] = useState<ShelfSide>("left");
  useEffect(() => {
    const read = () => {
      setMenu(readMenuCompact() ? "compact" : "full");
      setSide(readShelfSide());
    };
    read();
    return subscribeMenuLayout(read);
  }, []);
  const menuLabel = en ? "Menu" : "Menu";
  const sideLabel = en ? "Buttons at the bottom" : "Boutons en bas";
  return (
    <section className="panel settings-option-section" data-menu-layout-setting>
      <h3>{en ? "Menu and buttons" : "Menu et boutons"}</h3>
      <p className="small muted">
        {en
          ? "On a computer. A phone keeps its drawer and its strip at the top."
          : "Sur un ordinateur. Un téléphone garde son volet et sa bande en haut."}
      </p>
      <div className={s.choice}>
        <span className={s.label}>{menuLabel}</span>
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
        <span className={s.hint}>
          {en
            ? "Compact is one circle in the corner, and the page takes the whole window. A small window always uses it."
            : "Compact : un seul cercle dans le coin, et la page occupe toute la fenêtre. Une petite fenêtre l’utilise toujours."}
        </span>
      </div>
      <div className={s.choice}>
        <span className={s.label}>{sideLabel}</span>
        <Tabs
          label={sideLabel}
          value={side}
          onChange={(next: ShelfSide) => {
            setSide(next);
            saveShelfSide(next);
          }}
          items={[
            { id: "left", label: en ? "Left" : "Gauche" },
            { id: "center", label: en ? "Centre" : "Centre" },
            { id: "right", label: en ? "Right" : "Droite" },
          ]}
        />
        <span className={s.hint}>
          {en
            ? "The tutor, jobs, sound, notifications, messages and profile."
            : "Le tuteur, les travaux, le son, les notifications, les messages et le profil."}
        </span>
      </div>
    </section>
  );
}
