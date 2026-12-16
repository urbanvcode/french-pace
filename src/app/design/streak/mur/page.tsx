// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Chip from "@/components/ui/Chip";
import PageWash from "@/components/ui/PageWash";
import SectionHeading from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import { DarkThemeIcon, LightThemeIcon, RatingIcon, iconSize } from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import BadgeCard, { TIER_NAMES, type BadgeTier } from "@/components/game/BadgeCard";
import s from "./page.module.css";

type Steps = [number, number, number, number, number];
type Badge = { file: string; name: string; by: string; unit: string; steps: Steps; value: number; dates: string[] };

/** The tier a value has reached. */
const tierOf = (b: Badge): BadgeTier => b.steps.filter((step) => b.value >= step).length as BadgeTier;

/* The whole catalogue (private/docs/plans/badge-catalogue.md), with sample progress over five tiers. */
const D = ["2026-10-02", "2026-10-19", "2026-11-08", "2026-11-30", "2026-12-07"];
const b = (file: string, name: string, by: string, unit: string, steps: Steps, value: number): Badge => ({ file, name, by, unit, steps, value, dates: D });
const MONTHS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];
const MONTH_NAMES = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const FAMILIES: { name: string; style: string; badges: Badge[] }[] = [
  {
    name: "Régularité",
    style: "Vitrail",
    badges: [
      b("v-etincelle", "Première étincelle", "Jours de série", "jours", [3, 5, 7, 10, 14], 34),
      b("v-lanterne", "Lanterne", "Jours de série", "jours", [7, 10, 14, 21, 30], 34),
      b("v-reverbere", "Réverbère", "Jours de série", "jours", [30, 40, 50, 60, 75], 34),
      b("v-phare", "Phare", "Jours de série", "jours", [50, 60, 75, 90, 100], 34),
      b("v-ville-lumiere", "Ville lumière", "Jours de série", "jours", [100, 125, 150, 175, 200], 34),
      b("v-soleil-levant", "Soleil levant", "Jours de série", "jours", [200, 225, 250, 300, 350], 34),
      b("v-rosace", "Rosace", "Jours de série", "jours", [365, 500, 730, 1000, 1095], 34),
      b("v-anneau-plein", "Anneau plein", "Semaines à l’objectif atteint", "semaines", [1, 4, 12, 26, 52], 5),
      b("v-lune-pleine", "Lune pleine", "Mois de semaines pleines", "mois", [1, 2, 3, 6, 12], 1),
      b("v-de-retour", "De retour", "Reprendre après une pause", "retours", [1, 3, 5, 10, 20], 3),
      b("v-sans-bouclier", "Sans bouclier", "Mois sans bouclier utilisé", "mois", [1, 2, 3, 6, 12], 0),
      b("v-leve-tot", "Lève-tôt", "Étudier avant 8 h", "matins", [5, 10, 25, 50, 100], 8),
      b("v-oiseau-de-nuit", "Oiseau de nuit", "Étudier après 22 h", "soirs", [5, 10, 25, 50, 100], 27),
      b("v-week-end", "Week-end", "Les deux jours du week-end", "week-ends", [1, 4, 10, 25, 52], 6),
    ],
  },
  {
    name: "Mots et Révision",
    style: "Faïence",
    badges: [
      b("f-lavande", "Brin de lavande", "Mots ajoutés", "mots", [10, 25, 50, 75, 100], 107),
      b("f-collectionneur", "Collectionneur", "Mots ajoutés", "mots", [100, 150, 200, 300, 400], 107),
      b("f-bibliotheque", "Bibliothèque", "Mots ajoutés", "mots", [400, 500, 600, 800, 1000], 107),
      b("f-bouquiniste", "Bouquiniste", "Mots ajoutés", "mots", [1000, 1250, 1500, 1750, 2000], 107),
      b("f-grande-bibliotheque", "Grande bibliothèque", "Mots ajoutés", "mots", [2000, 2500, 3000, 4000, 5000], 107),
      b("f-curieux", "Curieux", "Fiches de mots ouvertes", "fiches", [25, 50, 100, 250, 500], 186),
      b("f-erudit", "Érudit", "Fiches de mots ouvertes", "fiches", [500, 1000, 2500, 5000, 10000], 186),
      b("f-mot-du-jour", "Mot du jour", "Mots du jour retenus", "mots", [7, 15, 30, 60, 100], 22),
      b("f-jeu-de-cartes", "Jeu de cartes", "Séances de Révision", "séances", [10, 25, 50, 75, 100], 349),
      b("f-chateau-de-cartes", "Château de cartes", "Séances de Révision", "séances", [100, 250, 500, 750, 1000], 349),
      b("f-tour-de-cartes", "Tour de cartes", "Séances de Révision", "séances", [1000, 2000, 3000, 4000, 5000], 349),
      b("f-sur-une-lancee", "Sur une lancée", "Bonnes réponses d’affilée", "d’affilée", [20, 35, 50, 75, 100], 41),
      b("f-etoile-filante", "Étoile filante", "Bonnes réponses d’affilée", "d’affilée", [100, 150, 200, 300, 500], 41),
      b("f-table-rase", "Table rase", "Jours où tout est révisé", "jours", [1, 5, 15, 30, 60], 9),
      b("f-semaine-de-cartes", "Semaine de cartes", "Révision 7 jours de suite", "semaines", [1, 2, 4, 8, 16], 2),
      b("f-elephant", "Mémoire d’éléphant", "Mots retrouvés après 60 jours", "mots", [1, 10, 25, 50, 100], 0),
    ],
  },
  {
    name: "Activités, défis, examens",
    style: "Affiche Art déco",
    badges: [
      b("g-ticket", "Ticket de métro", "Activités terminées", "activités", [10, 25, 50, 75, 100], 89),
      b("g-ligne-de-metro", "Ligne de métro", "Activités terminées", "activités", [100, 150, 200, 250, 300], 89),
      b("g-train-de-nuit", "Train de nuit", "Activités terminées", "activités", [300, 400, 500, 750, 1000], 89),
      b("g-agenda", "Agenda", "Journées du plan terminées", "journées", [5, 15, 25, 50, 75], 18),
      b("g-semaine-parfaite", "Semaine parfaite", "Semaines du plan terminées", "semaines", [1, 2, 4, 8, 12], 1),
      b("g-sans-faute", "Sans faute", "Activités sans erreur", "activités", [1, 5, 15, 30, 60], 7),
      b("g-premier-defi", "Premier défi", "Défis du jour relevés", "défis", [1, 2, 3, 5, 7], 4),
      b("g-defi-releve", "Défi relevé", "Défis du jour relevés", "défis", [7, 15, 30, 60, 100], 4),
      b("g-trois-etoiles", "Trois étoiles", "Défis à trois étoiles", "défis", [3, 10, 25, 50, 100], 3),
      b("g-combo", "Feu d’artifice", "Meilleur combo d’un défi", "d’affilée", [5, 10, 15, 20, 30], 24),
      b("g-semaine-a-theme", "Semaine à thème", "Semaines à thème complètes", "semaines", [1, 2, 4, 8, 12], 1),
      b("g-premier-examen", "Premier examen blanc", "Examens blancs passés", "examens", [1, 2, 3, 5, 10], 2),
      b("g-diplome", "Diplômé", "Niveau estimé : A2, B1, B2, C1, C2", "niveau", [1, 2, 3, 4, 5], 0),
      b("g-record", "Record personnel", "Records battus à l’examen blanc", "records", [1, 2, 3, 5, 8], 1),
    ],
  },
  {
    name: "Les douze mois",
    style: "Affiche Art déco · un mois de défis parfait",
    badges: MONTHS.map((m, i) => b(`g-${m}`, MONTH_NAMES[i], `Défis du jour en ${MONTH_NAMES[i].toLowerCase()}`, "jours", [7, 14, 21, 25, 28], i === 10 ? 28 : i === 11 ? 6 : 0)),
  },
  {
    name: "Premières fois, oral, écriture",
    style: "Diorama papier",
    badges: [
      b("k-premiere-scene", "Première scène", "Scènes jouées jusqu’au bout", "scènes", [1, 2, 3, 4, 5], 16),
      b("k-scene", "En scène", "Scènes jouées jusqu’au bout", "scènes", [5, 10, 25, 50, 100], 16),
      b("k-sang-froid", "Sang-froid", "Interruptions bien gérées", "moments", [5, 15, 40, 80, 150], 12),
      b("k-bouee", "Bouée", "Phrases de secours utilisées", "phrases", [5, 15, 40, 80, 150], 21),
      b("k-a-voix-haute", "À voix haute", "Activités d’oral", "activités", [5, 15, 50, 100, 200], 33),
      b("k-premiere-lettre", "Première lettre", "Textes rendus", "textes", [1, 2, 3, 4, 5], 2),
      b("k-boite-aux-lettres", "Boîte aux lettres", "Textes rendus", "textes", [5, 10, 25, 50, 100], 2),
      b("k-version-2", "Version 2", "Textes réécrits après correction", "textes", [1, 5, 10, 25, 50], 1),
      b("k-kiosque", "Kiosque", "Articles lus", "articles", [5, 10, 25, 50, 100], 14),
      b("k-au-cafe", "Au café", "Conversations avec le tuteur", "conversations", [3, 10, 25, 50, 100], 11),
      b("k-labo", "Labo", "Séances au labo de grammaire", "séances", [3, 10, 25, 50, 100], 6),
      b("k-puzzle", "Pièce du puzzle", "Points de grammaire améliorés", "points", [3, 10, 25, 50, 100], 4),
      b("k-montmartre", "Montmartre", "Niveaux gagnés dans une compétence", "niveaux", [1, 2, 4, 6, 10], 1),
    ],
  },
  {
    name: "Semaines à thème",
    style: "Diorama papier",
    badges: [
      b("k-travail", "Le travail", "Semaines complètes sur le travail", "semaines", [1, 2, 3, 5, 8], 2),
      b("k-voyages", "Les voyages", "Semaines complètes sur les voyages", "semaines", [1, 2, 3, 5, 8], 1),
      b("k-logement", "Le logement", "Semaines complètes sur le logement", "semaines", [1, 2, 3, 5, 8], 0),
      b("k-sante", "La santé", "Semaines complètes sur la santé", "semaines", [1, 2, 3, 5, 8], 1),
      b("k-loisirs", "Les loisirs", "Semaines complètes sur les loisirs", "semaines", [1, 2, 3, 5, 8], 3),
      b("k-administration", "L’administration", "Semaines complètes sur l’administration", "semaines", [1, 2, 3, 5, 8], 0),
      b("k-courses", "Les courses", "Semaines complètes sur les courses", "semaines", [1, 2, 3, 5, 8], 5),
    ],
  },
];

