// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { JobMark, TutorMark, type JobMarkState } from "@/components/ui/ActivityMarks";
import Brand from "@/components/ui/Brand";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import { ShelfMark, useGesture, type MarkKind } from "@/components/ui/GlassMarks";
import {
  AddIcon,
  CloseIcon,
  CopyIcon,
  DarkThemeIcon,
  DeleteIcon,
  FinishIcon,
  HistoryIcon,
  HomeIcon,
  iconSize,
  LightThemeIcon,
  ListenIcon,
  NewsIcon,
  NoticeIcon,
  PauseIcon,
  PlayIcon,
  RefreshIcon,
  RestartIcon,
  SendIcon,
  SettingsIcon,
  StopIcon,
  TranslateIcon,
} from "@/components/ui/icons";
import { MarkLook } from "@/components/ui/mark-look-context";
import LiquidGlass from "@/components/ui/LiquidGlass";
import PageWash from "@/components/ui/PageWash";
import PlayPauseMark, { StopMark } from "@/components/ui/PlayPauseMark";
import Surface from "@/components/ui/Surface";
import Tabs from "@/components/ui/Tabs";
import { skillIcons } from "@/components/ui/skill-icons";
import { skillColors, skills, type SkillId } from "@/lib/skill-appearance";
import s from "./icons.module.css";

/* ------------------------------------------- Page frame ------------------------------------------- */

type Theme = "light" | "dark";
type Motion = "full" | "reduced";

/** The page's own switches change <html> for as long as it's open, and put back what was there. */
function usePageSwitches() {
  const [theme, setTheme] = useState<Theme>("light");
  const [motion, setMotion] = useState<Motion>("full");
  const before = useRef<{ theme?: string; motion?: string; scheme: string } | null>(null);
  useEffect(() => {
    const root = document.documentElement;
    before.current = {
      theme: root.dataset.theme,
      motion: root.dataset.reducedMotion,
      scheme: root.style.colorScheme,
    };
    setTheme(root.dataset.theme === "dark" ? "dark" : "light");
    return () => {
      const was = before.current;
      if (!was) return;
      if (was.theme) root.dataset.theme = was.theme;
      if (was.motion) root.dataset.reducedMotion = was.motion;
      else delete root.dataset.reducedMotion;
      root.style.colorScheme = was.scheme;
    };
  }, []);
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
  }, [theme]);
  useEffect(() => {
    document.documentElement.dataset.reducedMotion = String(motion === "reduced");
  }, [motion]);
  return { theme, setTheme, motion, setMotion };
}

type Look = { name: string; note?: string; content: ReactNode };

/** One item, in each of its looks side by side. */
function Compare({
  id,
  title,
  where,
  looks,
  children,
}: {
  id: string;
  title: string;
  where: string;
  looks: Look[];
  children?: ReactNode;
}) {
  return (
    <Surface as="section" material="panel" padding="none" className={s.item} data-icons-item={id}>
      <header className={s.itemHead}>
        <h2 className={s.itemTitle}>{title}</h2>
        <p className={s.where}>{where}</p>
        {children}
      </header>
      <div className={s.columns}>
        {looks.map((look, index) => (
          <div key={look.name} className={s.column} data-look-column={index}>
            <span className={s.columnName}>{look.name}</span>
            <div className={s.stage}>{look.content}</div>
            {look.note && <p className={s.note}>{look.note}</p>}
          </div>
        ))}
      </div>
    </Surface>
  );
}

/* ------------------------------------------- Bottom row ------------------------------------------- */

const MARK_NAMES: Record<MarkKind, string> = { bell: "Notifications", mail: "Messages", user: "Profil" };
/** Proposed tints, as in the compact menu: the flag's two colours, taking turns along the row. */
const TINT: Record<MarkKind | "tutor" | "queue", string> = {
  tutor: s.flagA,
  queue: s.flagB,
  bell: s.flagA,
  mail: s.flagB,
  user: s.flagA,
};

type RowState = { unread: number; arrivals: number; job: JobMarkState; fresh: boolean; tutorPlay: number };

