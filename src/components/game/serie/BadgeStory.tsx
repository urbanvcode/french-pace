// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type CSSProperties } from "react";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import { AllCategoriesIcon, MilestoneIcon, RatingIcon, iconSize } from "@/components/ui/icons";
import { BADGE_FAMILIES } from "@/lib/badges/catalogue";
import type { GameOverview } from "@/lib/server/game-progress";
import Collections from "./Collections";
import { Picture, Stage, amount, earned, leftFor, lineFor, nearest, wonBadges } from "./badge-parts";
import s from "./MaSerie.module.css";

type Shelf = "near" | "won" | "all";

/**
 * A badge is a story in five drawings, told across the page; those still to win are face down. The
 * one you look at is large, the others wait on each side of it; the badges to choose from are under
 * it. Nothing opens over the page.
 */
export default function BadgeStory({ data }: { data: GameOverview }) {
  const all = wonBadges(data);
  const won = earned(all).sort((a, b) => b.tier - a.tier || b.share - a.share);
  const near = nearest(all);
  const lead = near.find((badge) => badge.tier > 0) ?? near[0] ?? all[0];
  const [shelf, setShelf] = useState<Shelf>("near");
  const [family, setFamily] = useState(BADGE_FAMILIES[0].id);
  const [id, setId] = useState(lead.id);
  const [seen, setSeen] = useState<number | null>(null);
  const badge = all.find((item) => item.id === id) ?? lead;
  const stage = seen ?? Math.max(1, badge.tier);
  const shown = shelf === "near" ? near.slice(0, 10) : shelf === "won" ? won : all.filter((item) => item.family === family);
  return (
    <>
      <div className={s.storySay} aria-live="polite">
        <h2>{badge.name}</h2>
        <p>
          {badge.by}. <b>{lineFor(badge, stage)}</b>
        </p>
      </div>
      <ol key={badge.id} className={s.tale} data-single={badge.single || undefined} aria-label="Les cinq étapes">
        {badge.steps.map((step, index) => (
          <li key={step} className="motion-enter" data-on={stage === index + 1 || undefined} data-won={index < badge.tier || undefined} style={{ "--motion-order": index } as CSSProperties}>
            <SurfaceButton className={s.taleStage} aria-pressed={stage === index + 1} aria-label={`Étape ${index + 1}, ${amount(step, badge.unit)}${index < badge.tier ? ", gagnée" : ""}`} onClick={() => setSeen(index + 1)}>
              {/* A single poster is shown once, then its five counts. */}
              {(!badge.single || index === 0) && <Stage badge={badge} stage={badge.single ? Math.max(1, badge.tier) : index + 1} size="100%" large />}
            </SurfaceButton>
            <small>{amount(step, badge.unit)}</small>
          </li>
        ))}
      </ol>
      <div className={s.shelfHead}>
        <Tabs<Shelf>
          size="row"
          label="Quels badges"
          value={shelf}
          onChange={setShelf}
          items={[
            { id: "near", label: "À portée", icon: <MilestoneIcon size={iconSize.md} aria-hidden="true" /> },
            { id: "won", label: "Gagnés", icon: <RatingIcon size={iconSize.md} aria-hidden="true" /> },
            { id: "all", label: "Tous", icon: <AllCategoriesIcon size={iconSize.md} aria-hidden="true" /> },
          ]}
        />
      </div>
      {shelf === "all" && <Collections badges={all} value={family} onPick={setFamily} />}
      <ul className={s.picks}>
        {shown.map((item) => (
          <li key={item.id}>
            <SurfaceButton
              className={s.pickSmall}
              aria-pressed={item.id === badge.id}
              aria-label={`${item.name}. ${leftFor(item)}`}
              onClick={() => {
                setId(item.id);
                setSeen(null);
              }}
            >
              <Picture badge={item} size="4.5rem" />
              <small>{item.name}</small>
            </SurfaceButton>
          </li>
        ))}
      </ul>
    </>
  );
}