const LADDER: Badge = { file: "v-ville-lumiere", name: "Ville lumière", by: "Jours de série", unit: "jours", steps: [100, 150, 200, 300, 365], value: 0, dates: D };

/** The badge wall (8 Dec 2026): AI-made pictures over five tiers, a 3D tilt with glare and depth
 *  on hover, and a flip to the tiers on click. Sample data only. */
export default function BadgeWallSample() {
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
  const all = FAMILIES.flatMap((f) => f.badges);
  return (
    <div className={s.page}>
      <PageWash />
      <header className={s.head}>
        <SectionHeading as="span" icon={RatingIcon} tone="flag-1">
          Échantillon · {all.length} badges
        </SectionHeading>
        <h1 className={t.pageTitle}>Mes badges</h1>
        <p className={t.meta}>
          {all.filter((b) => tierOf(b) > 0).length} gagnés · survolez un badge pour le faire bouger, touchez-le pour le retourner.
        </p>
        <div className={s.row}>
          <Chip selected={theme === "light"} icon={<LightThemeIcon size={iconSize.sm} />} onClick={() => switchTo("light")}>Clair</Chip>
          <Chip selected={theme === "dark"} icon={<DarkThemeIcon size={iconSize.sm} />} onClick={() => switchTo("dark")}>Sombre</Chip>
        </div>
      </header>

      <Surface as="section" material="panel" padding="none" className={s.section} aria-label="Les cinq niveaux">
        <div className={s.familyHead}>
          <h2 className={s.title}>Les cinq niveaux</h2>
          <span className={s.styleTag}>Le même badge, du verrou à la légende</span>
        </div>
        <ul className={s.wall}>
          {([0, 1, 2, 3, 4, 5] as BadgeTier[]).map((tier, i) => (
            <li key={tier} className="motion-enter" style={{ "--motion-order": i } as CSSProperties}>
              <BadgeCard src={`/badges/${LADDER.file}.webp`} name={LADDER.name} by={LADDER.by} tier={tier} steps={LADDER.steps} value={tier === 0 ? 34 : LADDER.steps[tier - 1]} unit={LADDER.unit} dates={D} />
              <strong className={s.tierLabel} data-tier={tier}>{TIER_NAMES[tier]}</strong>
            </li>
          ))}
        </ul>
      </Surface>

      {FAMILIES.map((f) => (
        <Surface key={f.name} as="section" material="panel" padding="none" className={s.section} aria-label={f.name}>
          <div className={s.familyHead}>
            <h2 className={s.title}>{f.name}</h2>
            <span className={s.styleTag}>{f.style}</span>
          </div>
          <ul className={s.wall}>
            {f.badges.map((b, i) => {
              const tier = tierOf(b);
              return (
                <li key={b.file} className="motion-enter" style={{ "--motion-order": i } as CSSProperties}>
                  <BadgeCard src={`/badges/${b.file}.webp`} name={b.name} by={b.by} tier={tier} steps={b.steps} value={b.value} unit={b.unit} dates={b.dates} />
                  <strong>{b.name}</strong>
                  <span className={s.tierLabel} data-tier={tier}>{TIER_NAMES[tier]}</span>
                </li>
              );
            })}
          </ul>
        </Surface>
      ))}
    </div>
  );
}
