// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type Ref } from "react";
import { createPortal } from "react-dom";
import ControlButton from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { CloseIcon, LockedIcon, iconSize } from "@/components/ui/icons";
import { motionMs } from "@/lib/motion";
import s from "./BadgeCard.module.css";

export type BadgeTier = 0 | 1 | 2 | 3 | 4 | 5;
export const TIER_NAMES = ["À gagner", "Bronze", "Argent", "Or", "Platine", "Légende"] as const;

/** « 19 oct. » from an ISO date. */
const dayMonth = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });

const reducedMotion = () =>
  typeof window !== "undefined" &&
  (window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.reducedMotion === "true");

/**
 * The badge itself: one picture styled by its tier (copper, silver, gold wash, icy platinum, full
 * colour with gold beams), tilting toward the pointer with a glare. Small on the wall, large in the
 * zoomed view.
 */
export function BadgeFace({ src, tier, size, faceRef }: { src: string; tier: BadgeTier; size: string; faceRef?: Ref<HTMLSpanElement> }) {
  const card = useRef<HTMLSpanElement>(null);
  const move = (event: PointerEvent<HTMLElement>) => {
    const el = card.current;
    if (!el || reducedMotion()) return;
    const box = el.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    const y = (event.clientY - box.top) / box.height;
    el.style.setProperty("--rx", `${(0.5 - y) * 22}deg`);
    el.style.setProperty("--ry", `${(x - 0.5) * 22}deg`);
    el.style.setProperty("--gx", `${x * 100}%`);
    el.style.setProperty("--gy", `${y * 100}%`);
    el.dataset.active = "";
  };
  const leave = () => {
    const el = card.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
    delete el.dataset.active;
  };
  return (
    <span ref={faceRef} className={s.stage} style={{ "--size": size } as CSSProperties} onPointerMove={move} onPointerLeave={leave}>
      <span ref={card} className={s.card} data-tier={tier} style={{ "--mask": `url(${src})` } as CSSProperties}>
        {tier >= 4 && <span className={s.rays} aria-hidden="true" />}
        <span className={s.art}>
          <span className={s.layer} aria-hidden="true">
            <img src={src} alt="" draggable={false} />
            {tier >= 1 && tier <= 4 && <span className={s.tint} />}
          </span>
          <span className={s.fx} aria-hidden="true">
            {tier === 4 && <span className={s.sheen} />}
            {tier === 5 && <span className={s.holo} />}
            <span className={s.glare} />
          </span>
        </span>
        {tier === 0 && (
          <span className={s.lock} aria-hidden="true">
            <LockedIcon size={iconSize.md} />
          </span>
        )}
      </span>
    </span>
  );
}

/**
 * A badge you can hold (8 Dec 2026). On the wall it tilts toward the pointer; a click lifts it into
 * the middle of the screen, large, with its five tiers and the way to the next laid out on the
 * blurred page, no card around them. Escape, the close button or a click outside sends it back to
 * its place. Reduced motion: it appears and goes without the flight.
 */
