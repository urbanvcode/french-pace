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
  FolderPlus,
  Trash2,
  RefreshCw,
  Save,
  ArrowLeft,
} from "lucide-react";
import { playFrenchAudio } from "@/lib/audioSettings";
import s from "./preview.module.css";
import {
  RelationsPreview,
  FormsPreview,
  PracticePreview,
  ListsPopover,
  FeatureCoverage,
  ExamplesPreview,
} from "./sections";
import Link from "next/link";
import MiniCardsPreview from "./MiniCardsPreview";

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
  const [deleting, setDeleting] = useState(false);
  const [translation, setTranslation] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [inspected, setInspected] = useState("");
  const [savedFamily, setSavedFamily] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const familyDetails: Record<
    string,
    { type: string; english: string; definition: string; ipa: string }
  > = {
    accompagnement: {
      type: "nom masculin",
      english: "accompaniment / support",
      definition:
        "Action d’accompagner une personne, de la soutenir ou de compléter quelque chose.",
      ipa: "/a.kɔ̃.pa.ɲə.mɑ̃/",
    },
    accompagnateur: {
      type: "nom masculin",
      english: "companion / accompanist",
      definition:
        "Personne qui accompagne quelqu’un dans un déplacement ou une activité.",
      ipa: "/a.kɔ̃.pa.ɲa.tœʁ/",
    },
    accompagnatrice: {
      type: "nom féminin",
      english: "female companion / accompanist",
      definition:
        "Personne qui accompagne quelqu’un dans un déplacement ou une activité.",
      ipa: "/a.kɔ̃.pa.ɲa.tʁis/",
    },
  };
  const familyDetail = familyDetails[inspected];
  async function listen(text: string) {
    setSpeaking(true);
    try {
      const audio = await playFrenchAudio(text, { source: { title: "Carte de mot" } });
      audio.playbackRate = speed;
      audio.addEventListener("ended", () => setSpeaking(false), { once: true });
    } catch {
      setNotice("La lecture vocale n’est pas disponible pour le moment.");
      setSpeaking(false);
    }
  }
  return (
    <div className={s.preview}>
      <div className={s.previewHeading}>
        <span>
          DESIGN LAB <span> / </span> Seconde exploration
        </span>
        <small>
          Aperçu V2 · données et interactions locales{" "}
          <Link
            href="/design/word-card"
            aria-label="Comparer avec la première version"
          >
            <ArrowLeft size={15} />
          </Link>
        </small>
      </div>
      <MiniCardsPreview
        onListen={(word) => void listen(word)}
        onOpen={(word) => {
          setOpen(true);
          setInspected(word === "accompagner" ? "" : word);
          setSavedFamily(false);
          setTab(0);
          setNotice("");
          requestAnimationFrame(() =>
            document
              .getElementById("word-card-detail-preview")
              ?.scrollIntoView({
                behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
                  .matches
                  ? "instant"
                  : "smooth",
                block: "start",
              }),
          );
        }}
      />
      <div
        id="word-card-detail-preview"
        className={`${s.stage} ${wide ? s.wide : ""}`}
      >
        {!open ? (
          <div className={s.reopen}>
            <IconButton label="Rouvrir la fiche" onClick={() => setOpen(true)}>
              <BookOpen />
            </IconButton>
            <span>accompagner</span>
          </div>
        ) : (
          <article
            onPointerMove={(event) => {
              if (
                window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
                event.pointerType === "touch"
              )
                return;
              const rect = event.currentTarget.getBoundingClientRect();
              event.currentTarget.style.setProperty(
                "--pointer-x",
                `${((event.clientX - rect.left) / rect.width) * 100}%`,
              );
              event.currentTarget.style.setProperty(
                "--pointer-y",
                `${((event.clientY - rect.top) / rect.height) * 100}%`,
              );
            }}
            onPointerLeave={(event) => {
              event.currentTarget.style.setProperty("--pointer-x", "35%");
              event.currentTarget.style.setProperty("--pointer-y", "20%");
            }}
            className={s.card}
            aria-label="Aperçu de la fiche accompagner"
          >
            <header className={s.chrome}>
              <span>
                VOCABULAIRE <span className={s.dot}>·</span> A2
              </span>
              <div className={s.actions}>
                <ListsPopover />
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
            {deleting && (
              <div
                className={s.confirm}
                role="alertdialog"
                aria-label="Retirer le mot de cet aperçu"
              >
                <span>Retirer cette fiche de l’aperçu ?</span>
                <IconButton
                  label="Annuler la suppression"
                  onClick={() => setDeleting(false)}
                >
                  <X />
                </IconButton>
                <IconButton
                  label="Confirmer la suppression locale"
                  onClick={() => {
                    setDeleting(false);
                    setOpen(false);
                  }}
                >
                  <Check />
                </IconButton>
              </div>
            )}
            <div className={s.hero}>
              <div className={s.wordHeading}>
                <div>
                  <p className={s.meta}>
                    {familyDetail?.type || "verbe"} <span>·</span> courant
                  </p>
                  <h1>
                    <span className={s.heroHighlight}>
                      {inspected || "accompagner"}
                    </span>
                  </h1>
                  {inspected && (
                    <div className={s.explored}>
                      <IconButton
                        label="Revenir à accompagner"
                        onClick={() => {
                          setInspected("");
                          setSavedFamily(false);
                        }}
                      >
                        <ArrowLeft />
                      </IconButton>
                      <span>Mot exploré · aperçu non enregistré</span>
                      <IconButton
                        label="Enregistrer le mot exploré dans cet aperçu"
                        pressed={savedFamily}
                        onClick={() => setSavedFamily(true)}
                      >
                        {savedFamily ? <Check /> : <Save />}
                      </IconButton>
                    </div>
                  )}
                  <div className={s.pronounce}>
                    <span>{familyDetail?.ipa || "/a.kɔ̃.pa.ɲe/"}</span>
                    <div className={s.audioCluster}>
                      <span className={speaking ? s.speaking : ""}>
                        <IconButton
                          label="Écouter accompagner"
                          onClick={() =>
                            void listen(inspected || "accompagner")
                          }
                        >
                          <Volume2 />
                        </IconButton>
                      </span>
                      <IconButton
                        label="Afficher ou masquer l’aide en anglais"
                        pressed={translation}
                        onClick={() => setTranslation(!translation)}
                      >
                        <Languages />
                      </IconButton>
                      <IconButton
                        label={`Vitesse : ${speed} fois`}
                        onClick={() =>
                          setSpeed(
                            speed === 1 ? 0.75 : speed === 0.75 ? 1.25 : 1,
                          )
                        }
                      >
                        <Gauge />
                      </IconButton>
                      <span>{speed.toFixed(2)}×</span>
                    </div>
                  </div>
                  <p className={s.translation}>
                    {familyDetail?.english || "to accompany"}
                  </p>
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
                {[
                  "accompagner",
                  "accompagnement",
                  "accompagnateur",
                  "accompagnatrice",
                ].map((word) => (
                  <div
                    className={s.familyEntry}
                    key={word}
                    data-active={(inspected || "accompagner") === word}
                  >
                    <span>{word}</span>
                    <IconButton
                      label={`Explorer le mot de famille ${word}`}
                      onClick={() => {
                        setInspected(word === "accompagner" ? "" : word);
                        setSavedFamily(false);
                        setNotice("");
                      }}
                    >
                      <ArrowRight />
                    </IconButton>
                  </div>
                ))}
              </div>
              <div className={s.tags}>
                {[
                  "Mouvement",
                  "Social",
                  "Logement",
                  "Déplacements",
                  "Expressions",
                  "Loisirs",
                ].map((tag) => (
                  <span key={tag}>{tag}</span>
                ))}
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
                        {familyDetail?.definition ||
                          "Aller avec quelqu’un ou se joindre à lui dans une action."}
                      </p>
                      <div className={s.construction}>
                        <span>Construction</span>
                        <p>accompagner quelqu’un / quelque chose</p>
                        <small>Verbe transitif direct</small>
                      </div>
                      <div className={s.example}>
                        <div>
                          <span className={s.eyebrow}>En contexte</span>
                          <div className={s.audioCluster}>
                            <IconButton
                              label="Traduire l’exemple"
                              pressed={translation}
                              onClick={() => setTranslation(!translation)}
                            >
                              <Languages />
                            </IconButton>
                            <IconButton
                              label="Écouter l’exemple"
                              onClick={() =>
                                void listen("Je vous accompagne à la gare.")
                              }
                            >
                              <Volume2 />
                            </IconButton>
                          </div>
                        </div>
                        <p>
                          Je vous <em>accompagne</em> à la gare.
                        </p>
                        {translation && (
                          <small>I’ll come with you to the station.</small>
                        )}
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
                  <ExamplesPreview onListen={(text) => void listen(text)} />
                )}
                {tab === 2 && (
                  <RelationsPreview
                    onInspect={(word) => {
                      setInspected(word);
                      setSavedFamily(false);
                      setNotice(`Exploration locale : ${word}`);
                    }}
                  />
                )}
                {tab === 3 && (
                  <FormsPreview
                    onInspect={(word) => {
                      setInspected(word);
                      setSavedFamily(false);
                    }}
                  />
                )}
                {tab === 4 && <PracticePreview />}
              </div>
            </div>
            {notice && (
              <p className={s.feedback} role="status">
                {notice}
              </p>
            )}
            <footer className={s.footer}>
              <div className={s.actions}>
                <IconButton
                  label="Enrichir la fiche (simulation)"
                  onClick={() =>
                    setNotice(
                      "Aperçu : enrichissement demandé. Aucune génération réelle lancée.",
                    )
                  }
                >
                  <Sparkles />
                </IconButton>
                <IconButton
                  label="Compléter la famille (simulation)"
                  onClick={() => {
                    setTab(2);
                    setNotice(
                      "Aperçu : les entrées de famille sont présentées sans génération réelle.",
                    );
                  }}
                >
                  <RefreshCw />
                </IconButton>
                <IconButton
                  label="Supprimer la fiche"
                  onClick={() => setDeleting(true)}
                >
                  <Trash2 />
                </IconButton>
              </div>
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
      <FeatureCoverage />
    </div>
  );
}
