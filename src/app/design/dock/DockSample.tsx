// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useContext, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { MarkLook, TutorMark } from "@/components/ui/ActivityMarks";
import type { MarkLookName } from "@/lib/mark-look";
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
  const lottie = useContext(MarkLook) === "lottie";
  const job = { state: "running", progress: 0.5, label: "Rédaction · 2 sur 4" } as const;
  return (
    <div className={s.moments} data-moments>
      <MomentRow
        title="Un travail arrive"
        note={
          lottie
            ? "Il monte un peu et apparaît, 240 ms, avec Perles. Il n’ouvre jamais rien par-dessus la page."
            : "Il monte un peu et apparaît, 240 ms. L’anneau montre les étapes et respire lentement. Il n’ouvre jamais rien par-dessus la page."
        }
      >
        {["0 ms", "60 ms", "120 ms", "240 ms"].map((at) => (
          <Frame key={at} at={at} freeze={`-${parseInt(at, 10)}ms`}>
            <div className="motion-enter">
              <Job {...job} frame={30} />
            </div>
          </Frame>
        ))}
      </MomentRow>
      <MomentRow
        title="Un travail se termine"
        note={
          lottie
            ? "Goutte se joue une seule fois, puis « Prêt » s’ouvre à côté. Ensuite plus rien ne bouge."
            : "L’anneau se ferme, une coche neutre se pose une seule fois, puis « Prêt ». Ensuite plus rien ne bouge."
        }
      >
        <Frame at="Dernière étape">
          <Job state="running" progress={0.75} label="Audio · 4 sur 4" frame={70} />
        </Frame>
        <Frame at={lottie ? "0,3 s" : "0 ms"} freeze="0ms">
          <Job state="done" progress={1} label="Prêt" fresh frame={9} />
        </Frame>
        <Frame at={lottie ? "1 s" : "140 ms"} freeze="-140ms">
          <Job state="done" progress={1} label="Prêt" fresh frame={30} />
        </Frame>
        <Frame at={lottie ? "2,2 s, au repos" : "420 ms, au repos"} freeze="-420ms">
          <Job state="done" progress={1} label="Prêt" fresh frame={65} />
        </Frame>
      </MomentRow>
      <MomentRow
        title="La lecture"
        note={
          lottie
            ? "Onde, la même animation de voix qu’aujourd’hui. En pause, ou en mouvement réduit, elle reste sur son image fixe."
            : "Quatre barres lentes, 1,8 s par passage, jamais ensemble. En pause elles se couchent. Mouvement réduit : immobiles."
        }
      >
        {(lottie ? ["0 s", "1,5 s", "3 s"] : ["0 s", "0,4 s", "0,9 s"]).map((at, index) => (
          <Frame key={at} at={at} freeze={`-${[0, 400, 900][index]}ms`}>
            <Sound playing frame={[0, 45, 90][index]} />
          </Frame>
        ))}
        <Frame at="En pause">
          <Sound playing={false} />
        </Frame>
      </MomentRow>
      <MomentRow
        title="Le tuteur"
        note={
          lottie
            ? "Bulle : elle gonfle à peine, et trois perles montent l’une après l’autre, comme avant de parler. Une seule fois, puis repos."
            : "La même idée à l’encre de la page : trois points montent dans la bulle. Une seule fois, puis repos."
        }
      >
        {[
          { at: "Au repos", frame: 60, freeze: "0ms", play: 0 },
          { at: "0,5 s", frame: 15, freeze: "-200ms", play: 1 },
          { at: "0,9 s", frame: 27, freeze: "-420ms", play: 1 },
          { at: "1,4 s", frame: 42, freeze: "-650ms", play: 1 },
        ].map((moment) => (
          <Frame key={moment.at} at={moment.at} freeze={moment.freeze}>
            <span className={s.tutorFrame}>
              <TutorMark play={moment.play} frame={moment.frame} />
            </span>
          </Frame>
        ))}
      </MomentRow>
      <p className={s.momentNote}>
        Elle ne tourne jamais en boucle : une fois au survol ou au clavier, une fois en arrivant sur
        une page, au plus toutes les cinq minutes, et jamais dans un onglet caché. Le reste du temps
        elle ne consomme rien. Mouvement réduit : immobile.
      </p>
    </div>
  );
}

function Direction({
  direction,
  scene,
  bare,
  marks,
  picker,
}: {
  direction: Direction;
  scene: Scene;
  bare: boolean;
  marks: MarkLookName;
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
    <MarkLook.Provider value={marks}>
    <div
      className={s.root}
      data-sample-root
      data-marks={marks}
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
        <FloatingLayer>
          <DockDirection direction={direction} dock={dock} folded={folded} />
        </FloatingLayer>
      )}
    </div>
    </MarkLook.Provider>
  );
}

export default function DockSample({
  direction: firstDirection,
  scene: firstScene,
  marks: firstMarks,
  bare,
}: {
  direction: Direction;
  scene: Scene;
  marks: MarkLookName;
  bare: boolean;
}) {
  const [direction, setDirection] = useState(firstDirection);
  const [scene, setScene] = useState(firstScene);
  const [marks, setMarks] = useState(firstMarks);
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
      <ChipRow label="Animations" className={s.pickerRow}>
        <Chip selected={marks === "drawn"} onClick={() => setMarks("drawn")}>
          Anneau et barres
        </Chip>
        <Chip selected={marks === "lottie"} onClick={() => setMarks("lottie")}>
          Perles, Goutte et Onde
        </Chip>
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
      marks={marks}
      picker={picker}
    />
  );
}
