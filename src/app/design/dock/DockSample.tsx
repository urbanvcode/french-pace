"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import Chip, { ChipRow } from "@/components/ui/Chip";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import Dialog from "@/components/ui/Dialog";
import FloatingLayer from "@/components/ui/FloatingLayer";
import {
  AiIcon,
  CancelIcon,
  CloseIcon,
  ContinueIcon,
  EditIcon,
  ExpandIcon,
  iconSize,
  SaveIcon,
  SendIcon,
  TutorNavIcon,
} from "@/components/ui/icons";
import { directions, lesson, scenes, type Direction, type Scene } from "./content";
import { DockDirection, pieces } from "./directions";
import { useDock, type Dock } from "./panels";
import s from "./dock.module.css";

const icon = iconSize.sm;

/** The page behind: a long read with its own main action, the worst case for anything floating. */
function PageBehind({ dock }: { dock: Dock }) {
  return (
    <article className={s.page}>
      <header className={s.pageHead}>
        <span className={s.pageSkill}>{lesson.skill}</span>
        <ControlButton
          size="row"
          icon={<EditIcon size={icon} />}
          onClick={() => dock.setPopup(true)}
          data-open-popup
        >
          Modifier
        </ControlButton>
      </header>
      <h1 className={s.pageTitle}>{lesson.title}</h1>
      {lesson.paragraphs.map((paragraph) => (
        <p key={paragraph.slice(0, 16)} className={s.pagePara}>
          {paragraph}
        </p>
      ))}
      <div className={s.pageBarPlace}>
      <div className={`${s.pageBar} material-frost`} data-page-actions>
        <span className={s.pageBarNote}>Question 3 sur 8</span>
        <ControlButton size="row" icon={<CancelIcon size={icon} />} data-page-cancel>
          Annuler
        </ControlButton>
        <ControlButton
          variant="primary"
          size="row"
          icon={<ContinueIcon size={icon} />}
          data-page-main
        >
          Continuer
        </ControlButton>
      </div>
      </div>
    </article>
  );
}

/** A stand-in for T.3d's docked mini window, to show the three around it. */
function MiniDock({ dock }: { dock: Dock }) {
  return (
    <aside className={`${s.mini} motion-enter`} data-mini-dock aria-label="Tuteur">
      <header className={s.miniHead}>
        <span className={s.panelTitle}>
          <TutorNavIcon size={iconSize.md} />
          Tuteur
        </span>
        <ControlGroup aria-label="Fenêtre du tuteur">
          <ControlButton variant="icon" tooltip="Ouvrir en grand">
            <ExpandIcon size={icon} />
          </ControlButton>
          <ControlButton variant="icon" tooltip="Fermer" onClick={() => dock.setMini(false)}>
            <CloseIcon size={icon} />
          </ControlButton>
        </ControlGroup>
      </header>
      <div className={s.miniBody}>
        <p className={s.miniAsk}>Pourquoi « séduise » et pas « séduit » ?</p>
        <p className={s.miniReply}>
          Après <em>bien que</em>, le français emploie toujours le subjonctif : l’action est
          présentée comme une concession, et non comme un simple fait.
        </p>
      </div>
      <div className={s.miniComposer} data-composer>
        <span className={s.miniPlaceholder}>Votre question…</span>
        <ControlButton variant="icon" emphasis tooltip="Envoyer">
          <SendIcon size={icon} />
        </ControlButton>
      </div>
    </aside>
  );
}

function Frame({
  at,
  freeze,
  children,
}: {
  at: string;
  freeze?: string;
  children: ReactNode;
}) {
  return (
    <figure
      className={s.frame}
      data-moment-frame
      style={{ "--freeze": freeze ?? "0ms" } as CSSProperties}
    >
      <div className={s.frozen}>{children}</div>
      <figcaption className={s.frameAt}>{at}</figcaption>
    </figure>
  );
}

function MomentRow({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <section className={s.momentRow}>
      <h2 className={s.momentTitle}>{title}</h2>
      <p className={s.momentNote}>{note}</p>
      <div className={s.frames}>{children}</div>
    </section>
  );
}