function ShelfMarkButton({
  kind,
  proposed,
  separate,
  unread = 0,
  arrivals = 0,
}: {
  kind: MarkKind;
  proposed: boolean;
  separate: boolean;
  unread?: number;
  arrivals?: number;
}) {
  const { gesture, play, done } = useGesture();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (arrivals) play("arrive", true);
  }, [arrivals, play]);
  return (
    <span className={s.markItem}>
      <ControlButton
        variant="icon"
        size={separate ? "row" : undefined}
        tooltip={MARK_NAMES[kind]}
        aria-expanded={open}
        className={`${proposed ? TINT[kind] : ""} ${separate ? s.lifted : ""}`}
        data-sample-mark={kind}
        onPointerEnter={() => play("hover")}
        onClick={() => {
          if (!open) play("open", true);
          else if (kind === "mail") play("close", true);
          setOpen((now) => !now);
        }}
      >
        <ShelfMark kind={kind} gesture={gesture} open={open} onDone={done} />
      </ControlButton>
      {!!unread && (
        <span key={unread} className={`${s.badge} motion-mark`} data-sample-unread>
          {unread}
        </span>
      )}
    </span>
  );
}

function TutorButton({ proposed, separate, play }: { proposed: boolean; separate: boolean; play: number }) {
  const [again, setAgain] = useState(0);
  return (
    <ControlButton
      variant="icon"
      size="row"
      tooltip="Demander au tuteur"
      className={`${proposed ? TINT.tutor : ""} ${separate ? s.lifted : ""}`}
      data-sample-mark="tutor"
      onPointerEnter={() => setAgain((n) => n + 1)}
    >
      <TutorMark play={play + again} />
    </ControlButton>
  );
}

function QueueButton({ proposed, separate, state }: { proposed: boolean; separate: boolean; state: RowState }) {
  return (
    <ControlButton
      variant="icon"
      size="row"
      tooltip="File des générations IA"
      className={`${proposed ? TINT.queue : ""} ${separate ? s.lifted : ""}`}
      data-sample-mark="queue"
    >
      <JobMark state={state.job} progress={0.6} fresh={state.fresh} />
    </ControlButton>
  );
}

function ProposedRow({ state, form }: { state: RowState; form: "circles" | "capsule" }) {
  const separate = form === "circles";
  const marks = (
    <>
      <ShelfMarkButton kind="bell" proposed separate={separate} unread={state.unread} arrivals={state.arrivals} />
      <ShelfMarkButton kind="mail" proposed separate={separate} />
      <ShelfMarkButton kind="user" proposed separate={separate} />
    </>
  );
  return (
    <MarkLook.Provider value="drawn">
      <div className={s.shelfRow} data-icon-look="tinted">
        <TutorButton proposed separate={separate} play={state.tutorPlay} />
        <QueueButton proposed separate={separate} state={state} />
        {separate ? (
          marks
        ) : (
          <ControlGroup aria-label="Notifications, messages et profil" className="material-frost">
            {marks}
          </ControlGroup>
        )}
      </div>
    </MarkLook.Provider>
  );
}

/* ------------------------------------------- Menu circle ------------------------------------------ */

function MenuCircle() {
  const [open, setOpen] = useState(false);
  return (
    <LiquidGlass className={s.round}>
      <ControlButton
        variant="icon"
        size="row"
        className={s.glassCircle}
        tooltip={open ? "Fermer le menu" : "Ouvrir le menu"}
        aria-expanded={open}
        data-sample-menu-circle
        onClick={() => setOpen((now) => !now)}
      >
        <span key={String(open)} className={`${s.face} motion-mark`}>
          {open ? <CloseIcon size={iconSize.md} /> : <Brand variant="initial" size="md" />}
        </span>
      </ControlButton>
    </LiquidGlass>
  );
}

/* ---------------------------------------- Round icon buttons --------------------------------------- */

