// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import { ProblemReportButton } from "@/components/ui/ProblemReport";
import { SuggestIdeaButton } from "@/components/ui/SuggestIdea";
import { SupportButton } from "@/components/ui/SupportLink";
import { ShelfMark } from "@/components/ui/GlassMarks";
import { MarkLook } from "@/components/ui/mark-look-context";
import {
  DarkThemeIcon,
  DeleteIcon,
  ImageIcon,
  iconSize,
  LightThemeIcon,
  ListenIcon,
  MenuCompactIcon,
  MuteIcon,
  MenuFullIcon,
  SaveIcon,
  SettingsIcon,
  SystemThemeIcon,
} from "@/components/ui/icons";
import Tabs from "@/components/ui/Tabs";
import { useSoundPrefs } from "@/components/settings/SoundEffectsSettings";
import { playSound, saveSoundPrefs } from "@/lib/sound-effects";
import TooltipButton from "@/components/ui/TooltipButton";
import { readMenuCompact, saveMenuCompact, subscribeMenuLayout } from "@/lib/menu-layout";
import type { ThemeChoice } from "@/lib/theme-boot";
import { setThemeChoice, useThemeChoice } from "@/lib/theme-switch";
import { PanelHead } from "./ShelfPanels";
import s from "./ShelfButtons.module.css";

const icon = iconSize.sm;
const themes: { id: ThemeChoice; icon: typeof LightThemeIcon; label: string }[] = [
  { id: "light", icon: LightThemeIcon, label: "Clair" },
  { id: "dark", icon: DarkThemeIcon, label: "Sombre" },
  { id: "system", icon: SystemThemeIcon, label: "Système" },
];
export type LearnerProfile = { name: string; picture: string | null };
/** Enough for a small round picture, and well under what the server accepts. */
const PICTURE_PX = 128;
const PICTURE_QUALITY = 0.85;

export function useLearnerProfile() {
  const [saved, setSaved] = useState<LearnerProfile>({ name: "", picture: null });
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    void fetch("/api/settings/profile", { cache: "no-store" })
      .then((response) => (response.ok ? (response.json() as Promise<LearnerProfile>) : null))
      .then((profile) => profile && setSaved(profile))
      .catch(() => {});
  }, []);
  const save = useCallback(async (next: LearnerProfile) => {
    setFailed(false);
    try {
      const response = await fetch("/api/settings/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      if (!response.ok) throw new Error("refused");
      setSaved((await response.json()) as LearnerProfile);
    } catch {
      setFailed(true);
    }
  }, []);
  return { saved, failed, save };
}
export type ProfileState = ReturnType<typeof useLearnerProfile>;

/** A picture of any size, cropped to a small square, ready to keep. */
async function squarePicture(file: File) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = PICTURE_PX;
  const side = Math.min(bitmap.width, bitmap.height);
  canvas
    .getContext("2d")!
    .drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, PICTURE_PX, PICTURE_PX);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", PICTURE_QUALITY);
}

type MenuForm = "full" | "compact";

/** The menu's form, as Réglages, Apparence keeps it, following changes from anywhere. */
function useMenuForm() {
  const [menu, setMenu] = useState<MenuForm>("full");
  useEffect(() => {
    const read = () => setMenu(readMenuCompact() ? "compact" : "full");
    read();
    return subscribeMenuLayout(read);
  }, []);
  return menu;
}

/**
 * Profil (rethought 11 Nov, the user's pick « Card + quick settings »): who you are on top (the
 * picture is the button that changes it, the name is edited in place), then the two settings the
 * learner reaches for most, theme and menu, and the way to every other setting at the foot.
 */
