// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import ControlButton from "@/components/ui/ControlButton";
import { CorrectIcon, NextIcon, iconSize } from "@/components/ui/icons";
import { motionMs } from "@/lib/motion";
import { playSound } from "@/lib/sound-effects";
import FlameMascot from "./FlameMascot";
import { useDecoded } from "./WonBand";
import type { Frame, Win } from "./won";
import s from "./WonWhole.module.css";

const vars = (all: Record<string, string | number>) => all as CSSProperties;
const placeOf = (index: number, at: number) => (index > at ? "coming" : index < at ? "gone" : "now");
const Img = ({ src, className }: { src: string; className?: string }) => <img src={src} alt="" draggable={false} className={className} />;
const sources = (win: Win) => [...win.frames.flatMap((frame) => [frame.src, frame.cover]), ...win.wall.map((one) => one.src), ...(win.all ?? []).map((one) => one.src)];
/** Which win is in view, and whether it has moved to what was won. A press never waits for a movement to end. */
function useTurns(wins: Win[], rest: number) {
  const ready = useDecoded(wins, sources);
  const [at, setAt] = useState(-1);
  const [turned, setTurned] = useState(-1);
  useEffect(() => {
    if (!ready) return;
    const frame = requestAnimationFrame(() => setAt(0));
    return () => cancelAnimationFrame(frame);
  }, [ready]);
  useEffect(() => {
    if (at < 0 || turned >= at) return;
    const timer = setTimeout(() => setTurned(at), wins[at].all ? 0 : rest);
    return () => clearTimeout(timer);
  }, [at, turned, wins, rest]);
  useEffect(() => {
    if (turned >= 0) playSound(wins[turned].kind === "streak" ? "streak" : "badge");
  }, [turned, wins]);
  const last = at >= wins.length - 1 && turned >= at;
  return { at, turned, last, forward: () => (at < 0 ? undefined : turned < at ? setTurned(at) : setAt(at + 1)) };
}
type Props = { wins: Win[]; onClose: () => void };

/** What was won, in large words: its name, what it counts and the count itself. */
function Words({ win, place }: { win: Win; place: string }) {
  return (
    <div className={s.words} data-place={place} aria-hidden={place !== "now" || undefined}>
      <div>
        <small>{win.kicker}</small>
        <h2>{win.name}</h2>
        <p>{win.kind === "streak" ? `${win.count} ${win.unit}` : win.what}</p>
      </div>
      {win.kind === "badge" && <p className={s.count}><strong>{win.count}</strong><span>{win.unit}</span></p>}
    </div>
  );
}

/** The whole window for a moment: a real modal, above everything, in the collection's own colour. */
function Whole({ wins, at, last, onForward, onClose, children }: Props & { at: number; last: boolean; onForward: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null), go = useRef<HTMLButtonElement>(null), closing = useRef(false);
  const router = useRouter(), pathname = usePathname();
  const [leaving, setLeaving] = useState(false);
  useEffect(() => { const box = dialog.current; if (box && !box.open) box.showModal(); /* Enter goes on at once; no ring and no tooltip until a key is used. */ go.current?.focus({ focusVisible: false } as FocusOptions); }, []);
  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    setLeaving(true);
    setTimeout(onClose, motionMs("--motion-exit"));
  }, [onClose]);
  return (
    <dialog ref={dialog} className={s.layer} data-family={wins[Math.max(0, at)].family} data-leaving={leaving || undefined} aria-label={`Gagné : ${wins[Math.max(0, at)].name}`} onCancel={(event) => { event.preventDefault(); close(); }}>
      {wins.map((win, index) => <span key={win.key} className={s.field} data-family={win.family} data-on={index === Math.max(0, at) || undefined} aria-hidden="true" />)}
      {children}
      <div className={s.go}>
        {wins.length > 1 && <ol aria-label={`${at + 1} sur ${wins.length}`}>{wins.map((win, index) => <li key={win.key} data-on={index <= at || undefined} />)}</ol>}
        {pathname !== "/serie" && <ControlButton variant="icon" size="comfortable" tooltip="Voir dans Ma série" onClick={() => { close(); router.push("/serie"); }}><FlameMascot days={7} size={28} /></ControlButton>}
        <ControlButton ref={go} variant="icon" size="comfortable" className={s.next} tooltip={last ? "Continuer" : "Suivant"} onClick={() => (last ? close() : onForward())}>{last ? <CorrectIcon size={iconSize.xl} aria-hidden="true" /> : <NextIcon size={iconSize.xl} aria-hidden="true" />}</ControlButton>
      </div>
    </dialog>
  );
}

