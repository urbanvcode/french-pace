// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useState, useSyncExternalStore, type CSSProperties } from "react";
import ControlButton from "@/components/ui/ControlButton";
import ActivityPreparationProgress from "@/components/flashcards/ActivityPreparationProgress";
import { AudioMakingProgress } from "@/components/flashcards/AudioMaking";
import Dialog from "@/components/ui/Dialog";
import SkillDrawing from "@/components/ui/SkillDrawing";
import Trouble from "@/components/ui/Trouble";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { CloseIcon, CorrectIcon, ExpandIcon, NextIcon, WarningIcon, iconSize } from "@/components/ui/icons";
import { preparationTitles, type ActivityPreparation } from "@/lib/activity-preparation";
import { audioRequest, audioShare, audioState, audioTitle, readAudioWork } from "@/lib/audio-work";
import { problemOf } from "@/lib/problem";
import type { SkillId } from "@/lib/skill-appearance";
import { readNoneTucked, readTucked, restoreTucked, subscribeTucked, tuck, untuck, type Tucked } from "@/lib/tucked";
import s from "./TuckedPills.module.css";

const md = { size: iconSize.md, "aria-hidden": true } as const;
const SHARE: Record<ActivityPreparation["stage"], number> = { queued: 0.04, content: 0.3, repairing: 0.55, checking: 0.65, saving: 0.85, audio: 0.9, ready: 1, failed: 0 };
export const shareOf = (stage: ActivityPreparation["stage"]) => SHARE[stage];
const clock = (from: number, now: number) => { const all = Math.max(0, Math.floor((now - from) / 1000)); return `${Math.floor(all / 60)}:${String(all % 60).padStart(2, "0")}`; };

