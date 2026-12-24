// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import SurfaceButton from "@/components/ui/SurfaceButton";
import { DictionaryIcon, EssentialsIcon, ExpressionIcon, GoIcon, RevisionIcon, SeriesIcon, iconSize } from "@/components/ui/icons";
import type { Place } from "./model";
import h from "./Head.module.css";

const SPACES: [Place, string, typeof SeriesIcon][] = [["dictionary", "Dictionnaire", DictionaryIcon], ["series", "Séries", SeriesIcon], ["expressions", "Expressions", ExpressionIcon], ["essentials", "Repères", EssentialsIcon]];

/** The title, its four tabs beside it, and apart from them the way out to Révision. */
export default function Head({ place }: { place: Place }) {
  return (
    <header className={h.head}>
      <h1>Vocabulaire</h1>
      <div role="navigation" aria-label="Espaces de vocabulaire">
        {SPACES.map(([id, label, Icon]) => <SurfaceButton key={id} aria-current={place === id ? "page" : undefined} href={id === "dictionary" ? "/vocabulary?mode=dictionary" : id === "series" ? "/vocabulary?mode=daily" : id === "expressions" ? "/vocabulary?mode=shortcuts" : "/vocabulary?mode=essentials"}><i><Icon size={iconSize.xl} /></i>{label}</SurfaceButton>)}
      </div>
      <SurfaceButton href="/flashcards" className={h.review}><i><RevisionIcon size={iconSize.lg} /></i>Réviser<GoIcon size={iconSize.md} /></SurfaceButton>
    </header>
  );
}
