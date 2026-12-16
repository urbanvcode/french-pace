// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import { JobMark, SoundLevels, type JobMarkState } from "@/components/ui/ActivityMarks";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import {
  AiIcon,
  iconSize,
  MoreIcon,
  PauseIcon,
  PlayIcon,
  TutorNavIcon,
} from "@/components/ui/icons";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { lesson, sound, type Direction } from "./content";
import { DoneNotice, jobSummary, JobsPanel, SeekBar, SoundPanel, type Dock } from "./panels";
import s from "./dock.module.css";

const icon = iconSize.sm;

/** One piece of a direction: real ones get a handler, the frozen frames in Mouvements don't. */
export type TutorPiece = { hover?: boolean; open?: boolean; onOpen?: () => void };
export type JobPiece = {
  state: JobMarkState;
  progress: number;
  label: string;
  fresh?: boolean;
  /** Hold one frame of its animation, for the frozen moments. */
  frame?: number;
  count?: number;
  expanded?: boolean;
  /** A panel is open: no words beside the rail, as they would sit on it. */
  quiet?: boolean;
  onToggle?: () => void;
};
export type SoundPiece = {
  playing: boolean;
  expanded?: boolean;
  quiet?: boolean;
  frame?: number;
  onToggle?: () => void;
  onPlayPause?: () => void;
};

const tutorName = "Demander au tuteur";

/* ------------------------------ A · L'îlot: one capsule, low in the middle ------------------- */

function IslandTutor({ hover, open, onOpen }: TutorPiece) {
  return (
    <SurfaceButton
      className={s.seg}
      aria-label={tutorName}
      aria-pressed={open ?? false}
      data-tutor-entry
      data-hover={hover || undefined}
      onClick={onOpen}
    >
      <span className={s.tutorDisc}>
        <TutorNavIcon size={iconSize.md} />
      </span>
      <span className={s.segLabel} data-keep-wide>
        {open ? "Tuteur ouvert" : tutorName}
      </span>
      {!open && (
        <span className={`${s.tutorHint} motion-unfold`} data-keep-wide>
          sur cette page
        </span>
      )}
    </SurfaceButton>
  );
}

function IslandJob({ state, progress, label, fresh, frame, count, expanded, onToggle }: JobPiece) {
  return (
    <SurfaceButton
      className={s.seg}
      aria-expanded={expanded}
      aria-label={`Générations : ${label}`}
      data-job-entry
      onClick={onToggle}
    >
      <JobMark state={state} progress={progress} fresh={fresh} frame={frame} />
      <span className={`${s.segLabel} ${fresh ? "motion-unfold" : ""}`} data-keep-wide>
        {label}
      </span>
      {!!count && <span className={s.segCount}>{count}</span>}
    </SurfaceButton>
  );
}

function IslandSound({ playing, frame, expanded, onToggle, onPlayPause }: SoundPiece) {
  return (
    <span className={s.segGroup}>
      <SurfaceButton
        className={s.seg}
        aria-expanded={expanded}
        aria-label={`Lecture : ${sound.title}`}
        data-sound-entry
        onClick={onToggle}
      >
        <SoundLevels playing={playing} frame={frame} />
        <span className={`${s.segLabel} ${s.segClip}`} data-keep-wide>
          {sound.title}
        </span>
      </SurfaceButton>
      <ControlButton
        variant="icon"
        tooltip={playing ? "Mettre en pause" : "Reprendre"}
        onClick={onPlayPause}
        data-quick-pause
      >
        {playing ? <PauseIcon size={icon} /> : <PlayIcon size={icon} />}
      </ControlButton>
    </span>
  );
}

