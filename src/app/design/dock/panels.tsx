// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState } from "react";
import { JobMark, SoundLevels, type JobMarkState } from "@/components/ui/ActivityMarks";
import Chip, { ChipRow } from "@/components/ui/Chip";
import ControlButton, { ControlGroup, ControlLink } from "@/components/ui/ControlButton";
import {
  AiIcon,
  CloseIcon,
  CorrectIcon,
  DeleteIcon,
  DurationIcon,
  iconSize,
  KaraokeIcon,
  LessonIcon,
  MoreIcon,
  MoveUpIcon,
  OpenIcon,
  PauseIcon,
  PlayIcon,
  RestartIcon,
  RunNextIcon,
  SeekBackIcon,
  SeekForwardIcon,
  SettingsIcon,
  SpeedIcon,
  StopIcon,
} from "@/components/ui/icons";
import Slider from "@/components/ui/Slider";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import Toggle from "@/components/ui/Toggle";
import { recent, sceneState, sound, type Job, type Scene, type Tab } from "./content";
import s from "./dock.module.css";

const icon = iconSize.sm;
const speeds = ["0,75", "1", "1,25", "1,5"];

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/** The state behind one direction: a sample only, with no job, sound or request behind it. */
export function useDock(scene: Scene) {
  const first = sceneState(scene);
  const [jobs, setJobs] = useState<Job[]>(first.jobs);
  const [panel, setPanel] = useState(first.panel);
  const [tab, setTab] = useState<Tab>(first.tab);
  const [openRows, setOpenRows] = useState<string[]>(first.openRows);
  const [selected, setSelected] = useState<string | null>(first.openRows[0] ?? null);
  const [audio, setAudio] = useState(first.audio);
  const [playing, setPlaying] = useState(true);
  const [position, setPosition] = useState(sound.position);
  const [speed, setSpeed] = useState("1");
  const [karaoke, setKaraoke] = useState(true);
  const [popup, setPopup] = useState(first.popup);
  const [mini, setMini] = useState(first.mini);
  const [notice, setNotice] = useState(first.notice);

  useEffect(() => {
    if (first.popupOnLoad) setPopup(true);
    // Once, for the scene this sample opened on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!notice) return;
    // What the tab title setting does: the sample shows it for as long as the notice stands.
    const before = document.title;
    // Again shortly after: the app's own page title can arrive after this effect.
    const show = () => {
      document.title = "✓ Prêt · FrenchPace";
    };
    show();
    const timer = setInterval(show, 300);
    return () => {
      clearInterval(timer);
      document.title = before;
    };
  }, [notice]);

  return {
    jobs,
    panel,
    tab,
    openRows,
    selected,
    audio,
    playing,
    position,
    speed,
    karaoke,
    popup,
    mini,
    notice,
    setTab,
    setPosition,
    setSpeed,
    setKaraoke,
    // A panel can't stay on top of a popup's own buttons. What was in it is kept for reopening.
    setPopup: (open: boolean) => {
      if (open) setPanel(null);
      setPopup(open);
    },
    setMini,
    setNotice,
    setPlaying,
    toggle: (next: "jobs" | "sound") => setPanel((now) => (now === next ? null : next)),
    close: () => setPanel(null),
    stopSound: () => {
      setAudio(false);
      setPanel((now) => (now === "sound" ? null : now));
    },
    seek: (by: number) =>
      setPosition((now) => Math.max(0, Math.min(sound.duration, now + by))),
    toggleRow: (id: string) => {
      setSelected(id);
      setOpenRows((now) => (now.includes(id) ? now.filter((row) => row !== id) : [...now, id]));
    },
    runNext: (id: string) =>
      setJobs((now) => {
        const job = now.find((item) => item.id === id);
        if (!job) return now;
        const rest = now.filter((item) => item.id !== id);
        const at = rest.findIndex((item) => item.status === "queued");
        return at < 0 ? now : [...rest.slice(0, at), job, ...rest.slice(at)];
      }),
    moveUp: (id: string) =>
      setJobs((now) => {
        const at = now.findIndex((item) => item.id === id);
        if (at < 1 || now[at - 1].status !== "queued") return now;
        const next = [...now];
        [next[at - 1], next[at]] = [next[at], next[at - 1]];
        return next;
      }),
    retry: (id: string) =>
      setJobs((now) =>
        now.map((item) =>
          item.id === id ? { ...item, status: "queued", reason: undefined } : item,
        ),
      ),
    remove: (id: string) => setJobs((now) => now.filter((item) => item.id !== id)),
  };
}
export type Dock = ReturnType<typeof useDock>;

