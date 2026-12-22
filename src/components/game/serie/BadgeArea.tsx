// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type CSSProperties } from "react";
import Tabs from "@/components/ui/Tabs";
import { AllCategoriesIcon, CardsIcon, iconSize } from "@/components/ui/icons";
import type { GameOverview } from "@/lib/server/game-progress";
import { earned, wonBadges } from "./badge-parts";
import BadgeStory from "./BadgeStory";
import BadgeWall from "./BadgeWall";
import s from "./MaSerie.module.css";

type View = "story" | "wall";

/** The badges, two ways: one badge's story across the page (the default), or all of them on a wall. It always opens on the story. */
export default function BadgeArea({ data }: { data: GameOverview }) {
  const [view, setView] = useState<View>("story");
  const all = wonBadges(data);
  const won = earned(all).length;
  return (
    <section className={`${s.card} ${s.badgesCard} motion-enter`} aria-label="Vos badges" style={{ "--motion-order": 3 } as CSSProperties}>
      <header className={s.shelfHead}>
        <h2>
          {won} badge{won > 1 ? "s" : ""} <small>sur {all.length}</small>
        </h2>
        <Tabs<View>
          size="row"
          label="Comment les voir"
          value={view}
          onChange={setView}
          items={[
            { id: "story", label: "L’histoire", tooltip: "Un badge et ses cinq étapes", icon: <CardsIcon size={iconSize.md} aria-hidden="true" /> },
            { id: "wall", label: "Le mur", tooltip: "Tous les badges ensemble", icon: <AllCategoriesIcon size={iconSize.md} aria-hidden="true" /> },
          ]}
        />
      </header>
      {view === "story" ? <BadgeStory data={data} /> : <BadgeWall data={data} />}
    </section>
  );
}