function Island({ dock }: { dock: Dock }) {
  const jobs = jobSummary(dock.jobs);
  return (
    <div className={s.islandDock} data-dock="island">
      {dock.notice && <DoneNotice dock={dock} />}
      {dock.panel === "jobs" && <JobsPanel dock={dock} />}
      {dock.panel === "sound" && <SoundPanel dock={dock} />}
      <div className={`${s.island} material-frost motion-enter`} data-floating-piece data-bar>
        <IslandTutor open={dock.mini} onOpen={() => dock.setMini(!dock.mini)} />
        {dock.jobs.length > 0 && (
          <>
            <span className={s.segRule} />
            <IslandJob
              {...jobs}
              fresh={dock.notice}
              count={undefined}
              expanded={dock.panel === "jobs"}
              onToggle={() => dock.toggle("jobs")}
            />
          </>
        )}
        {dock.audio && (
          <>
            <span className={s.segRule} />
            <IslandSound
              playing={dock.playing}
              expanded={dock.panel === "sound"}
              onToggle={() => dock.toggle("sound")}
              onPlayPause={() => dock.setPlaying(!dock.playing)}
            />
          </>
        )}
      </div>
    </div>
  );
}

/* ------------------------------ B · Le rail: three round marks on the page's edge ------------ */

function RailTutor({ hover, open, onOpen }: TutorPiece) {
  return (
    <span className={s.railItem}>
      {hover && (
        <span className={`${s.railTag} ${s.railHint} motion-unfold`}>{tutorName}</span>
      )}
      <ControlButton
        variant="icon"
        size="row"
        emphasis
        tooltip={open ? "Fermer le tuteur" : tutorName}
        aria-pressed={open ?? false}
        onClick={onOpen}
        data-tutor-entry
      >
        <TutorNavIcon size={iconSize.md} />
      </ControlButton>
    </span>
  );
}

function RailJob({ state, progress, label, fresh, frame, count, expanded, quiet, onToggle }: JobPiece) {
  const idle = !label;
  return (
    <span className={s.railItem}>
      {!idle && !quiet && (
        <SurfaceButton
          className={`${s.railTag} ${fresh ? "motion-unfold" : ""}`}
          onClick={onToggle}
          tabIndex={-1}
        >
          {label}
        </SurfaceButton>
      )}
      <ControlButton
        variant="icon"
        tooltip={idle ? "Générations" : `Générations : ${label}`}
        aria-expanded={expanded}
        onClick={onToggle}
        data-job-entry
      >
        {idle ? <AiIcon size={iconSize.md} /> : <JobMark state={state} progress={progress} fresh={fresh} frame={frame} />}
      </ControlButton>
      {!!count && <span className={s.railCount}>{count}</span>}
    </span>
  );
}

function RailSound({ playing, frame, expanded, quiet, onToggle, onPlayPause }: SoundPiece) {
  return (
    <span className={s.railItem}>
      {!quiet && (
        <span className={`${s.railPlayer} material-frost`}>
          <ControlButton
            variant="icon"
            tooltip={playing ? "Mettre en pause" : "Reprendre"}
            onClick={onPlayPause}
            data-quick-pause
          >
            {playing ? <PauseIcon size={icon} /> : <PlayIcon size={icon} />}
          </ControlButton>
          <span className={s.segClip}>{sound.title}</span>
        </span>
      )}
      <ControlButton
        variant="icon"
        tooltip={`Lecture : ${sound.title}`}
        aria-expanded={expanded}
        onClick={onToggle}
        data-sound-entry
      >
        <SoundLevels playing={playing} frame={frame} />
      </ControlButton>
    </span>
  );
}

function Rail({ dock }: { dock: Dock }) {
  const jobs = jobSummary(dock.jobs);
  // A quiet word on arriving at a page, once, which folds away by itself.
  const [invite, setInvite] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setInvite(false), 6000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className={s.railDock} data-dock="rail">
      {dock.notice && <DoneNotice dock={dock} />}
      {dock.panel === "jobs" && <JobsPanel dock={dock} />}
      {dock.panel === "sound" && <SoundPanel dock={dock} />}
      <div className={`${s.railStack} motion-enter`} data-floating-piece data-bar>
        <span className={s.railItem}>
          {invite && !dock.mini && !dock.panel && !dock.notice && (
            <SurfaceButton
              className={`${s.railTag} ${s.railInvite} motion-unfold`}
              onClick={() => dock.setMini(true)}
              tabIndex={-1}
              data-invite
            >
              Une question sur cette page ?
            </SurfaceButton>
          )}
          <RailTutor open={dock.mini} onOpen={() => dock.setMini(!dock.mini)} />
        </span>
        <ControlGroup aria-label="Travaux et lecture" className={s.rail}>
          <RailJob
            {...jobs}
            fresh={dock.notice}
            count={jobs.count}
            expanded={dock.panel === "jobs"}
            quiet={!!dock.panel || dock.mini || dock.notice}
            onToggle={() => dock.toggle("jobs")}
          />
          {dock.audio && (
            <RailSound
              playing={dock.playing}
              expanded={dock.panel === "sound"}
              quiet={!!dock.panel || dock.mini}
              onToggle={() => dock.toggle("sound")}
              onPlayPause={() => dock.setPlaying(!dock.playing)}
            />
          )}
        </ControlGroup>
      </div>
    </div>
  );
}

