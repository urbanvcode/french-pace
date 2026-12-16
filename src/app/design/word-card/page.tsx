// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type ReactNode } from "react";
import {
  Bookmark,
  Clock3,
  TriangleAlert,
  CircleCheck,
  Feather,
  Gauge,
  Dumbbell,
  Volume2,
  Star,
  X,
  BookOpen,
  Languages,
  Network,
  Table2,
  Sparkles,
  ArrowRight,
  RotateCcw,
  Maximize2,
  Minimize2,
  ChevronLeft,
  ChevronRight,
  Ellipsis,
  Check,
} from "lucide-react";
import { playFrenchAudio } from "@/lib/audioSettings";
import s from "./preview.module.css";
import Link from "next/link";

const statuses = ["À apprendre", "En révision", "À renforcer", "Maîtrisé"];
const difficulties = ["Facile", "Normale", "Difficile"];
const tabs = ["Sens", "Exemples", "Relations", "Conjugaison", "Pratiquer"];
const statusIcons = [Bookmark, Clock3, TriangleAlert, CircleCheck];
const difficultyIcons = [Feather, Gauge, Dumbbell];
const tabIcons = [BookOpen, Languages, Network, Table2, Sparkles];
const tenses = ["Présent", "Imparfait", "Futur simple"];
const forms = [
  [
    "accompagne",
    "accompagnes",
    "accompagne",
    "accompagnons",
    "accompagnez",
    "accompagnent",
  ],
  [
    "accompagnais",
    "accompagnais",
    "accompagnait",
    "accompagnions",
    "accompagniez",
    "accompagnaient",
  ],
  [
    "accompagnerai",
    "accompagneras",
    "accompagnera",
    "accompagnerons",
    "accompagnerez",
    "accompagneront",
  ],
];

