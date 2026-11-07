"use client";

import { Moon } from "lucide-react";
import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { JobMark, MarkLook, SoundLevels } from "@/components/ui/ActivityMarks";
import Chip, { ChipRow } from "@/components/ui/Chip";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import FloatingLayer from "@/components/ui/FloatingLayer";
import LiquidGlass from "@/components/ui/LiquidGlass";
import LottieMark from "@/components/ui/LottieMark";
import type { AnimationName } from "@/components/ui/animations";
import {
  CloseIcon,
  iconSize,
  MoreIcon,
  NoticeIcon,
  RefreshIcon,
  SaveIcon,
  SettingsIcon,
  WarningIcon,
} from "@/components/ui/icons";
import SurfaceButton from "@/components/ui/SurfaceButton";
import {
  directionNotes,
  directions,
  flags,
  names,
  plainNote,
  sampleJob,
  samplePage,
  sampleSound,
  scenes,
  states,
  type DirectionId,
  type FlagId,
  type SceneId,
} from "./content";
import ShelfMark, { SoundMark, useGesture, type Gesture, type MarkFamily, type MarkKind } from "./marks";
import Bulle from "./Bulle";
import s from "./sample.module.css";

const kinds: MarkKind[] = ["bell", "mail", "user"];
const icon = iconSize.sm;
type Place = "menu" | "strip" | "corner";
type Form = "wide" | "icons";

/** The same rules as U.3's ShelfProvider, so these sit where its shelf puts things. */
function usePlace(menuHidden: boolean) {
  const [state, setState] = useState<{ place: Place; form: Form }>({ place: "menu", form: "wide" });
  useEffect(() => {
    const phone = window.matchMedia("(max-width: 780px)");
    const short = window.matchMedia("(max-height: 799px)");
    const read = () => {
      const place: Place = phone.matches ? "strip" : menuHidden ? "corner" : "menu";
      setState({ place, form: place === "menu" && !short.matches ? "wide" : "icons" });
    };
    read();
    phone.addEventListener("change", read);
    short.addEventListener("change", read);
    return () => {
      phone.removeEventListener("change", read);
      short.removeEventListener("change", read);
    };
  }, [menuHidden]);
  return state;
}

const tooltip = (kind: MarkKind, unread: number) =>
  kind === "bell" && unread ? `${names.bell} : ${unread} non lues` : names[kind];

/** One of the three, as the real button will be: round, named, with a tooltip. */
function ShelfButton({
  kind,
  family,
  unread = 0,
  open,
  onToggle,
  arrive = 0,
}: {
  kind: MarkKind;
  family: MarkFamily;
  unread?: number;
  open: boolean;
  onToggle: () => void;
  arrive?: number;
}) {
  const { gesture, n, play, done } = useGesture();
  useEffect(() => {
    if (arrive) play("arrive", true);
  }, [arrive, play]);
  return (
    <span className={s.item}>
      <ControlButton
        variant="icon"
        tooltip={tooltip(kind, unread)}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-shelf-button={kind}
        onPointerEnter={() => play("hover")}
        onFocus={(event) => {
          if (event.currentTarget.matches(":focus-visible")) play("hover");
        }}
        onClick={() => {
          if (!open) play("open", true);
          else if (kind === "mail") play("close", true);
          onToggle();
        }}
      >
        <ShelfMark kind={kind} family={family} gesture={gesture} n={n} open={open} onDone={done} />
      </ControlButton>
      {!!unread && (
        <span key={unread} className={`${s.count} motion-mark`} data-unread>
          {unread}
        </span>
      )}
    </span>
  );
}

type ShelfState = {
  family: MarkFamily;
  unread: number;
  arrive: number;
  open: MarkKind | null;
  setOpen: (kind: MarkKind | null) => void;
};

function Capsule({ shelf, className }: { shelf: ShelfState; className?: string }) {
  return (
    // It can float over a phone's reading text, so it has the rim and blur, and never bends.
    <LiquidGlass overReading className={`${s.capsule} ${className ?? ""}`}>
      <ControlGroup bare aria-label="Notifications, messages et profil" className={s.capsuleRow} data-shelf-capsule>
        {kinds.map((kind) => (
          <ShelfButton
            key={kind}
            kind={kind}
            family={shelf.family}
            unread={kind === "bell" ? shelf.unread : 0}
            arrive={kind === "bell" ? shelf.arrive : 0}
            open={shelf.open === kind}
            onToggle={() => shelf.setOpen(shelf.open === kind ? null : kind)}
          />
        ))}
      </ControlGroup>
    </LiquidGlass>
  );
}

