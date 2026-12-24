// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import ControlButton from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { CloseIcon, NextIcon, iconSize } from "@/components/ui/icons";
import { motionMs } from "@/lib/motion";
import { playSound } from "@/lib/sound-effects";
import FlameMascot from "./FlameMascot";
import WonView from "./WonView";
import type { Win } from "./won";
import s from "./WonBand.module.css";

/** How long each win stays, and how long it rests before it opens. Pointing at the band holds it. */
const STAY_MS = 7000;
const MANY_STAY_MS = 12000;
const REST_MS = 500;
const share = (value: number) => ({ "--share": value }) as CSSProperties;
const Picture = ({ src, className }: { src: string; className?: string }) => <img src={src} alt="" draggable={false} className={className} />;

const bandSources = (win: Win) => [win.src, win.under, ...(win.all ?? []).map((one) => one.src)];
/** True once every picture is decoded, so that nothing moves before it can be drawn. */
export function useDecoded(wins: Win[], sources: (win: Win) => (string | undefined)[] = bandSources) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    const all = [...new Set(wins.flatMap(sources))].filter((src): src is string => !!src);
    void Promise.all(all.map((src) => {
      const image = new Image();
      image.src = src;
      return image.decode().catch(() => undefined);
    })).then(() => live && setReady(true));
    return () => { live = false; };
  }, [wins, sources]);
  return ready;
}

/** The badge itself: it leans towards the pointer and lifts a little, and a press opens it in full. */
function Touch({ win, live, onSee }: { win: Win; live: boolean; onSee: (id: string) => void }) {
  const lean = (event: PointerEvent<HTMLButtonElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--x", ((event.clientX - box.left) / box.width - 0.5).toFixed(3));
    event.currentTarget.style.setProperty("--y", ((event.clientY - box.top) / box.height - 0.5).toFixed(3));
  };
  const rest = (event: PointerEvent<HTMLButtonElement>) => { event.currentTarget.style.setProperty("--x", "0"); event.currentTarget.style.setProperty("--y", "0"); };
  return (
    <SurfaceButton className={s.see} tabIndex={live ? 0 : -1} aria-label={`Voir en grand : ${win.name}`} onPointerMove={lean} onPointerLeave={rest} onClick={() => onSee(win.key)}>
      <span><Picture src={win.under!} /><Picture src={win.src!} className={s.drawn} /></span>
    </SurfaceButton>
  );
}

function Panel({ win, place, open, onSee }: { win: Win; place: "coming" | "now" | "gone"; open: boolean; /** Looks at a badge or a stamp in full. */ onSee: (id: string) => void }) {
  const hidden = place !== "now" || undefined;
  if (win.all)
    return (
      <div className={`${s.panel} ${s.many}`} data-place={place} data-open={open || undefined} aria-hidden={hidden}>
        <p className={s.number}>{win.count}</p>
        <div className={s.say}>
          <h2>victoires d’un coup</h2>
          <ul aria-label="Ce que vous avez gagné">{win.all.map((one, order) => <li key={one.key} style={{ "--motion-order": order } as CSSProperties}><SurfaceButton tabIndex={place === "now" ? 0 : -1} aria-label={`Voir en grand : ${one.name}`} onClick={() => onSee(one.key)}><Picture src={one.src} /><small>{one.name}</small></SurfaceButton></li>)}</ul>
        </div>
      </div>
    );
  return (
    <div className={s.panel} data-place={place} data-open={open || undefined} data-part={win.kind === "streak" ? "streak-secured" : undefined} aria-hidden={hidden}>
      <span className={s.picture}>{win.kind === "streak" ? <FlameMascot days={win.days!} mood="cheer" size={210} play={open ? 1 : 0} /> : <Touch win={win} live={place === "now"} onSee={onSee} />}</span>
      <div className={s.say}><small>{win.kicker}</small><h2>{win.name}</h2><p>{win.what}</p></div>
      {win.count && <div className={s.count}>
        <p><strong className={s.number}>{win.count}</strong> <span>{win.unit}</span></p>
        {win.way && <><i style={share(open ? win.way.share : 0)} aria-hidden="true" /><small>{win.way.left}</small></>}
      </div>}
    </div>
  );
}

/**
 * What was just won (the band, 23 Dec 2026): it rises over the foot of the page, which stays in sight and in
 * use. The day of the streak, a badge, a stamp: each in its collection's colour, one after the other. It
 * leaves by itself; pointing at it, or a key inside it, holds it. Only transform and opacity move.
 */
export default function WonBand({ wins, onClose }: { wins: Win[]; onClose: () => void }) {
  const ready = useDecoded(wins);
  const router = useRouter();
  const pathname = usePathname();
  const [at, setAt] = useState(-1);
  const [opened, setOpened] = useState(-1);
  const [held, setHeld] = useState(false);
  const [out, setOut] = useState(false);
  const [seen, setSeen] = useState("");
  const leaving = useRef(false);
  const shown = Math.max(0, at), win = wins[shown], last = shown >= wins.length - 1;
  const close = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    setOut(true);
    setTimeout(onClose, motionMs("--motion-emphasis"));
  }, [onClose]);

  useEffect(() => {
    if (!ready) return;
    const frame = requestAnimationFrame(() => setAt(0));
    return () => cancelAnimationFrame(frame);
  }, [ready]);
  useEffect(() => {
    if (at < 0) return;
    const timer = setTimeout(() => { setOpened(at); playSound(wins[at].kind === "streak" ? "streak" : "badge"); }, REST_MS);
    return () => clearTimeout(timer);
  }, [at, wins]);
  useEffect(() => {
    if (at < 0 || held || out || seen) return;
    const timer = setTimeout(() => (at < wins.length - 1 ? setAt(at + 1) : close()), wins[at].all ? MANY_STAY_MS : STAY_MS);
    return () => clearTimeout(timer);
  }, [at, held, out, seen, wins, close]);
  // Escape puts it away, unless a window over the page is what it closes.
  useEffect(() => {
    const press = (event: KeyboardEvent) => { if (event.key === "Escape" && !event.defaultPrevented && !document.querySelector("dialog[open]")) close(); };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [close]);

  return (
    <section
      className={s.band}
      data-won-band=""
      data-on={(at >= 0 && !out) || undefined}
      data-family={win.family}
      aria-label={`Gagné : ${win.name}`}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      {wins.map((one, index) => <span key={one.key} className={s.field} data-family={one.family} data-on={index === shown || undefined} aria-hidden="true" />)}
      <div className={s.panels} aria-live="polite">{wins.map((one, index) => <Panel key={one.key} win={one} place={index > at ? "coming" : index < at ? "gone" : "now"} open={opened >= index} onSee={setSeen} />)}</div>
      <div className={s.go}>
        {wins.length > 1 && <small>{shown + 1} sur {wins.length}</small>}
        <ControlButton variant="icon" size="comfortable" className={s.next} tooltip={last ? "Fermer" : "Suivant"} onClick={() => (last ? close() : setAt(shown + 1))}>{last ? <CloseIcon size={iconSize.xl} aria-hidden="true" /> : <NextIcon size={iconSize.xl} aria-hidden="true" />}</ControlButton>
        {pathname !== "/serie" && <ControlButton variant="icon" tooltip="Voir dans Ma série" onClick={() => { close(); router.push("/serie"); }}><FlameMascot days={7} size={24} /></ControlButton>}
      </div>
      {seen && <WonView id={seen} onClose={() => setSeen("")} />}
    </section>
  );
}
