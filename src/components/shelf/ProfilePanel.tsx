"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import { ShelfMark } from "@/components/ui/GlassMarks";
import { MarkLook } from "@/components/ui/mark-look-context";
import {
  CancelIcon,
  EditIcon,
  iconSize,
  SaveIcon,
  SettingsIcon,
} from "@/components/ui/icons";
import Toggle from "@/components/ui/Toggle";
import { setDarkMode, useDarkMode } from "@/lib/theme-switch";
import { PanelHead } from "./ShelfPanels";
import s from "./ShelfButtons.module.css";

const icon = iconSize.sm;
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

export default function ProfilePanel({ profile, onClose }: { profile: ProfileState; onClose: () => void }) {
  const { saved, failed, save } = profile;
  const [name, setName] = useState(saved.name);
  const [badPicture, setBadPicture] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const dark = useDarkMode();
  useEffect(() => setName(saved.name), [saved.name]);
  const saveName = () => {
    if (name.trim() !== saved.name) void save({ ...saved, name: name.trim() });
  };
  return (
    <>
      <PanelHead title="Profil" onClose={onClose} />
      <div className={s.who}>
        {saved.picture ? (
          // A data address the learner chose: there's nothing for the image optimiser to do.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={saved.picture} alt="Votre photo" className={s.pictureLarge} />
        ) : (
          // The drawn mark in the profile's tinted circle, as on the shelf (icons pass, 11 Nov).
          <span className={`${s.portrait} ${s.flagA}`}>
            <MarkLook.Provider value="drawn">
              <ShelfMark kind="user" />
            </MarkLook.Provider>
          </span>
        )}
        <label className={s.nameField}>
          <span className={s.wordsLine}>Votre nom</span>
          <input
            className={s.nameInput}
            value={name}
            maxLength={60}
            autoComplete="off"
            placeholder="Votre nom"
            data-profile-name
            onChange={(event) => setName(event.target.value)}
            onBlur={saveName}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
            }}
          />
        </label>
      </div>
      <div className={s.links}>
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
        <ControlButton size="row" icon={<EditIcon size={icon} />} onClick={() => file.current?.click()}>
          {saved.picture ? "Changer la photo" : "Ajouter une photo"}
        </ControlButton>
        {saved.picture && (
          <ControlButton
            size="row"
            icon={<CancelIcon size={icon} />}
            onClick={() => void save({ ...saved, picture: null })}
          >
            Retirer
          </ControlButton>
        )}
      </div>
      {(failed || badPicture) && (
        <p className={s.refused} role="alert">
          {badPicture ? "Cette image n’a pas pu être lue." : "Ce changement n’a pas été enregistré."}
        </p>
      )}
      <Toggle
        label="Mode sombre"
        checked={dark}
        onChange={(event) => setDarkMode(event.currentTarget.checked)}
        data-theme-switch
      />
      <div className={s.links}>
        <ControlLink href="/settings" icon={<SettingsIcon size={icon} />}>
          IA et réglages
        </ControlLink>
        <ControlLink href="/settings?tab=data" icon={<SaveIcon size={icon} />}>
          Sauvegarde
        </ControlLink>
      </div>
      <p className={s.wordsLine}>Données locales, sur cet appareil.</p>
    </>
  );
}
