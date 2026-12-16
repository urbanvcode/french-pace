// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";

export type WordHoverStyle = "focus" | "classic";

const key = "frenchprep:word-hover-style";
const event = "frenchprep:word-hover-style";

export function readWordHoverStyle(): WordHoverStyle {
  try {
    return localStorage.getItem(key) === "classic" ? "classic" : "focus";
  } catch {
    return "focus";
  }
}

export function saveWordHoverStyle(style: WordHoverStyle) {
  try {
    localStorage.setItem(key, style);
  } catch {}
  window.dispatchEvent(new CustomEvent(event, { detail: style }));
}

export function useWordHoverStyle() {
  const [style, setStyle] = useState<WordHoverStyle>("focus");
  useEffect(() => {
    const sync = () => setStyle(readWordHoverStyle());
    sync();
    window.addEventListener(event, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(event, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return style;
}