const stepsDone = (job: Job) => job.steps.filter((step) => step.state === "done").length;

/** The whole list in a few words, for what shows while the panel is closed. */
export function jobSummary(jobs: Job[]) {
  const failed = jobs.filter((job) => job.status === "failed").length;
  const active = jobs.filter((job) => job.status === "running" || job.status === "queued").length;
  const run = jobs.find((job) => job.status === "running");
  const step = run?.steps.find((item) => item.state === "running");
  const state: JobMarkState = run
    ? "running"
    : failed
      ? "failed"
      : jobs.every((job) => job.status === "done") && jobs.length
        ? "done"
        : "queued";
  const progress = run ? stepsDone(run) / run.steps.length : 0;
  const parts = [
    active === 1 && step
      ? `${step.label} · ${stepsDone(run!) + 1} sur ${run!.steps.length}`
      : active
        ? `${active} travaux`
        : state === "done"
          ? "Prêt"
          : "",
    failed ? `${failed} échec` : "",
  ].filter(Boolean);
  return { state, progress, label: parts.join(" · "), count: active + failed, failed, active };
}

function statusLine(job: Job, place: number) {
  if (job.status === "running") {
    const step = job.steps.find((item) => item.state === "running");
    return `${step?.label} · ${stepsDone(job) + 1} sur ${job.steps.length}`;
  }
  if (job.status === "queued") return place === 1 ? "Passe ensuite" : `En attente · ${place}ᵉ`;
  if (job.status === "failed") return "N’a pas abouti";
  return job.ended ?? "Prêt";
}

const markFor = (job: Job): JobMarkState =>
  job.status === "done" ? "done" : job.status;

function JobDetails({ job, dock }: { job: Job; dock: Dock }) {
  const place = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // A failure's reason and Retry should be in view as soon as it opens, even in a long list.
    if (job.status === "failed") place.current?.scrollIntoView({ block: "nearest" });
    // Once, when the details open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div ref={place} className={`${s.details} motion-fade-in`} data-job-details={job.id}>
      {job.steps.length > 0 && (
        <ol className={s.steps} aria-label="Étapes">
          {job.steps.map((step) => (
            <li key={step.label} className={s.step} data-state={step.state}>
              <span className={s.stepDot}>
                {step.state === "done" && <CorrectIcon size={iconSize.xs} />}
              </span>
              {step.label}
            </li>
          ))}
        </ol>
      )}
      {job.elapsed && (
        <p className={s.elapsed}>
          <DurationIcon size={icon} />
          {job.status === "running" ? `${job.elapsed} jusqu’ici` : `Arrêté après ${job.elapsed}`}
        </p>
      )}
      {job.status === "queued" && (
        <p className={s.elapsed}>
          <DurationIcon size={icon} />
          Commence dès qu’une place se libère.
        </p>
      )}
      {job.reason && <p className={s.reason}>{job.reason}</p>}
      <div className={s.detailActions}>
        {job.status === "failed" && (
          <>
            <ControlButton
              variant="primary"
              size="row"
              icon={<RestartIcon size={icon} />}
              onClick={() => dock.retry(job.id)}
            >
              Réessayer
            </ControlButton>
            <ControlButton
              size="row"
              icon={<DeleteIcon size={icon} />}
              onClick={() => dock.remove(job.id)}
            >
              Retirer
            </ControlButton>
          </>
        )}
        {job.status === "running" && (
          <ControlGroup aria-label="Ce travail">
            <ControlButton variant="icon" tooltip="Mettre en pause">
              <PauseIcon size={icon} />
            </ControlButton>
            <ControlButton variant="icon" tooltip="Arrêter" onClick={() => dock.remove(job.id)}>
              <StopIcon size={icon} />
            </ControlButton>
          </ControlGroup>
        )}
        {job.status === "queued" && (
          <ControlButton
            size="row"
            icon={<DeleteIcon size={icon} />}
            onClick={() => dock.remove(job.id)}
          >
            Retirer
          </ControlButton>
        )}
      </div>
    </div>
  );
}