/** The queue and the sound, as U.3 draws them, held still: only these three are on trial here. */
function WideShelf({ shelf, foot }: { shelf: ShelfState; foot: "line" | "row" }) {
  return (
    <>
      <Capsule shelf={shelf} className={foot === "line" ? s.capsuleWide : undefined} />
      <div className={s.soundCard}>
        <span className={s.wideMark}>
          <SoundLevels playing frame={45} />
        </span>
        <span className={s.words}>
          <span className={s.wordsName}>{samplePage.title}</span>
          <span className={s.wordsLine}>{sampleSound}</span>
        </span>
        <ControlGroup bare aria-label="Lecture" className={s.soundTools}>
          <ControlButton variant="icon" tooltip="Mettre en pause" tabIndex={-1} data-sound-control="pause">
            <SoundMark kind="pause" family={shelf.family} />
          </ControlButton>
          <ControlButton variant="icon" tooltip="Arrêter" tabIndex={-1} data-sound-control="stop">
            <SoundMark kind="stop" family={shelf.family} />
          </ControlButton>
        </ControlGroup>
      </div>
      <SurfaceButton className={s.jobRow} tabIndex={-1}>
        <JobMark state="running" progress={0.5} frame={30} />
        <span className={s.words}>
          <span className={s.wordsName}>{sampleJob.title}</span>
          <span className={s.wordsLine}>{sampleJob.line}</span>
        </span>
        <MoreIcon size={icon} />
      </SurfaceButton>
      <SurfaceButton className={`${s.tutorField} material-surface`} tabIndex={-1}>
        <span className={s.wideMark}>
          <Bulle />
        </span>
        <span className={s.words}>
          <span className={s.wordsName}>Demander au tuteur…</span>
          <span className={s.wordsLine}>Sur cette page : {samplePage.title}</span>
        </span>
      </SurfaceButton>
    </>
  );
}

function IconShelf({ shelf }: { shelf: ShelfState }) {
  return (
    <>
      <ControlButton variant="icon" size="row" tooltip="Demander au tuteur" tabIndex={-1} data-tutor-entry>
        <Bulle />
      </ControlButton>
      <ControlGroup aria-label="Travaux et lecture" data-queue-capsule>
        <span className={s.item}>
          <ControlButton variant="icon" tooltip="Lecture" tabIndex={-1}>
            <SoundLevels playing frame={45} />
          </ControlButton>
        </span>
        <span className={s.item}>
          <ControlButton variant="icon" tooltip="Générations" tabIndex={-1}>
            <JobMark state="running" progress={0.5} frame={30} />
          </ControlButton>
          <span className={s.count}>{sampleJob.count}</span>
        </span>
      </ControlGroup>
      <Capsule shelf={shelf} />
    </>
  );
}

/* ----------------------------------- What a menu holds, as a picture ------------------------------ */

function PanelHead({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <header className={s.panelHead}>
      <h2 className={s.panelTitle}>{title}</h2>
      <ControlButton variant="icon" tooltip="Fermer" onClick={onClose}>
        <CloseIcon size={icon} />
      </ControlButton>
    </header>
  );
}

