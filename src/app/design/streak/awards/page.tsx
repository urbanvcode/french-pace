// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Chip from "@/components/ui/Chip";
import PageWash from "@/components/ui/PageWash";
import SectionHeading from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import { DarkThemeIcon, LightThemeIcon, RatingIcon, iconSize } from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import AwardBadge, { type AwardHue, type AwardShape } from "@/components/game/AwardBadge";
import { BADGE_ART, type ArtId } from "@/components/game/BadgeArt";
import s from "./page.module.css";

type Item = { name: string; when: string; art: ArtId; shape: AwardShape; hue?: AwardHue; tag?: string; earned: boolean; rim?: "gold" | "silver" | "bronze" };
const SECTIONS: { title: string; note: string; items: Item[] }[] = [
  {
    title: "Mois parfaits",
    note: "Chaque défi du mois terminé. Chaque mois a sa tradition française.",
    items: [
      { name: "Janvier parfait", when: "31/01/2026", art: "galette", shape: "scallop", hue: "sky", tag: "JANV.", earned: true },
      { name: "Février parfait", when: "28/02/2026", art: "crepe", shape: "scallop", hue: "rose", tag: "FÉVR.", earned: true },
      { name: "Avril parfait", when: "30/04/2026", art: "poisson", shape: "scallop", hue: "teal", tag: "AVRIL", earned: true },
      { name: "Juin parfait", when: "30/06/2026", art: "musique", shape: "scallop", hue: "sun", tag: "JUIN", earned: true },
      { name: "Juillet parfait", when: "31/07/2026", art: "feu", shape: "scallop", hue: "blue", tag: "JUIL.", earned: true },
      { name: "Août parfait", when: "Manqué", art: "plage", shape: "scallop", hue: "orange", tag: "AOÛT", earned: false },
      { name: "Octobre parfait", when: "31/10/2026", art: "raisin", shape: "scallop", hue: "cream", tag: "OCT.", earned: true },
    ],
  },
  {
    title: "Séries",
    note: "La flamme grandit : une allumette, une flamme, puis la tour Eiffel illuminée.",
    items: [
      { name: "Allumée", when: "12/10/2026", art: "allumette", shape: "coin", hue: "blue", tag: "7 J", earned: true, rim: "bronze" },
      { name: "En flammes", when: "05/11/2026", art: "flamme", shape: "coin", hue: "sky", tag: "30 J", earned: true, rim: "silver" },
      { name: "Ville lumière", when: "8 jours sur 100", art: "tour", shape: "coin", hue: "blue", tag: "100 J", earned: false },
    ],
  },
  {
    title: "Premières fois",
    note: "Une seule fois, chacune avec son objet.",
    items: [
      { name: "Première scène", when: "14/11/2026", art: "scene", shape: "night", earned: true },
      { name: "Premier examen blanc", when: "02/12/2026", art: "examen", shape: "night", earned: true },
      { name: "Premier texte rendu", when: "À faire", art: "plume", shape: "night", earned: false },
    ],
  },
  {
    title: "Records",
    note: "Vos meilleurs chiffres, en or massif.",
    items: [
      { name: "Combo record", when: "Défi du 05/12", art: "combo", shape: "gold", tag: "×24", earned: true },
      { name: "Dictionnaire vivant", when: "29/11/2026", art: "livres", shape: "gold", tag: "1 000", earned: true },
    ],
  },
  {
    title: "Semaines à thème",
    note: "Tous les défis d’une semaine à thème.",
    items: [
      { name: "Les voyages", when: "16/11/2026", art: "valise", shape: "rosette", hue: "teal", earned: true, rim: "silver" },
      { name: "Le travail", when: "Cette semaine · 2/7", art: "cafe", shape: "rosette", hue: "orange", earned: false },
    ],
  },
];

const AI_STYLES = [
  { letter: "A", name: "Pin émaillé", file: "a-enamel.png" },
  { letter: "B", name: "Pâte 3D", file: "b-clay.png" },
  { letter: "C", name: "Illustration à plat", file: "c-flat.png" },
  { letter: "D", name: "Médaille en relief", file: "d-medal.png" },
  { letter: "E", name: "Timbre-poste", file: "e-timbre.png" },
  { letter: "F", name: "Vitrail", file: "f-vitrail.png" },
  { letter: "G", name: "Affiche Art déco", file: "g-artdeco.png" },
  { letter: "H", name: "Faïence", file: "h-faience.png" },
  { letter: "I", name: "Écusson brodé", file: "i-brode.png" },
  { letter: "J", name: "Carte holo", file: "j-holo.png" },
  { letter: "K", name: "Diorama papier", file: "k-papier.png" },
  { letter: "L", name: "Boule à neige", file: "l-neige.png" },
];

