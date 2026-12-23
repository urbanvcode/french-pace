// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState } from "react";
import Chip from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import { openProblemReport } from "@/components/ui/ProblemReport";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import Toggle from "@/components/ui/Toggle";
import { CorrectIcon, DismissIcon, EditIcon, GuideIcon, IdeaIcon, ImageIcon, LockedIcon, NextIcon, OptionsIcon, ProblemReportIcon, ProfileIcon, SaveIcon, SettingsIcon, SupportIcon, iconSize } from "@/components/ui/icons";
import FlameMascot from "@/components/game/FlameMascot";
import { useSoundPrefs } from "@/components/settings/SoundEffectsSettings";
import { ideaUrl } from "@/lib/feature-request";
import { MENU_KINDS, readMenuKind, type MenuKind, readRowStyle, saveMenuKind, saveRowStyle, subscribeMenuLayout, type RowStyle } from "@/lib/menu-layout";
import { playSound, saveSoundPrefs } from "@/lib/sound-effects";
import { SUPPORT_URL } from "@/lib/support";
import { setThemeChoice, useThemeChoice } from "@/lib/theme-switch";
import appPackage from "../../../package.json";
import { ART, BACKDROPS, COLLECTIONS, type Rule } from "./portraits";
import { Face, tint, type View } from "./row-parts";
import { squarePicture, type ProfileState } from "./use-learner-profile";
import v from "./Windows.module.css";

type Reached = { days: number; streak: number; hours: number };
const reached = (rule: Rule, progress: Reached | null) => rule.kind === "free" || (progress?.[rule.kind] ?? 0) >= rule.count;
const asked = (rule: Rule) => (rule.kind === "free" ? "" : rule.kind === "days" ? `${rule.count} jours d’étude` : rule.kind === "hours" ? `${rule.count} h d’écoute` : `${rule.count} jours de suite`);

function useRead<T>(url: string) {
  const [value, setValue] = useState<T | null>(null);
  useEffect(() => {
    let here = true;
    fetch(url, { cache: "no-store" })
      .then((response) => (response.ok ? (response.json() as Promise<T>) : null))
      .then((read) => here && setValue(read))
      .catch(() => {});
    return () => {
      here = false;
    };
  }, [url]);
  return value;
}

