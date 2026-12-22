// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState } from "react";
import Chip from "@/components/ui/Chip";
import PageWash from "@/components/ui/PageWash";
import Tabs from "@/components/ui/Tabs";
import { AllActivitiesIcon, GridViewIcon, MenuCompactIcon, MenuFullIcon, MoreIcon, TutorNavIcon, iconSize } from "@/components/ui/icons";
import HelpHome from "@/components/help/HelpHome";
import { useHelpLang } from "@/components/help/help-lang";
import Rangee from "./Rangee";
import Menu, { useMenuKind, type MenuKind } from "./Menu";
import type { Layout, Look, Work } from "./partage";
import type { Sound } from "./Son";
import s from "./page.module.css";

/*
 * A sample, not the app: the new Aide with its rooms, guides and legal pages, the guided tour, the
 * welcome and the row at the foot, joined as they will be. Nothing here changes a real setting.
 */

export default function AideSample() {
  const [work, setWork] = useState<Work>("working");
  const [chosen, setChosen] = useState<MenuKind>("full");
  const [menuOpen, setMenuOpen] = useState(false);
  const [look, setLook] = useState<Look>({ theme: "light", sounds: true });
  const menu = useMenuKind(chosen);
  const [layout, setLayout] = useState<Layout>("capsule");
  const [sound, setSound] = useState<Sound>("playing");
  const [many, setMany] = useState(false);
  const [lang, setLang] = useHelpLang();
  const x = (fr: string, en: string) => (lang === "fr" ? fr : en);
  const home = () => window.scrollTo({ top: 0 });
  return (
    <div className={s.beside} data-menu={menu} data-menu-open={(menu === "rail" && menuOpen) || undefined}>
    <div className={s.page} lang={lang}>
      <Menu key={menu} kind={menu} lang={lang} onOpen={setMenuOpen} />
      <PageWash />
      <div className={s.states} data-sample-states>
        <Tabs<MenuKind>
          size="row"
          label={x("Le menu", "The menu")}
          value={chosen}
          onChange={setChosen}
          items={[
            { id: "full", label: x("Menu complet", "Full menu"), icon: <MenuFullIcon size={iconSize.md} aria-hidden="true" /> },
            { id: "grid", label: x("Menu grille", "Grid menu"), icon: <GridViewIcon size={iconSize.md} aria-hidden="true" /> },
            { id: "rail", label: x("Menu rail", "Rail menu"), icon: <MenuCompactIcon size={iconSize.md} aria-hidden="true" /> },
          ]}
        />
        <Tabs<Layout>
          size="row"
          label={x("La rangée du bas", "The bottom row")}
          value={layout}
          onChange={setLayout}
          items={[
            { id: "capsule", label: x("1 · La capsule", "1 · The capsule"), icon: <MoreIcon size={iconSize.md} aria-hidden="true" /> },
            { id: "centre", label: x("2 · Un seul bouton", "2 · One button"), icon: <AllActivitiesIcon size={iconSize.md} aria-hidden="true" /> },
            { id: "bar", label: x("3 · La barre", "3 · The bar"), icon: <TutorNavIcon size={iconSize.md} aria-hidden="true" /> },
          ]}
        />
        <Chip selected={sound === "playing" || sound === "paused"} onClick={() => setSound(sound === "playing" || sound === "paused" ? "off" : "playing")}>
          {x("Un son joue", "Sound plays")}
        </Chip>
        <Chip selected={sound === "recording"} onClick={() => setSound(sound === "recording" ? "off" : "recording")}>
          {x("Vous enregistrez", "You record")}
        </Chip>
        <Chip selected={work === "working"} onClick={() => setWork(work === "working" ? "idle" : "working")}>
          {x("Une activité se prépare", "An activity being made")}
        </Chip>
        <Chip selected={work === "failed"} onClick={() => setWork(work === "failed" ? "idle" : "failed")}>
          {x("Une préparation échoue", "A job fails")}
        </Chip>
        <Chip selected={many} onClick={() => setMany(!many)}>
          {x("Une journée très chargée", "A very busy day")}
        </Chip>
        <Chip
          onClick={() => {
            localStorage.removeItem("frenchprep:aide-film");
            window.location.reload();
          }}
        >
          {x("Film pas encore vu", "Film not seen yet")}
        </Chip>
      </div>
      <HelpHome />
      <Rangee
        lang={lang}
        layout={layout}
        setLayout={setLayout}
        look={look}
        setLook={setLook}
        many={many}
        menu={menu}
        setMenu={setChosen}
        menuOpen={menu === "rail" && menuOpen}
        sound={sound}
        setSound={setSound}
        work={work}
        setWork={setWork}
        onHelp={() => {
          home();
        }}
      />
    </div>
    </div>
  );
}