const ROUND_TWO = [
  { id: "f", name: "Vitrail" },
  { id: "g", name: "Affiche Art déco" },
  { id: "h", name: "Faïence" },
  { id: "k", name: "Diorama papier" },
];

/** The award wall sample (8 Dec 2026): every award with its own illustration, in light and dark. */
export default function AwardWallSample() {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  useEffect(() => {
    const html = document.documentElement;
    const before = html.dataset.theme;
    setTheme(before === "dark" ? "dark" : "light");
    return () => {
      if (before) html.dataset.theme = before;
    };
  }, []);
  const switchTo = (next: "light" | "dark") => {
    document.documentElement.dataset.theme = next;
    setTheme(next);
  };
  return (
    <div className={s.page}>
      <PageWash />
      <header className={s.head}>
        <SectionHeading as="span" icon={RatingIcon} tone="flag-1">
          Échantillon · récompenses
        </SectionHeading>
        <h1 className={t.pageTitle}>Récompenses</h1>
        <p className={t.meta}>Chaque récompense a son propre dessin. Celles à gagner apparaissent en traits, pour savoir ce qui vous attend.</p>
        <div className={s.row}>
          <Chip selected={theme === "light"} icon={<LightThemeIcon size={iconSize.sm} />} onClick={() => switchTo("light")}>Clair</Chip>
          <Chip selected={theme === "dark"} icon={<DarkThemeIcon size={iconSize.sm} />} onClick={() => switchTo("dark")}>Sombre</Chip>
        </div>
      </header>
      <Surface as="section" material="panel" padding="none" className={s.section} aria-label="Tour 2">
        <div>
          <h2 className={s.title}>Tour 2 · vos quatre styles, deux vrais badges</h2>
          <p className={t.meta}>Série de 30 jours (un réverbère de Paris allumé) et Collectionneur de mots (un dictionnaire d’où s’envolent les lettres). Chacun sur fond clair puis sombre.</p>
        </div>
        <ul className={s.roundTwo}>
          {ROUND_TWO.map((st) => (
            <li key={st.id}>
              <strong>
                {st.id.toUpperCase()} · {st.name}
              </strong>
              <span className={s.roundRow}>
                {["lamp", "dico"].map((subject) => (
                  <span key={subject} className={s.aiPair}>
                    <span className={s.aiLight}>
                      <img src={`/design-samples/badges/round2/${st.id}-${subject}.png`} alt={`${st.name}, ${subject === "lamp" ? "série de 30 jours" : "collectionneur de mots"}, fond clair`} />
                    </span>
                    <span className={s.aiDark}>
                      <img src={`/design-samples/badges/round2/${st.id}-${subject}.png`} alt={`${st.name}, ${subject === "lamp" ? "série de 30 jours" : "collectionneur de mots"}, fond sombre`} />
                    </span>
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </Surface>
      <Surface as="section" material="panel" padding="none" className={s.section} aria-label="Essai de styles IA">
        <div>
          <h2 className={s.title}>Essai IA · un badge, douze styles</h2>
          <p className={t.meta}>Janvier parfait (la galette), dessiné par Higgsfield. Chaque style sur fond clair et sur fond sombre.</p>
        </div>
        <ul className={s.aiGrid}>
          {AI_STYLES.map((st) => (
            <li key={st.file}>
              <span className={s.aiPair}>
                <span className={s.aiLight}>
                  <img src={`/design-samples/badges/${st.file}`} alt={`${st.name}, fond clair`} />
                </span>
                <span className={s.aiDark}>
                  <img src={`/design-samples/badges/${st.file}`} alt={`${st.name}, fond sombre`} />
                </span>
              </span>
              <strong>
                {st.letter} · {st.name}
              </strong>
            </li>
          ))}
        </ul>
      </Surface>
      {SECTIONS.map((sec) => (
        <Surface key={sec.title} as="section" material="panel" padding="none" className={s.section} aria-label={sec.title}>
          <div>
            <h2 className={s.title}>{sec.title}</h2>
            <p className={t.meta}>{sec.note}</p>
          </div>
          <ul className={s.wall}>
            {sec.items.map((it, i) => (
              <li key={it.name} className="motion-enter" style={{ "--motion-order": i } as CSSProperties}>
                <AwardBadge shape={it.shape} hue={it.hue} art={BADGE_ART[it.art]} tag={it.tag} earned={it.earned} rim={it.rim} label={it.name} />
                <strong data-earned={it.earned || undefined}>{it.name}</strong>
                <span className={t.meta}>{it.when}</span>
              </li>
            ))}
          </ul>
        </Surface>
      ))}
    </div>
  );
}