function IconButton({
  label,
  children,
  onClick,
  pressed,
}: {
  label: string;
  children: ReactNode;
  onClick: () => void;
  pressed?: boolean;
}) {
  return (
    <button
      type="button"
      className={`app-tooltip-trigger ${s.icon}`}
      data-tooltip={label}
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export default function WordCardPreview() {
  const [status, setStatus] = useState(0);
  const [difficulty, setDifficulty] = useState(1);
  const [tab, setTab] = useState(0);
  const [favorite, setFavorite] = useState(false);
  const [open, setOpen] = useState(true);
  const [wide, setWide] = useState(false);
  const [menu, setMenu] = useState(false);
  const [themes, setThemes] = useState(false);
  const [tense, setTense] = useState(0);
  const [answer, setAnswer] = useState("");
  const [feedback, setFeedback] = useState("");
  const [notice, setNotice] = useState("");
  const [speaking, setSpeaking] = useState(false);
  async function listen(text: string) {
    setSpeaking(true);
    try {
      const audio = await playFrenchAudio(text, { source: { title: "Carte de mot" } });
      audio.addEventListener("ended", () => setSpeaking(false), { once: true });
    } catch {
      setNotice("La lecture vocale n’est pas disponible pour le moment.");
    } finally {
      setSpeaking(false);
    }
  }
  return (
    <div className={s.preview}>
      <div className={s.previewHeading}>
        <span>
          DESIGN LAB <span> / </span> Fiche de mot
        </span>
        <small>
          Aperçu interactif · modifications locales uniquement ·{" "}
          <Link
            href="/design/word-card/v2"
            aria-label="Ouvrir la seconde version"
          >
            <ArrowRight size={15} />
          </Link>
        </small>
      </div>
      <div className={`${s.stage} ${wide ? s.wide : ""}`}>
        {!open ? (
          <div className={s.reopen}>
            <IconButton label="Rouvrir la fiche" onClick={() => setOpen(true)}>
              <BookOpen />
            </IconButton>
            <span>accompagner</span>
          </div>
        ) : (
          <article
            className={s.card}
            aria-label="Aperçu de la fiche accompagner"
          >
            <header className={s.chrome}>
              <span>
                VOCABULAIRE <span className={s.dot}>·</span> A2
              </span>
              <div className={s.actions}>
                <IconButton
                  label="Favori"
                  pressed={favorite}
                  onClick={() => setFavorite(!favorite)}
                >
                  <Star fill={favorite ? "currentColor" : "none"} />
                </IconButton>
                <IconButton
                  label="Autres actions"
                  pressed={menu}
                  onClick={() => setMenu(!menu)}
                >
                  <Ellipsis />
                </IconButton>
                <IconButton
                  label={wide ? "Réduire" : "Agrandir"}
                  onClick={() => setWide(!wide)}
                >
                  {wide ? <Minimize2 /> : <Maximize2 />}
                </IconButton>
                <IconButton
                  label="Fermer la fiche"
                  onClick={() => setOpen(false)}
                >
                  <X />
                </IconButton>
              </div>
              {menu && (
                <div className={s.menu}>
                  <IconButton
                    label="Réinitialiser cet aperçu"
                    onClick={() => {
                      setStatus(0);
                      setDifficulty(1);
                      setFavorite(false);
                      setMenu(false);
                    }}
                  >
                    <RotateCcw />
                  </IconButton>
                  <IconButton
                    label="Explorer la famille de mots"
                    onClick={() => {
                      setTab(2);
                      setMenu(false);
                    }}
                  >
                    <Network />
                  </IconButton>
                </div>
              )}
            </header>
            <div className={s.hero}>
              <div className={s.wordHeading}>
                <div>
                  <p className={s.meta}>
                    verbe <span>·</span> courant
                  </p>
                  <h1>accompagner</h1>
                  <div className={s.pronounce}>
                    <span>/a.kɔ̃.pa.ɲe/</span>
                    <span className={speaking ? s.speaking : ""}>
                      <IconButton
                        label="Écouter accompagner"
                        onClick={() => void listen("accompagner")}
                      >
                        <Volume2 />
                      </IconButton>
                    </span>
                  </div>
                  <p className={s.translation}>to accompany</p>
                </div>
                <span className={s.wordNumber}>01</span>
              </div>
              <div className={s.settings}>
                <div>
                  <div className={s.controlLabel}>
                    <span>Statut</span>
                    <span key={status} className={s.changed}>
                      {statuses[status]}
                    </span>
                  </div>
                  <div
                    className={s.segment}
                    role="group"
                    aria-label="Statut du mot"
                  >
                    <span
                      className={s.thumb}
                      style={{ transform: `translateX(${status * 100}%)` }}
                    />
                    {statusIcons.map((Icon, i) => (
                      <IconButton
                        key={statuses[i]}
                        label={statuses[i]}
                        pressed={status === i}
                        onClick={() => setStatus(i)}
                      >
                        <Icon />
                      </IconButton>
                    ))}
                  </div>
                </div>
                <div>
                  <div className={s.controlLabel}>
                    <span>Difficulté</span>
                    <span key={difficulty} className={s.changed}>
                      {difficulties[difficulty]}
                    </span>
                  </div>
                  <div
                    className={s.segment}
                    role="group"
                    aria-label="Difficulté du mot"
                  >
                    <span
                      className={s.thumb}
                      style={{ transform: `translateX(${difficulty * 100}%)` }}
                    />
                    {difficultyIcons.map((Icon, i) => (
                      <IconButton
                        key={difficulties[i]}
                        label={difficulties[i]}
                        pressed={difficulty === i}
                        onClick={() => setDifficulty(i)}
                      >
                        <Icon />
                      </IconButton>
                    ))}
                  </div>
                </div>
              </div>
              <div className={s.family}>
                <Network size={14} />
                <span>Famille</span>
                <span>accompagner · accompagnement</span>
                <IconButton
                  label="Voir la famille de mots"
                  onClick={() => setTab(2)}
                >
                  <ArrowRight />
                </IconButton>
              </div>
              <div className={s.tags}>
                <span>Mouvement</span>
                <span>Social</span>
                {themes && (
                  <>
                    <span>Logement</span>
                    <span>Déplacements</span>
                    <span>Expressions</span>
                    <span>Loisirs</span>
                  </>
                )}
                <IconButton
                  label={themes ? "Réduire les thèmes" : "Voir tous les thèmes"}
                  onClick={() => setThemes(!themes)}
                >
                  {themes ? <X /> : <Ellipsis />}
                </IconButton>
              </div>
            </div>
            <nav className={s.navigation} aria-label="Sections de la fiche">
              <div
                className={s.tabstrip}
                role="tablist"
                aria-label="Contenu du mot"
              >
                <span
                  className={s.tabThumb}
                  style={{ transform: `translateX(${tab * 100}%)` }}
                />
                {tabIcons.map((Icon, i) => (
                  <button
                    key={tabs[i]}
                    type="button"
                    className={`app-tooltip-trigger ${s.icon}`}
                    role="tab"
                    id={`word-preview-tab-${i}`}
                    aria-controls="word-preview-content"
                    aria-selected={tab === i}
                    aria-label={tabs[i]}
                    data-tooltip={tabs[i]}
                    onClick={() => setTab(i)}
                  >
                    <Icon />
                  </button>
                ))}
              </div>
              <span key={tab} className={s.changed}>
                {tabs[tab]}
              </span>
            </nav>
            <div
              id="word-preview-content"
              role="tabpanel"
              aria-labelledby={`word-preview-tab-${tab}`}
              className={s.content}
            >
              <div key={tab} className={s.contentEnter}>
                {tab === 0 && (
                  <div className={s.columns}>
                    <div>
                      <p className={s.eyebrow}>Définition</p>
                      <p className={s.definition}>
                        Aller avec quelqu’un ou se joindre à lui dans une
                        action.
                      </p>
                      <div className={s.construction}>
                        <span>Construction</span>
                        <p>accompagner quelqu’un / quelque chose</p>
                        <small>Verbe transitif direct</small>
                      </div>
                      <div className={s.example}>
                        <div>
                          <span className={s.eyebrow}>En contexte</span>
                          <IconButton
                            label="Écouter l’exemple"
                            onClick={() =>
                              void listen("Je vous accompagne à la gare.")
                            }
                          >
                            <Volume2 />
                          </IconButton>
                        </div>
                        <p>
                          Je vous <em>accompagne</em> à la gare.
                        </p>
                        <small>I’ll come with you to the station.</small>
                      </div>
                    </div>
                    <aside>
                      <h2>À retenir</h2>
                      <div className={s.fact}>
                        <span>Registre</span>
                        <span>Courant</span>
                      </div>
                      <div className={s.note}>
                        <TriangleAlert size={16} />
                        <span>Nuance utile</span>
                      </div>
                      <p>
                        Se faire accompagner : demander à quelqu’un de venir
                        avec soi.
                      </p>
                      <IconButton
                        label="Explorer les relations"
                        onClick={() => setTab(2)}
                      >
                        <ArrowRight />
                      </IconButton>
                    </aside>
                  </div>
                )}
                {tab === 1 && (
                  <>
                    <p className={s.eyebrow}>Le mot en situation</p>
                    {[
                      "Je vous accompagne à la gare.",
                      "Ce plat est accompagné d’une sauce légère.",
                      "Elle accompagne le chanteur au piano.",
                    ].map((text, i) => (
                      <div className={s.exampleRow} key={text}>
                        <span className={s.muted}>0{i + 1}</span>
                        <p>{text}</p>
                        <IconButton
                          label={`Écouter l’exemple ${i + 1}`}
                          onClick={() => void listen(text)}
                        >
                          <Volume2 />
                        </IconButton>
                      </div>
                    ))}
                  </>
                )}
                {tab === 2 && (
                  <>
                    <p className={s.eyebrow}>Autour du mot</p>
                    <p className={s.definition}>
                      Présence, soutien et association.
                    </p>
                    <div className={s.relation}>
                      <span>Famille</span>
                      <p>accompagnement · accompagnateur · accompagnatrice</p>
                    </div>
                    <div className={s.relation}>
                      <span>Selon le contexte</span>
                      <p>aller avec · escorter · soutenir</p>
                    </div>
                    <p className={s.muted}>
                      Ces expressions ne sont pas interchangeables dans tous les
                      contextes.
                    </p>
                  </>
                )}
                {tab === 3 && (
                  <>
                    <div className={s.tense}>
                      <IconButton
                        label="Temps précédent"
                        onClick={() => setTense((tense + 2) % 3)}
                      >
                        <ChevronLeft />
                      </IconButton>
                      <span key={tense} className={s.changed}>
                        {tenses[tense]}
                      </span>
                      <IconButton
                        label="Temps suivant"
                        onClick={() => setTense((tense + 1) % 3)}
                      >
                        <ChevronRight />
                      </IconButton>
                    </div>
                    <div key={tense} className={`${s.forms} ${s.contentEnter}`}>
                      {forms[tense].map((word, i) => (
                        <div key={i}>
                          <span>
                            {
                              [
                                "je",
                                "tu",
                                "il / elle",
                                "nous",
                                "vous",
                                "ils / elles",
                              ][i]
                            }
                          </span>
                          <span>{word}</span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
                {tab === 4 && (
                  <>
                    <p className={s.eyebrow}>À vous de jouer</p>
                    <p className={s.definition}>
                      Nous <em>_______</em> nos amis à la gare.
                    </p>
                    <span className={s.muted}>
                      Conjuguez accompagner au présent.
                    </span>
                    <form
                      className={s.answer}
                      onSubmit={(e) => {
                        e.preventDefault();
                        setFeedback(
                          answer.trim().toLowerCase() === "accompagnons"
                            ? "Exactement. Nous accompagnons nos amis à la gare."
                            : "La forme attendue est accompagnons.",
                        );
                      }}
                    >
                      <input
                        aria-label="Votre réponse"
                        placeholder="Votre réponse"
                        value={answer}
                        onChange={(e) => {
                          setAnswer(e.target.value);
                          setFeedback("");
                        }}
                      />
                      <button
                        type="submit"
                        aria-label="Vérifier la réponse"
                        className={`app-tooltip-trigger ${s.icon}`}
                        data-tooltip="Vérifier la réponse"
                      >
                        <ArrowRight />
                      </button>
                    </form>
                    <p className={s.feedback} aria-live="polite">
                      {feedback}
                    </p>
                  </>
                )}
              </div>
            </div>
            {notice && (
              <p className={s.feedback} role="status">
                {notice}
              </p>
            )}
            <footer className={s.footer}>
              <span>
                <Check size={14} />
                {statuses[status]}
              </span>
              <IconButton label="Réviser ce mot" onClick={() => setTab(4)}>
                <Sparkles />
              </IconButton>
            </footer>
          </article>
        )}
      </div>
    </div>
  );
}
