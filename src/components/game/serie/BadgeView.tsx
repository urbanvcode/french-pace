// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import ControlButton from "@/components/ui/ControlButton";
import Dialog from "@/components/ui/Dialog";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { NextIcon, PreviousIcon, iconSize } from "@/components/ui/icons";
import { Stage, amount, lineFor, type Won } from "./badge-parts";
import s from "./MaSerie.module.css";

/**
 * A badge, full size: the drawing as large as the window allows, and its five stages under it. Click
 * a stage to see its drawing; the arrows, on screen or on the keyboard, go from badge to badge.
 */
export default function BadgeView({ list, id, onPick, onClose }: { list: Won[]; id: string; onPick: (id: string) => void; onClose: () => void }) {
  const place = Math.max(0, list.findIndex((badge) => badge.id === id));
  const badge = list[place];
  const [stage, setStage] = useState(Math.max(1, badge.tier));
  useEffect(() => setStage(Math.max(1, badge.tier)), [badge.id, badge.tier]);
  const go = (by: number) => onPick(list[(place + by + list.length) % list.length].id);
  const goRef = useRef(go);
  useEffect(() => {
    goRef.current = go;
  });
  // On the window: when it opens, the focus is on the close button, outside this part.
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") goRef.current(1);
      if (event.key === "ArrowLeft") goRef.current(-1);
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, []);
  return (
    <Dialog open closeButton label={badge.name} title={badge.name} size="large" className={s.view} onClose={onClose}>
      <div className={s.viewIn}>
        <div className={s.viewStage}>
          <ControlButton variant="icon" size="row" tooltip="Badge précédent" onClick={() => go(-1)}>
            <PreviousIcon size={iconSize.md} aria-hidden="true" />
          </ControlButton>
          <span key={`${badge.id}${badge.single ? "" : stage}`} className={s.viewPicture}>
            <Stage badge={badge} stage={badge.single ? Math.max(1, badge.tier) : stage} size="min(30rem, 74vw, 50dvh)" large />
          </span>
          <ControlButton variant="icon" size="row" tooltip="Badge suivant" onClick={() => go(1)}>
            <NextIcon size={iconSize.md} aria-hidden="true" />
          </ControlButton>
        </div>
        <div className={s.viewSay} aria-live="polite">
          <h2>{badge.name}</h2>
          <p>
            {badge.by}. <b>{lineFor(badge, stage)}</b>
          </p>
        </div>
        <ol className={s.film} aria-label="Les cinq étapes">
          {badge.steps.map((step, index) => (
            <li key={step} style={{ "--motion-order": index } as CSSProperties}>
              <SurfaceButton className={s.frame} aria-pressed={stage === index + 1} aria-label={`Étape ${index + 1}, ${amount(step, badge.unit)}${index < badge.tier ? ", gagnée" : ""}`} onClick={() => setStage(index + 1)}>
                {!badge.single && <Stage badge={badge} stage={index + 1} size="4.75rem" />}
                <small>
                  {amount(step, badge.unit)}
                </small>
              </SurfaceButton>
            </li>
          ))}
        </ol>
      </div>
    </Dialog>
  );
}