function JobRow({
  job,
  place,
  dock,
  split,
}: {
  job: Job;
  place: number;
  dock: Dock;
  split: boolean;
}) {
  const open = split ? dock.selected === job.id : dock.openRows.includes(job.id);
  return (
    <li className={`${s.row} motion-enter`} data-job={job.id} data-status={job.status}>
      <div className={s.rowHead} data-selected={(split && open) || undefined}>
        <SurfaceButton
          className={s.rowMain}
          aria-expanded={open}
          onClick={() => dock.toggleRow(job.id)}
        >
          <JobMark
            state={markFor(job)}
            progress={job.steps.length ? stepsDone(job) / job.steps.length : 0}
          />
          <span className={s.rowText}>
            <span className={s.rowTitle}>{job.title}</span>
            <span className={s.rowLine}>
              {job.kind} · {statusLine(job, place)}
            </span>
          </span>
          <MoreIcon size={icon} className={s.rowMore} data-open={open || undefined} />
        </SurfaceButton>
        {job.status === "queued" && (
          <ControlGroup aria-label={`Ordre de ${job.title}`} className={s.rowCapsule}>
            <ControlButton
              variant="icon"
              tooltip="Lancer ensuite"
              onClick={() => dock.runNext(job.id)}
              data-run-next={job.id}
            >
              <RunNextIcon size={icon} />
            </ControlButton>
            <ControlButton
              variant="icon"
              tooltip="Monter d’une place"
              onClick={() => dock.moveUp(job.id)}
            >
              <MoveUpIcon size={icon} />
            </ControlButton>
          </ControlGroup>
        )}
        {job.status === "failed" && (
          <ControlButton
            variant="icon"
            size="row"
            tooltip="Réessayer"
            onClick={() => dock.retry(job.id)}
            data-retry={job.id}
          >
            <RestartIcon size={icon} />
          </ControlButton>
        )}
        {job.status === "done" && (
          <ControlLink href="#resultat" size="row" icon={<OpenIcon size={icon} />}>
            Ouvrir
          </ControlLink>
        )}
      </div>
      {open && !split && <JobDetails job={job} dock={dock} />}
    </li>
  );
}

function NowTab({ dock, split }: { dock: Dock; split: boolean }) {
  const queued = dock.jobs.filter((job) => job.status === "queued");
  const selected = dock.jobs.find((job) => job.id === dock.selected);
  if (!dock.jobs.length)
    return (
      <p className={s.empty}>
        Aucun travail en cours. Ce que vous lancez apparaît ici, et les résultats restent dans
        l’historique.
      </p>
    );
  return (
    <div className={split ? s.split : undefined}>
      <div>
        <ol className={s.rows}>
          {dock.jobs.map((job) => (
            <JobRow
              key={job.id}
              job={job}
              place={queued.indexOf(job) + 1}
              dock={dock}
              split={split}
            />
          ))}
        </ol>
        <div className={s.panelFoot}>
          <ControlGroup aria-label="Toute la file">
            <ControlButton variant="icon" tooltip="Tout mettre en pause">
              <PauseIcon size={icon} />
            </ControlButton>
            <ControlButton variant="icon" tooltip="Tout arrêter">
              <StopIcon size={icon} />
            </ControlButton>
            <ControlButton variant="icon" tooltip="Tout retirer">
              <DeleteIcon size={icon} />
            </ControlButton>
          </ControlGroup>
        </div>
      </div>
      {split && (
        <div className={s.splitDetail}>
          {selected ? (
            <>
              <p className={s.detailTitle}>{selected.title}</p>
              <p className={s.rowLine}>{selected.kind}</p>
              <JobDetails job={selected} dock={dock} />
            </>
          ) : (
            <p className={s.empty}>Choisissez un travail pour voir ses étapes.</p>
          )}
        </div>
      )}
    </div>
  );
}