/** Many at once: the number first, then each picture takes its place beside it. */
const Many = ({ win, place, open }: { win: Win; place: string; open: boolean }) => (
  <div className={s.many} data-place={place} data-on={open || undefined} aria-hidden={place !== "now" || undefined}>
    <p className={s.count}><strong>{win.count}</strong><span>victoires<br />d’un coup</span></p>
    <ul>{win.all!.map((one, index) => <li key={one.key} style={vars({ "--motion-order": index })}><Img src={one.src} /><small>{one.name}</small></li>)}</ul>
  </div>
);

const Day = ({ day, now }: { day: number; now: boolean }) => <span className={s.day}>{now && <FlameMascot days={day} mood="cheer" size={150} play={1} />}{day}</span>;
function Shot({ frame, now, open }: { frame: Frame; now: boolean; open: boolean }) {
  return (
    <li data-now={now || undefined} data-open={open || undefined}>
      {frame.day !== undefined ? <Day day={frame.day} now={now} /> : <>{frame.cover && <Img src={frame.cover} />}{frame.src && <Img src={frame.src} className={frame.cover ? s.under : undefined} />}</>}
    </li>
  );
}
/**
 * « Le voyage »: the view travels. The stages of a badge are large pictures side by side, and it glides from the one
 * you had to the one you have just won, face down until it gets there. The next win is one floor below.
 */
export function Travel({ wins, onClose }: Props) {
  const { at, turned, last, forward } = useTurns(wins, 650);
  return (
    <Whole wins={wins} at={at} last={last} onForward={forward} onClose={onClose}>
      {wins.map((win, index) => {
        const there = turned >= index;
        return (
          <section key={win.key} className={s.floor} data-ready={at >= 0 || undefined} style={vars({ "--floor": index - Math.max(0, at) })} aria-hidden={index !== at || undefined}>
            {win.all ? <Many win={win} place="now" open={there} /> : <><ol className={s.strip} style={vars({ "--at": there ? win.focus : win.from })}>{win.frames.map((frame, step) => <Shot key={frame.key} frame={frame} now={step === (there ? win.focus : win.from)} open={there && step === win.focus} />)}</ol>
            <Words win={win} place={there ? "now" : "coming"} /></>}
          </section>
        );
      })}
    </Whole>
  );
}

/** The wall of one collection, and the badge on its way to its own place there. */
function Wall({ win, place, home }: { win: Win; place: string; home: boolean }) {
  const slot = useRef<HTMLLIElement>(null), hero = useRef<HTMLSpanElement>(null);
  // Where its place is, seen from the middle of the window.
  useLayoutEffect(() => {
    const measure = () => {
      const to = slot.current, from = hero.current, room = from?.offsetParent as HTMLElement | null;
      if (!to || !from || !room) return;
      let x = to.offsetWidth / 2, y = to.offsetHeight / 2;
      for (let box: HTMLElement | null = to; box && box !== room; box = box.offsetParent as HTMLElement | null) { x += box.offsetLeft; y += box.offsetTop; }
      from.style.setProperty("--x", `${x - from.offsetLeft - from.offsetWidth / 2}px`);
      from.style.setProperty("--y", `${y - from.offsetTop - from.offsetHeight / 2}px`);
      from.style.setProperty("--small", String(to.offsetWidth / from.offsetWidth));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  return (
    <section className={s.room} data-place={place} data-home={home || undefined} aria-hidden={place !== "now" || undefined}>
      <ul className={s.wall} style={vars({ "--columns": win.wall.length > 20 ? 8 : Math.ceil(win.wall.length / 2) || 1 })}>
        {win.wall.map((one, index) => <li key={one.key} ref={index === win.place ? slot : undefined} data-mine={index === win.place || undefined} data-won={one.won || undefined} style={vars({ "--motion-order": Math.abs(index - win.place) })}><Img src={one.src} /></li>)}
      </ul>
      <span ref={hero} className={s.hero}>{win.kind === "streak" ? <Day day={win.frames[win.focus].day!} now /> : <Img src={win.frames[win.focus].src!} />}</span>
      <Words win={win} place={place} />
    </section>
  );
}
/** « Le mur »: the badge comes close, then goes to its own place on the wall, among all those of its collection. */
export function Home({ wins, onClose }: Props) {
  const { at, turned, last, forward } = useTurns(wins, 1500);
  return (
    <Whole wins={wins} at={at} last={last} onForward={forward} onClose={onClose}>
      {wins.map((win, index) => win.all ? <Many key={win.key} win={win} place={placeOf(index, at)} open={turned >= index} /> : <Wall key={win.key} win={win} place={placeOf(index, at)} home={turned >= index && win.kind !== "streak"} />)}
    </Whole>
  );
}