/** The pictures and backdrops to choose from, by collection. A locked one keeps its place and its name, never its art. */
function Gallery({ profile: { saved, save }, go }: { profile: ProfileState; go: (view: View) => void }) {
  // Days studied, best run and hours listened, which open the pictures.
  const progress = useRead<Reached>("/api/settings/portraits");
  const [use, setUse] = useState<"art" | "backdrop">("art");
  const [unread, setUnread] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const chosen = saved[use];
  return (
    <>
      <Tabs<"art" | "backdrop">
        size="row"
        label="Pour quoi"
        value={use}
        onChange={setUse}
        items={[
          { id: "art", label: "Votre image", icon: <ProfileIcon size={iconSize.md} aria-hidden="true" /> },
          { id: "backdrop", label: "Le décor", icon: <ImageIcon size={iconSize.md} aria-hidden="true" /> },
        ]}
      />
      {(use === "art" ? COLLECTIONS : BACKDROPS).map((collection) => (
        <section key={collection.id} className={v.group}>
          <h3>
            {collection.fr}{" "}
            <span>
              {collection.ids.filter((id) => reached(ART[id].rule, progress)).length}/{collection.ids.length}
            </span>
          </h3>
          <ul className={v.gallery} data-use={use === "backdrop" ? "backdrop" : undefined}>
            {collection.ids.map((id) => {
              const { fr: name, rule, draw } = ART[id];
              const open = reached(rule, progress);
              return (
                <li key={id}>
                  <SurfaceButton aria-pressed={chosen === id} disabled={!open} aria-label={open ? name : `${name}, ${asked(rule)}`} data-art={id} onClick={() => void save({ ...saved, [use]: chosen === id ? null : id })}>
                    {open ? draw : <LockedIcon aria-hidden="true" />}
                  </SurfaceButton>
                  <small>
                    {name}
                    {!open && <em>{asked(rule)}</em>}
                  </small>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {unread && (
        <p className={v.reason} role="alert">
          Cette image n’a pas pu être lue.
        </p>
      )}
      <div className={v.stay}>
        {use === "art" && (
          <>
            <input
              ref={file}
              type="file"
              accept="image/*"
              hidden
              data-profile-file
              onChange={(event) => {
                const picked = event.target.files?.[0];
                event.target.value = "";
                if (!picked) return;
                setUnread(false);
                squarePicture(picked)
                  .then((picture) => save({ ...saved, picture, art: null }))
                  .catch(() => setUnread(true));
              }}
            />
            <ControlButton size="row" icon={<ImageIcon size={iconSize.md} aria-hidden="true" />} onClick={() => file.current?.click()}>
              Ma photo
            </ControlButton>
          </>
        )}
        {(chosen || (use === "art" && saved.picture)) && (
          <ControlButton size="row" icon={<DismissIcon size={iconSize.md} aria-hidden="true" />} onClick={() => void save(use === "art" ? { ...saved, art: null, picture: null } : { ...saved, backdrop: null })}>
            {use === "art" ? "Sans image" : "Sans décor"}
          </ControlButton>
        )}
        <ControlButton variant="primary" size="row" icon={<CorrectIcon size={iconSize.md} aria-hidden="true" />} onClick={() => go("main")}>
          Voilà
        </ControlButton>
      </div>
    </>
  );
}

const ROWS: { id: RowStyle; name: string }[] = [
  { id: "capsule", name: "Capsule" },
  { id: "button", name: "Un bouton" },
  { id: "bar", name: "Barre" },
];
/** The three rows, drawn small, to choose from; in Réglages too. */
export function RowChoice({ names = ROWS.map((row) => row.name), label = "La rangée du bas" }: { names?: string[]; label?: string }) {
  const [style, setStyle] = useState<RowStyle>("capsule");
  useEffect(() => {
    const read = () => setStyle(readRowStyle());
    read();
    return subscribeMenuLayout(read);
  }, []);
  return (
    <div className={v.looks} role="group" aria-label={label} data-row-choice>
      {ROWS.map(({ id }, index) => (
        <SurfaceButton key={id} aria-pressed={style === id} onClick={() => saveRowStyle(id)}>
          <span data-row-picture={id}>
            {(id === "capsule" ? [0, 1, 2, 3] : [0]).map((dot) => (
              <i key={dot} />
            ))}
          </span>
          <b>{names[index]}</b>
        </SurfaceButton>
      ))}
    </div>
  );
}

/** The three menus, as pictures. */
export function MenuChoice({ label = "Le menu", names = ["Complet", "Grille", "Rail"] }: { label?: string; names?: string[] }) {
  const [kind, setKind] = useState<MenuKind>("full");
  useEffect(() => {
    const read = () => setKind(readMenuKind());
    read();
    return subscribeMenuLayout(read);
  }, []);
  return (
    <div className={v.looks} role="group" aria-label={label} data-menu-quick>
      {MENU_KINDS.map((id, index) => (
        <SurfaceButton key={id} aria-pressed={id === kind} onClick={() => saveMenuKind(id)}>
          <span data-menu-picture={id}>
            <i />
          </span>
          <b>{names[index]}</b>
        </SurfaceButton>
      ))}
    </div>
  );
}

type Way = { name: string; Icon: typeof SettingsIcon; href?: string; onClick?: () => void; away?: boolean };
const LEARNER: Way[] = [
  { name: "Un problème ?", Icon: ProblemReportIcon, onClick: () => openProblemReport() },
  { name: "Une idée ?", Icon: IdeaIcon, href: ideaUrl(appPackage.version), away: true },
  { name: "Offrir un café", Icon: SupportIcon, href: SUPPORT_URL, away: true },
  { name: "Aide", Icon: GuideIcon, href: "/aide" },
];
const APP: Way[] = [
  { name: "Tous les réglages", Icon: SettingsIcon, href: "/settings" },
  { name: "Sauvegarde", Icon: SaveIcon, href: "/settings?tab=data" },
];
const Ways = ({ ways }: { ways: Way[] }) => (
  <ul className={v.links}>
    {ways.map(({ name, Icon, href, onClick, away }) => (
      <li key={name}>
        <SurfaceButton href={href} onClick={onClick} {...(away ? { target: "_blank", rel: "noreferrer" } : {})} data-support-link={href === SUPPORT_URL ? "" : undefined}>
          <Icon size={iconSize.md} aria-hidden="true" />
          {name}
        </SurfaceButton>
      </li>
    ))}
  </ul>
);

/** Two sides: your week, which opens your streak, and how the app looks. */
export default function YouWindow({ profile, view, go }: { profile: ProfileState; view: View; go: (view: View) => void }) {
  const { saved, failed, save } = profile;
  const streak = useRead<{ currentStreak: number; week?: string[] }>("/api/streak");
  const [name, setName] = useState(saved.name);
  useEffect(() => setName(saved.name), [saved.name]);
  const [side, setSide] = useState<"you" | "app">("you");
  const theme = useThemeChoice();
  const sounds = useSoundPrefs();
  if (view === "picture") return <Gallery profile={profile} go={go} />;
  const keep = () => {
    if (name.trim() !== saved.name) void save({ ...saved, name: name.trim() });
  };
  return (
    <>
      <Tabs<"you" | "app">
        size="row"
        label="Quel côté"
        value={side}
        onChange={setSide}
        items={[
          { id: "you", label: "Votre semaine", icon: <ProfileIcon size={iconSize.md} aria-hidden="true" /> },
          { id: "app", label: "L’application", icon: <OptionsIcon size={iconSize.md} aria-hidden="true" /> },
        ]}
      />
      {side === "you" ? (
        <div className={v.side} key="you">
          <div className={v.me} data-dressed={saved.backdrop ? "" : undefined}>
            {saved.backdrop && ART[saved.backdrop] && (
              <span className={v.backdrop} aria-hidden="true">
                {ART[saved.backdrop].draw}
              </span>
            )}
            <SurfaceButton aria-label="Changer votre image" onClick={() => go("picture")}>
              <span className={v.face} data-profile-picture={saved.art || saved.picture ? "" : undefined}>
                <Face profile={saved} />
              </span>
            </SurfaceButton>
            <div>
              <input
                className={v.name}
                value={name}
                maxLength={60}
                autoComplete="off"
                placeholder="Votre nom"
                aria-label="Votre nom"
                data-profile-name
                onChange={(event) => setName(event.target.value)}
                onBlur={keep}
                onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
              />
              <SurfaceButton onClick={() => go("picture")}>
                <EditIcon size={iconSize.sm} aria-hidden="true" /> Image et décor
              </SurfaceButton>
            </div>
          </div>
          {failed && (
            <p className={v.reason} role="alert">
              Ce changement n’a pas été enregistré.
            </p>
          )}
          <SurfaceButton className={v.week} href="/serie">
            <span>
              <strong>{streak?.currentStreak ?? 0}</strong> {(streak?.currentStreak ?? 0) > 1 ? "jours de suite" : "jour de suite"}
              <em>
                <FlameMascot days={Math.max(1, streak?.currentStreak ?? 0)} mood={streak?.currentStreak ? "happy" : "asleep"} size={24} /> Ma série <NextIcon size={iconSize.sm} aria-hidden="true" />
              </em>
            </span>
            <span>
              {["L", "M", "M", "J", "V", "S", "D"].map((day, index) => (
                <span key={index} data-day={streak?.week?.[index]}>
                  <i>{streak?.week?.[index] === "done" && <CorrectIcon size={iconSize.sm} aria-hidden="true" />}</i>
                  {day}
                </span>
              ))}
            </span>
          </SurfaceButton>
          <Ways ways={LEARNER} />
        </div>
      ) : (
        <div className={v.side} key="app" style={tint("var(--tint-flag-a)")}>
          <h3>L’allure</h3>
          <div className={v.pills} role="group" aria-label="Thème" data-theme-switch>
            {(["light", "dark", "system"] as const).map((id) => (
              <Chip key={id} selected={theme === id} onClick={() => setThemeChoice(id)}>
                {{ light: "Clair", dark: "Sombre", system: "Système" }[id]}
              </Chip>
            ))}
          </div>
          {/* A small window always uses the compact menu: the choice would change nothing there. */}
          <div className={v.wideOnly}>
            <h3>Le menu</h3>
            <MenuChoice />
          </div>
          <h3>La rangée du bas</h3>
          <RowChoice />
          <Toggle
            layout="row"
            label="Sons"
            checked={sounds.enabled}
            data-sound-quick
            onChange={(event) => {
              saveSoundPrefs({ enabled: event.target.checked });
              if (event.target.checked) playSound("right", { force: true });
            }}
          />
          <Ways ways={APP} />
        </div>
      )}
    </>
  );
}
