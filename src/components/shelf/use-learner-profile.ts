// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useState } from "react";

/** The learner's name, their own photo, and the picture and backdrop chosen from the collections. */
export type LearnerProfile = { name: string; picture: string | null; art: string | null; backdrop: string | null };
const NOBODY: LearnerProfile = { name: "", picture: null, art: null, backdrop: null };
const CHANGED = "frenchprep:learner-profile";
/** Enough for a small round picture, and well under what the server accepts. */
const PICTURE_PX = 128;
const PICTURE_QUALITY = 0.85;

export function useLearnerProfile() {
  const [saved, setSaved] = useState<LearnerProfile>(NOBODY);
  const [failed, setFailed] = useState(false);
  // Changed anywhere (the welcome, the window, the row), shown everywhere.
  useEffect(() => {
    const changed = (event: Event) => setSaved((event as CustomEvent<LearnerProfile>).detail);
    window.addEventListener(CHANGED, changed);
    return () => window.removeEventListener(CHANGED, changed);
  }, []);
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
      window.dispatchEvent(new CustomEvent(CHANGED, { detail: await response.json() }));
    } catch {
      setFailed(true);
    }
  }, []);
  return { saved, failed, save };
}
export type ProfileState = ReturnType<typeof useLearnerProfile>;

/** A picture of any size, cropped to a small square, ready to keep. */
export async function squarePicture(file: File) {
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