function Panel({ shelf }: { shelf: ShelfState }) {
  const close = () => shelf.setOpen(null);
  if (!shelf.open) return null;
  return (
    <section className={`${s.panel} material-frost motion-enter`} data-floating-piece data-panel={shelf.open}>
      {shelf.open === "bell" && (
        <>
          <PanelHead title={names.bell} onClose={close} />
          <ul className={s.notices}>
            <li className={s.notice}>
              <JobMark state="done" />
              <span className={s.words}>
                <span className={s.wordsName}>Le subjonctif présent</span>
                <span className={s.wordsLine}>Votre leçon est prête · il y a 4 min</span>
              </span>
            </li>
            <li className={s.notice}>
              <span className={s.noticeFailed}>
                <WarningIcon size={icon} />
              </span>
              <span className={s.words}>
                <span className={s.wordsName}>L’éditorial de lundi</span>
                <span className={s.wordsLine}>L’analyse a échoué : la connexion s’est coupée</span>
              </span>
              <ControlButton size="row" icon={<RefreshIcon size={icon} />}>
                Réessayer
              </ControlButton>
            </li>
            <li className={s.notice}>
              <NoticeIcon size={iconSize.md} />
              <span className={s.words}>
                <span className={s.wordsName}>12 mots à revoir</span>
                <span className={s.wordsLine}>Votre plan d’aujourd’hui</span>
              </span>
            </li>
          </ul>
        </>
      )}
      {shelf.open === "mail" && (
        <>
          <PanelHead title={names.mail} onClose={close} />
          <div className={s.later}>
            <ShelfMark kind="mail" family={shelf.family} />
            <p className={s.laterWords}>Bientôt : échanger avec d’autres apprenants et des enseignants.</p>
          </div>
        </>
      )}
      {shelf.open === "user" && (
        <>
          <PanelHead title={names.user} onClose={close} />
          <div className={s.who}>
            <ShelfMark kind="user" family={shelf.family} />
            <span className={s.words}>
              <span className={s.wordsName}>Votre nom</span>
              <span className={s.wordsLine}>Sur cet appareil</span>
            </span>
          </div>
          <div className={s.links}>
            <ControlButton size="row" icon={<SettingsIcon size={icon} />}>
              Réglages
            </ControlButton>
            <ControlButton size="row" icon={<SaveIcon size={icon} />}>
              Sauvegarde
            </ControlButton>
            <ControlButton size="row" icon={<Moon size={icon} />}>
              Mode sombre
            </ControlButton>
          </div>
        </>
      )}
    </section>
  );
}

/* ---------------------------------------- Every state at once ------------------------------------ */

function StateCell({ kind, family, state }: { kind: MarkKind; family: MarkFamily; state: string }) {
  const empty = state === "unread" && kind !== "bell";
  return (
    <span className={s.cell} data-state={state} data-cell={`${kind}-${state}`}>
      {!empty && (
        <ControlGroup aria-label={`${names[kind]}, ${state}`} className={s.cellCapsule}>
          <span className={s.item}>
            <ControlButton
              variant="icon"
              tooltip={tooltip(kind, state === "unread" ? 3 : 0)}
              aria-expanded={state === "open"}
              tabIndex={-1}
            >
              <ShelfMark kind={kind} family={family} open={state === "open"} />
            </ControlButton>
            {state === "unread" && <span className={s.count}>3</span>}
          </span>
        </ControlGroup>
      )}
    </span>
  );
}