function HistoryTab() {
  return (
    <div>
      <p className={s.tabNote}>Vos derniers travaux, effacés après 7 jours.</p>
      <ol className={s.rows}>
        {recent.map((job) => (
          <li key={job.id} className={s.row} data-history={job.id}>
            <div className={s.rowHead}>
              <span className={s.rowStatic}>
                <JobMark state={markFor(job)} />
                <span className={s.rowText}>
                  <span className={s.rowTitle}>{job.title}</span>
                  <span className={s.rowLine}>
                    {job.kind} · {job.ended}
                  </span>
                </span>
              </span>
              {job.status === "done" ? (
                <ControlLink href="#resultat" size="row" icon={<OpenIcon size={icon} />}>
                  Ouvrir
                </ControlLink>
              ) : (
                <ControlButton variant="icon" size="row" tooltip="Réessayer">
                  <RestartIcon size={icon} />
                </ControlButton>
              )}
            </div>
          </li>
        ))}
      </ol>
      <div className={s.panelFoot}>
        <ControlButton size="row" icon={<DeleteIcon size={icon} />}>
          Vider l’historique
        </ControlButton>
      </div>
    </div>
  );
}

function SettingsTab() {
  const [show, setShow] = useState("job");
  const [clean, setClean] = useState("7d");
  const [autoClose, setAutoClose] = useState(true);
  const [toast, setToast] = useState(true);
  const [title, setTitle] = useState(true);
  return (
    <div className={s.settings} data-queue-settings>
      <div className={s.setting}>
        <span className={s.settingLabel}>Afficher la file</span>
        <Tabs
          label="Afficher la file"
          value={show}
          onChange={setShow}
          items={[
            { id: "always", label: "Toujours" },
            { id: "job", label: "Pendant un travail" },
            { id: "never", label: "Masquée" },
          ]}
        />
        <span className={s.settingHint}>
          Masquée, elle reste à portée dans le menu et vous prévient seulement si un travail échoue.
        </span>
      </div>
      <div className={s.setting}>
        <span className={s.settingLabel}>Effacer les travaux terminés</span>
        <Tabs
          label="Effacer les travaux terminés"
          value={clean}
          onChange={setClean}
          items={[
            { id: "1h", label: "Après 1 h" },
            { id: "1d", label: "1 jour" },
            { id: "7d", label: "7 jours" },
            { id: "never", label: "Jamais" },
          ]}
        />
        <span className={s.settingHint}>
          Seule la ligne s’efface : vos résultats restent dans l’app. Un échec reste jusqu’à ce que
          vous le retiriez.
        </span>
      </div>
      <Toggle
        label="Refermer quand tout est terminé"
        checked={autoClose}
        onChange={(event) => setAutoClose(event.currentTarget.checked)}
      />
      <Toggle
        label="Petite notification quand c’est prêt"
        checked={toast}
        onChange={(event) => setToast(event.currentTarget.checked)}
      />
      <Toggle
        label="L’indiquer dans le titre de l’onglet"
        hint="« ✓ Prêt · FrenchPace », utile quand vous êtes sur un autre onglet."
        checked={title}
        onChange={(event) => setTitle(event.currentTarget.checked)}
      />
      <div className={s.panelFoot}>
        <ControlLink href="/settings" size="row" icon={<SettingsIcon size={icon} />}>
          Tous les réglages
        </ControlLink>
      </div>
    </div>
  );
}

/** The queue's one panel: what runs, what ran and its settings. Each direction sets its place. */
export function JobsPanel({ dock, split = false }: { dock: Dock; split?: boolean }) {
  return (
    <section
      className={`${s.panel} material-frost motion-enter`}
      data-floating-piece data-panel="jobs"
      data-split={split || undefined}
      aria-label="Générations"
    >
      <header className={s.panelHead}>
        <span className={s.panelTitle}>
          <AiIcon size={iconSize.md} />
          Générations
        </span>
        <ControlButton variant="icon" tooltip="Fermer" onClick={dock.close}>
          <CloseIcon size={icon} />
        </ControlButton>
      </header>
      <Tabs
        label="Générations"
        value={dock.tab}
        onChange={dock.setTab}
        items={[
          { id: "now", label: "En cours" },
          { id: "history", label: "Historique" },
          { id: "settings", label: "Réglages" },
        ]}
      />
      <div className={s.panelBody}>
        {dock.tab === "now" && <NowTab dock={dock} split={split} />}
        {dock.tab === "history" && <HistoryTab />}
        {dock.tab === "settings" && <SettingsTab />}
      </div>
    </section>
  );
}