function IconSet() {
  const [pressed, setPressed] = useState(false);
  return (
    <div className={s.set}>
      <div className={s.setRow}>
        <ControlButton variant="icon" tooltip="Actualiser">
          <RefreshIcon size={iconSize.md} />
        </ControlButton>
        <ControlButton variant="icon" tooltip="Historique">
          <HistoryIcon size={iconSize.md} />
        </ControlButton>
        <ControlButton
          variant="icon"
          tooltip="Réglages (cliquez : sélectionné)"
          aria-pressed={pressed}
          onClick={() => setPressed((now) => !now)}
        >
          <SettingsIcon size={iconSize.md} />
        </ControlButton>
        <ControlButton variant="icon" danger tooltip="Supprimer">
          <DeleteIcon size={iconSize.md} />
        </ControlButton>
        <ControlButton variant="icon" tooltip="Copier (désactivé)" disabled>
          <CopyIcon size={iconSize.md} />
        </ControlButton>
      </div>
      <div className={s.setRow}>
        <ControlGroup aria-label="Outils">
          <ControlButton variant="icon" tooltip="Écouter">
            <ListenIcon size={iconSize.md} />
          </ControlButton>
          <ControlButton variant="icon" tooltip="Traduire">
            <TranslateIcon size={iconSize.md} />
          </ControlButton>
          <ControlButton variant="icon" tooltip="Recommencer">
            <RestartIcon size={iconSize.md} />
          </ControlButton>
        </ControlGroup>
        <ControlButton variant="icon" size="inline" tooltip="Ajouter un mot">
          <AddIcon size={iconSize.sm} />
        </ControlButton>
        <ControlButton variant="icon" emphasis tooltip="Envoyer">
          <SendIcon size={iconSize.md} />
        </ControlButton>
      </div>
    </div>
  );
}

const SKILLS = Object.keys(skills) as SkillId[];

function SkillIconRow() {
  return (
    <div className={s.setRow} data-icon-look="tinted">
      {SKILLS.map((skill) => {
        const Glyph = skillIcons[skill];
        return (
          <ControlButton
            key={skill}
            variant="icon"
            tooltip={`${skills[skill].label} : Actualiser`}
            style={{ "--control-tint": skillColors[skill] } as CSSProperties}
          >
            <Glyph size={iconSize.md} />
          </ControlButton>
        );
      })}
    </div>
  );
}

/* --------------------------------------------- Primary -------------------------------------------- */

function PrimaryRow({ skill }: { skill?: SkillId }) {
  return (
    <div
      className={s.setRow}
      style={skill ? ({ "--control-tint": skillColors[skill] } as CSSProperties) : undefined}
    >
      <ControlButton variant="primary" size="row" icon={<PlayIcon size={iconSize.md} />}>
        Commencer
      </ControlButton>
      <ControlButton variant="secondary" size="row" icon={<HistoryIcon size={iconSize.md} />}>
        Plus tard
      </ControlButton>
    </div>
  );
}

/* ---------------------------------------------- Sound --------------------------------------------- */

type SoundForm = "soft" | "bare" | "ring";

/** A sample player: it "plays" for a few seconds, so the ring has something to show. */
function useSamplePlay() {
  const [playing, setPlaying] = useState(true);
  const [progress, setProgress] = useState(0.25);
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setProgress((now) => (now >= 1 ? 0 : now + 0.02)), 300);
    return () => clearInterval(timer);
  }, [playing]);
  return { playing, progress, toggle: () => setPlaying((now) => !now) };
}

function SoundSet({ form }: { form: SoundForm }) {
  const { playing, progress, toggle } = useSamplePlay();
  const play = (
    <ControlButton
      variant="icon"
      size="row"
      emphasis={form === "soft"}
      tooltip={playing ? "Mettre en pause" : "Reprendre"}
      className={s.flagA}
      onClick={toggle}
    >
      <PlayPauseMark playing={playing} progress={form === "ring" ? progress : undefined} />
    </ControlButton>
  );
  const stop = (
    <ControlButton variant="icon" size="row" tooltip="Arrêter" className={s.flagB}>
      <StopMark />
    </ControlButton>
  );
  if (form === "bare")
    return (
      <ControlGroup aria-label="Lecture">
        {play}
        {stop}
      </ControlGroup>
    );
  return (
    <div className={s.setRow} data-icon-look={form === "soft" ? "tinted" : "white"}>
      {play}
      {stop}
    </div>
  );
}