function States({ family, note }: { family: MarkFamily; note: string }) {
  const plain = family === "plain";
  return (
    <div className={s.sheet} data-states>
      <h1 className={s.sheetTitle}>
        {plain ? "Le jeu sobre" : directions.find((item) => item.id === family)?.label}
      </h1>
      <p className={s.sheetNote}>{note}</p>
      <h2 className={s.sheetLabel}>Avec le reste de la famille, à la taille réelle</h2>
      <div className={s.familyRow} data-family-row>
        <span className={s.familyMark}>
          <Bulle />
        </span>
        <span className={s.familyMark}>
          <JobMark state="running" progress={0.5} frame={30} />
        </span>
        <span className={s.familyMark}>
          <SoundLevels playing frame={45} />
        </span>
        <span className={s.familyRule} />
        {kinds.map((kind) => (
          <span key={kind} className={s.familyMark}>
            <ShelfMark kind={kind} family={family} />
          </span>
        ))}
      </div>
      <h2 className={s.sheetLabel}>Chaque état, à la taille réelle</h2>
      <div className={s.grid}>
        <span />
        {states.map((state) => (
          <span key={state.id} className={s.gridHead}>
            {state.label}
          </span>
        ))}
        {kinds.map((kind) => (
          <div key={kind} className={s.gridRow}>
            <span className={s.gridName}>{names[kind]}</span>
            {states.map((state) => (
              <StateCell key={state.id} kind={kind} family={family} state={state.id} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------ The old animations, repainted -------------------------------- */

/** Each held on a frame where it reads well. They are the app's files: only the tokens' values move. */
const oldMarks: { name: AnimationName; label: string; frame: number }[] = [
  { name: "generating", label: "Fusion", frame: 40 },
  { name: "queue", label: "Perles", frame: 30 },
  { name: "ready", label: "Goutte", frame: 60 },
  { name: "voice", label: "Onde, parle", frame: 40 },
  { name: "listening", label: "Onde, écoute", frame: 40 },
  { name: "results", label: "Éclat", frame: 24 },
];

function Family({ family }: { family: MarkFamily }) {
  return (
    <div className={s.sheet} data-family-sheet>
      <h1 className={s.sheetTitle}>Toutes les animations</h1>
      <p className={s.sheetNote}>
        Les couleurs du drapeau du logo, anciennes comme nouvelles. Éclosion reste verte : le vert est
        réservé aux bonnes réponses.
      </p>
      <div className={s.familyGrid}>
        {oldMarks.map((mark) => (
          <figure key={mark.name} className={s.familyTile} data-old-mark={mark.name}>
            <span className={s.familyArt}>
              <LottieMark name={mark.name} frame={mark.frame} className={s.familyLottie} />
            </span>
            <figcaption className={s.familyName}>{mark.label}</figcaption>
          </figure>
        ))}
        <figure className={s.familyTile}>
          <span className={s.familyArt}>
            <span className={s.familyBulle}>
              <Bulle />
            </span>
          </span>
          <figcaption className={s.familyName}>Bulle</figcaption>
        </figure>
        {kinds.map((kind) => (
          <figure key={kind} className={s.familyTile}>
            <span className={s.familyArt}>
              <span className={s.familyBulle}>
                <ShelfMark kind={kind} family={family} />
              </span>
            </span>
            <figcaption className={s.familyName}>{names[kind]}</figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------- Motion, as frozen frames ----------------------------------- */

function Strip({
  title,
  kind,
  family,
  gesture,
  at,
  badgeFrom,
}: {
  title: string;
  kind: MarkKind;
  family: MarkFamily;
  gesture: Gesture;
  at: number[];
  badgeFrom?: number;
}) {
  return (
    <section className={s.strip} data-strip={`${kind}-${gesture}`}>
      <h2 className={s.sheetLabel}>{title}</h2>
      <div className={s.frames}>
        {at.map((point) => (
          <figure key={point} className={s.frame}>
            <span className={s.frameBig}>
              <ShelfMark kind={kind} family={family} gesture={gesture} frozenAt={point} />
              {badgeFrom !== undefined && point >= badgeFrom && <span className={s.count}>3</span>}
            </span>
            <span className={s.frameReal}>
              <ShelfMark kind={kind} family={family} gesture={gesture} frozenAt={point} />
            </span>
          </figure>
        ))}
      </div>
    </section>
  );
}

function Moments({ family }: { family: MarkFamily }) {
  const swing = [0, 0.18, 0.42, 0.66, 1];
  const flap = [0, 0.18, 0.36, 0.7, 1];
  return (
    <div className={s.sheet} data-moments>
      <h1 className={s.sheetTitle}>Mouvements, image par image</h1>
      <p className={s.sheetNote}>
        En grand, puis à la taille réelle. Rien ne bouge au repos. Mouvement réduit : rien ne bouge du tout.
      </p>
      <Strip title="Cloche, au survol · 0,84 s" kind="bell" family={family} gesture="hover" at={swing} />
      <Strip
        title="Cloche, quelque chose arrive · 1,26 s, une seule fois"
        kind="bell"
        family={family}
        gesture="arrive"
        at={[0, 0.14, 0.34, 0.6, 1]}
        badgeFrom={0.14}
      />
      <Strip title="Enveloppe, au survol · 0,84 s" kind="mail" family={family} gesture="hover" at={flap} />
      <Strip title="Profil, au survol et à l’ouverture · 0,84 s" kind="user" family={family} gesture="hover" at={swing} />
    </div>
  );
}

/* ----------------------------------------------- A page ------------------------------------------ */

function PageBehind() {
  return (
    <article className={s.page}>
      <span className={s.pageSkill}>{samplePage.skill}</span>
      <h1 className={s.pageTitle}>{samplePage.title}</h1>
      {samplePage.paragraphs.map((paragraph) => (
        <p key={paragraph.slice(0, 16)} className={s.pagePara}>
          {paragraph}
        </p>
      ))}
    </article>
  );
}

function Picker({
  children,
}: {
  children: ReactNode;
}) {
  return <div className={s.picker}>{children}</div>;
}

export default function ShelfButtonsSample({
  direction: firstDirection,
  plain: firstPlain,
  flag: firstFlag,
  scene: firstScene,
  menuHidden: firstMenuHidden,
  open: firstOpen,
  foot,
  bare,
}: {
  direction: DirectionId;
  plain: boolean;
  flag: FlagId;
  scene: SceneId;
  menuHidden: boolean;
  open: MarkKind | null;
  foot: "line" | "row";
  bare: boolean;
}) {
  const [direction, setDirection] = useState(firstDirection);
  const [plain, setPlain] = useState(firstPlain);
  const [flag, setFlag] = useState(firstFlag);
  const [scene, setScene] = useState(firstScene);
  const [menuHidden, setMenuHidden] = useState(firstMenuHidden);
  const [open, setOpen] = useState<MarkKind | null>(firstOpen ?? (firstScene === "ouvert" ? "bell" : null));
  const [unread, setUnread] = useState(firstScene === "lecture" ? 0 : 3);
  const [arrive, setArrive] = useState(0);
  const { place, form } = usePlace(menuHidden);
  const family: MarkFamily = plain ? "plain" : direction;
  // State, not a ref: the shelf lands in the floating layer after this first renders.
  const [shelfBox, setShelfBox] = useState<HTMLDivElement | null>(null);

  // On <html>, as Lottie reads its colours there, and before any mark paints.
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.flagSet = flag;
    root.dataset.flagAura = "";
    return () => {
      delete root.dataset.flagSet;
      delete root.dataset.flagAura;
    };
  }, [flag]);

  useEffect(() => {
    if (!menuHidden) return;
    const before = document.documentElement.dataset.sidebarHidden;
    document.documentElement.dataset.sidebarHidden = "true";
    return () => {
      document.documentElement.dataset.sidebarHidden = before ?? "false";
    };
  }, [menuHidden]);

  // The menu's links scroll in what the shelf leaves them, as on U.3's shelf.
  useEffect(() => {
    const root = document.documentElement;
    const element = shelfBox;
    if (!element) return;
    const measure = () => {
      if (place === "menu") root.style.setProperty("--shelf-h", `${element.offsetHeight}px`);
      else root.style.removeProperty("--shelf-h");
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--shelf-h");
    };
  }, [place, form, shelfBox]);

  const shelf: ShelfState = { family, unread, arrive, open, setOpen };
  return (
    <MarkLook.Provider value={plain ? "drawn" : "lottie"}>
      <div key={flag} className={s.root} data-sample-root data-flag={flag} data-place={place} data-form={form} data-foot={foot} data-family={family}>
        {!bare && (
          <Picker>
            <ChipRow label="Direction" className={s.pickerRow}>
              {directions.map((item) => (
                <Chip
                  key={item.id}
                  selected={!plain && item.id === direction}
                  onClick={() => {
                    setPlain(false);
                    setDirection(item.id);
                  }}
                >
                  {item.label}
                </Chip>
              ))}
              <Chip selected={plain} onClick={() => setPlain(true)}>
                Anneau et barres
              </Chip>
            </ChipRow>
            <ChipRow label="Drapeau" className={s.pickerRow}>
              {flags.map((item) => (
                <Chip key={item.id} selected={item.id === flag} onClick={() => setFlag(item.id)}>
                  {item.label}
                </Chip>
              ))}
            </ChipRow>
            <ChipRow label="Moment" className={s.pickerRow}>
              {scenes.map((item) => (
                <Chip
                  key={item.id}
                  selected={item.id === scene}
                  onClick={() => {
                    setScene(item.id);
                    setOpen(item.id === "ouvert" ? "bell" : null);
                  }}
                >
                  {item.label}
                </Chip>
              ))}
              <Chip selected={menuHidden} onClick={() => setMenuHidden(!menuHidden)}>
                Menu masqué
              </Chip>
            </ChipRow>
            <ControlButton
              size="row"
              icon={<NoticeIcon size={icon} />}
              onClick={() => {
                setUnread((count) => count + 1);
                setArrive((count) => count + 1);
              }}
              data-simulate-arrival
            >
              Simuler une arrivée
            </ControlButton>
          </Picker>
        )}
        {scene === "mouvements" ? (
          <Moments family={family} />
        ) : scene === "famille" ? (
          <Family family={family} />
        ) : scene === "etats" ? (
          <States key={family} family={family} note={plain ? plainNote : directionNotes[direction]} />
        ) : (
          <PageBehind />
        )}
        <FloatingLayer>
          <div
            ref={setShelfBox}
            data-family={family}
            className={s.shelf}
            data-shelf
            data-place={place}
            data-form={form}
            data-floating-piece
          >
            {form === "wide" ? <WideShelf shelf={shelf} foot={foot} /> : <IconShelf shelf={shelf} />}
          </div>
          <Panel shelf={shelf} />
        </FloatingLayer>
      </div>
    </MarkLook.Provider>
  );
}