/** The popups put aside, beside the row at the foot of every page (23 Dec 2026): a press brings one back. */
export default function TuckedPills() {
  const list = useSyncExternalStore(subscribeTucked, readTucked, readNoneTucked);
  const router = useRouter(), here = `${usePathname()}?${useSearchParams()}`;
  const [shown, setShown] = useState("");
  const [now, setNow] = useState(0), [place, setPlace] = useState<CSSProperties>({});
  useEffect(restoreTucked, []);
  // Work whose page was left is asked after from here.
  const alone = list.filter((one) => one.job && !one.open && one.state === "working").map((one) => one.id).join(" ");
  useEffect(() => {
    if (!alone) return;
    let live = true;
    const ask = () => readTucked().forEach(async (one) => {
      if (!one.job || one.open || one.state !== "working") return;
      if (audioRequest(one.job.requestId)) {
        const audio = await readAudioWork(one.job.requestId);
        if (live && audio && readTucked().some((item) => item.id === one.id)) tuck({ ...one, audio, share: audioShare(audio), state: audioState(audio), title: audioTitle(audio), text: undefined });
        return;
      }
      const reply = await fetch(`/api/scheduled-activities?progress=${encodeURIComponent(one.job.requestId)}`, { cache: "no-store" }).catch(() => null);
      const preparation = reply?.ok ? ((await reply.json()) as { preparation?: ActivityPreparation }).preparation : undefined;
      if (!live || !preparation || !readTucked().some((item) => item.id === one.id)) return;
      const { stage, startedAt, error } = preparation;
      tuck({ ...one, preparation, startedAt, share: SHARE[stage], state: stage === "ready" || stage === "failed" ? stage : "working", title: stage === "failed" ? problemOf(error ?? "").title : preparation.job?.status === "paused" ? "En pause" : preparationTitles[stage], text: undefined });
    });
    ask();
    const timer = setInterval(ask, 2000);
    return () => { live = false; clearInterval(timer); };
  }, [alone]);
  const ticking = list.some((one) => one.state === "working");
  useEffect(() => {
    if (!ticking) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [ticking]);
  // Right beside the row, on the side with room; over it when there is none.
  useLayoutEffect(() => {
    if (!list.length) return;
    const row = document.querySelector("[data-shelf-button]")?.parentElement;
    const put = () => {
      const box = row?.getBoundingClientRect();
      if (!box?.width) return setPlace({ left: "1.5rem" });
      const bottom = innerHeight - box.bottom, height = box.height;
      setPlace(innerWidth - box.right > 340 ? { left: box.right + 10, bottom, height } : box.left > 340 ? { right: innerWidth - box.left + 10, bottom, height } : { left: 16, bottom: bottom + box.height + 10, height });
    };
    put();
    const watch = new ResizeObserver(put);
    if (row) watch.observe(row);
    addEventListener("resize", put);
    return () => { watch.disconnect(); removeEventListener("resize", put); };
  }, [list.length, here]);
  if (!list.length) return null;
  const visit = (one: Tucked) => {
    setShown("");
    // Work still going on keeps its place until it ends, whatever is opened.
    if (one.state !== "working") untuck(one.id);
    if (one.job && one.job.href !== here) router.push(one.job.href);
  };
  /** Its own popup again; the one of work whose page was left opens over any page. What is ready opens itself. */
  const press = (one: Tucked) => (one.open ? one.open() : one.state === "ready" || !one.job ? visit(one) : setShown(one.id));
  const work = list.find((one) => one.id === shown && one.job && !one.open), sound = !!work && !!audioRequest(work.job!.requestId);
  return (
    <>
      <ul className={s.pills} style={place} aria-label="Fenêtres réduites" data-tucked-pills data-floating-piece>
        {list.filter((one) => one !== work).map((one) => {
          const { id, title, text, tone, skill, state, share = 0, startedAt } = one;
          const under = text ?? (state === "ready" ? "Touchez pour l’ouvrir" : state === "failed" ? "Touchez pour voir" : state === "working" ? (startedAt && now ? clock(startedAt, now) : "En cours") : "Gardée comme vous l’avez laissée");
          const mark = state === "ready" ? <CorrectIcon {...md} /> : state === "failed" ? <WarningIcon {...md} /> : null;
          return (
            <li key={id} onAnimationEnd={(event) => event.target === event.currentTarget && (event.currentTarget.dataset.here = "")} data-state={state} style={{ "--share": share, ...(tone ? { "--tone": tone } : {}) } as CSSProperties}>
              <SurfaceButton onClick={() => press(one)} aria-label={`${title}. ${state === "ready" ? "Ouvrir" : "Rouvrir"}`}>
                {(mark || skill) && (
                  <i data-drawn={!mark || undefined}>
                    {mark ?? <Drawn skill={skill!} moving={state === "working"} />}
                    {state === "working" && <svg aria-hidden="true"><rect pathLength={1} /><rect pathLength={1} data-share /></svg>}
                  </i>
                )}
                <span><b role={mark ? "status" : undefined}>{title}</b><small>{under}</small></span>
              </SurfaceButton>
              {state !== "ready" && <ControlButton variant="icon" tooltip="Agrandir" aria-label={`Agrandir : ${title}`} onClick={() => press(one)}><ExpandIcon {...md} /></ControlButton>}
              {!one.open && <ControlButton variant="icon" tooltip="Ranger" aria-label={`Ranger : ${title}`} onClick={() => untuck(id)}><CloseIcon {...md} /></ControlButton>}
            </li>
          );
        })}
      </ul>
      {work && (
        <Dialog
          open
          title={work.title}
          label={work.title}
          size="large"
          tone={work.tone}
          minimize={false}
          tools={work.state === "working" && work.job!.href !== here && <ControlButton variant="icon" tooltip={sound ? "Aller à la page" : "Aller à l’activité"} onClick={() => visit(work)}><NextIcon {...md} /></ControlButton>}
          onMinimize={() => setShown("")}
          onClose={() => setShown("")}
        >
          {sound ? (
            <AudioMakingProgress work={work.audio ?? null} skill={work.skill} tone={work.tone} startedAt={work.startedAt ?? now}>
              {work.state !== "working" && <ControlButton variant="primary" size="row" icon={<NextIcon {...md} />} onClick={() => visit(work)}>{work.state === "ready" ? "Passer à l’écoute" : "Voir la page"}</ControlButton>}
            </AudioMakingProgress>
          ) : work.state === "failed" ? (
            <Trouble message={work.preparation?.error ?? ""} during="making" where="Activities: preparation, from the row" onClose={() => visit(work)} />
          ) : (
            <ActivityPreparationProgress preparation={work.preparation ?? { stage: "queued", startedAt: work.startedAt ?? now }} skill={work.skill}>
              {work.state === "ready" && <ControlButton variant="primary" size="row" icon={<NextIcon {...md} />} onClick={() => visit(work)}>Ouvrir l’activité</ControlButton>}
            </ActivityPreparationProgress>
          )}
        </Dialog>
      )}
    </>
  );
}

/** The competence's drawing, small: it draws itself again and again while the work lasts, as in the popup. */
function Drawn({ skill, moving }: { skill: SkillId; moving: boolean }) {
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (!moving || matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.reducedMotion === "true") return;
    const timer = setInterval(() => setTurn((count) => count + 1), 3200);
    return () => clearInterval(timer);
  }, [moving]);
  return <em key={turn} className="motion-fade-in"><SkillDrawing skill={skill} /></em>;
}