/* ---------------------------------------------- Board --------------------------------------------- */

const MENU_SAMPLE: { name: string; skill?: SkillId; flag?: "a" | "b" }[] = [
  { name: "Tableau de bord", flag: "a" },
  { name: "Actualités faciles", flag: "b" },
  { name: skills.listening.label, skill: "listening" },
  { name: skills.speaking.label, skill: "speaking" },
];

export default function IconsBoard() {
  const { theme, setTheme, motion, setMotion } = usePageSwitches();
  const [row, setRow] = useState<RowState>({ unread: 1, arrivals: 0, job: "running", fresh: false, tutorPlay: 0 });
  return (
    <div className={s.page}>
      <PageWash />
      <header className={s.head}>
        <div>
          <h1 className={s.title}>Icônes et marques</h1>
          <p className={s.lede}>
            Le style du menu compact, partout : une icône au trait dans la couleur de ce qu’elle
            représente, sur un cercle doux de la même couleur, animée au survol, à l’appui et quand
            quelque chose change. Plus de verre, plus de charbon, plus de couleur pleine.
          </p>
        </div>
        <div className={s.switches}>
          <Tabs
            label="Thème"
            value={theme}
            onChange={setTheme}
            size="row"
            items={[
              { id: "light", label: "Clair", icon: <LightThemeIcon size={iconSize.sm} /> },
              { id: "dark", label: "Sombre", icon: <DarkThemeIcon size={iconSize.sm} /> },
            ]}
          />
          <Tabs
            label="Mouvement"
            value={motion}
            onChange={setMotion}
            size="row"
            items={[
              { id: "full", label: "Mouvement" },
              { id: "reduced", label: "Réduit" },
            ]}
          />
        </div>
      </header>

      <Surface as="section" material="panel" padding="none" className={s.item}>
        <header className={s.itemHead}>
          <h2 className={s.itemTitle}>Le modèle : le menu compact</h2>
          <p className={s.where}>
            Cercle doux de la couleur, icône au trait de la même couleur, plein quand c’est la page
            ouverte. Couleur de la compétence quand c’est une compétence, couleurs du drapeau sinon.
          </p>
        </header>
        <div className={s.model}>
          {MENU_SAMPLE.map((entry, index) => {
            const Glyph = entry.skill ? skillIcons[entry.skill] : index ? NewsIcon : HomeIcon;
            const colour = entry.skill
              ? skillColors[entry.skill]
              : entry.flag === "a"
                ? "var(--menu-flag-a)"
                : "var(--menu-flag-b)";
            return (
              <span key={entry.name} className={s.modelEntry}>
                <span
                  className={`compact-mark ${s.modelMark}`}
                  data-current={index === 0 || undefined}
                  style={{ "--row": colour } as CSSProperties}
                >
                  <Glyph size={iconSize.md} />
                </span>
                <span className={s.modelName}>{entry.name}</span>
              </span>
            );
          })}
        </div>
      </Surface>

      <Compare
        id="bottom-row"
        title="1. La rangée du bas · appliqué (A, cercles séparés)"
        where="Tuteur, file des générations, son, cloche avec son compteur, messages, profil : chacun son cercle teinté, marque au trait, compteur rouge du drapeau. Comme en bas de cette page."
        looks={[
          {
            name: "Appliqué",
            note: "Survolez : chaque marque bouge une fois. Cliquez la cloche, les messages ou le profil : le cercle s’approfondit, l’enveloppe s’ouvre.",
            content: <ProposedRow state={row} form="circles" />,
          },
        ]}
      >
        <div className={s.actions}>
          <ControlButton
            size="row"
            icon={<NoticeIcon size={iconSize.md} />}
            onClick={() => setRow((now) => ({ ...now, unread: now.unread + 1, arrivals: now.arrivals + 1 }))}
          >
            Une notification arrive
          </ControlButton>
          <ControlButton
            size="row"
            icon={<FinishIcon size={iconSize.md} />}
            onClick={() =>
              setRow((now) =>
                now.job === "done" ? { ...now, job: "running", fresh: false } : { ...now, job: "done", fresh: true },
              )
            }
          >
            {row.job === "done" ? "Une tâche reprend" : "Une tâche se termine"}
          </ControlButton>
          <ControlButton
            size="row"
            icon={<PlayIcon size={iconSize.md} />}
            onClick={() => setRow((now) => ({ ...now, tutorPlay: now.tutorPlay + 1 }))}
          >
            Le tuteur bouge
          </ControlButton>
        </div>
      </Compare>

      <Compare
        id="menu-circle"
        title="2. Le bouton qui ouvre et ferme le menu · gardé en verre"
        where="Le cercle du menu compact, en haut à gauche : verre liquide, initiale du logo, sans teinte. Cliquez : la croix apparaît."
        looks={[{ name: "Appliqué", content: <MenuCircle /> }]}
      />

      <Compare
        id="icon-buttons"
        title="3. Les boutons ronds, partout · deux looks au choix"
        where="Réglages, Apparence, Menu et boutons, « Boutons ronds ». Blanc par défaut. Dans une capsule, jamais de cercle par icône. Aucune couleur pleine : sélectionné ou principal, le cercle est seulement plus marqué."
        looks={[
          {
            name: "Blanc (par défaut)",
            note: "Un cercle blanc, l’icône en couleur, comme les pilules blanches à côté.",
            content: (
              <div data-icon-look="white">
                <IconSet />
              </div>
            ),
          },
          {
            name: "Cercle (réglage)",
            note: "Le cercle doux est toujours là, comme dans le menu compact.",
            content: (
              <div data-icon-look="tinted">
                <IconSet />
              </div>
            ),
          },
        ]}
      />

      <Compare
        id="competence-tint"
        title="3b. Sur l’écran d’une compétence"
        where="Les boutons ronds prennent la couleur de la compétence de l’écran, sinon le bleu du drapeau."
        looks={[{ name: "Cercle", content: <SkillIconRow /> }]}
      />

      <Compare
        id="primary"
        title="4. Le bouton principal avec texte · appliqué"
        where="Là où il y avait du noir : une pilule blanche, le texte foncé, seule l’icône dans la couleur de l’écran ou de la compétence. « Envoyer » et les autres actions rondes principales : un cercle blanc, l’icône en couleur. 103 dans l’application."
        looks={[
          { name: "Drapeau", content: <PrimaryRow /> },
          { name: "Compétence (expression orale)", content: <PrimaryRow skill="speaking" /> },
        ]}
      />

      <Compare
        id="sound"
        title="5. Lecture, pause et arrêt du son · B choisi et appliqué"
        where="Refait : une marque pleine et douce, aux coins arrondis. Cliquez : les deux barres de la pause se replient en triangle, et inversement. Rien ne bouge au repos."
        looks={[
          {
            name: "A · cercle doux",
            note: "La lecture dans un cercle teinté un peu plus marqué, l’arrêt à côté.",
            content: <SoundSet form="soft" />,
          },
          {
            name: "B · sans cercle",
            note: "Dans une capsule, sans cercle au repos ; le cercle vient au survol.",
            content: <SoundSet form="bare" />,
          },
          {
            name: "C · anneau de lecture",
            note: "Un anneau autour de la lecture montre où en est le son ; il n’avance que pendant la lecture.",
            content: <SoundSet form="ring" />,
          },
        ]}
      />

      <Surface as="section" material="panel" padding="none" className={s.item}>
        <header className={s.itemHead}>
          <h2 className={s.itemTitle}>Ce qui ne change pas</h2>
        </header>
        <ul className={s.list}>
          <li>Les tailles et les zones de clic : même diamètre, mêmes noms de boutons, mêmes infobulles.</li>
          <li>Le vert reste réservé aux bonnes réponses.</li>
          <li>Rien ne bouge au repos ; en mouvement réduit, chaque état est déjà fini.</li>
          <li>
            Le menu compact garde son style : c’est le modèle, avec son plein pour la page ouverte. Les onglets du bord d’écran sur téléphone ne
            changent pas.
          </li>
        </ul>
      </Surface>
    </div>
  );
}
