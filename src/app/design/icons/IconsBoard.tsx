"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { JobMark, TutorMark, type JobMarkState } from "@/components/ui/ActivityMarks";
import Brand from "@/components/ui/Brand";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import {
  ShelfMark,
  SoundPauseIcon,
  SoundPlayIcon,
  SoundStopIcon,
  useGesture,
  type MarkKind,
} from "@/components/ui/GlassMarks";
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
import LiquidGlass from "@/components/ui/LiquidGlass";
import { MarkLook } from "@/components/ui/mark-look-context";
import PageWash from "@/components/ui/PageWash";
import Surface from "@/components/ui/Surface";
import Tabs from "@/components/ui/Tabs";
import { skillIcons } from "@/components/ui/skill-icons";
import { skillColors, skills, type SkillId } from "@/lib/skill-appearance";
import shelf from "@/components/shelf/ShelfButtons.module.css";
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

/** One item: what we have, then one or two proposals, side by side. */
function Compare({
  id,
  title,
  where,
  current,
  proposals,
}: {
  id: string;
  title: string;
  where: string;
  current: ReactNode;
  proposals: Look[];
}) {
  return (
    <Surface as="section" material="panel" padding="none" className={s.item} data-icons-item={id}>
      <header className={s.itemHead}>
        <h2 className={s.itemTitle}>{title}</h2>
        <p className={s.where}>{where}</p>
      </header>
      <div className={s.columns} data-columns={proposals.length + 1}>
        <div className={s.column} data-look-column="current">
          <span className={s.columnName}>Actuel</span>
          <div className={s.stage}>{current}</div>
        </div>
        {proposals.map((look, index) => (
          <div key={look.name} className={s.column} data-look-column={`proposal-${index + 1}`}>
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
        <span key={unread} className={`${proposed ? s.badge : shelf.count} motion-mark`} data-sample-unread>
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

function CurrentRow({ state }: { state: RowState }) {
  return (
    <MarkLook.Provider value="lottie">
      <div className={s.shelfRow}>
        <LiquidGlass className={s.round}>
          <TutorButton proposed={false} separate={false} play={state.tutorPlay} />
        </LiquidGlass>
        <LiquidGlass className={s.round}>
          <QueueButton proposed={false} separate={false} state={state} />
        </LiquidGlass>
        <LiquidGlass className={s.capsule}>
          <ControlGroup bare aria-label="Notifications, messages et profil">
            <ShelfMarkButton kind="bell" proposed={false} separate={false} unread={state.unread} arrivals={state.arrivals} />
            <ShelfMarkButton kind="mail" proposed={false} separate={false} />
            <ShelfMarkButton kind="user" proposed={false} separate={false} />
          </ControlGroup>
        </LiquidGlass>
      </div>
    </MarkLook.Provider>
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

function MenuCircle({ proposed }: { proposed: boolean }) {
  const [open, setOpen] = useState(false);
  const button = (
    <ControlButton
      variant="icon"
      size="row"
      className={proposed ? s.flagA : s.glassCircle}
      tooltip={open ? "Fermer le menu" : "Ouvrir le menu"}
      aria-expanded={open}
      data-sample-menu-circle
      onClick={() => setOpen((now) => !now)}
    >
      <span key={String(open)} className={`${s.face} motion-mark`}>
        {open ? <CloseIcon size={iconSize.md} /> : <Brand variant="initial" size="md" />}
      </span>
    </ControlButton>
  );
  if (proposed) return <div data-icon-look="tinted">{button}</div>;
  return <LiquidGlass className={s.round}>{button}</LiquidGlass>;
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

function SoundSet({ proposed }: { proposed: boolean }) {
  const [paused, setPaused] = useState(false);
  return (
    <MarkLook.Provider value="lottie">
      <div className={s.setRow} data-icon-look={proposed ? "tinted" : undefined}>
        <ControlButton
          variant="icon"
          size="row"
          emphasis
          tooltip={paused ? "Reprendre" : "Mettre en pause"}
          className={proposed ? s.flagA : undefined}
          onClick={() => setPaused((now) => !now)}
        >
          {proposed ? (
            paused ? <PlayIcon size={iconSize.md} /> : <PauseIcon size={iconSize.md} />
          ) : paused ? (
            <SoundPlayIcon size={iconSize.md} />
          ) : (
            <SoundPauseIcon size={iconSize.md} />
          )}
        </ControlButton>
        <ControlButton variant="icon" tooltip="Arrêter" className={proposed ? s.flagB : undefined}>
          {proposed ? <StopIcon size={iconSize.sm} /> : <SoundStopIcon size={iconSize.xs} />}
        </ControlButton>
      </div>
    </MarkLook.Provider>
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
            Ce que nous avons, à côté de ce que je propose : le style du menu compact, un cercle teinté et
            une icône au trait de la même couleur, animée au survol, à l’appui et quand quelque chose
            change. Survolez, cliquez, et changez de thème pour comparer.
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

      <Surface as="section" material="panel" padding="none" className={s.item} data-icons-item="bottom-row">
        <header className={s.itemHead}>
          <h2 className={s.itemTitle}>1. La rangée du bas</h2>
          <p className={s.where}>
            Tuteur, file des générations, cloche avec son compteur, messages, profil. En bas du menu, sur
            tous les écrans (ShelfButtons, TutorLauncher, AIJobBar, GlassMarks).
          </p>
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
                  now.job === "done"
                    ? { ...now, job: "running", fresh: false }
                    : { ...now, job: "done", fresh: true },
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
        </header>
        <div className={s.columns} data-columns={3}>
          <div className={s.column} data-look-column="current">
            <span className={s.columnName}>Actuel</span>
            <div className={s.stage}>
              <CurrentRow state={row} />
            </div>
            <p className={s.note}>Marques en verre, colorées, compteur charbon.</p>
          </div>
          <div className={s.column} data-look-column="proposal-1">
            <span className={s.columnName}>Proposé A · cercles séparés</span>
            <div className={s.stage}>
              <ProposedRow state={row} form="circles" />
            </div>
            <p className={s.note}>
              Chaque marque dans son cercle teinté, comme le menu compact. Pleine quand son panneau est
              ouvert. Compteur rouge du drapeau.
            </p>
          </div>
          <div className={s.column} data-look-column="proposal-2">
            <span className={s.columnName}>Proposé B · une capsule</span>
            <div className={s.stage}>
              <ProposedRow state={row} form="capsule" />
            </div>
            <p className={s.note}>
              Cloche, messages et profil dans une capsule givrée, icônes colorées sans cercle au repos ;
              le cercle vient au survol.
            </p>
          </div>
        </div>
      </Surface>

      <Compare
        id="menu-circle"
        title="2. Le bouton qui ouvre et ferme le menu"
        where="Le cercle du menu compact, en haut à gauche (Navbar). Cliquez pour l’ouvrir et le fermer."
        current={<MenuCircle proposed={false} />}
        proposals={[
          {
            name: "Proposé",
            note: "Cercle teinté du drapeau ; ouvert, il se remplit et la croix apparaît.",
            content: <MenuCircle proposed />,
          },
        ]}
      />

      <Compare
        id="icon-buttons"
        title="3. Les boutons ronds, partout dans l’application"
        where="ControlButton variant « icon » : 416 dans 121 fichiers (activités, expression orale, actualités, écrit, tuteur, quiz, planifier, réglages…), les capsules ControlGroup, « Envoyer » du tuteur."
        current={<IconSet />}
        proposals={[
          {
            name: "Proposé A · cercle teinté",
            note: "Comme le menu compact : le cercle est là au repos. Dans une capsule, pas de cercle par icône.",
            content: (
              <div data-icon-look="tinted">
                <IconSet />
              </div>
            ),
          },
          {
            name: "Proposé B · anneau léger",
            note: "Plus discret : un fin anneau teinté au repos, le cercle vient au survol.",
            content: (
              <div data-icon-look="ring">
                <IconSet />
              </div>
            ),
          },
        ]}
      />

      <Compare
        id="competence-tint"
        title="3b. Sur l’écran d’une compétence"
        where="Les mêmes boutons prennent la couleur de la compétence de l’écran (Écoute, Lecture…), sinon le bleu du drapeau."
        current={
          <div className={s.setRow}>
            {SKILLS.map((skill) => {
              const Glyph = skillIcons[skill];
              return (
                <ControlButton key={skill} variant="icon" tooltip={skills[skill].label}>
                  <Glyph size={iconSize.md} />
                </ControlButton>
              );
            })}
          </div>
        }
        proposals={[{ name: "Proposé", content: <SkillIconRow /> }]}
      />

      <Compare
        id="primary"
        title="4. Le bouton principal avec texte"
        where="ControlButton « primary » : 103 dans l’application (Commencer, Enregistrer, Générer…). Charbon aujourd’hui."
        current={
          <div className={s.set}>
            <PrimaryRow />
            <PrimaryRow skill="listening" />
          </div>
        }
        proposals={[
          {
            name: "Proposé · couleur de l’écran",
            note: "Plein, de la couleur du drapeau ou de la compétence. Le bouton secondaire ne change pas.",
            content: (
              <div className={s.set} data-primary-look="tint">
                <PrimaryRow />
                <PrimaryRow skill="listening" />
              </div>
            ),
          },
        ]}
      />

      <Compare
        id="sound"
        title="5. Les autres marques en verre"
        where="Lecture, pause et arrêt de la carte du son (GlobalAudioControl). Aussi : la grande marque du profil, la pastille du nombre sur l’accueil."
        current={<SoundSet proposed={false} />}
        proposals={[
          {
            name: "Proposé",
            note: "Icônes au trait dans un cercle teinté ; la lecture reste l’action pleine.",
            content: <SoundSet proposed />,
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
            Le menu compact garde son style : c’est le modèle. Les onglets du bord d’écran sur téléphone ne
            changent pas.
          </li>
        </ul>
      </Surface>
    </div>
  );
}