/** Motion as frozen moments: each frame is the real animation, paused at the time under it. */
function Moments({ direction }: { direction: Direction }) {
  const { Tutor, Job, Sound } = pieces[direction];
  const job = { state: "running", progress: 0.5, label: "Rédaction · 2 sur 4" } as const;
  return (
    <div className={s.moments} data-moments>
      <MomentRow
        title="Un travail arrive"
        note="Il monte un peu et apparaît, 240 ms. Il n’ouvre jamais rien par-dessus la page."
      >
        {["0 ms", "60 ms", "120 ms", "240 ms"].map((at) => (
          <Frame key={at} at={at} freeze={`-${parseInt(at, 10)}ms`}>
            <div className="motion-enter">
              <Job {...job} />
            </div>
          </Frame>
        ))}
      </MomentRow>
      <MomentRow
        title="Un travail se termine"
        note="L’anneau se ferme, une coche neutre se pose une seule fois, puis « Prêt ». Ensuite plus rien ne bouge."
      >
        <Frame at="Dernière étape">
          <Job state="running" progress={0.75} label="Audio · 4 sur 4" />
        </Frame>
        <Frame at="0 ms" freeze="0ms">
          <Job state="done" progress={1} label="Prêt" fresh />
        </Frame>
        <Frame at="140 ms" freeze="-140ms">
          <Job state="done" progress={1} label="Prêt" fresh />
        </Frame>
        <Frame at="420 ms, au repos" freeze="-420ms">
          <Job state="done" progress={1} label="Prêt" fresh />
        </Frame>
      </MomentRow>
      <MomentRow
        title="La lecture"
        note="Quatre barres lentes, 1,8 s par passage, jamais ensemble. En pause elles se couchent. Mouvement réduit : immobiles."
      >
        {["0 s", "0,4 s", "0,9 s"].map((at, index) => (
          <Frame key={at} at={at} freeze={`-${[0, 400, 900][index]}ms`}>
            <Sound playing />
          </Frame>
        ))}
        <Frame at="En pause">
          <Sound playing={false} />
        </Frame>
      </MomentRow>
      <MomentRow
        title="Le tuteur"
        note="Rien ne bouge au repos. Au survol, quelques mots s’ouvrent à côté de l’icône."
      >
        <Frame at="Au repos">
          <Tutor />
        </Frame>
        <Frame at="Survol, 60 ms" freeze="-60ms">
          <Tutor hover />
        </Frame>
        <Frame at="Survol, 240 ms" freeze="-240ms">
          <Tutor hover />
        </Frame>
        <Frame at="Tuteur ouvert">
          <Tutor open />
        </Frame>
      </MomentRow>
    </div>
  );
}

function Direction({
  direction,
  scene,
  bare,
  picker,
}: {
  direction: Direction;
  scene: Scene;
  bare: boolean;
  picker: ReactNode;
}) {
  const dock = useDock(scene);
  const folded = scene === "hidden";

  useEffect(() => {
    if (!folded) return;
    // The learner's own "hide the menu", as it reads on <html>, without touching what they saved.
    const before = document.documentElement.dataset.sidebarHidden;
    document.documentElement.dataset.sidebarHidden = "true";
    return () => {
      document.documentElement.dataset.sidebarHidden = before ?? "false";
    };
  }, [folded]);

  return (
    <div
      className={s.root}
      data-sample-root
      data-direction={direction}
      data-scene={scene}
      data-bare={bare || undefined}
      data-mini={dock.mini || undefined}
      data-popup={dock.popup || undefined}
      data-audio={dock.audio || undefined}
      data-folded={folded || undefined}
    >
      {picker}
      {scene === "moments" ? <Moments direction={direction} /> : <PageBehind dock={dock} />}
      {dock.mini && <MiniDock dock={dock} />}
      <Dialog
        open={dock.popup}
        onClose={() => dock.setPopup(false)}
        className="floating-clear"
        icon={<AiIcon size={iconSize.xl} />}
        title="Modifier l’activité"
        description="Vos réponses sont gardées. La nouvelle version se prépare en arrière-plan, et vous pouvez continuer à écouter."
        actions={
          <>
            <ControlButton
              size="comfortable"
              icon={<CancelIcon size={icon} />}
              onClick={() => dock.setPopup(false)}
              data-popup-cancel
            >
              Annuler
            </ControlButton>
            <ControlButton
              variant="primary"
              size="comfortable"
              icon={<SaveIcon size={icon} />}
              onClick={() => dock.setPopup(false)}
              data-popup-save
            >
              Enregistrer
            </ControlButton>
          </>
        }
      />
      {scene !== "moments" && (
        <FloatingLayer className={s.layerVars}>
          <DockDirection direction={direction} dock={dock} folded={folded} />
        </FloatingLayer>
      )}
    </div>
  );
}

export default function DockSample({
  direction: firstDirection,
  scene: firstScene,
  bare,
}: {
  direction: Direction;
  scene: Scene;
  bare: boolean;
}) {
  const [direction, setDirection] = useState(firstDirection);
  const [scene, setScene] = useState(firstScene);
  const picker = !bare && (
    <div className={s.picker}>
      <ChipRow label="Direction" className={s.pickerRow}>
        {directions.map((item) => (
          <Chip
            key={item.id}
            selected={item.id === direction}
            onClick={() => setDirection(item.id)}
          >
            {item.label}
          </Chip>
        ))}
      </ChipRow>
      <ChipRow label="Moment" className={s.pickerRow}>
        {scenes.map((item) => (
          <Chip key={item.id} selected={item.id === scene} onClick={() => setScene(item.id)}>
            {item.label}
          </Chip>
        ))}
      </ChipRow>
    </div>
  );
  // Each choice starts fresh from its scene.
  return (
    <Direction
      key={`${direction}-${scene}`}
      direction={direction}
      scene={scene}
      bare={bare}
      picker={picker}
    />
  );
}