/* ------------------------------ C · L'étagère: at the foot of the menu, floating over nothing - */

function ShelfTutor({ hover, open, onOpen }: TutorPiece) {
  return (
    <SurfaceButton
      className={s.shelfField}
      aria-pressed={open ?? false}
      aria-label={tutorName}
      data-tutor-entry
      data-hover={hover || undefined}
      onClick={onOpen}
    >
      <span className={s.tutorDisc}>
        <TutorNavIcon size={iconSize.md} />
      </span>
      <span className={s.rowText}>
        <span className={s.rowTitle}>{open ? "Tuteur ouvert" : `${tutorName}…`}</span>
        <span className={`${s.rowLine} ${s.segClip}`}>Sur cette page : {lesson.title}</span>
      </span>
    </SurfaceButton>
  );
}

function ShelfJob({ state, progress, label, fresh, frame, expanded, onToggle }: JobPiece) {
  return (
    <SurfaceButton
      className={s.shelfRow}
      aria-expanded={expanded}
      data-job-entry
      onClick={onToggle}
    >
      {label ? (
        <JobMark state={state} progress={progress} fresh={fresh} frame={frame} />
      ) : (
        <AiIcon size={iconSize.md} className={s.shelfQuiet} />
      )}
      <span className={`${s.rowTitle} ${s.segClip} ${fresh ? "motion-unfold" : ""}`} data-quiet={!label || undefined}>
        {label || "Aucun travail en cours"}
      </span>
      <MoreIcon size={icon} className={s.shelfQuiet} />
    </SurfaceButton>
  );
}

function ShelfSound({
  dock,
  playing,
  frame,
  expanded,
  onToggle,
  onPlayPause,
}: SoundPiece & { dock?: Dock }) {
  return (
    <div className={s.shelfSound} data-playing={playing || undefined}>
      <div className={s.shelfSoundHead}>
        <SurfaceButton
          className={s.shelfSoundMain}
          aria-expanded={expanded}
          aria-label={`Lecture : ${sound.title}`}
          onClick={onToggle}
          data-sound-entry
        >
          <SoundLevels playing={playing} frame={frame} />
          <span className={`${s.rowTitle} ${s.segClip}`}>{sound.title}</span>
        </SurfaceButton>
        <ControlButton
          variant="icon"
          tooltip={playing ? "Mettre en pause" : "Reprendre"}
          onClick={onPlayPause}
          data-quick-pause
        >
          {playing ? <PauseIcon size={icon} /> : <PlayIcon size={icon} />}
        </ControlButton>
      </div>
      {dock && <SeekBar dock={dock} times={false} />}
    </div>
  );
}

/** On a phone there is no menu to sit in: the same three make one strip the page stops above. */
function ShelfStrip({ dock }: { dock: Dock }) {
  const jobs = jobSummary(dock.jobs);
  return (
    <div className={`${s.strip} material-frost`} data-floating-piece data-bar="phone">
      {dock.mini ? (
        <span className={s.stripLabel}>Tuteur ouvert</span>
      ) : (
        <ShelfTutor open={dock.mini} onOpen={() => dock.setMini(true)} />
      )}
      <ControlGroup bare aria-label="Travaux et lecture" className={s.stripIcons}>
        <span className={s.railItem}>
          <ControlButton
            variant="icon"
            tooltip={jobs.label ? `Générations : ${jobs.label}` : "Générations"}
            aria-expanded={dock.panel === "jobs"}
            onClick={() => dock.toggle("jobs")}
            data-job-entry
          >
            {jobs.label ? (
              <JobMark state={jobs.state} progress={jobs.progress} fresh={dock.notice} />
            ) : (
              <AiIcon size={iconSize.md} />
            )}
          </ControlButton>
          {!!jobs.count && <span className={s.railCount}>{jobs.count}</span>}
        </span>
        {dock.audio && (
          <ControlButton
            variant="icon"
            tooltip={`Lecture : ${sound.title}`}
            aria-expanded={dock.panel === "sound"}
            onClick={() => dock.toggle("sound")}
            data-sound-entry
          >
            <SoundLevels playing={dock.playing} />
          </ControlButton>
        )}
      </ControlGroup>
    </div>
  );
}