export default function BadgeCard({
  src,
  name,
  by,
  tier,
  steps,
  value,
  unit,
  dates = [],
  size = "10rem",
}: {
  src: string;
  name: string;
  by: string;
  tier: BadgeTier;
  /** The five thresholds: bronze, argent, or, platine, légende. */
  steps: [number, number, number, number, number];
  value: number;
  unit: string;
  /** When each earned tier was reached, in order, as ISO dates (2026-10-19). */
  dates?: string[];
  /** The badge's size on the wall. */
  size?: string;
}) {
  const [open, setOpen] = useState(false);
  /** Which reached level the large badge shows; it opens on the current one. */
  const [view, setView] = useState<BadgeTier>(tier);
  const [closing, setClosing] = useState(false);
  const small = useRef<HTMLSpanElement>(null);
  const big = useRef<HTMLSpanElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const next: number | null = tier < 5 ? steps[tier as 0 | 1 | 2 | 3 | 4] : null;
  const prev = tier > 0 ? steps[tier - 1] : 0;
  const share = next === null ? 1 : Math.max(0, Math.min(1, (value - prev) / (next - prev)));
  /** How far along the five levels the line is filled: 0 at bronze, 1 at légende. */
  const reach = tier === 0 ? 0 : Math.min(1, (tier - 1 + (tier < 5 ? share : 0)) / 4);

  /** From the small badge's place on the wall to the large one's, as transform keyframes. */
  const flight = () => {
    const from = small.current?.getBoundingClientRect();
    const to = big.current?.getBoundingClientRect();
    if (!from || !to || !to.width) return null;
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height / 2 - (to.top + to.height / 2);
    return [{ transform: `translate(${dx}px, ${dy}px) scale(${from.width / to.width})` }, { transform: "none" }];
  };

  useEffect(() => {
    const el = dialog.current;
    if (!open || !el) return;
    const opener = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (!el.open) el.showModal();
    const frames = reducedMotion() ? null : flight();
    if (frames) big.current?.animate(frames, { duration: motionMs("--motion-emphasis") * 1.2, easing: "cubic-bezier(0.2, 0.9, 0.25, 1.12)" });
    return () => {
      el.close();
      document.body.style.overflow = overflow;
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [open]);

  const close = () => {
    if (closing) return;
    const frames = reducedMotion() ? null : flight();
    if (!frames || !big.current) {
      setOpen(false);
      return;
    }
    setClosing(true);
    const run = big.current.animate([...frames].reverse(), {
      duration: motionMs("--motion-emphasis") * 0.75,
      easing: "cubic-bezier(0.4, 0, 0.6, 1)",
      fill: "forwards",
    });
    run.onfinish = () => {
      setClosing(false);
      setOpen(false);
    };
  };

  return (
    <>
      <SurfaceButton className={s.holder} onClick={() => {
          setView(tier);
          setOpen(true);
        }} aria-label={`${name}, ${TIER_NAMES[tier]}. Voir en grand`}>
        <span className={s.slot} data-away={open || undefined}>
          <BadgeFace src={src} tier={tier} size={size} faceRef={small} />
        </span>
      </SurfaceButton>

      {open &&
        createPortal(
          <dialog
            ref={dialog}
            className={`material-dialog material-showcase ${s.zoom}`}
            data-closing={closing || undefined}
            aria-label={`${name}, ${TIER_NAMES[tier]}`}
            onCancel={(event) => {
              event.preventDefault();
              close();
            }}
            onClick={(event) => {
              if (event.target === event.currentTarget) close();
            }}
          >
            <ControlButton variant="icon" tooltip="Fermer" aria-label="Fermer" className={s.close} onClick={close}>
              <CloseIcon size={iconSize.md} />
            </ControlButton>
            <div
              className={s.view}
              onClick={(event) => {
                if (event.target === event.currentTarget) close();
              }}
            >
              <BadgeFace key={view} src={src} tier={view} size="min(22rem, 70vw, 46vh)" faceRef={big} />
              <div className={s.info}>
                <span className={s.tierPill} data-tier={view}>
                  {TIER_NAMES[view]}
                </span>
                <h2 className={s.name}>{name}</h2>
                <p className={s.by}>{by}</p>
                {/* The five levels as small copies of the badge in each level's look, on one line that
                    fills up to where the learner is. */}
                <span className={s.ladder} role="list" style={{ "--reach": reach } as CSSProperties}>
                  <span className={s.ladderLine} aria-hidden="true">
                    <span className={s.ladderFill} />
                  </span>
                  {steps.map((step, i) => {
                    const t = (i + 1) as BadgeTier;
                    const got = tier >= t;
                    const isNext = t === tier + 1;
                    return (
                      <span role="listitem" key={t} className={s.rung} data-got={got || undefined} data-next={isNext || undefined} data-viewing={view === t || undefined}>
                        {got ? (
                          <SurfaceButton
                            className={s.rungButton}
                            aria-pressed={view === t}
                            aria-label={`Voir le badge en ${TIER_NAMES[t]}`}
                            onClick={() => setView(t)}
                          >
                            <BadgeFace src={src} tier={t} size="3.75rem" />
                          </SurfaceButton>
                        ) : (
                          <span className={s.rungLocked} aria-label={`${TIER_NAMES[t]} : pas encore obtenu, à ${step.toLocaleString("fr-FR")} ${unit}`}>
                            <BadgeFace src={src} tier={0} size="3.75rem" />
                          </span>
                        )}
                        <span className={s.rungName}>{TIER_NAMES[t]}</span>
                        {/* Only words, no stray numbers: when a level was won, or which one comes next. Targets
                            are in the progress bar below. */}
                        <span className={s.rungStep}>{got ? (dates[i] ? dayMonth(dates[i]) : "Obtenu") : isNext ? "Prochain" : ""}</span>
                      </span>
                    );
                  })}
                </span>
                {/* The way to the next level: a bar that runs from this level's metal to the next one's. */}
                {next !== null ? (
                  <span className={s.progress} data-from={tier} data-to={tier + 1}>
                    <span className={s.progressHead}>
                      <strong>
                        {value.toLocaleString("fr-FR")} <span>/ {next.toLocaleString("fr-FR")} {unit}</span>
                      </strong>
                      <span>
                        encore {(next - value).toLocaleString("fr-FR")} pour {TIER_NAMES[tier + 1]}
                      </span>
                    </span>
                    <span className={s.progressTrack}>
                      <span className={s.progressFill} style={{ "--share": share } as CSSProperties} />
                    </span>
                  </span>
                ) : (
                  <span className={s.progressDone}>Niveau maximal atteint · {value.toLocaleString("fr-FR")} {unit}</span>
                )}
              </div>
            </div>
          </dialog>,
          document.body,
        )}
    </>
  );
}
