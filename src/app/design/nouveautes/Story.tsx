// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type CSSProperties } from "react";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import Dialog from "@/components/ui/Dialog";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { ConfirmIcon, GoIcon, NextIcon, iconSize } from "@/components/ui/icons";
import Drawing from "./drawings";
import s from "./Story.module.css";

const md = { size: iconSize.md, "aria-hidden": true } as const;
const tone = (value: string) => ({ "--tone": value, "--control-tint": value }) as CSSProperties;
const CHAPTERS = [
  { id: "workshop", tone: "var(--skill-vocabulary)", title: "Des ateliers tout neufs", text: "Les ateliers de grammaire et de vocabulaire ont été redessinés du début à la fin. Tout tient sur une seule grande carte, et chaque jeu a sa propre mise en scène : le film, l’enquête, la lettre à réparer.", points: [["Le chemin", "Il montre chaque question de la manche, et entoure celle où vous êtes."], ["Revoir, puis reprendre", "Toutes vos réponses sur une page ; seules les erreurs reviennent."], ["Écrire pour de vrai", "La dernière étape est la page d’écriture : idées, plan, exemple et évaluation."]], href: "/flashcards?tab=activities", go: "Ouvrir mes activités" },
  { id: "popup", tone: "var(--tint-flag-a)", title: "Tout se réduit", text: "Préparer une activité prend une minute ou plus. Vous n’avez plus à attendre devant : réduisez la fenêtre, changez de page, elle vous suit en bas de l’écran jusqu’à ce que ce soit prêt.", points: [["Un clic à côté suffit", "La fenêtre se range toute seule en bas."], ["Pause et arrêt", "À côté du temps, pour garder la main."], ["Trois façons de s’ouvrir", "La bande, la fenêtre ou sans cadre : choisissez dans Réglages."]], href: "/settings", go: "Choisir le style" },
  { id: "correction", tone: "var(--skill-reading)", title: "Corrigé sur place", text: "Fini les encadrés rouges et verts. La correction apparaît là où vous avez répondu : la bonne réponse se détache, la vôtre reste à sa place, et la raison est juste dessous.", points: [["La preuve dans le texte", "En lecture, la phrase qui donne la réponse s’allume."], ["Vrai, faux ou absent", "Une réponse de plus quand le texte ne dit rien."], ["À écouter", "La question et chaque réponse en français se lisent à voix haute."]], href: "/reading", go: "Lire un texte" },
  { id: "rings", tone: "var(--skill-grammar)", title: "Vos essais d’un coup d’œil", text: "Chaque activité garde tous vos essais. La liste dit maintenant où vous en êtes sans que vous ayez à les ouvrir.", points: [["L’anneau se remplit", "Au fil de vos réponses, puis avec votre score."], ["Le titre en entier", "Pour savoir lequel ouvrir."], ["Refaire ou supprimer", "Toujours à portée, sur chaque ligne."]], href: "/flashcards?tab=activities", go: "Voir mes essais" },
  { id: "menu", tone: "var(--tint-flag-b)", title: "Un menu à votre goût", text: "Accueil, Planifier et Activités passent devant. Le reste se range par familles, et vous décidez de la place que prend le menu.", points: [["Complet", "Tout est visible, avec les deux grandes portes."], ["En cercle", "Un seul bouton, qui s’ouvre en grille."], ["En colonne fine", "Elle s’élargit sur place quand vous en avez besoin."]], href: "/settings", go: "Changer le menu" },
] as const;
const JOURNAL: { kind: string; tone: string; items: string[] }[] = [
  { kind: "Nouveau", tone: "var(--tint-flag-a)", items: ["Ateliers de grammaire et de vocabulaire redessinés, avec la page d’écriture à la fin", "Toute fenêtre se réduit en bas de l’écran et suit le travail en cours", "Trois menus et trois rangées au choix", "77 images et 7 fonds pour votre profil", "Mes erreurs, par thèmes, à la place de La Revanche"] },
  { kind: "Mieux", tone: "var(--skill-reading)", items: ["Corrections dans l’écoute et la lecture : tout reste à sa place", "« Vos pratiques » montre ce qui est fini, commencé ou à faire", "Pause et arrêt à côté du temps", "Les erreurs techniques expliquées simplement, avec ce qui est gardé", "Les flammes brûlent partout"] },
  { kind: "Corrigé", tone: "var(--skill-grammar)", items: ["Une préparation arrêtée ne cache plus une activité finie", "« Réduire » ne clignote plus", "Dans Le film, toucher une scène place bien votre réponse"] },
];

/** An update told in full: a chapter for each change, then the whole changelog. */
export default function Story({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [at, setAt] = useState(0), one = CHAPTERS[at];
  return (
    <Dialog open={open} onClose={onClose} title="Mise à jour 2.0.14" label="Mise à jour 2.0.14" size="full" look="window" closeButton minimize={{ title: "Mise à jour 2.0.14" }} className={s.story}>
      <div className={s.book} style={tone(one?.tone ?? "var(--tint-flag-a)")}>
        <nav aria-label="Les nouveautés">
          <h2>Mise à jour <b>2.0.14</b></h2>
          <ol>
            {CHAPTERS.map((item, index) => <li key={item.id} style={tone(item.tone)}><SurfaceButton aria-current={index === at || undefined} onClick={() => setAt(index)}><i><Drawing name={item.id} /></i>{item.title}</SurfaceButton></li>)}
            <li><SurfaceButton aria-current={!one || undefined} onClick={() => setAt(CHAPTERS.length)}><i data-count>{JOURNAL.reduce((sum, group) => sum + group.items.length, 0)}</i>Tout le journal</SurfaceButton></li>
          </ol>
        </nav>
        {one ? (
          <article key={one.id} className="motion-fade-in">
            <figure><Drawing name={one.id} /></figure>
            <h3>{one.title}</h3>
            <p>{one.text}</p>
            <ul>{one.points.map(([name, text], index) => <li key={name}><b>{index + 1}</b><span><strong>{name}</strong>{text}</span></li>)}</ul>
            <footer>
              <ControlLink size="row" href={one.href} icon={<GoIcon {...md} />}>{one.go}</ControlLink>
              <ControlButton variant="primary" size="row" icon={<NextIcon {...md} />} onClick={() => setAt(at + 1)}>{at < CHAPTERS.length - 1 ? CHAPTERS[at + 1].title : "Tout le journal"}</ControlButton>
            </footer>
          </article>
        ) : (
          <article key="journal" className="motion-fade-in" data-journal>
            <h3>Tout le journal</h3>
            <div>{JOURNAL.map((group) => <section key={group.kind} style={tone(group.tone)}><h4><b>{group.items.length}</b>{group.kind}</h4><ul>{group.items.map((item) => <li key={item}><ConfirmIcon {...md} />{item}</li>)}</ul></section>)}</div>
            <footer><ControlButton size="row" icon={<ConfirmIcon {...md} />} onClick={onClose}>J’ai tout lu</ControlButton></footer>
          </article>
        )}
      </div>
    </Dialog>
  );
}