/** When the learner has hidden the menu, the shelf folds into a capsule in the same corner. */
function ShelfFolded({ dock }: { dock: Dock }) {
  const jobs = jobSummary(dock.jobs);
  return (
    <ControlGroup aria-label="Toujours à portée" className={`${s.folded} motion-enter`} data-floating-piece data-bar>
      <ControlButton
        variant="icon"
        emphasis
        tooltip={tutorName}
        aria-pressed={dock.mini}
        onClick={() => dock.setMini(!dock.mini)}
        data-tutor-entry
      >
        <TutorNavIcon size={iconSize.md} />
      </ControlButton>
      <span className={s.railItem}>
        <ControlButton
          variant="icon"
          tooltip={`Générations : ${jobs.label}`}
          aria-expanded={dock.panel === "jobs"}
          onClick={() => dock.toggle("jobs")}
          data-job-entry
        >
          <JobMark state={jobs.state} progress={jobs.progress} fresh={dock.notice} />
        </ControlButton>
        {!!jobs.count && <span className={s.railCount}>{jobs.count}</span>}
      </span>
      {dock.audio && (
        <ControlButton
          variant="icon"
          tooltip={`Lecture : ${sound.title}`}
          aria-expanded={dock.panel === "sound"}
          onClick={() => dock.toggle("sound")}
          data-sound-entry
        >
          <SoundLevels playing={dock.playing} />
        </ControlButton>
      )}
    </ControlGroup>
  );
}

function Shelf({ dock, folded }: { dock: Dock; folded: boolean }) {
  const jobs = jobSummary(dock.jobs);
  return (
    <div className={s.shelfDock} data-dock="shelf" data-folded={folded || undefined}>
      <div className={s.shelfPanels}>
        {dock.notice && <DoneNotice dock={dock} />}
        {dock.panel === "jobs" && <JobsPanel dock={dock} split />}
        {dock.panel === "sound" && <SoundPanel dock={dock} />}
      </div>
      {folded ? (
        <ShelfFolded dock={dock} />
      ) : (
        <div className={`${s.shelf} motion-enter`} data-floating-piece data-bar="wide">
          {dock.audio && (
            <ShelfSound
              dock={dock}
              playing={dock.playing}
              expanded={dock.panel === "sound"}
              onToggle={() => dock.toggle("sound")}
              onPlayPause={() => dock.setPlaying(!dock.playing)}
            />
          )}
          <ShelfJob
            {...jobs}
            fresh={dock.notice}
            expanded={dock.panel === "jobs"}
            onToggle={() => dock.toggle("jobs")}
          />
          <ShelfTutor open={dock.mini} onOpen={() => dock.setMini(!dock.mini)} />
        </div>
      )}
      <ShelfStrip dock={dock} />
    </div>
  );
}

export function DockDirection({
  direction,
  dock,
  folded,
}: {
  direction: Direction;
  dock: Dock;
  folded: boolean;
}) {
  if (direction === "island") return <Island dock={dock} />;
  if (direction === "rail") return <Rail dock={dock} />;
  return <Shelf dock={dock} folded={folded} />;
}

export const pieces = {
  island: { Tutor: IslandTutor, Job: IslandJob, Sound: IslandSound },
  rail: { Tutor: RailTutor, Job: RailJob, Sound: RailSound },
  shelf: { Tutor: ShelfTutor, Job: ShelfJob, Sound: ShelfSound },
};