export function SeekBar({ dock, times = true }: { dock: Dock; times?: boolean }) {
  return (
    <div className={s.seek}>
      <Slider
        compact
        label="Position dans la lecture"
        valueLabel={`${clock(dock.position)} sur ${clock(sound.duration)}`}
        value={dock.position}
        min={0}
        max={sound.duration}
        step={1}
        onChange={dock.setPosition}
      />
      {times && (
        <span className={s.seekTimes}>
          <span data-seek-now>{clock(dock.position)}</span>
          <span>{clock(sound.duration)}</span>
        </span>
      )}
    </div>
  );
}

/** The sound player's panel: what plays, the current sentence, seek and speed. */
export function SoundPanel({ dock }: { dock: Dock }) {
  return (
    <section
      className={`${s.panel} ${s.soundPanel} material-frost motion-enter`}
      data-floating-piece data-panel="sound"
      aria-label="Lecture audio"
    >
      <header className={s.panelHead}>
        <span className={s.panelTitle}>
          <SoundLevels playing={dock.playing} />
          {dock.playing ? "Lecture en cours" : "Lecture en pause"}
        </span>
        <ControlButton variant="icon" tooltip="Réduire" onClick={dock.close}>
          <CloseIcon size={icon} />
        </ControlButton>
      </header>
      <div>
        <p className={s.soundTitle}>{sound.title}</p>
        <p className={s.rowLine}>{sound.kind}</p>
      </div>
      <p className={s.sentence} data-sentence>
        {sound.sentence}
      </p>
      <SeekBar dock={dock} />
      <div className={s.transport}>
        <ControlButton
          variant="icon"
          size="row"
          tooltip="Reculer de 10 secondes"
          onClick={() => dock.seek(-10)}
        >
          <SeekBackIcon size={iconSize.md} />
        </ControlButton>
        <ControlButton
          variant="icon"
          size="row"
          emphasis
          tooltip={dock.playing ? "Mettre en pause" : "Reprendre"}
          onClick={() => dock.setPlaying(!dock.playing)}
          data-play-pause
        >
          {dock.playing ? <PauseIcon size={iconSize.md} /> : <PlayIcon size={iconSize.md} />}
        </ControlButton>
        <ControlButton
          variant="icon"
          size="row"
          tooltip="Avancer de 10 secondes"
          onClick={() => dock.seek(10)}
        >
          <SeekForwardIcon size={iconSize.md} />
        </ControlButton>
      </div>
      <div className={s.speedRow}>
        <SpeedIcon size={icon} className={s.speedIcon} />
        <ChipRow label="Vitesse de lecture" className={s.speeds}>
          {speeds.map((value) => (
            <Chip
              key={value}
              selected={dock.speed === value}
              onClick={() => dock.setSpeed(value)}
            >
              {value}×
            </Chip>
          ))}
        </ChipRow>
      </div>
      <div className={s.panelFoot} data-spread>
        <ControlLink href="#activite" size="row" icon={<LessonIcon size={icon} />}>
          Revenir à l’activité
        </ControlLink>
        <ControlGroup aria-label="Lecture">
          <ControlButton
            variant="icon"
            tooltip={dock.karaoke ? "Désactiver le karaoké" : "Activer le karaoké"}
            aria-pressed={dock.karaoke}
            onClick={() => dock.setKaraoke(!dock.karaoke)}
          >
            <KaraokeIcon size={icon} />
          </ControlButton>
          <ControlButton variant="icon" tooltip="Arrêter la lecture" onClick={dock.stopSound}>
            <StopIcon size={icon} />
          </ControlButton>
        </ControlGroup>
      </div>
    </section>
  );
}

/** The small notice when a job finishes. The tab title says the same (useDock). */
export function DoneNotice({ dock }: { dock: Dock }) {
  return (
    <div className={`${s.notice} material-frost motion-enter`} role="status" data-floating-piece data-notice>
      <JobMark state="done" fresh />
      <span className={s.rowText}>
        <span className={s.rowTitle}>Le subjonctif présent est prêt</span>
        <span className={s.rowLine}>Leçon · 3 min 05 s</span>
      </span>
      <ControlLink href="#resultat" size="row" variant="primary" icon={<OpenIcon size={icon} />}>
        Ouvrir
      </ControlLink>
      <ControlButton
        variant="icon"
        size="row"
        tooltip="Fermer la notification"
        onClick={() => dock.setNotice(false)}
      >
        <CloseIcon size={icon} />
      </ControlButton>
    </div>
  );
}
