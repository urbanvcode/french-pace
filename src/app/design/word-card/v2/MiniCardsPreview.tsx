// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState } from "react";
import { ArrowUpRight, Bookmark, Check, Star, Volume2 } from "lucide-react";
import s from "./preview.module.css";

const cards = [
  {
    word: "accompagner",
    type: "verbe",
    english: "to accompany",
    pronunciation: "/a.kɔ̃.pa.ɲe/",
    definition: "Aller avec quelqu’un ou se joindre à lui dans une action.",
    before: "Je vous ",
    target: "accompagne",
    after: " à la gare.",
    tags: [
      "Mouvement",
      "Social",
      "Logement",
      "Déplacements",
      "Expressions",
      "Loisirs",
    ],
  },
  {
    word: "accompagnement",
    type: "nom masculin",
    english: "accompaniment · support",
    pronunciation: "/a.kɔ̃.pa.ɲə.mɑ̃/",
    definition:
      "Action d’accompagner, de soutenir ou de compléter quelque chose.",
    before: "Un ",
    target: "accompagnement",
    after: " adapté à vos besoins.",
    tags: ["Soutien", "Musique", "Cuisine"],
  },
  {
    word: "accompagnatrice",
    type: "nom féminin",
    english: "companion · accompanist",
    pronunciation: "/a.kɔ̃.pa.ɲa.tʁis/",
    definition:
      "Personne qui accompagne quelqu’un dans un déplacement ou une activité.",
    before: "L’",
    target: "accompagnatrice",
    after: " accueille le groupe.",
    tags: ["Personnes", "Voyage", "Musique"],
  },
];

export default function MiniCardsPreview({
  onOpen,
  onListen,
}: {
  onOpen: (word: string) => void;
  onListen: (word: string) => void;
}) {
  const [favorites, setFavorites] = useState<string[]>([]);
  const [learning, setLearning] = useState<string[]>([]);
  return (
    <section
      id="mini-cards"
      className={s.miniPreview}
      aria-label="Mini fiches redessinées"
    >
      <div className={s.miniHeading}>
        <div>
          <span className={s.eyebrow}>Dans votre collection</span>
          <h2>Les mots, au premier regard.</h2>
        </div>
        <small>Aperçu · actions locales</small>
      </div>
      <div className={s.miniGrid}>
        {cards.map((card) => (
          <article
            key={card.word}
            className={s.miniCard}
            aria-label={`Mini fiche ${card.word}`}
          >
            <div className={s.miniTop}>
              <span className={s.miniLevel}>A2</span>
              <span>{card.type}</span>
              <div className={s.miniTools}>
                <button
                  type="button"
                  className={`app-tooltip-trigger ${s.icon}`}
                  aria-label={`Favori ${card.word}`}
                  data-tooltip="Favori"
                  aria-pressed={favorites.includes(card.word)}
                  onClick={() =>
                    setFavorites(
                      favorites.includes(card.word)
                        ? favorites.filter((w) => w !== card.word)
                        : [...favorites, card.word],
                    )
                  }
                >
                  <Star
                    fill={
                      favorites.includes(card.word) ? "currentColor" : "none"
                    }
                  />
                </button>
                <button
                  type="button"
                  className={`app-tooltip-trigger ${s.icon}`}
                  aria-label={`Écouter ${card.word}`}
                  data-tooltip="Écouter"
                  onClick={() => onListen(card.word)}
                >
                  <Volume2 />
                </button>
              </div>
            </div>
            <div className={s.miniFrequency}>
              <span aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
              </span>
              Courant
            </div>
            <h3>{card.word}</h3>
            <div className={s.miniPronunciation}>{card.pronunciation}</div>
            <div className={s.miniEnglish}>{card.english}</div>
            <p className={s.miniDefinition}>{card.definition}</p>
            <div className={s.miniExample}>
              <span className={s.eyebrow}>En contexte</span>
              <p>
                {card.before}
                <em>{card.target}</em>
                {card.after}
              </p>
            </div>
            <div className={`${s.tags} ${s.miniTags}`}>
              {card.tags.map((tag) => (
                <span key={tag}>{tag}</span>
              ))}
            </div>
            <footer className={s.miniFooter}>
              <div>
                <button
                  type="button"
                  className={`app-tooltip-trigger ${s.icon}`}
                  data-tooltip={
                    learning.includes(card.word)
                      ? "Remettre à apprendre"
                      : "Marquer en révision"
                  }
                  aria-label={`Statut ${card.word}`}
                  aria-pressed={learning.includes(card.word)}
                  onClick={() =>
                    setLearning(
                      learning.includes(card.word)
                        ? learning.filter((w) => w !== card.word)
                        : [...learning, card.word],
                    )
                  }
                >
                  {learning.includes(card.word) ? <Check /> : <Bookmark />}
                </button>
                <span>
                  {learning.includes(card.word) ? "En révision" : "À apprendre"}
                  <small>
                    {learning.includes(card.word)
                      ? "Progression locale"
                      : "Pas encore révisé"}
                  </small>
                </span>
              </div>
              <button
                type="button"
                className={`app-tooltip-trigger ${s.icon}`}
                data-tooltip="Ouvrir la fiche"
                aria-label={`Ouvrir la fiche ${card.word}`}
                onClick={() => onOpen(card.word)}
              >
                <ArrowUpRight />
              </button>
            </footer>
          </article>
        ))}
      </div>
    </section>
  );
}