export default function ProfilePanel({ profile, onClose }: { profile: ProfileState; onClose: () => void }) {
  const { saved, failed, save } = profile;
  const [name, setName] = useState(saved.name);
  const [badPicture, setBadPicture] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const theme = useThemeChoice();
  const menu = useMenuForm();
  const sounds = useSoundPrefs();
  useEffect(() => setName(saved.name), [saved.name]);
  const saveName = () => {
    if (name.trim() !== saved.name) void save({ ...saved, name: name.trim() });
  };
  const pictureLabel = saved.picture ? "Changer la photo" : "Ajouter une photo";
  return (
    <>
      <PanelHead title="Profil" onClose={onClose} />
      <div className={s.who}>
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          data-profile-file
          onChange={(event) => {
            const chosen = event.target.files?.[0];
            event.target.value = "";
            if (!chosen) return;
            setBadPicture(false);
            squarePicture(chosen)
              .then((picture) => save({ ...saved, picture }))
              .catch(() => setBadPicture(true));
          }}
        />
        <TooltipButton
          tooltip={pictureLabel}
          aria-label={pictureLabel}
          className={s.avatar}
          onClick={() => file.current?.click()}
        >
          {saved.picture ? (
            // A data address the learner chose: there's nothing for the image optimiser to do.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={saved.picture} alt="" className={s.pictureLarge} />
          ) : (
            // The drawn mark in the profile's tinted circle, as on the shelf (icons pass, 11 Nov).
            <span className={`${s.portrait} ${s.flagA}`}>
              <MarkLook.Provider value="drawn">
                <ShelfMark kind="user" />
              </MarkLook.Provider>
            </span>
          )}
          <span className={s.avatarBadge} aria-hidden="true">
            <ImageIcon size={iconSize.xs} />
          </span>
        </TooltipButton>
        <span className={s.nameField}>
          <input
            className={s.nameInput}
            value={name}
            maxLength={60}
            autoComplete="off"
            placeholder="Votre nom"
            aria-label="Votre nom"
            data-profile-name
            onChange={(event) => setName(event.target.value)}
            onBlur={saveName}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
            }}
          />
          <span className={s.wordsLine}>Données locales, sur cet appareil.</span>
        </span>
        {saved.picture && (
          <ControlButton
            variant="icon"
            danger
            tooltip="Retirer la photo"
            onClick={() => void save({ ...saved, picture: null })}
          >
            <DeleteIcon size={icon} />
          </ControlButton>
        )}
      </div>
      {(failed || badPicture) && (
        <p className={s.refused} role="alert">
          {badPicture ? "Cette image n’a pas pu être lue." : "Ce changement n’a pas été enregistré."}
        </p>
      )}
      <section className={s.quick} aria-label="Réglages rapides">
        <h3 className={s.quickTitle}>Réglages rapides</h3>
        <div className={s.quickRow} data-theme-switch>
          <span className={s.quickLabel}>Thème</span>
          <Tabs
            label="Thème"
            size="row"
            value={theme}
            onChange={(next: ThemeChoice) => setThemeChoice(next)}
            items={themes.map(({ id, icon: Icon, label }) => ({
              id,
              label,
              icon: <Icon size={iconSize.md} aria-hidden="true" />,
            }))}
          />
        </div>
        <div className={`${s.quickRow} ${s.quickMenu}`} data-menu-quick>
          <span className={s.quickLabel}>Menu</span>
          <Tabs
            label="Menu"
            size="row"
            value={menu}
            onChange={(next: MenuForm) => saveMenuCompact(next === "compact")}
            items={[
              { id: "full", label: "Complet", icon: <MenuFullIcon size={iconSize.md} aria-hidden="true" /> },
              { id: "compact", label: "Compact", icon: <MenuCompactIcon size={iconSize.md} aria-hidden="true" /> },
            ]}
          />
        </div>
        <div className={s.quickRow} data-sound-quick>
          <span className={s.quickLabel}>Sons</span>
          <Tabs
            label="Sons"
            size="row"
            value={sounds.enabled ? "on" : "off"}
            onChange={(next: "on" | "off") => {
              saveSoundPrefs({ enabled: next === "on" });
              if (next === "on") playSound("right", { force: true });
            }}
            items={[
              { id: "on", label: "Activés", icon: <ListenIcon size={iconSize.md} aria-hidden="true" /> },
              { id: "off", label: "Coupés", icon: <MuteIcon size={iconSize.md} aria-hidden="true" /> },
            ]}
          />
        </div>
      </section>
      <footer className={s.profileFoot}>
        <ControlLink href="/settings" variant="quiet" icon={<SettingsIcon size={icon} />}>
          Tous les réglages
        </ControlLink>
        <ControlLink href="/settings?tab=data" variant="quiet" icon={<SaveIcon size={icon} />}>
          Sauvegarde
        </ControlLink>
        <ProblemReportButton size="row" />
        <SuggestIdeaButton />
        <SupportButton />
      </footer>
    </>
  );
}
